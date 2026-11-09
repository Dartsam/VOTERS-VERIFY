// src/controllers/adminController.js
// ─────────────────────────────────────────────────────────
//  Admin-only operations:
//  - Manage elections (create, open, close)
//  - Manage candidates
//  - View live results (before public release)
//  - View audit logs
// ─────────────────────────────────────────────────────────
import { validationResult } from 'express-validator';
import {
  createElection,
  findElectionById,
  listElections,
  updateElectionStatus,
  addCandidate,
  getCandidatesByElection,
  deactivateCandidate,
} from '../models/electionModel.js';
import { getElectionResults, getElectionLogs, getFingerprintLogs, logAction } from '../models/voteModel.js';
import { countVoters } from '../models/voterModel.js';
import logger from '../utils/logger.js';

// ── POST /api/v1/admin/elections ──────────────────────────
export async function createElectionHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { title, description, starts_at, ends_at } = req.body;

    const election = await createElection({
      title,
      description,
      starts_at,
      ends_at,
      created_by: req.admin.id,
    });

    await logAction({
      action: 'election_created',
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Election "${title}" created`,
      ip_address: req.ip,
    });

    logger.info(`Election created: "${title}" by ${req.admin.email}`);

    res.status(201).json({
      success: true,
      message: 'Election created successfully.',
      data: election,
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/admin/elections ───────────────────────────
export async function getElections(req, res, next) {
  try {
    const elections = await listElections();
    res.json({ success: true, data: elections });
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/admin/elections/:id ──────────────────────
export async function getElection(req, res, next) {
  try {
    const election = await findElectionById(req.params.id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }
    const candidates = await getCandidatesByElection(req.params.id);
    res.json({ success: true, data: { ...election, candidates } });
  } catch (err) {
    next(err);
  }
}

// ── PATCH /api/v1/admin/elections/:id/status ──────────────
// Open or close an election: { status: 'active' | 'closed' | 'pending' }
export async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    const allowed = ['pending', 'active', 'closed'];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${allowed.join(', ')}`,
      });
    }

    const election = await updateElectionStatus(req.params.id, status);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    await logAction({
      action: `election_${status}`,
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Election "${election.title}" status changed to ${status}`,
      ip_address: req.ip,
    });

    res.json({
      success: true,
      message: `Election status updated to "${status}".`,
      data: election,
    });

  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/admin/elections/:id/candidates ───────────
export async function addCandidateHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const election = await findElectionById(req.params.id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }
    if (election.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Cannot add candidates to an election that has already started.',
      });
    }

    const { full_name, party, bio, photo_url, position, ballot_order } = req.body;

    const candidate = await addCandidate({
      election_id: req.params.id,
      full_name, party, bio, photo_url, position, ballot_order,
    });

    await logAction({
      action: 'candidate_added',
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Candidate "${full_name}" added to election ${req.params.id}`,
      ip_address: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Candidate added successfully.',
      data: candidate,
    });

  } catch (err) {
    next(err);
  }
}

// ── DELETE /api/v1/admin/candidates/:id ───────────────────
export async function removeCandidate(req, res, next) {
  try {
    const candidate = await deactivateCandidate(req.params.id);
    if (!candidate) {
      return res.status(404).json({ success: false, message: 'Candidate not found.' });
    }
    res.json({ success: true, message: 'Candidate removed.', data: candidate });
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/admin/elections/:id/results ───────────────
// Live results — available to admins even during active election
export async function getAdminResults(req, res, next) {
  try {
    const election = await findElectionById(req.params.id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    const results = await getElectionResults(req.params.id);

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
        election,
        total_votes:    results.total_votes,
        candidates:     withPercentages,
        winner:         withPercentages[0] || null,
        is_live:        election.status === 'active',
      },
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/admin/dashboard ───────────────────────────
// Summary stats for admin home page
export async function getDashboard(req, res, next) {
  try {
    const [elections, totalVoters] = await Promise.all([
      listElections(),
      countVoters(),
    ]);

    const activeElection   = elections.find(e => e.status === 'active') || null;
    const totalElections   = elections.length;
    const closedElections  = elections.filter(e => e.status === 'closed').length;

    res.json({
      success: true,
      data: {
        total_voters:    totalVoters,
        total_elections: totalElections,
        closed_elections: closedElections,
        active_election: activeElection,
        recent_elections: elections.slice(0, 5),
      },
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/admin/logs ────────────────────────────────
export async function getLogs(req, res, next) {
  try {
    const limit  = Math.min(parseInt(req.query.limit) || 100, 500);
    const offset = parseInt(req.query.offset) || 0;
    const [electionLogs, fpLogs] = await Promise.all([
      getElectionLogs({ limit, offset }),
      getFingerprintLogs({ limit: 50, offset: 0 }),
    ]);
    res.json({
      success: true,
      data: {
        election_logs:      electionLogs,
        fingerprint_logs:   fpLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}
