// database/db.js — Module 4: Database Module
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
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => {
  console.error('❌ PostgreSQL pool error:', err.message);
  process.exit(1);
});

// Parameterised query helper — prevents SQL injection
// Usage: await query('SELECT * FROM voters WHERE voter_id = $1', [id])
export const query = (text, params) => pool.query(text, params);

// Transaction helper — used when multiple queries must all succeed or fail together
export const getClient = () => pool.connect();

export default pool;
