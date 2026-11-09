// modules/results/results.routes.js — Module 6
import { Router } from 'express';
import { getLiveResults, getPublicResults, generateFinalResults } from './results.controller.js';
import { requireAdmin } from '../../middleware/auth.js';

const router = Router();

// Public — closed elections only
router.get('/public/:election_id', getPublicResults);

// Admin — live results any time
router.get('/live/:election_id',      requireAdmin, getLiveResults);
router.post('/generate/:election_id', requireAdmin, generateFinalResults);

export default router;
