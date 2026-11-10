// app.js — wires all 6 modules into one Express application
// ─────────────────────────────────────────────────────────
//  Module routing map:
//  /api/v1/registration  → Module 1: Registration Module
//  /api/v1/biometric     → Module 2: Biometric Module
//  /api/v1/voting        → Module 3: Voting Module
//  (database)            → Module 4: Database Module (internal)
//  /api/v1/admin         → Module 5: Admin Module
//  /api/v1/results       → Module 6: Results Module
// ─────────────────────────────────────────────────────────
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
dotenv.config();

import { notFound, errorHandler } from './middleware/errorHandler.js';

// Module routes
import registrationRoutes from './modules/registration/registration.routes.js';
import biometricRoutes    from './modules/biometric/biometric.routes.js';
import votingRoutes       from './modules/voting/voting.routes.js';
import adminRoutes        from './modules/admin/admin.routes.js';
import resultsRoutes      from './modules/results/results.routes.js';

const app = express();

app.set('trust proxy', 1);

// ── CORS ──────────────────────────────────────────────────
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.FRONTEND_URL
    : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000'],
  credentials: true,
}));

// ── Body parsers ──────────────────────────────────────────
app.use(express.json({ limit: '2mb' })); // 2mb covers base64 fingerprint templates
app.use(express.urlencoded({ extended: true }));

// ── Health check ──────────────────────────────────────────
app.get('/health', (req, res) => res.json({
  success: true,
  message: 'VOTERS VERIFY API running',
  timestamp: new Date().toISOString(),
  modules: ['registration','biometric','voting','database','admin','results'],
}));

// ── Module routes ─────────────────────────────────────────
app.use('/api/v1/registration', registrationRoutes); // Module 1
app.use('/api/v1/biometric',    biometricRoutes);    // Module 2
app.use('/api/v1/voting',       votingRoutes);       // Module 3
// Module 4 (database) is internal — no HTTP route
app.use('/api/v1/admin',        adminRoutes);        // Module 5
app.use('/api/v1/results',      resultsRoutes);      // Module 6

// ── 404 + Error handlers ──────────────────────────────────
app.use(notFound);
app.use(errorHandler);

export default app;
