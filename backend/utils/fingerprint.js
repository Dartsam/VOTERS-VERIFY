// utils/fingerprint.js — Module 2: fingerprint matching (DigitalPersona U.are.U 4500)
// ─────────────────────────────────────────────────────────
//  Real matching is done by SourceAFIS, compiled to WebAssembly and loaded
//  from backend/matcher/. It runs inside this Node process — nothing extra
//  to install or deploy.
//
//  SourceAFIS scores are NOT 0-100. In the library's own sample, the same
//  finger scored ~232 and a different finger ~2. We start at a threshold of
//  40 and you should tune FP_MATCH_THRESHOLD with your own scans.
// ─────────────────────────────────────────────────────────
import { matchImages } from '../matcher/fingerprintMatcher.js';
import logger from './logger.js';

// Read lazily so it does not matter when dotenv loads the .env file.
const threshold = () => parseFloat(process.env.FP_MATCH_THRESHOLD) || 40;

// PNG starts with 89 50 4E 47, JPEG with FF D8.
function looksLikeImage(base64) {
  if (typeof base64 !== 'string') return false;
  const head = Buffer.from(base64.slice(0, 24), 'base64');
  const png  = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const jpeg = head[0] === 0xff && head[1] === 0xd8;
  return png || jpeg;
}

// ── compareTemplates ──────────────────────────────────────
// scanned = fingerprint just captured at the kiosk
// enrolled = fingerprint stored at registration
// Returns { score, matched, reason? }   (score is a whole number)
export async function compareTemplates(scannedBase64, enrolledBase64) {
  try {
    if (looksLikeImage(scannedBase64) && looksLikeImage(enrolledBase64)) {
      const score = Math.round(await matchImages(scannedBase64, enrolledBase64));
      return { score, matched: score >= threshold() };
    }

    // Not real scanner images (e.g. the fake templates from "Dev mode").
    // Allowed outside production so you can test the flow without a scanner.
    if (process.env.NODE_ENV !== 'production') return legacyByteCompare(scannedBase64, enrolledBase64);

    return { score: 0, matched: false, reason: 'not_a_fingerprint_image' };
  } catch (err) {
    logger.warn(`Fingerprint comparison failed: ${err.message}`);
    return { score: 0, matched: false, reason: 'unreadable_image' };
  }
}

// ── Dev-mode only: byte similarity for fake templates ─────
// This is NOT fingerprint matching. It only lets identical fake templates
// match, so you can test the ballot/voting flow without a scanner.
function legacyByteCompare(aBase64, bBase64) {
  const a = Buffer.from(aBase64, 'base64');
  const b = Buffer.from(bBase64, 'base64');
  if (a.length < 10 || b.length < 10) return { score: 0, matched: false, reason: 'template_too_short' };
  if (compareBytes(a.subarray(0, 8), b.subarray(0, 8)) < 0.5) return { score: 0, matched: false, reason: 'header_mismatch' };
  const len = Math.min(a.length, b.length);
  const body = compareBytes(a.subarray(8, len), b.subarray(8, len));
  const lenRatio = len / Math.max(a.length, b.length);
  const score = Math.round(((body * 0.85) + (lenRatio * 0.15)) * 100);
  return { score, matched: score >= 50 };
}

function compareBytes(x, y) {
  const len = Math.min(x.length, y.length);
  if (len === 0) return 0;
  let matches = 0;
  for (let i = 0; i < len; i++) {
    const diff = Math.abs(x[i] ^ y[i]);
    if (diff === 0) matches += 1.0;
    else if (diff <= 4) matches += 0.7;
    else if (diff <= 16) matches += 0.3;
  }
  return matches / len;
}

// ── validateTemplateFormat (used at registration) ─────────
export function validateTemplateFormat(base64String) {
  if (!base64String || typeof base64String !== 'string')
    return { valid: false, reason: 'Template must be a non-empty string.' };
  if (!/^[A-Za-z0-9+/]+=*$/.test(base64String))
    return { valid: false, reason: 'Template is not valid base64.' };
  const bytes = Buffer.from(base64String, 'base64');
  if (bytes.length < 100) return { valid: false, reason: 'Template too small.' };
  if (bytes.length > 1_000_000) return { valid: false, reason: 'Template too large (max 1MB).' };
  if (process.env.NODE_ENV === 'production' && !looksLikeImage(base64String))
    return { valid: false, reason: 'Fingerprint must be a PNG or JPEG image from the scanner.' };
  return { valid: true };
}

// ── normalizeBase64 ───────────────────────────────────────
// DigitalPersona's Web SDK returns base64url (uses - and _, no padding).
// Convert to standard base64 so validation and Buffer decoding work.
export function normalizeBase64(input) {
  if (typeof input !== 'string') return input;
  let s = input.trim()
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return s;
}
