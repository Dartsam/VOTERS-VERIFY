// src/controllers/authController.js
// ─────────────────────────────────────────────────────────
//  Handles admin authentication:
//  - POST /api/v1/auth/login     → admin login, returns JWT
//  - GET  /api/v1/auth/me        → get logged-in admin's profile
//  - POST /api/v1/auth/register  → create new admin (superadmin only)
// ─────────────────────────────────────────────────────────
import bcrypt from 'bcrypt';
import { validationResult } from 'express-validator';
import { findAdminByEmail, findAdminById, createAdmin, listAdmins } from '../models/adminModel.js';
import { generateAdminToken } from '../middleware/auth.js';
import { logAction } from '../models/voteModel.js';
import logger from '../utils/logger.js';

// ── POST /api/v1/auth/login ───────────────────────────────
export async function login(req, res, next) {
  try {
    // Check validation errors (set by express-validator in the route)
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { email, password } = req.body;

    // 1. Find admin by email
    const admin = await findAdminByEmail(email);
    if (!admin) {
      // Don't say "email not found" — that leaks info. Generic message.
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 2. Compare password with bcrypt hash
    const passwordMatch = await bcrypt.compare(password, admin.password_hash);
    if (!passwordMatch) {
      logger.warn(`Failed login attempt for email: ${email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 3. Issue JWT token
    const token = generateAdminToken(admin);

    // 4. Log the login action
    await logAction({
      action: 'admin_login',
      actor_type: 'admin',
      actor_id: admin.id,
      detail: `Admin ${admin.email} logged in`,
      ip_address: req.ip,
    });

    logger.info(`Admin logged in: ${admin.email}`);

    res.json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        admin: {
          id: admin.id,
          full_name: admin.full_name,
          email: admin.email,
          role: admin.role,
        },
        // Tell frontend when token expires
        expires_in: process.env.JWT_EXPIRES_IN || '8h',
      },
    });

  } catch (err) {
    next(err); // passes to errorHandler middleware
  }
}

// ── GET /api/v1/auth/me ───────────────────────────────────
// Returns the currently logged-in admin's profile.
// requireAdmin middleware already verified the token — admin is in req.admin
export async function getMe(req, res, next) {
  try {
    const admin = await findAdminById(req.admin.id);
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin not found.' });
    }
    res.json({ success: true, data: admin });
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/auth/register ────────────────────────────
// Create a new admin. Only superadmin can do this.
export async function registerAdmin(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { full_name, email, password, role } = req.body;

    // Hash the password — NEVER store plain text
    // bcrypt cost factor 12 = ~300ms per hash (slow enough to deter brute-force)
    const password_hash = await bcrypt.hash(password, 12);

    const newAdmin = await createAdmin({ full_name, email, password_hash, role });

    await logAction({
      action: 'admin_created',
      actor_type: 'admin',
      actor_id: req.admin.id,
      detail: `Admin ${newAdmin.email} created by ${req.admin.email}`,
      ip_address: req.ip,
    });

    logger.info(`New admin created: ${newAdmin.email} by ${req.admin.email}`);

    res.status(201).json({
      success: true,
      message: 'Admin account created successfully.',
      data: newAdmin,
    });

  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/auth/admins ───────────────────────────────
// List all admin accounts (superadmin only)
export async function getAdmins(req, res, next) {
  try {
    const admins = await listAdmins();
    res.json({ success: true, data: admins });
  } catch (err) {
    next(err);
  }
}
