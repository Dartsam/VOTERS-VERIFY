// middleware/errorHandler.js
import logger from '../utils/logger.js';

export function errorHandler(err, req, res, next) {
  logger.error(`${req.method} ${req.path} — ${err.message}`);
  if (err.code === '23505') return res.status(409).json({ success: false, message: 'A record with that value already exists.', detail: err.detail });
  if (err.code === '23503') return res.status(400).json({ success: false, message: 'Referenced record does not exist.' });
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Something went wrong.',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found.` });
}
