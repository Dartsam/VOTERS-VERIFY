// src/utils/crypto.js
// ─────────────────────────────────────────────────────────
//  Cryptographic utilities for VOTERS VERIFY.
//
//  We use Node's built-in 'crypto' module (no npm install).
//
//  TWO things we encrypt/hash here:
//  1. Votes — AES-256-CBC encryption (reversible, admins
//     can decrypt for audit if needed)
//  2. Fingerprint templates — SHA-256 hash for fast
//     duplicate-enrollment detection (not reversible)
// ─────────────────────────────────────────────────────────
import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
// Key must be exactly 32 bytes for AES-256
const KEY = Buffer.from(
  (process.env.VOTE_ENCRYPTION_KEY || 'defaultkey00000000000000000000000').slice(0, 32)
);

// ── Encrypt a vote (candidate_id string) ──────────────────
// Returns: { encrypted: string, iv: string }
// iv (Initialization Vector) is random per vote — same input
// encrypts to different output each time, preventing analysis.
export function encryptVote(plaintext) {
  const iv = crypto.randomBytes(16); // 16 bytes = 128 bits
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  return {
    encrypted,
    iv: iv.toString('hex'), // store iv alongside encrypted data
  };
}

// ── Decrypt a vote (admin audit only) ─────────────────────
export function decryptVote(encryptedHex, ivHex) {
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

// ── Hash fingerprint template ─────────────────────────────
// Used to detect duplicate enrollment (same finger registered twice).
// SHA-256 is one-way — even if DB is leaked, raw templates are safe.
export function hashFingerprintTemplate(base64Template) {
  return crypto
    .createHash('sha256')
    .update(base64Template)
    .digest('hex');
}

// ── Generate vote hash ────────────────────────────────────
// Creates a unique fingerprint of (voter + election) combo.
// Used as a UNIQUE constraint in the votes table to
// block double-voting at DB level — belt AND suspenders.
export function generateVoteHash(voterId, electionId) {
  return crypto
    .createHash('sha256')
    .update(`${voterId}:${electionId}`)
    .digest('hex');
}

// ── Generate a secure random session token ───────────────
// Used for voter_sessions table after biometric verification.
export function generateSessionToken() {
  return crypto.randomBytes(48).toString('hex'); // 96 hex chars
}
