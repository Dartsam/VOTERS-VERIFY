// modules/biometric/biometric.routes.js — Module 2
import { Router } from 'express';
import { body } from 'express-validator';
import { verifyFingerprint, checkSessionStatus } from './biometric.controller.js';
import { normalizeBase64 } from '../../utils/fingerprint.js';

const router = Router();

// Public — voter uses these at the kiosk (no admin JWT needed)
router.post('/verify', [
  body('voter_id').trim().notEmpty().withMessage('Voter ID is required.'),
  body('scanned_template')
    .customSanitizer(normalizeBase64)
    .notEmpty().withMessage('Scanned fingerprint template is required.')
    .isBase64(),
  body('election_id').optional().isUUID(),
], verifyFingerprint);

router.get('/session-status', checkSessionStatus);

export default router;