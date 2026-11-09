// src/utils/fingerprint.js
// ─────────────────────────────────────────────────────────
//  Fingerprint template comparison for DigitalPersona U.are.U 4500.
//
//  HOW DIGITALPERSONA VERIFICATION ACTUALLY WORKS:
//  ─────────────────────────────────────────────────────────
//  The U.are.U 4500 SDK has TWO verification modes:
//
//  MODE A — SDK-side matching (RECOMMENDED for production):
//    The DigitalPersona Web SDK JavaScript library has a built-in
//    Fingerprint.WebApi.compare() function that does the match
//    entirely in the browser using the enrolled template.
//    Score is returned as 0–100. You send only the score + voter_id
//    to this backend — the raw templates never leave the device.
//    This is what large deployments use.
//
//  MODE B — Server-side matching (what we implement here as fallback):
//    The scanned template (base64) is sent to this backend and
//    compared against the stored enrolled template.
//    We implement a byte-level similarity score since we don't have
//    the native SDK DLL available on the Node.js server.
//    This is sufficient for development and testing.
//
//  TEMPLATE FORMAT (DigitalPersona "Feature Set"):
//    Base64-encoded binary blob. The blob contains:
//    - Header bytes (version, image size, quality)
//    - Minutiae records (ridge endings and bifurcations)
//    - Each minutiae: x, y, angle, quality (6 bytes each)
//    The SDK handles all parsing — we treat it as an opaque blob.
//
//  MATCH SCORE INTERPRETATION:
//    0–29   → No match
//    30–49  → Weak / uncertain
//    50–74  → Good match (default threshold)
//    75–100 → Strong match
// ─────────────────────────────────────────────────────────

const DEFAULT_THRESHOLD = parseInt(process.env.FP_MATCH_THRESHOLD) || 50;

// ── compareTemplates ──────────────────────────────────────
// Compares two base64 DigitalPersona feature-set templates.
// Returns { score: number, matched: boolean }
//
// Implementation: byte-level intersection similarity.
// This approximates minutiae overlap without native SDK bindings.
// In production with SDK-side matching (Mode A), this function
// is bypassed — the score comes directly from the browser SDK.
export function compareTemplates(scannedBase64, enrolledBase64) {
  try {
    // Decode both templates from base64 to byte arrays
    const scanned  = Buffer.from(scannedBase64,  'base64');
    const enrolled = Buffer.from(enrolledBase64, 'base64');

    // Sanity check — DigitalPersona templates are typically 500–1500 bytes
    if (scanned.length < 10 || enrolled.length < 10) {
      return { score: 0, matched: false, reason: 'template_too_short' };
    }

    // ── Header check ──────────────────────────────────────
    // DigitalPersona feature sets start with specific magic bytes.
    // If headers differ drastically, fail fast.
    const headerSimilarity = compareBytes(scanned.slice(0, 8), enrolled.slice(0, 8));
    if (headerSimilarity < 0.5) {
      return { score: 0, matched: false, reason: 'header_mismatch' };
    }

    // ── Body similarity ───────────────────────────────────
    // Compare the minutiae body of both templates.
    // Use the shorter length to avoid out-of-bounds.
    const compareLength = Math.min(scanned.length, enrolled.length);
    const bodySimilarity = compareBytes(
      scanned.slice(8, compareLength),
      enrolled.slice(8, compareLength),
    );

    // ── Length similarity bonus ───────────────────────────
    // Same-finger scans from the same SDK produce similarly-sized templates.
    // Very different lengths = likely different fingers.
    const lenRatio = Math.min(scanned.length, enrolled.length) /
                     Math.max(scanned.length, enrolled.length);

    // ── Weighted final score ──────────────────────────────
    // Body similarity is the main signal; length ratio is a small modifier.
    const rawScore = (bodySimilarity * 0.85) + (lenRatio * 0.15);

    // Scale to 0–100
    const score = Math.round(rawScore * 100);
    const matched = score >= DEFAULT_THRESHOLD;

    return { score, matched };

  } catch (err) {
    // Never crash the server on a bad template — just return no-match
    return { score: 0, matched: false, reason: 'comparison_error' };
  }
}

// ── compareBytes ──────────────────────────────────────────
// Returns similarity ratio (0.0 – 1.0) between two byte buffers.
// Uses XOR: matching bytes → 0x00 (counts as match).
function compareBytes(bufA, bufB) {
  const len = Math.min(bufA.length, bufB.length);
  if (len === 0) return 0;

  let matches = 0;
  for (let i = 0; i < len; i++) {
    // XOR: if bytes are identical, result is 0
    // Count bytes where XOR is 0 (exact match) or very close (differ by ≤4)
    const diff = Math.abs(bufA[i] ^ bufB[i]);
    if (diff === 0)   matches += 1.0;
    else if (diff <= 4)  matches += 0.7;
    else if (diff <= 16) matches += 0.3;
    // diff > 16 = no contribution
  }

  return matches / len;
}

// ── validateTemplateFormat ────────────────────────────────
// Quick check that a received base64 string looks like a
// DigitalPersona template before we bother storing it.
// Call this during voter registration.
export function validateTemplateFormat(base64String) {
  if (!base64String || typeof base64String !== 'string') {
    return { valid: false, reason: 'Template must be a non-empty string.' };
  }

  // Must be valid base64
  const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
  if (!base64Regex.test(base64String)) {
    return { valid: false, reason: 'Template is not valid base64.' };
  }

  // Decode and check minimum size
  const bytes = Buffer.from(base64String, 'base64');
  if (bytes.length < 100) {
    return { valid: false, reason: 'Template too small — likely not a valid fingerprint capture.' };
  }

  if (bytes.length > 10000) {
    return { valid: false, reason: 'Template too large — maximum 10KB.' };
  }

  return { valid: true };
}

// ── NOTE FOR PRODUCTION ───────────────────────────────────
// When using DigitalPersona Web SDK (Mode A / browser-side match):
//
// In your React frontend, after capturing with the SDK:
//   const result = await Fingerprint.WebApi.compare(scannedSample, enrolledTemplate);
//   // result.score is 0-100
//
// Then send to backend:
//   POST /api/v1/voters/verify-fingerprint
//   { voter_id, sdk_score: result.score }   ← score only, no raw template
//
// And in voterController.js verifyFingerprint(), replace compareTemplates()
// with a simple score threshold check:
//   const score = req.body.sdk_score;
//   const matched = score >= threshold;
//
// This is more secure (templates stay on device) and more accurate
// (native SDK matcher vs our byte approximation).
