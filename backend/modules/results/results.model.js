// modules/results/results.model.js
// Module 6: Results Module — automatic vote collation and result generation
import { query } from '../../database/db.js';

// Tally votes per candidate — the core collation query
export async function tallyVotes(election_id) {
  const r = await query(
    `SELECT
       c.id           AS candidate_id,
       c.full_name,
       c.party,
       c.position,
       c.photo_url,
       c.ballot_order,
       COUNT(v.id)    AS vote_count
     FROM candidates c
     LEFT JOIN votes v ON v.candidate_id=c.id AND v.election_id=$1
     WHERE c.election_id=$1 AND c.is_active=TRUE
     GROUP BY c.id, c.full_name, c.party, c.position, c.photo_url, c.ballot_order
     ORDER BY vote_count DESC, c.ballot_order ASC`,
    [election_id]
  );
  const totalResult = await query(`SELECT COUNT(*) FROM votes WHERE election_id=$1`, [election_id]);
  return { candidates: r.rows, total_votes: parseInt(totalResult.rows[0].count) };
}

// Save or update a result snapshot (cached for performance)
export async function saveResultSnapshot({ election_id, snapshot_data, total_votes, winner_id, is_final }) {
  const r = await query(
    `INSERT INTO result_snapshots (election_id, snapshot_data, total_votes, winner_id, is_final)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (election_id) DO UPDATE SET
       snapshot_data=$2, total_votes=$3, winner_id=$4, is_final=$5, generated_at=NOW()
     RETURNING *`,
    [election_id, JSON.stringify(snapshot_data), total_votes, winner_id||null, is_final||false]
  );
  return r.rows[0];
}

export async function getResultSnapshot(election_id) {
  const r = await query(`SELECT * FROM result_snapshots WHERE election_id=$1`, [election_id]);
  return r.rows[0] || null;
}
