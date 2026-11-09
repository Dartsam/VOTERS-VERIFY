// src/routes/adminRoutes.js
// ─────────────────────────────────────────────────────────
//  Admin-only routes — all require valid JWT (requireAdmin).
//
//  GET  /api/v1/admin/dashboard
//  GET  /api/v1/admin/logs
//
//  Elections:
//  POST   /api/v1/admin/elections
//  GET    /api/v1/admin/elections
//  GET    /api/v1/admin/elections/:id
//  PATCH  /api/v1/admin/elections/:id/status
//  GET    /api/v1/admin/elections/:id/results  (live, admin-only)
//
//  Candidates:
//  POST   /api/v1/admin/elections/:id/candidates
//  DELETE /api/v1/admin/candidates/:id
// ─────────────────────────────────────────────────────────
import { Router } from 'express';
import { body } from 'express-validator';
import {
  createElectionHandler,
  getElections,
  getElection,
  updateStatus,
  addCandidateHandler,
  removeCandidate,
  getAdminResults,
  getDashboard,
  getLogs,
} from '../controllers/adminController.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

// All admin routes require a valid JWT
router.use(requireAdmin);

// ── Dashboard & Logs ──────────────────────────────────────
router.get('/dashboard', getDashboard);
router.get('/logs',      getLogs);

// ── Elections ─────────────────────────────────────────────
router.post(
  '/elections',
  [
    body('title')
      .trim()
      .notEmpty().withMessage('Election title is required.')
      .isLength({ max: 255 }).withMessage('Title too long.'),
    body('description')
      .optional().isLength({ max: 2000 }),
    body('starts_at')
      .notEmpty().withMessage('Start date/time is required.')
      .isISO8601().withMessage('starts_at must be a valid ISO 8601 date (e.g. 2025-01-15T09:00:00Z).'),
    body('ends_at')
      .notEmpty().withMessage('End date/time is required.')
      .isISO8601().withMessage('ends_at must be a valid ISO 8601 date.')
      .custom((ends_at, { req }) => {
        if (new Date(ends_at) <= new Date(req.body.starts_at)) {
          throw new Error('ends_at must be after starts_at.');
        }
        return true;
      }),
  ],
  createElectionHandler
);

router.get('/elections',                    getElections);
router.get('/elections/:id',                getElection);
router.patch('/elections/:id/status',       updateStatus);
router.get('/elections/:id/results',        getAdminResults);

// ── Candidates ────────────────────────────────────────────
router.post(
  '/elections/:id/candidates',
  [
    body('full_name')
      .trim()
      .notEmpty().withMessage('Candidate full name is required.')
      .isLength({ max: 150 }),
    body('party')
      .optional().trim().isLength({ max: 100 }),
    body('position')
      .optional().trim().isLength({ max: 100 }),
    body('bio')
      .optional().trim().isLength({ max: 1000 }),
    body('ballot_order')
      .optional()
      .isInt({ min: 1 }).withMessage('ballot_order must be a positive integer.'),
  ],
  addCandidateHandler
);

router.delete('/candidates/:id', removeCandidate);

export default router;
