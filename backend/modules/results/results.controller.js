// modules/results/results.controller.js
// Module 6: Automatically collates votes and generates results
import { tallyVotes, saveResultSnapshot, getResultSnapshot } from './results.model.js';
import { findElectionById, logAudit } from '../admin/admin.model.js';
import logger from '../../utils/logger.js';

// Shared result builder — adds percentages and determines winner
async function buildResults(election_id, election) {
  const { candidates, total_votes } = await tallyVotes(election_id);
  const withPercentages = candidates.map(c => ({
    ...c,
    vote_count: parseInt(c.vote_count),
    percentage: total_votes > 0
      ? ((parseInt(c.vote_count) / total_votes) * 100).toFixed(2)
      : '0.00',
  }));
  return { election, candidates: withPercentages, total_votes, winner: withPercentages[0] || null };
}

// GET /api/v1/results/live/:election_id
// Admin-only: live results during or after an election
export async function getLiveResults(req, res, next) {
  try {
    const election = await findElectionById(req.params.election_id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    const results = await buildResults(req.params.election_id, election);
    res.json({ success: true, data: { ...results, is_live: election.status === 'active' } });
  } catch (err) { next(err); }
}

// GET /api/v1/results/public/:election_id
// Public: results are only visible once election is closed
export async function getPublicResults(req, res, next) {
  try {
    const election = await findElectionById(req.params.election_id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    if (election.status !== 'closed')
      return res.status(403).json({ success: false, message: 'Results are not yet available. The election is still in progress.' });

    // Try to serve cached snapshot first (fast)
    let snapshot = await getResultSnapshot(req.params.election_id);
    if (!snapshot) {
      // Auto-generate and cache on first public request
      const results = await buildResults(req.params.election_id, election);
      snapshot = await saveResultSnapshot({
        election_id:   req.params.election_id,
        snapshot_data: results,
        total_votes:   results.total_votes,
        winner_id:     results.winner?.candidate_id || null,
        is_final:      true,
      });
    }

    const data = typeof snapshot.snapshot_data === 'string'
      ? JSON.parse(snapshot.snapshot_data)
      : snapshot.snapshot_data;

    res.json({ success: true, data: { ...data, is_final: snapshot.is_final, generated_at: snapshot.generated_at } });
  } catch (err) { next(err); }
}

// POST /api/v1/results/generate/:election_id
// Admin manually triggers final result generation and caching when closing election
export async function generateFinalResults(req, res, next) {
  try {
    const election = await findElectionById(req.params.election_id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });

    const results = await buildResults(req.params.election_id, election);
    const snapshot = await saveResultSnapshot({
      election_id:   req.params.election_id,
      snapshot_data: results,
      total_votes:   results.total_votes,
      winner_id:     results.winner?.candidate_id || null,
      is_final:      election.status === 'closed',
    });

    await logAudit({
      module: 'results', action: 'results_generated', actor_type: 'admin',
      actor_id: req.admin.id, detail: `Results generated for election "${election.title}"`, ip_address: req.ip,
    });

    logger.info(`Results generated for election: ${election.title}`);
    res.json({ success: true, message: 'Results generated successfully.', data: results });
  } catch (err) { next(err); }
}
