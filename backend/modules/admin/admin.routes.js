// modules/admin/admin.routes.js — Module 5
import { Router } from 'express';
import { body } from 'express-validator';
import { login, getMe, registerAdmin, createElectionHandler, getElections, getElection, updateStatus, addCandidateHandler, removeCandidateHandler, getDashboard, getLogs } from './admin.controller.js';
import { requireAdmin, requireSuperAdmin } from '../../middleware/auth.js';

const router = Router();

// ── Auth (public) ─────────────────────────────────────────
router.post('/auth/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty().isLength({ min: 6 }),
], login);

// ── Auth (protected) ──────────────────────────────────────
router.get('/auth/me', requireAdmin, getMe);
router.post('/auth/register', requireSuperAdmin, [
  body('full_name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/[A-Z]/).matches(/[0-9]/),
  body('role').optional().isIn(['admin','superadmin']),
], registerAdmin);
router.get('/auth/admins', requireSuperAdmin, async (req, res, next) => {
  try {
    const { listAdmins } = await import('./admin.model.js');
    const admins = await listAdmins();
    res.json({ success: true, data: admins });
  } catch (err) { next(err); }
});

// ── All routes below require admin JWT ────────────────────
router.use(requireAdmin);

// Dashboard + logs
router.get('/dashboard', getDashboard);
router.get('/logs',      getLogs);

// Elections
router.post('/elections', [
  body('title').trim().notEmpty(),
  body('starts_at').isISO8601(),
  body('ends_at').isISO8601().custom((v, { req }) => {
    if (new Date(v) <= new Date(req.body.starts_at)) throw new Error('ends_at must be after starts_at.');
    return true;
  }),
], createElectionHandler);
router.get('/elections',                  getElections);
router.get('/elections/:id',              getElection);
router.patch('/elections/:id/status',     updateStatus);

// Candidates
router.post('/elections/:id/candidates', [
  body('full_name').trim().notEmpty(),
  body('ballot_order').optional().isInt({ min: 1 }),
], addCandidateHandler);
router.delete('/candidates/:id', removeCandidateHandler);

export default router;
