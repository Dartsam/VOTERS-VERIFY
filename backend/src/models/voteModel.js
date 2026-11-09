// src/models/voteModel.js
// ─────────────────────────────────────────────────────────
//  SQL queries for votes, voter_sessions,
//  fingerprint_verification_logs, and election_logs.
// ─────────────────────────────────────────────────────────
import { query, getClient } from '../config/db.js';

// ── VOTER SESSIONS ────────────────────────────────────────
// Short-lived tokens issued AFTER biometric verification passes.
// The frontend holds this token and sends it with the vote submission.

export async function createVoterSession({ voter_id, election_id, session_token }) {
  const result = await query(
    `INSERT INTO voter_sessions (voter_id, election_id, session_token)
     VALUES ($1, $2, $3)
     RETURNING id, session_token, expires_at`,
    [voter_id, election_id, session_token]
  );
  return result.rows[0];
}

// Validate a session token — checks it exists, hasn't expired, and hasn't been used
export async function validateVoterSession(session_token) {
  const result = await query(
    `SELECT vs.*, v.voter_id, v.full_name
     FROM voter_sessions vs
     JOIN voters v ON vs.voter_id = v.id
     WHERE vs.session_token = $1
       AND vs.is_used = FALSE
       AND vs.expires_at > NOW()`,
    [session_token]
  );
  return result.rows[0] || null;
}

// Mark session as used (one-time use — can't vote twice with same token)
export async function markSessionUsed(session_token) {
  await query(
    `UPDATE voter_sessions SET is_used = TRUE WHERE session_token = $1`,
    [session_token]
  );
}

// ── VOTES ─────────────────────────────────────────────────

// Check if a voter has already voted in this election
export async function hasVoterVoted(voter_id, election_id) {
  const result = await query(
    `SELECT id FROM votes
     WHERE voter_id = $1 AND election_id = $2`,
    [voter_id, election_id]
  );
  return result.rows.length > 0;
}

// Cast a vote — wrapped in a DB transaction so either everything
// saves or nothing does (prevents partial data if server crashes mid-vote)
export async function castVote({ election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip }) {
  // Get a dedicated client for the transaction
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Insert the encrypted vote
    const voteResult = await client.query(
      `INSERT INTO votes
         (election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, cast_at`,
      [election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip || null]
    );

    // Log the action
    await client.query(
      `INSERT INTO election_logs (action, actor_type, actor_id, detail, ip_address)
       VALUES ('vote_cast', 'voter', $1, $2, $3)`,
      [voter_id, `Vote cast in election ${election_id}`, voter_ip || null]
    );

    await client.query('COMMIT');
    return voteResult.rows[0];

  } catch (err) {
    await client.query('ROLLBACK');
    throw err; // re-throw so controller can handle it
  } finally {
    client.release(); // always return client to pool
  }
}

// ── RESULTS ───────────────────────────────────────────────
// Count votes per candidate for an election.
// Returns candidates ordered by vote count (highest first).
export async function getElectionResults(election_id) {
  const result = await query(
    `SELECT
       c.id          AS candidate_id,
       c.full_name,
       c.party,
       c.position,
       c.photo_url,
       COUNT(v.id)   AS vote_count
     FROM candidates c
     LEFT JOIN votes v
       ON v.candidate_id = c.id AND v.election_id = $1
     WHERE c.election_id = $1
       AND c.is_active = TRUE
     GROUP BY c.id, c.full_name, c.party, c.position, c.photo_url
     ORDER BY vote_count DESC`,
    [election_id]
  );

  const totalResult = await query(
    `SELECT COUNT(*) FROM votes WHERE election_id = $1`,
    [election_id]
  );

  return {
    candidates: result.rows,
    total_votes: parseInt(totalResult.rows[0].count),
  };
}

// ── FINGERPRINT VERIFICATION LOGS ─────────────────────────

export async function logFingerprintAttempt({
  voter_id,         // UUID or null if no match
  claimed_voter_id, // voter_id string they entered
  result,           // 'success' | 'failed' | 'no_match' | 'low_quality'
  match_score,      // 0-100 from SDK
  ip_address,
}) {
  await query(
    `INSERT INTO fingerprint_verification_logs
       (voter_id, claimed_voter_id, result, match_score, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [voter_id || null, claimed_voter_id, result, match_score || null, ip_address || null]
  );
}

// ── ELECTION LOGS ─────────────────────────────────────────

export async function logAction({ action, actor_type, actor_id, detail, ip_address }) {
  await query(
    `INSERT INTO election_logs (action, actor_type, actor_id, detail, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [action, actor_type, actor_id || null, detail || null, ip_address || null]
  );
}

export async function getElectionLogs({ limit = 100, offset = 0 } = {}) {
  const result = await query(
    `SELECT * FROM election_logs
     ORDER BY created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows;
}

export async function getFingerprintLogs({ limit = 100, offset = 0 } = {}) {
  const result = await query(
    `SELECT fl.*, v.full_name
     FROM fingerprint_verification_logs fl
     LEFT JOIN voters v ON fl.voter_id = v.id
     ORDER BY fl.attempted_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows;
}
