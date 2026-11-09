// modules/voting/voting.model.js
// Module 3: Voting Module — encrypted vote storage
import { query, getClient } from '../../database/db.js';

export async function hasVoterVoted(voter_id, election_id) {
  const r = await query(`SELECT id FROM votes WHERE voter_id=$1 AND election_id=$2`, [voter_id, election_id]);
  return r.rows.length > 0;
}

// Cast vote inside a DB transaction — all or nothing
export async function castVote({ election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip }) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const voteResult = await client.query(
      `INSERT INTO votes (election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, cast_at`,
      [election_id, voter_id, candidate_id, encrypted_vote, encryption_iv, vote_hash, voter_ip||null]
    );
    await client.query(
      `INSERT INTO audit_logs (module, action, actor_type, actor_id, detail, ip_address)
       VALUES ('voting','vote_cast','voter',$1,$2,$3)`,
      [voter_id, `Vote cast in election ${election_id}`, voter_ip||null]
    );
    await client.query('COMMIT');
    return voteResult.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getCandidatesByElection(election_id) {
  const r = await query(
    `SELECT id, full_name, party, position, bio, photo_url, ballot_order
     FROM candidates WHERE election_id=$1 AND is_active=TRUE ORDER BY ballot_order ASC`,
    [election_id]
  );
  return r.rows;
}

export async function findCandidateById(id) {
  const r = await query(`SELECT * FROM candidates WHERE id=$1 AND is_active=TRUE`, [id]);
  return r.rows[0] || null;
}
