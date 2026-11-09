// src/models/electionModel.js
// ─────────────────────────────────────────────────────────
//  SQL queries for elections and candidates tables.
// ─────────────────────────────────────────────────────────
import { query } from '../config/db.js';

// ── ELECTIONS ─────────────────────────────────────────────

export async function createElection({ title, description, starts_at, ends_at, created_by }) {
  const result = await query(
    `INSERT INTO elections (title, description, starts_at, ends_at, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [title, description || null, starts_at, ends_at, created_by]
  );
  return result.rows[0];
}

export async function findElectionById(id) {
  const result = await query(
    `SELECT e.*, a.full_name AS created_by_name
     FROM elections e
     JOIN admins a ON e.created_by = a.id
     WHERE e.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function listElections() {
  const result = await query(
    `SELECT e.*, a.full_name AS created_by_name,
       (SELECT COUNT(*) FROM votes v WHERE v.election_id = e.id) AS total_votes
     FROM elections e
     JOIN admins a ON e.created_by = a.id
     ORDER BY e.created_at DESC`
  );
  return result.rows;
}

// Get the currently active election (status = 'active' AND within time window)
export async function getActiveElection() {
  const result = await query(
    `SELECT * FROM elections
     WHERE status = 'active'
       AND starts_at <= NOW()
       AND ends_at >= NOW()
     LIMIT 1`
  );
  return result.rows[0] || null;
}

export async function updateElectionStatus(id, status) {
  const result = await query(
    `UPDATE elections SET status = $1 WHERE id = $2
     RETURNING id, title, status`,
    [status, id]
  );
  return result.rows[0] || null;
}

// ── CANDIDATES ────────────────────────────────────────────

export async function addCandidate({ election_id, full_name, party, bio, photo_url, position, ballot_order }) {
  const result = await query(
    `INSERT INTO candidates (election_id, full_name, party, bio, photo_url, position, ballot_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [election_id, full_name, party || null, bio || null,
     photo_url || null, position || null, ballot_order || 1]
  );
  return result.rows[0];
}

// Get all active candidates for an election, ordered for ballot display
export async function getCandidatesByElection(election_id) {
  const result = await query(
    `SELECT id, full_name, party, bio, photo_url, position, ballot_order
     FROM candidates
     WHERE election_id = $1 AND is_active = TRUE
     ORDER BY ballot_order ASC`,
    [election_id]
  );
  return result.rows;
}

export async function findCandidateById(id) {
  const result = await query(
    `SELECT * FROM candidates WHERE id = $1 AND is_active = TRUE`,
    [id]
  );
  return result.rows[0] || null;
}

export async function deactivateCandidate(id) {
  const result = await query(
    `UPDATE candidates SET is_active = FALSE WHERE id = $1
     RETURNING id, full_name`,
    [id]
  );
  return result.rows[0] || null;
}
