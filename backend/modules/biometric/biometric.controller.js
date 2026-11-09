// modules/biometric/biometric.controller.js
// Module 2: Authenticates users via fingerprint before login and before voting
import { validationResult } from 'express-validator';
import { getVoterWithTemplate } from '../registration/registration.model.js';
import { createBiometricSession, validateBiometricSession, logBiometricAttempt } from './biometric.model.js';
import { getActiveElection } from '../admin/admin.model.js';
import { generateSessionToken } from '../../utils/crypto.js';
import { compareTemplates } from '../../utils/fingerprint.js';
import logger from '../../utils/logger.js';

// POST /api/v1/biometric/verify
// Step 2 of voting flow: voter presents finger → backend compares vs enrolled fingerprint
// On success: issues a 10-minute session token the voter uses to cast their vote
export async function verifyFingerprint(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { voter_id, scanned_template, election_id } = req.body;
    const ip = req.ip;

    // Look up voter and their enrolled fingerprint
    const voterRecord = await getVoterWithTemplate(voter_id);
    if (!voterRecord) {
      await logBiometricAttempt({ voter_id: null, claimed_voter_id: voter_id, result: 'no_match', match_score: 0, ip_address: ip });
      return res.status(404).json({ success: false, message: 'Voter ID not found. Please check your ID and try again.' });
    }

    // Compare the new scan against the enrolled fingerprint (SourceAFIS, runs in WebAssembly)
    const { score, matched, reason } = await compareTemplates(scanned_template, voterRecord.fingerprint_template);
    const threshold = parseFloat(process.env.FP_MATCH_THRESHOLD) || 40;

    // Log attempt regardless of outcome (audit trail)
    await logBiometricAttempt({
      voter_id:         matched ? voterRecord.id : null,
      claimed_voter_id: voter_id,
      result:           matched ? 'success' : (reason ? 'low_quality' : 'failed'),
      match_score:      score,
      ip_address:       ip,
    });

    if (!matched) {
      logger.warn(`Biometric mismatch — voter: ${voter_id}, score: ${score}/${threshold}${reason ? `, reason: ${reason}` : ''}`);
      return res.status(401).json({
        success: false,
        message: reason
          ? 'We could not read the fingerprint clearly. Clean the scanner, press firmly and try again.'
          : 'Fingerprint does not match. Please try again or contact an administrator.',
        // Only reveal the score while developing — it helps an attacker if shown in production
        ...(process.env.NODE_ENV === 'development' && { score }),
      });
    }

    // Get the active election (or use the one supplied by the frontend)
    const election = election_id ? { id: election_id } : await getActiveElection();
    if (!election) return res.status(400).json({ success: false, message: 'No active election found.' });

    // Issue a one-time biometric session token (valid 10 minutes)
    const session_token = generateSessionToken();
    await createBiometricSession({ voter_id: voterRecord.id, election_id: election.id, session_token });

    logger.info(`Biometric verified: voter ${voter_id}, score: ${score}`);
    res.json({
      success: true,
      message: 'Fingerprint verified successfully.',
      data: { session_token, voter_name: voterRecord.full_name, election_id: election.id, expires_in: '10 minutes' },
    });
  } catch (err) { next(err); }
}

// GET /api/v1/biometric/session-status?session_token=xxx
// Frontend polls this to confirm token is still valid before showing ballot
export async function checkSessionStatus(req, res, next) {
  try {
    const { session_token } = req.query;
    if (!session_token) return res.status(400).json({ success: false, message: 'session_token required.' });
    const session = await validateBiometricSession(session_token);
    if (!session) return res.json({ success: true, valid: false });
    res.json({ success: true, valid: true, data: { voter_name: session.full_name, election_id: session.election_id, expires_at: session.expires_at } });
  } catch (err) { next(err); }
}
