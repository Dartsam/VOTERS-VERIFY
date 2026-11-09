// utils/logger.js
const ts = () => new Date().toISOString();
const logger = {
  info:  (msg, d = '') => console.log( `[${ts()}] ℹ️  ${msg}`, d),
  warn:  (msg, d = '') => console.warn(`[${ts()}] ⚠️  ${msg}`, d),
  error: (msg, d = '') => console.error(`[${ts()}] ❌ ${msg}`, d),
  debug: (msg, d = '') => { if (process.env.NODE_ENV === 'development') console.log(`[${ts()}] 🐛 ${msg}`, d); },
};
export default logger;
