// src/controllers/voteController.js
// ─────────────────────────────────────────────────────────
//  Handles vote casting and result retrieval.
//
//  Vote casting flow:
//  1. Frontend sends: { session_token, candidate_id }
//  2. We validate the session token (proves biometric was done)
//  3. We check voter hasn't already voted in this election
//  4. We encrypt the candidate_id and store it
//  5. We mark the session token as used (one-time)
//  6. Return success — voter cannot vote again
// ─────────────────────────────────────────────────────────
import { validationResult } from 'express-validator';
import {
  validateVoterSession,
  markSessionUsed,
  hasVoterVoted,
  castVote,
  getElectionResults,
  logAction,
} from '../models/voteModel.js';
import { findCandidateById, findElectionById, getCandidatesByElection } from '../models/electionModel.js';
import { encryptVote, generateVoteHash } from '../utils/crypto.js';
import logger from '../utils/logger.js';

// ── POST /api/v1/vote/cast ────────────────────────────────
export async function castVoteHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { session_token, candidate_id } = req.body;

    // ── Step 1: Validate the biometric session token ──────
    const session = await validateVoterSession(session_token);
    if (!session) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session. Please re-verify your fingerprint.',
      });
    }

    const { voter_id, election_id, full_name } = session;

    // ── Step 2: Check the voter hasn't already voted ──────
    const alreadyVoted = await hasVoterVoted(voter_id, election_id);
    if (alreadyVoted) {
      // Mark session used anyway — can't let them loop
      await markSessionUsed(session_token);
      return res.status(409).json({
        success: false,
        message: 'You have already cast your vote in this election.',
      });
    }

    // ── Step 3: Validate the candidate exists in this election ──
    const candidate = await findCandidateById(candidate_id);
    if (!candidate || candidate.election_id !== election_id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid candidate selection.',
      });
    }

    // ── Step 4: Encrypt the vote ──────────────────────────
    // We encrypt candidate_id so the DB column isn't human-readable
    const { encrypted, iv } = encryptVote(candidate_id);

    // vote_hash = sha256(voter_id + election_id)
    // Stored with a UNIQUE constraint — DB-level double-vote prevention
    const vote_hash = generateVoteHash(voter_id, election_id);

    // ── Step 5: Save the vote (inside a DB transaction) ───
    const vote = await castVote({
      election_id,
      voter_id,
      candidate_id,
      encrypted_vote: encrypted,
      encryption_iv: iv,
      vote_hash,
      voter_ip: req.ip,
    });

    // ── Step 6: Invalidate the session token ──────────────
    await markSessionUsed(session_token);

    logger.info(`Vote cast by voter ${session.voter_id} in election ${election_id}`);

    res.status(201).json({
      success: true,
      message: `Thank you, ${full_name}. Your vote has been recorded.`,
      data: {
        vote_id:    vote.id,
        cast_at:    vote.cast_at,
        election_id,
        // Do NOT return candidate_id here — that would reveal who they voted for
      },
    });

  } catch (err) {
    // Postgres unique_violation = double vote at DB level (race condition defense)
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'You have already cast your vote in this election.',
      });
    }
    next(err);
  }
}

// ── GET /api/v1/vote/status ───────────────────────────────
// Check if the voter's session token is still valid
// (useful for frontend to show "you've been verified" state)
export async function checkSessionStatus(req, res, next) {
  try {
    const { session_token } = req.query;
    if (!session_token) {
      return res.status(400).json({ success: false, message: 'session_token required.' });
    }
    const session = await validateVoterSession(session_token);
    if (!session) {
      return res.json({ success: true, valid: false });
    }
    res.json({
      success: true,
      valid: true,
      data: {
        voter_name: session.full_name,
        election_id: session.election_id,
        expires_at: session.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/vote/results/:election_id ─────────────────
// Get vote tallies for an election.
// This is publicly available only AFTER election closes.
// For live/admin preview, use the admin route instead.
export async function getResults(req, res, next) {
  try {
    const { election_id } = req.params;

    // Verify election exists
    const election = await findElectionById(election_id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    // Only show results publicly if election is closed
    if (election.status !== 'closed') {
      return res.status(403).json({
        success: false,
        message: 'Results are not yet available. Election is still in progress.',
      });
    }

    const results = await getElectionResults(election_id);

    // Calculate percentages
    const withPercentages = results.candidates.map(c => ({
      ...c,
      vote_count: parseInt(c.vote_count),
      percentage: results.total_votes > 0
        ? ((parseInt(c.vote_count) / results.total_votes) * 100).toFixed(2)
        : '0.00',
    }));

    res.json({
      success: true,
      data: {
        election: {
          id:         election.id,
          title:      election.title,
          status:     election.status,
          starts_at:  election.starts_at,
          ends_at:    election.ends_at,
        },
        total_votes: results.total_votes,
        candidates:  withPercentages,
        winner:      withPercentages[0] || null, // first = highest votes
      },
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/vote/ballot/:election_id ─────────────────
// Get candidates for an election (for the ballot screen)
// Available to all — no auth needed, no sensitive data
export async function getBallot(req, res, next) {
  try {
    const { election_id } = req.params;

    const election = await findElectionById(election_id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    if (election.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: `Election is not active. Current status: ${election.status}`,
      });
    }

    const candidates = await getCandidatesByElection(election_id);

    res.json({
      success: true,
      data: {
        election: {
          id:        election.id,
          title:     election.title,
          ends_at:   election.ends_at,
        },
        candidates,
      },
    });

  } catch (err) {
    next(err);
  }
}
