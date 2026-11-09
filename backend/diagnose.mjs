// backend/diagnose.mjs — shows what is actually stored for a voter and whether it can be matched.
//
//   node diagnose.mjs MAT/2021/001              inspect one enrolled voter
//   node diagnose.mjs MAT/2021/001 scan.png     also compare their enrolled print to a saved image
//
// Run it from the backend folder (it reads your .env).
import 'dotenv/config';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { matchImages } from './matcher/fingerprintMatcher.js';

const [, , voterId, otherFile] = process.argv;
if (!voterId) {
  console.log('Usage: node diagnose.mjs <VOTER_ID> [saved-scan.png]');
  process.exit(1);
}

const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'voters_verify',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
});

let row;
try {
  const r = await pool.query('SELECT voter_id, full_name, fingerprint_template FROM voters WHERE voter_id = $1', [voterId]);
  row = r.rows[0];
} catch (err) {
  console.log('Could not read the database:', err.message);
  process.exit(1);
} finally {
  await pool.end();
}
if (!row) { console.log(`No voter with ID "${voterId}". Check the spelling (it is case-sensitive).`); process.exit(1); }

const b64 = row.fingerprint_template;
const buf = Buffer.from(b64, 'base64');
const isPng  = buf.length > 33 && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
const colorTypes = { 0: 'grayscale', 2: 'RGB', 3: 'palette', 4: 'grayscale+alpha', 6: 'RGBA' };

console.log(`\nVoter:            ${row.voter_id} (${row.full_name})`);
console.log(`Stored text:      starts with "${b64.slice(0, 14)}"  (a PNG always starts "iVBORw0KGgo")`);
console.log(`Stored size:      ${buf.length} bytes`);
console.log(`Format:           ${isPng ? 'PNG' : isJpeg ? 'JPEG' : 'NOT AN IMAGE  <-- this is the problem'}`);
if (/[-_\s]/.test(b64)) console.log('Warning:          stored text contains - _ or spaces (un-normalised base64url)');
if (isPng) {
  console.log(`Image:            ${buf.readUInt32BE(16)} x ${buf.readUInt32BE(20)} px, ${buf[24]}-bit ${colorTypes[buf[25]] ?? 'type ' + buf[25]}${buf[28] ? ', interlaced' : ''}`);
}
console.log(`Threshold in use: ${parseFloat(process.env.FP_MATCH_THRESHOLD) || 40}   NODE_ENV=${process.env.NODE_ENV || '(not set)'}`);

if (!isPng && !isJpeg) {
  console.log('\nResult: the stored fingerprint is not an image, so real matching cannot work for this voter.');
  console.log('        Delete and re-register the voter after the scanner fix, then run this again.\n');
  process.exit(0);
}

try {
  const self = await matchImages(b64, b64);
  console.log(`\nSelf-match score: ${self.toFixed(1)}   (a clear print scores in the hundreds against itself; the library's sample print scores ~340-560)`);
  if (self < 60) console.log('                  LOW — this image has too little usable ridge detail. Re-register with a firmer, centred press on a clean sensor.');
  else console.log('                  OK — the matcher can read this print.');

  if (otherFile) {
    const other = readFileSync(otherFile).toString('base64');
    const s = await matchImages(other, b64);
    console.log(`\nEnrolled vs ${otherFile}: ${s.toFixed(1)}   ${s >= (parseFloat(process.env.FP_MATCH_THRESHOLD) || 40) ? '(would MATCH)' : '(would NOT match)'}`);
  }
} catch (err) {
  console.log('\nThe matcher could not process this image:', err.message);
}
console.log('');
