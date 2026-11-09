// src/config/db.js
// ─────────────────────────────────────────────────────────
//  PostgreSQL connection pool.
//  We use a "pool" (not a single connection) because:
//  - Multiple requests can be handled simultaneously
//  - Idle connections are reused instead of re-opened
//  - pg manages connection limits automatically
// ─────────────────────────────────────────────────────────
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME     || 'voters_verify',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD,
  // max simultaneous connections in the pool
  max: 10,
  // close idle connections after 30 seconds
  idleTimeoutMillis: 30000,
  // fail fast if connection takes > 2 seconds
  connectionTimeoutMillis: 2000,
});

// Test the connection when the server starts.
// If this fails, you'll see a clear error message
// instead of a cryptic crash later.
pool.on('connect', () => {
  if (process.env.NODE_ENV === 'development') {
    console.log('✅ PostgreSQL connected');
  }
});

pool.on('error', (err) => {
  console.error('❌ PostgreSQL pool error:', err.message);
  process.exit(1); // crash loudly so you know the DB is down
});

// A small helper so we can do:
//   import { query } from '../config/db.js'
//   const result = await query('SELECT * FROM voters WHERE voter_id = $1', [id])
//
// $1, $2, $3 are parameterized placeholders — they prevent SQL injection
export const query = (text, params) => pool.query(text, params);

// Used when you need a transaction (multiple queries that must all succeed or all fail)
export const getClient = () => pool.connect();

export default pool;
