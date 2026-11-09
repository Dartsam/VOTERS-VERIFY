// modules/voting/voting.routes.js — Module 3
import { Router } from 'express';
import { body } from 'express-validator';
import { getBallot, castVoteHandler } from './voting.controller.js';

const router = Router();

// Public — voter uses these at the kiosk
router.get('/ballot/:election_id', getBallot);
router.post('/cast', [
  body('session_token').notEmpty().withMessage('session_token is required.'),
  body('candidate_id').notEmpty().isUUID().withMessage('Valid candidate_id is required.'),
], castVoteHandler);

export default router;
