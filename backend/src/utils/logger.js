// src/utils/logger.js
// ─────────────────────────────────────────────────────────
//  Simple console logger with timestamps and levels.
//  In production you'd swap this for winston/pino,
//  but for a beginner project this is clear and sufficient.
// ─────────────────────────────────────────────────────────

const timestamp = () => new Date().toISOString();

const logger = {
  info:  (msg, data = '') => console.log( `[${timestamp()}] ℹ️  INFO  — ${msg}`, data),
  warn:  (msg, data = '') => console.warn(`[${timestamp()}] ⚠️  WARN  — ${msg}`, data),
  error: (msg, data = '') => console.error(`[${timestamp()}] ❌ ERROR — ${msg}`, data),
  debug: (msg, data = '') => {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[${timestamp()}] 🐛 DEBUG — ${msg}`, data);
    }
  },
};

export default logger;
