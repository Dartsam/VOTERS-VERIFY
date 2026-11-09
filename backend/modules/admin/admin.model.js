// modules/admin/admin.model.js
// Module 5: Admin Module — elections, candidates, system management
import { query } from '../../database/db.js';

// ── Admin accounts ────────────────────────────────────────
export async function findAdminByEmail(email) {
  const r = await query(`SELECT * FROM admins WHERE email=$1 AND is_active=TRUE`, [email.toLowerCase()]);
  return r.rows[0] || null;
}
export async function findAdminById(id) {
  const r = await query(`SELECT id,full_name,email,role,is_active,created_at FROM admins WHERE id=$1`, [id]);
  return r.rows[0] || null;
}
export async function createAdmin({ full_name, email, password_hash, role='admin' }) {
  const r = await query(
    `INSERT INTO admins (full_name, email, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id,full_name,email,role,created_at`,
    [full_name, email.toLowerCase(), password_hash, role]
  );
  return r.rows[0];
}
export async function listAdmins() {
  const r = await query(`SELECT id,full_name,email,role,is_active,created_at FROM admins ORDER BY created_at DESC`);
  return r.rows;
}

// ── Elections ─────────────────────────────────────────────
export async function createElection({ title, description, starts_at, ends_at, created_by }) {
  const r = await query(
    `INSERT INTO elections (title,description,starts_at,ends_at,created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [title, description||null, starts_at, ends_at, created_by]
  );
  return r.rows[0];
}
export async function findElectionById(id) {
  const r = await query(
    `SELECT e.*, a.full_name AS created_by_name FROM elections e JOIN admins a ON e.created_by=a.id WHERE e.id=$1`, [id]
  );
  return r.rows[0] || null;
}
export async function listElections() {
  const r = await query(
    `SELECT e.*, a.full_name AS created_by_name,
       (SELECT COUNT(*) FROM votes v WHERE v.election_id=e.id) AS total_votes
     FROM elections e JOIN admins a ON e.created_by=a.id ORDER BY e.created_at DESC`
  );
  return r.rows;
}
export async function getActiveElection() {
  const r = await query(
    `SELECT * FROM elections WHERE status='active' AND starts_at<=NOW() AND ends_at>=NOW() LIMIT 1`
  );
  return r.rows[0] || null;
}
export async function updateElectionStatus(id, status) {
  const r = await query(`UPDATE elections SET status=$1 WHERE id=$2 RETURNING id,title,status`, [status, id]);
  return r.rows[0] || null;
}

// ── Candidates ────────────────────────────────────────────
export async function addCandidate({ election_id, full_name, party, bio, photo_url, position, ballot_order }) {
  const r = await query(
    `INSERT INTO candidates (election_id,full_name,party,bio,photo_url,position,ballot_order) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [election_id, full_name, party||null, bio||null, photo_url||null, position||null, ballot_order||1]
  );
  return r.rows[0];
}
export async function getCandidatesByElection(election_id) {
  const r = await query(`SELECT * FROM candidates WHERE election_id=$1 AND is_active=TRUE ORDER BY ballot_order`, [election_id]);
  return r.rows;
}
export async function deactivateCandidate(id) {
  const r = await query(`UPDATE candidates SET is_active=FALSE WHERE id=$1 RETURNING id,full_name`, [id]);
  return r.rows[0] || null;
}

// ── Audit logs ────────────────────────────────────────────
export async function logAudit({ module, action, actor_type, actor_id, detail, ip_address }) {
  await query(
    `INSERT INTO audit_logs (module,action,actor_type,actor_id,detail,ip_address) VALUES ($1,$2,$3,$4,$5,$6)`,
    [module, action, actor_type, actor_id||null, detail||null, ip_address||null]
  );
}
export async function getAuditLogs({ module: mod, limit=100, offset=0 }={}) {
  const r = mod
    ? await query(`SELECT * FROM audit_logs WHERE module=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [mod, limit, offset])
    : await query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2`, [limit, offset]);
  return r.rows;
}

// ── Dashboard stats ───────────────────────────────────────
export async function getDashboardStats() {
  const [voters, elections, votes] = await Promise.all([
    query(`SELECT COUNT(*) FROM voters WHERE is_active=TRUE`),
    query(`SELECT COUNT(*) FROM elections`),
    query(`SELECT COUNT(*) FROM votes`),
  ]);
  return {
    total_voters:    parseInt(voters.rows[0].count),
    total_elections: parseInt(elections.rows[0].count),
    total_votes:     parseInt(votes.rows[0].count),
  };
}
