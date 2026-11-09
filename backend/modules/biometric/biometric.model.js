// modules/biometric/biometric.model.js
// Module 2: Biometric Module — session management + verification logs
import { query } from '../../database/db.js';

// Create a short-lived session token after successful fingerprint scan
export async function createBiometricSession({ voter_id, election_id, session_token }) {
  const r = await query(
    `INSERT INTO biometric_sessions (voter_id, election_id, session_token)
     VALUES ($1,$2,$3) RETURNING id, session_token, expires_at`,
    [voter_id, election_id, session_token]
  );
  return r.rows[0];
}

// Validate token — must exist, unused, and not expired
export async function validateBiometricSession(session_token) {
  const r = await query(
    `SELECT bs.*, v.voter_id AS student_number, v.full_name
     FROM biometric_sessions bs
     JOIN voters v ON bs.voter_id = v.id
     WHERE bs.session_token=$1 AND bs.is_used=FALSE AND bs.expires_at > NOW()`,
    [session_token]
  );
  return r.rows[0] || null;
}

// Mark token used — one-time only, prevents reuse
export async function consumeBiometricSession(session_token) {
  await query(`UPDATE biometric_sessions SET is_used=TRUE WHERE session_token=$1`, [session_token]);
}

// Log every fingerprint attempt — success or failure
export async function logBiometricAttempt({ voter_id, claimed_voter_id, result, match_score, ip_address }) {
  await query(
    `INSERT INTO biometric_logs (voter_id, claimed_voter_id, result, match_score, ip_address)
     VALUES ($1,$2,$3,$4,$5)`,
    [voter_id||null, claimed_voter_id, result, match_score||null, ip_address||null]
  );
}

export async function getBiometricLogs({ limit=100, offset=0 }={}) {
  const r = await query(
    `SELECT bl.*, v.full_name FROM biometric_logs bl
     LEFT JOIN voters v ON bl.voter_id=v.id
     ORDER BY bl.attempted_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return r.rows;
}
