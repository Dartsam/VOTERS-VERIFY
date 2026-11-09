// src/routes/voteRoutes.js
// ─────────────────────────────────────────────────────────
//  Vote casting, ballot, and public results routes.
//
//  Public (no JWT):
//    POST /api/v1/vote/cast            → cast a vote (needs session_token)
//    GET  /api/v1/vote/status          → check if session token is valid
//    GET  /api/v1/vote/ballot/:id      → get candidates for an election
//    GET  /api/v1/vote/results/:id     → public results (closed elections only)
// ─────────────────────────────────────────────────────────
import { Router } from 'express';
import { body } from 'express-validator';
import {
  castVoteHandler,
  checkSessionStatus,
  getResults,
  getBallot,
} from '../controllers/voteController.js';

const router = Router();

// ── POST /api/v1/vote/cast ────────────────────────────────
// Body: { session_token: string, candidate_id: UUID }
// session_token is issued by /voters/verify-fingerprint
router.post(
  '/cast',
  [
    body('session_token')
      .notEmpty().withMessage('session_token is required.'),
    body('candidate_id')
      .notEmpty().withMessage('candidate_id is required.')
      .isUUID().withMessage('candidate_id must be a valid UUID.'),
  ],
  castVoteHandler
);

// ── GET /api/v1/vote/status?session_token=xxx ────────────
router.get('/status', checkSessionStatus);

// ── GET /api/v1/vote/ballot/:election_id ─────────────────
router.get('/ballot/:election_id', getBallot);

// ── GET /api/v1/vote/results/:election_id ────────────────
router.get('/results/:election_id', getResults);

export default router;
