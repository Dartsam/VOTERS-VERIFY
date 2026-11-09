// src/middleware/auth.js
// ─────────────────────────────────────────────────────────
//  JWT middleware — protects routes that need authentication.
//
//  How JWTs work here:
//  1. Admin logs in → server issues a signed JWT token
//  2. Admin sends that token in the Authorization header
//     on every subsequent request: "Bearer <token>"
//  3. This middleware verifies the signature and extracts
//     the payload (admin id, role) before the route runs
//
//  Two middlewares exported:
//  - requireAdmin  → only logged-in admins
//  - requireSuperAdmin → only superadmin role
// ─────────────────────────────────────────────────────────
import jwt from 'jsonwebtoken';
import logger from '../utils/logger.js';

// ── requireAdmin ──────────────────────────────────────────
export function requireAdmin(req, res, next) {
  const authHeader = req.headers['authorization'];

  // Header must be: "Bearer eyJhbGciOiJIUzI1NiIs..."
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No token provided.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Attach admin info to request so controllers can use it
    req.admin = {
      id:   decoded.id,
      role: decoded.role,
      email: decoded.email,
    };

    next(); // token valid, continue to the actual route handler
  } catch (err) {
    logger.warn('Invalid JWT token attempt', err.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token. Please log in again.',
    });
  }
}

// ── requireSuperAdmin ─────────────────────────────────────
// Use AFTER requireAdmin — checks role on top of valid token
export function requireSuperAdmin(req, res, next) {
  requireAdmin(req, res, () => {
    if (req.admin.role !== 'superadmin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Superadmin role required.',
      });
    }
    next();
  });
}

// ── generateAdminToken ────────────────────────────────────
// Called from authController after successful admin login
export function generateAdminToken(admin) {
  return jwt.sign(
    {
      id:    admin.id,
      email: admin.email,
      role:  admin.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}
