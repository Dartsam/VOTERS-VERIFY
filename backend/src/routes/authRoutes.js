// src/routes/authRoutes.js
// ─────────────────────────────────────────────────────────
//  Auth routes for admin login and account management.
//
//  Public (no token needed):
//    POST /api/v1/auth/login
//
//  Protected (requires valid admin JWT):
//    GET  /api/v1/auth/me
//    POST /api/v1/auth/register   (superadmin only)
//    GET  /api/v1/auth/admins     (superadmin only)
// ─────────────────────────────────────────────────────────
import { Router } from 'express';
import { body } from 'express-validator';
import { login, getMe, registerAdmin, getAdmins } from '../controllers/authController.js';
import { requireAdmin, requireSuperAdmin } from '../middleware/auth.js';

const router = Router();

// ── POST /api/v1/auth/login ───────────────────────────────
router.post(
  '/login',
  [
    body('email')
      .isEmail().withMessage('A valid email is required.')
      .normalizeEmail(),
    body('password')
      .notEmpty().withMessage('Password is required.')
      .isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
  ],
  login
);

// ── GET /api/v1/auth/me ───────────────────────────────────
router.get('/me', requireAdmin, getMe);

// ── POST /api/v1/auth/register ────────────────────────────
router.post(
  '/register',
  requireSuperAdmin,
  [
    body('full_name')
      .trim()
      .notEmpty().withMessage('Full name is required.')
      .isLength({ max: 150 }).withMessage('Name too long.'),
    body('email')
      .isEmail().withMessage('A valid email is required.')
      .normalizeEmail(),
    body('password')
      .isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
      .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter.')
      .matches(/[0-9]/).withMessage('Password must contain a number.'),
    body('role')
      .optional()
      .isIn(['admin', 'superadmin']).withMessage('Role must be admin or superadmin.'),
  ],
  registerAdmin
);

// ── GET /api/v1/auth/admins ───────────────────────────────
router.get('/admins', requireSuperAdmin, getAdmins);

export default router;
