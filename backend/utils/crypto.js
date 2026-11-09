// utils/crypto.js
import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const KEY = Buffer.from(
  (process.env.VOTE_ENCRYPTION_KEY || 'defaultkey00000000000000000000000').slice(0, 32)
);

export function encryptVote(plaintext) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return { encrypted, iv: iv.toString('hex') };
}

export function decryptVote(encryptedHex, ivHex) {
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function hashFingerprintTemplate(base64Template) {
  return crypto.createHash('sha256').update(base64Template).digest('hex');
}

export function generateVoteHash(voterId, electionId) {
  return crypto.createHash('sha256').update(`${voterId}:${electionId}`).digest('hex');
}

export function generateSessionToken() {
  return crypto.randomBytes(48).toString('hex');
}
