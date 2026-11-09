// modules/registration/registration.routes.js — Module 1
import { Router } from 'express';
import { body } from 'express-validator';
import { registerVoter, getVoters, removeVoter } from './registration.controller.js';
import { requireAdmin } from '../../middleware/auth.js';
import { normalizeBase64 } from '../../utils/fingerprint.js';

const router = Router();

// All registration routes are admin-only
router.use(requireAdmin);

router.post('/register', [
  body('voter_id').trim().notEmpty().withMessage('Voter ID is required.').isLength({ max: 50 }),
  body('full_name').trim().notEmpty().withMessage('Full name is required.').isLength({ max: 150 }),
  body('email').optional({ nullable: true }).isEmail().normalizeEmail(),
  body('phone').optional({ nullable: true }),
  body('date_of_birth').optional({ nullable: true }).isISO8601().withMessage('Use YYYY-MM-DD format.'),
  body('gender').optional().isIn(['male','female','other']),
  body('fingerprint_template')
    .customSanitizer(normalizeBase64)
    .notEmpty().withMessage('Fingerprint template is required.')
    .isBase64().withMessage('Must be valid base64.'),
], registerVoter);

router.get('/voters',       getVoters);
router.delete('/voters/:id', removeVoter);

export default router;