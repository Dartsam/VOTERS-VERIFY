// backend/matcher/fingerprintMatcher.js
// ─────────────────────────────────────────────────────────
//  Loads matcher.wasm (SourceAFIS compiled to WebAssembly) and
//  exposes one async function: matchImages(probeB64, candidateB64).
//  No extra npm packages, no extra runtime, no second server.
// ─────────────────────────────────────────────────────────
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
let loading = null;

async function init() {
  // wasm_exec.cjs is Go's official Node bridge — it defines globalThis.Go
  createRequire(import.meta.url)('./wasm_exec.cjs');
  const go = new globalThis.Go();
  const bytes = await readFile(path.join(dir, 'matcher.wasm'));
  const { instance } = await WebAssembly.instantiate(bytes, go.importObject);

  // go.run() keeps the module alive in the background; do not await it.
  go.run(instance).catch((err) => console.error('fingerprint matcher stopped:', err));

  // Wait (max ~2s) for the Go side to register fpMatch.
  for (let i = 0; i < 100 && typeof globalThis.fpMatch !== 'function'; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  if (typeof globalThis.fpMatch !== 'function') {
    throw new Error('Fingerprint matcher failed to start.');
  }
}

export function loadMatcher() {
  loading ??= init();
  return loading;
}

// Compares two base64-encoded PNG/JPEG fingerprint images.
// Returns the SourceAFIS similarity score (higher = more similar).
export async function matchImages(probeBase64, candidateBase64) {
  await loadMatcher();
  const res = globalThis.fpMatch(
    Buffer.from(probeBase64, 'base64'),
    Buffer.from(candidateBase64, 'base64'),
  );
  if (res.error) throw new Error(res.error);
  return res.score;
}
