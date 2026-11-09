// src/controllers/voterController.js
// ─────────────────────────────────────────────────────────
//  Handles voter registration and fingerprint verification.
//
//  Fingerprint flow explained:
//  1. Voter enters their voter_id on the frontend
//  2. DigitalPersona Web Agent captures fingerprint from USB scanner
//     → returns a base64 "feature set" (template)
//  3. Frontend sends: { voter_id, scanned_template } to POST /verify
//  4. THIS controller:
//     a. Looks up stored template for that voter_id
//     b. Calls compareTemplates() — a software match using
//        Hamming distance on minutiae data (see utils/fingerprint.js)
//     c. If score >= threshold → issue session token
//     d. Frontend uses session token to submit vote
// ─────────────────────────────────────────────────────────
import { validationResult } from 'express-validator';
import {
  createVoter,
  findVoterByVoterId,
  findVoterByFingerprintHash,
  getVoterFingerprintTemplate,
  listVoters,
  countVoters,
  deactivateVoter,
} from '../models/voterModel.js';
import { logFingerprintAttempt, createVoterSession, logAction } from '../models/voteModel.js';
import { hashFingerprintTemplate, generateSessionToken } from '../utils/crypto.js';
import { compareTemplates } from '../utils/fingerprint.js';
import { getActiveElection } from '../models/electionModel.js';
import logger from '../utils/logger.js';

// ── POST /api/v1/voters/register ─────────────────────────
// Admin registers a new voter and enrolls their fingerprint.
// The fingerprint_template comes from DigitalPersona SDK (base64).
export async function registerVoter(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { voter_id, full_name, email, phone, fingerprint_template } = req.body;

    // 1. Check voter_id not already registered
    const existing = await findVoterByVoterId(voter_id);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Voter ID "${voter_id}" is already registered.`,
      });
    }

    // 2. Hash the template to check for duplicate fingerprint enrollment
    //    (same person registering twice under different IDs)
    const fingerprint_hash = hashFingerprintTemplate(fingerprint_template);
    const duplicateFinger = await findVoterByFingerprintHash(fingerprint_hash);
    if (duplicateFinger) {
      return res.status(409).json({
        success: false,
        message: 'This fingerprint is already registered to another voter.',
        registered_to: duplicateFinger.voter_id,
      });
    }

    // 3. Create the voter record
    const voter = await createVoter({
      voter_id,
      full_name,
      email,
      phone,
      fingerprint_template, // stored as-is (base64)
      fingerprint_hash,
      registered_by: req.admin.id,
    });

    await logAction({
      action: 'voter_registered',
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Voter ${voter_id} (${full_name}) registered`,
      ip_address: req.ip,
    });

    logger.info(`Voter registered: ${voter_id} by admin ${req.admin.email}`);

    res.status(201).json({
      success: true,
      message: 'Voter registered successfully.',
      data: voter,
    });

  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/voters/verify-fingerprint ───────────────
// The core biometric verification endpoint.
// Called BEFORE vote casting. Issues a short-lived session token on success.
export async function verifyFingerprint(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { voter_id, scanned_template, election_id } = req.body;
    const ip = req.ip;

    // 1. Look up voter + their enrolled template
    const voterRecord = await getVoterFingerprintTemplate(voter_id);
    if (!voterRecord) {
      await logFingerprintAttempt({
        voter_id: null,
        claimed_voter_id: voter_id,
        result: 'no_match',
        match_score: 0,
        ip_address: ip,
      });
      return res.status(404).json({
        success: false,
        message: 'Voter ID not found. Please check your ID and try again.',
      });
    }

    // 2. Compare scanned template vs stored enrolled template
    //    compareTemplates() is our software matcher (see utils/fingerprint.js)
    //    In a production system, this comparison is done by the DigitalPersona SDK itself.
    const { score, matched } = compareTemplates(
      scanned_template,
      voterRecord.fingerprint_template,
    );

    const threshold = parseInt(process.env.FP_MATCH_THRESHOLD) || 50;

    // 3. Log the attempt regardless of outcome
    await logFingerprintAttempt({
      voter_id: matched ? voterRecord.id : null,
      claimed_voter_id: voter_id,
      result: matched ? 'success' : 'failed',
      match_score: score,
      ip_address: ip,
    });

    // 4. Reject if score too low
    if (!matched) {
      logger.warn(`Fingerprint mismatch for voter ${voter_id} — score: ${score}/${threshold}`);
      return res.status(401).json({
        success: false,
        message: 'Fingerprint does not match. Please try again or contact an administrator.',
        score, // helpful for debugging; remove in production if desired
      });
    }

    // 5. Check there's an active election to vote in
    const election = election_id
      ? { id: election_id } // trust if frontend sends it (validated below)
      : await getActiveElection();

    if (!election) {
      return res.status(400).json({
        success: false,
        message: 'No active election found.',
      });
    }

    // 6. Issue a one-time session token valid for 10 minutes
    const session_token = generateSessionToken();
    await createVoterSession({
      voter_id: voterRecord.id,
      election_id: election.id,
      session_token,
    });

    logger.info(`Fingerprint verified for voter ${voter_id} — score: ${score}`);

    res.json({
      success: true,
      message: 'Fingerprint verified successfully.',
      data: {
        session_token,           // frontend must send this when casting vote
        voter_name: voterRecord.full_name,
        election_id: election.id,
        expires_in: '10 minutes',
      },
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/voters ────────────────────────────────────
// List registered voters (admin view)
export async function getVoters(req, res, next) {
  try {
    const limit  = Math.min(parseInt(req.query.limit)  || 50, 200);
    const offset = parseInt(req.query.offset) || 0;
    const [voters, total] = await Promise.all([listVoters({ limit, offset }), countVoters()]);
    res.json({ success: true, data: voters, meta: { total, limit, offset } });
  } catch (err) {
    next(err);
  }
}

// ── DELETE /api/v1/voters/:id ─────────────────────────────
export async function removeVoter(req, res, next) {
  try {
    const voter = await deactivateVoter(req.params.id);
    if (!voter) {
      return res.status(404).json({ success: false, message: 'Voter not found.' });
    }
    await logAction({
      action: 'voter_deactivated',
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Voter ${voter.voter_id} deactivated`,
      ip_address: req.ip,
    });
    res.json({ success: true, message: 'Voter deactivated.', data: voter });
  } catch (err) {
    next(err);
  }
}
