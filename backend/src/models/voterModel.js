// src/models/voterModel.js
// ─────────────────────────────────────────────────────────
//  Raw SQL queries for the voters table.
// ─────────────────────────────────────────────────────────
import { query } from '../config/db.js';

// Register a new voter with fingerprint template
export async function createVoter({
  voter_id,
  full_name,
  email,
  phone,
  fingerprint_template, // base64 string from DigitalPersona SDK
  fingerprint_hash,     // sha256 of the template (for duplicate check)
  registered_by,        // admin UUID
}) {
  const result = await query(
    `INSERT INTO voters
       (voter_id, full_name, email, phone, fingerprint_template, fingerprint_hash, registered_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, voter_id, full_name, email, phone, is_active, created_at`,
    [voter_id, full_name, email || null, phone || null,
     fingerprint_template, fingerprint_hash, registered_by]
  );
  return result.rows[0];
}

// Find voter by their institution voter_id (e.g. matric number)
// Used at the start of fingerprint verification flow
export async function findVoterByVoterId(voter_id) {
  const result = await query(
    `SELECT * FROM voters WHERE voter_id = $1 AND is_active = TRUE`,
    [voter_id]
  );
  return result.rows[0] || null;
}

// Find voter by UUID (internal use)
export async function findVoterById(id) {
  const result = await query(
    `SELECT id, voter_id, full_name, email, phone, is_active, created_at
     FROM voters WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

// Check if fingerprint hash already exists (prevent duplicate enrollment)
export async function findVoterByFingerprintHash(hash) {
  const result = await query(
    `SELECT id, voter_id, full_name FROM voters WHERE fingerprint_hash = $1`,
    [hash]
  );
  return result.rows[0] || null;
}

// Get ALL voters with their stored fingerprint templates.
// Used during verification — we compare the scan against all enrolled templates.
// For large deployments (1000+ voters) you'd want to pre-filter by voter_id first.
// For now, voter must enter their voter_id before scanning, so we only
// fetch ONE voter's template (much faster and more secure).
export async function getVoterFingerprintTemplate(voter_id) {
  const result = await query(
    `SELECT id, voter_id, full_name, fingerprint_template
     FROM voters WHERE voter_id = $1 AND is_active = TRUE`,
    [voter_id]
  );
  return result.rows[0] || null;
}

// List all voters (admin use, no fingerprint template returned)
export async function listVoters({ limit = 50, offset = 0 } = {}) {
  const result = await query(
    `SELECT id, voter_id, full_name, email, phone, is_active, created_at, registered_by
     FROM voters
     ORDER BY created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows;
}

// Count total voters
export async function countVoters() {
  const result = await query(`SELECT COUNT(*) FROM voters WHERE is_active = TRUE`);
  return parseInt(result.rows[0].count);
}

// Deactivate voter (soft delete — keeps data for audit)
export async function deactivateVoter(id) {
  const result = await query(
    `UPDATE voters SET is_active = FALSE WHERE id = $1
     RETURNING id, voter_id, is_active`,
    [id]
  );
  return result.rows[0] || null;
}
