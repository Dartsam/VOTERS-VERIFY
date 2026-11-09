// modules/registration/registration.model.js
// Module 1: Registration Module — personal details + biometric enrolment
import { query } from '../../database/db.js';

export async function createVoter({ voter_id, full_name, email, phone, date_of_birth, gender, address, fingerprint_template, fingerprint_hash, registered_by }) {
  const result = await query(
    `INSERT INTO voters (voter_id, full_name, email, phone, date_of_birth, gender, address, fingerprint_template, fingerprint_hash, registered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, voter_id, full_name, email, phone, is_active, created_at`,
    [voter_id, full_name, email||null, phone||null, date_of_birth||null, gender||null, address||null, fingerprint_template, fingerprint_hash, registered_by]
  );
  return result.rows[0];
}

export async function findVoterByVoterId(voter_id) {
  const r = await query(`SELECT * FROM voters WHERE voter_id=$1 AND is_active=TRUE`, [voter_id]);
  return r.rows[0] || null;
}

export async function findVoterById(id) {
  const r = await query(
    `SELECT id,voter_id,full_name,email,phone,date_of_birth,gender,address,is_active,created_at FROM voters WHERE id=$1`, [id]
  );
  return r.rows[0] || null;
}

export async function findVoterByFingerprintHash(hash) {
  const r = await query(`SELECT id,voter_id,full_name FROM voters WHERE fingerprint_hash=$1`, [hash]);
  return r.rows[0] || null;
}

export async function getVoterWithTemplate(voter_id) {
  const r = await query(
    `SELECT id,voter_id,full_name,fingerprint_template FROM voters WHERE voter_id=$1 AND is_active=TRUE`, [voter_id]
  );
  return r.rows[0] || null;
}

export async function listVoters({ limit=50, offset=0 }={}) {
  const r = await query(
    `SELECT id,voter_id,full_name,email,phone,gender,is_active,created_at,registered_by
     FROM voters ORDER BY created_at DESC LIMIT $1 OFFSET $2`, [limit, offset]
  );
  return r.rows;
}

export async function countVoters() {
  const r = await query(`SELECT COUNT(*) FROM voters WHERE is_active=TRUE`);
  return parseInt(r.rows[0].count);
}

export async function deactivateVoter(id) {
  const r = await query(`UPDATE voters SET is_active=FALSE WHERE id=$1 RETURNING id,voter_id,is_active`, [id]);
  return r.rows[0] || null;
}
