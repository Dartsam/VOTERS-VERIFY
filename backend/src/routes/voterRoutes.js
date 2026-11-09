// src/routes/voterRoutes.js
// ─────────────────────────────────────────────────────────
//  Voter registration and fingerprint verification routes.
//
//  Admin-only (requires JWT):
//    POST   /api/v1/voters/register
//    GET    /api/v1/voters
//    DELETE /api/v1/voters/:id
//
//  Public (no JWT — voter uses this at the kiosk):
//    POST   /api/v1/voters/verify-fingerprint
// ─────────────────────────────────────────────────────────
import { Router } from 'express';
import { body } from 'express-validator';
import {
  registerVoter,
  verifyFingerprint,
  getVoters,
  removeVoter,
} from '../controllers/voterController.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

// ── POST /api/v1/voters/register ─────────────────────────
// Admin registers a voter with their fingerprint template.
// fingerprint_template = base64 string from DigitalPersona SDK.
router.post(
  '/register',
  requireAdmin,
  [
    body('voter_id')
      .trim()
      .notEmpty().withMessage('Voter ID is required.')
      .isLength({ max: 50 }).withMessage('Voter ID too long.'),
    body('full_name')
      .trim()
      .notEmpty().withMessage('Full name is required.')
      .isLength({ max: 150 }).withMessage('Name too long.'),
    body('email')
      .optional({ nullable: true })
      .isEmail().withMessage('Must be a valid email.')
      .normalizeEmail(),
    body('phone')
      .optional({ nullable: true })
      .isMobilePhone().withMessage('Must be a valid phone number.'),
    body('fingerprint_template')
      .notEmpty().withMessage('Fingerprint template is required.')
      .isBase64().withMessage('Fingerprint template must be valid base64.'),
  ],
  registerVoter
);

// ── POST /api/v1/voters/verify-fingerprint ────────────────
// Voter enters their voter_id, scanner captures their fingerprint.
// On success: returns a short-lived session_token for voting.
router.post(
  '/verify-fingerprint',
  [
    body('voter_id')
      .trim()
      .notEmpty().withMessage('Voter ID is required.'),
    body('scanned_template')
      .notEmpty().withMessage('Scanned fingerprint template is required.')
      .isBase64().withMessage('Scanned template must be valid base64.'),
    body('election_id')
      .optional()
      .isUUID().withMessage('election_id must be a valid UUID.'),
  ],
  verifyFingerprint
);

// ── GET /api/v1/voters ────────────────────────────────────
router.get('/', requireAdmin, getVoters);

// ── DELETE /api/v1/voters/:id ─────────────────────────────
router.delete('/:id', requireAdmin, removeVoter);

export default router;
