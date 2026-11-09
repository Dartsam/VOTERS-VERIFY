// src/app.js
// ─────────────────────────────────────────────────────────
//  Express application setup.
//  This file creates and configures the app.
//  server.js (root) is what actually starts it listening.
//  Keeping them separate makes testing easier.
// ─────────────────────────────────────────────────────────
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { notFound, errorHandler } from './middleware/errorHandler.js';

// Routes (we'll create these files next)
import authRoutes   from './routes/authRoutes.js';
import voterRoutes  from './routes/voterRoutes.js';
import voteRoutes   from './routes/voteRoutes.js';
import adminRoutes  from './routes/adminRoutes.js';

dotenv.config();

const app = express();

// ── CORS ──────────────────────────────────────────────────
// Allows our React frontend (port 5173) to call this backend.
// In production, replace with your actual deployed frontend URL.
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.FRONTEND_URL
    : ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true, // allow cookies/auth headers
}));

// ── Body parsers ──────────────────────────────────────────
// Parse incoming JSON request bodies (req.body)
app.use(express.json({ limit: '2mb' }));
// 2mb limit accommodates base64 fingerprint templates
// (DigitalPersona templates are ~500 bytes but base64 inflates ~33%)

// Parse URL-encoded form data (optional, rarely needed in API-only backends)
app.use(express.urlencoded({ extended: true }));

// ── Health check ──────────────────────────────────────────
// Hit GET /health to confirm the server is running.
// Useful for deployment checks and debugging.
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'VOTERS VERIFY API is running',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV,
  });
});

// ── API Routes ────────────────────────────────────────────
// All routes are prefixed with /api/v1
// This versioning lets us release /api/v2 later without breaking clients
app.use('/api/v1/auth',   authRoutes);   // admin login/logout
app.use('/api/v1/voters', voterRoutes);  // voter registration + fingerprint verification
app.use('/api/v1/vote',   voteRoutes);   // cast vote, check status
app.use('/api/v1/admin',  adminRoutes);  // elections, candidates, results, logs

// ── 404 + Error handlers ──────────────────────────────────
// Must come AFTER all routes
app.use(notFound);
app.use(errorHandler);

export default app;
