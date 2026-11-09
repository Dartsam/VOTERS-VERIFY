// server.js — entry point
import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import pool from './database/db.js';
import logger from './utils/logger.js';

const PORT = process.env.PORT || 5000;

// Verify DB connection before accepting any requests
try {
  await pool.query('SELECT 1');
  logger.info('Database connection verified ✅');
} catch (err) {
  logger.error('Cannot connect to database. Check your .env file.', err.message);
  process.exit(1);
}

const server = app.listen(PORT, () => {
  logger.info(`VOTERS VERIFY API started → http://localhost:${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`Modules: Registration | Biometric | Voting | Database | Admin | Results`);
});

// Graceful shutdown
process.on('SIGTERM', () => server.close(async () => { await pool.end(); process.exit(0); }));
process.on('SIGINT',  () => server.close(async () => { await pool.end(); process.exit(0); }));
