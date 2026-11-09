// src/middleware/errorHandler.js
// ─────────────────────────────────────────────────────────
//  Global Express error handler.
//  Any route that calls next(err) lands here.
//  This centralizes error responses so every error
//  returns the same JSON shape — easy for frontend to handle.
// ─────────────────────────────────────────────────────────
import logger from '../utils/logger.js';

export function errorHandler(err, req, res, next) {
  // Log the full error server-side (with stack trace in dev)
  logger.error(`${req.method} ${req.path} — ${err.message}`, 
    process.env.NODE_ENV === 'development' ? err.stack : ''
  );

  // Handle specific Postgres errors with friendly messages
  if (err.code === '23505') {
    // unique_violation — e.g. duplicate voter_id or email
    return res.status(409).json({
      success: false,
      message: 'A record with that value already exists.',
      field: err.detail, // e.g. "Key (voter_id)=(V001) already exists."
    });
  }

  if (err.code === '23503') {
    // foreign_key_violation — e.g. election_id doesn't exist
    return res.status(400).json({
      success: false,
      message: 'Referenced record does not exist.',
    });
  }

  // Default: 500 Internal Server Error
  // Never expose err.stack to the client in production
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Something went wrong. Please try again.',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

// ── 404 handler — for unknown routes ─────────────────────
// Register this BEFORE errorHandler in app.js
export function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.path} not found.`,
  });
}
