// tests/api.test.js
// ─────────────────────────────────────────────────────────
//  Full end-to-end API test — runs every endpoint in order.
//
//  Run with:  node tests/api.test.js
//  (server must be running: npm run dev in another terminal)
//
//  What this tests, in order:
//  1.  Health check
//  2.  Admin login (seed account)
//  3.  Get current admin profile (/me)
//  4.  Register a second admin
//  5.  Create an election
//  6.  Add candidates to the election
//  7.  Register a voter with a fake fingerprint template
//  8.  Try to register same voter again (expect 409)
//  9.  Duplicate fingerprint check (expect 409)
//  10. Open the election (status → active)
//  11. Verify voter fingerprint → get session token
//  12. Check session token is valid
//  13. Get ballot (candidates list)
//  14. Cast a vote
//  15. Try to vote again (expect 409 double-vote)
//  16. Admin dashboard stats
//  17. Admin live results
//  18. Close the election
//  19. Public results (now available)
//  20. Audit logs
// ─────────────────────────────────────────────────────────

const BASE = 'http://localhost:5000/api/v1';

// ── Colour helpers for terminal output ───────────────────
const green  = s => `\x1b[32m${s}\x1b[0m`;
const red    = s => `\x1b[31m${s}\x1b[0m`;
const yellow = s => `\x1b[33m${s}\x1b[0m`;
const cyan   = s => `\x1b[36m${s}\x1b[0m`;
const bold   = s => `\x1b[1m${s}\x1b[0m`;

let passed = 0;
let failed = 0;

// ── Test runner helper ────────────────────────────────────
async function test(name, fn) {
  try {
    const result = await fn();
    console.log(green('  ✓') + `  ${name}`);
    if (result?.note) console.log(yellow(`     → ${result.note}`));
    passed++;
    return result;
  } catch (err) {
    console.log(red('  ✗') + `  ${name}`);
    console.log(red(`     Error: ${err.message}`));
    failed++;
    return null;
  }
}

// ── HTTP helpers ──────────────────────────────────────────
async function get(path, token) {
  const res = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, body: await res.json() };
}

async function post(path, data, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json() };
}

async function patch(path, data, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json() };
}

async function del(path, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, body: await res.json() };
}

// ── Fake fingerprint template generator ──────────────────
// Generates a realistic-looking base64 template for testing.
// In real use, this comes from the DigitalPersona Web Agent.
function fakeFingerprintTemplate(seed = 'voter1') {
  // Build a fake 512-byte blob that looks like a DP feature set
  const buf = Buffer.alloc(512);

  // Fake header bytes (DigitalPersona-ish)
  buf[0] = 0x46; // 'F'
  buf[1] = 0x4D; // 'M'
  buf[2] = 0x52; // 'R'
  buf[3] = 0x00; // version
  buf[4] = 0x00;
  buf[5] = 0x00;
  buf[6] = 0x02;
  buf[7] = 0x00;

  // Fill body with deterministic "minutiae" based on seed
  // Same seed → same template (simulates same finger)
  // Different seed → different template (simulates different finger)
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  for (let i = 8; i < 512; i++) {
    hash = ((hash << 5) - hash) + i;
    hash |= 0;
    buf[i] = Math.abs(hash) % 256;
  }

  return buf.toString('base64');
}

// ─────────────────────────────────────────────────────────
//  MAIN TEST SUITE
// ─────────────────────────────────────────────────────────
async function runTests() {
  console.log(bold(cyan('\n══════════════════════════════════════════')));
  console.log(bold(cyan('   VOTERS VERIFY — API Test Suite')));
  console.log(bold(cyan('══════════════════════════════════════════\n')));

  // Shared state across tests
  let adminToken    = null;
  let electionId    = null;
  let candidateIds  = [];
  let voterId       = null;
  let sessionToken  = null;

  // ──────────────────────────────────────────────────────
  console.log(bold('▶  1. Server health'));
  // ──────────────────────────────────────────────────────
  await test('GET /health → server is running', async () => {
    const { status, body } = await fetch('http://localhost:5000/health').then(r =>
      r.json().then(b => ({ status: r.status, body: b }))
    );
    if (status !== 200) throw new Error(`Expected 200, got ${status}`);
    if (!body.success)  throw new Error('success should be true');
    return { note: `env: ${body.env}` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  2. Admin authentication'));
  // ──────────────────────────────────────────────────────

  await test('POST /auth/login → wrong password returns 401', async () => {
    const { status } = await post('/auth/login', {
      email: 'admin@votersverify.com',
      password: 'wrongpassword',
    });
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  const loginResult = await test('POST /auth/login → seed superadmin logs in', async () => {
    const { status, body } = await post('/auth/login', {
      email: 'admin@votersverify.com',
      password: 'Admin@12345',
    });
    if (status !== 200)   throw new Error(`Expected 200, got ${status}: ${JSON.stringify(body)}`);
    if (!body.data.token) throw new Error('No token returned');
    adminToken = body.data.token;
    return { note: `Logged in as ${body.data.admin.email} (${body.data.admin.role})` };
  });

  await test('GET /auth/me → returns admin profile', async () => {
    const { status, body } = await get('/auth/me', adminToken);
    if (status !== 200)        throw new Error(`Expected 200, got ${status}`);
    if (!body.data.email)      throw new Error('No email in response');
  });

  await test('POST /auth/login → invalid email format returns 400', async () => {
    const { status } = await post('/auth/login', {
      email: 'not-an-email',
      password: 'Admin@12345',
    });
    if (status !== 400) throw new Error(`Expected 400, got ${status}`);
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  3. Elections'));
  // ──────────────────────────────────────────────────────

  const electionResult = await test('POST /admin/elections → create election', async () => {
    const starts = new Date(Date.now() + 60_000).toISOString();     // 1 min from now
    const ends   = new Date(Date.now() + 3_600_000).toISOString();  // 1 hour from now
    const { status, body } = await post('/admin/elections', {
      title:       'Student Union Election 2025',
      description: 'Annual student union presidential election',
      starts_at:   starts,
      ends_at:     ends,
    }, adminToken);
    if (status !== 201)  throw new Error(`Expected 201, got ${status}: ${JSON.stringify(body)}`);
    electionId = body.data.id;
    return { note: `Election ID: ${electionId}` };
  });

  await test('POST /admin/elections → missing title returns 400', async () => {
    const { status } = await post('/admin/elections', {
      starts_at: new Date().toISOString(),
      ends_at:   new Date(Date.now() + 3600000).toISOString(),
    }, adminToken);
    if (status !== 400) throw new Error(`Expected 400, got ${status}`);
  });

  await test('POST /admin/elections → ends_at before starts_at returns 400', async () => {
    const { status } = await post('/admin/elections', {
      title:     'Bad Election',
      starts_at: new Date(Date.now() + 3600000).toISOString(),
      ends_at:   new Date(Date.now() + 1000).toISOString(),
    }, adminToken);
    if (status !== 400) throw new Error(`Expected 400, got ${status}`);
  });

  await test('GET /admin/elections → list elections', async () => {
    const { status, body } = await get('/admin/elections', adminToken);
    if (status !== 200)        throw new Error(`Expected 200, got ${status}`);
    if (!Array.isArray(body.data)) throw new Error('Expected array');
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  4. Candidates'));
  // ──────────────────────────────────────────────────────

  const candidates = [
    { full_name: 'Adaeze Okonkwo', party: 'Progress Alliance', position: 'President', ballot_order: 1 },
    { full_name: 'Emeka Chukwu',   party: 'Unity Front',       position: 'President', ballot_order: 2 },
    { full_name: 'Fatima Aliyu',   party: 'Students First',    position: 'President', ballot_order: 3 },
  ];

  for (const c of candidates) {
    await test(`POST /admin/elections/:id/candidates → add "${c.full_name}"`, async () => {
      const { status, body } = await post(
        `/admin/elections/${electionId}/candidates`, c, adminToken
      );
      if (status !== 201) throw new Error(`Expected 201, got ${status}: ${JSON.stringify(body)}`);
      candidateIds.push(body.data.id);
      return { note: `Candidate ID: ${body.data.id}` };
    });
  }

  await test('GET /admin/elections/:id → includes candidates', async () => {
    const { status, body } = await get(`/admin/elections/${electionId}`, adminToken);
    if (status !== 200)                   throw new Error(`Expected 200, got ${status}`);
    if (body.data.candidates.length !== 3) throw new Error(`Expected 3 candidates, got ${body.data.candidates.length}`);
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  5. Voter registration'));
  // ──────────────────────────────────────────────────────

  const fp1 = fakeFingerprintTemplate('voter_one_unique_seed');
  const fp2 = fakeFingerprintTemplate('voter_two_unique_seed');

  const voterResult = await test('POST /voters/register → register voter 1', async () => {
    const { status, body } = await post('/voters/register', {
      voter_id:             'MAT/2021/001',
      full_name:            'Chioma Adeleke',
      email:                'chioma@university.edu.ng',
      phone:                '08012345678',
      fingerprint_template: fp1,
    }, adminToken);
    if (status !== 201) throw new Error(`Expected 201, got ${status}: ${JSON.stringify(body)}`);
    voterId = body.data.id;
    return { note: `Voter UUID: ${voterId}` };
  });

  await test('POST /voters/register → register voter 2', async () => {
    const { status, body } = await post('/voters/register', {
      voter_id:             'MAT/2021/002',
      full_name:            'Babatunde Osei',
      fingerprint_template: fp2,
    }, adminToken);
    if (status !== 201) throw new Error(`Expected 201, got ${status}: ${JSON.stringify(body)}`);
  });

  await test('POST /voters/register → duplicate voter_id returns 409', async () => {
    const { status } = await post('/voters/register', {
      voter_id:             'MAT/2021/001',
      full_name:            'Someone Else',
      fingerprint_template: fakeFingerprintTemplate('someone_else'),
    }, adminToken);
    if (status !== 409) throw new Error(`Expected 409, got ${status}`);
  });

  await test('POST /voters/register → duplicate fingerprint returns 409', async () => {
    const { status, body } = await post('/voters/register', {
      voter_id:             'MAT/2021/099',
      full_name:            'Clone Person',
      fingerprint_template: fp1, // same template as voter 1
    }, adminToken);
    if (status !== 409) throw new Error(`Expected 409, got ${status}: ${JSON.stringify(body)}`);
  });

  await test('POST /voters/register → missing fingerprint returns 400', async () => {
    const { status } = await post('/voters/register', {
      voter_id:  'MAT/2021/003',
      full_name: 'No Finger',
    }, adminToken);
    if (status !== 400) throw new Error(`Expected 400, got ${status}`);
  });

  await test('GET /voters → list registered voters', async () => {
    const { status, body } = await get('/voters', adminToken);
    if (status !== 200)           throw new Error(`Expected 200, got ${status}`);
    if (body.data.length < 2)     throw new Error('Expected at least 2 voters');
    if (body.data[0].fingerprint_template)
      throw new Error('fingerprint_template should NOT be in list response');
    return { note: `Total voters: ${body.meta.total}` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  6. Open election → fingerprint → vote'));
  // ──────────────────────────────────────────────────────

  await test('PATCH /admin/elections/:id/status → open election', async () => {
    const { status, body } = await patch(
      `/admin/elections/${electionId}/status`,
      { status: 'active' },
      adminToken
    );
    if (status !== 200) throw new Error(`Expected 200, got ${status}: ${JSON.stringify(body)}`);
    return { note: `Status: ${body.data.status}` };
  });

  await test('GET /vote/ballot/:id → returns candidates for active election', async () => {
    const { status, body } = await get(`/vote/ballot/${electionId}`);
    if (status !== 200)             throw new Error(`Expected 200, got ${status}`);
    if (body.data.candidates.length !== 3) throw new Error('Expected 3 candidates');
  });

  await test('POST /voters/verify-fingerprint → wrong voter_id returns 404', async () => {
    const { status } = await post('/voters/verify-fingerprint', {
      voter_id:          'FAKE/0000/000',
      scanned_template:  fp1,
      election_id:       electionId,
    });
    if (status !== 404) throw new Error(`Expected 404, got ${status}`);
  });

  await test('POST /voters/verify-fingerprint → wrong finger returns 401', async () => {
    // voter 1's ID but voter 2's fingerprint
    const { status } = await post('/voters/verify-fingerprint', {
      voter_id:         'MAT/2021/001',
      scanned_template: fp2,   // wrong finger
      election_id:      electionId,
    });
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  const verifyResult = await test('POST /voters/verify-fingerprint → correct finger returns session token', async () => {
    const { status, body } = await post('/voters/verify-fingerprint', {
      voter_id:         'MAT/2021/001',
      scanned_template: fp1,   // correct finger
      election_id:      electionId,
    });
    if (status !== 200)           throw new Error(`Expected 200, got ${status}: ${JSON.stringify(body)}`);
    if (!body.data.session_token) throw new Error('No session_token returned');
    sessionToken = body.data.session_token;
    return { note: `Session token: ${sessionToken.slice(0, 16)}...` };
  });

  await test('GET /vote/status?session_token=xxx → valid token confirmed', async () => {
    const { status, body } = await get(`/vote/status?session_token=${sessionToken}`);
    if (status !== 200)    throw new Error(`Expected 200, got ${status}`);
    if (!body.valid)       throw new Error('Session should be valid');
    return { note: `Voter: ${body.data.voter_name}, expires: ${body.data.expires_at}` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  7. Vote casting'));
  // ──────────────────────────────────────────────────────

  await test('POST /vote/cast → invalid session token returns 401', async () => {
    const { status } = await post('/vote/cast', {
      session_token: 'totally_fake_token',
      candidate_id:  candidateIds[0],
    });
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  const voteResult = await test('POST /vote/cast → casts vote successfully', async () => {
    const { status, body } = await post('/vote/cast', {
      session_token: sessionToken,
      candidate_id:  candidateIds[0], // vote for first candidate
    });
    if (status !== 201) throw new Error(`Expected 201, got ${status}: ${JSON.stringify(body)}`);
    return { note: `Vote ID: ${body.data.vote_id}` };
  });

  await test('POST /vote/cast → same session token returns 401 (token consumed)', async () => {
    const { status } = await post('/vote/cast', {
      session_token: sessionToken,  // already used
      candidate_id:  candidateIds[1],
    });
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  // Voter 2 votes so results are more interesting
  await test('POST /vote/cast → voter 2 verifies + votes', async () => {
    const verifyRes = await post('/voters/verify-fingerprint', {
      voter_id:         'MAT/2021/002',
      scanned_template: fp2,
      election_id:      electionId,
    });
    if (verifyRes.status !== 200) throw new Error(`Verify failed: ${verifyRes.status}`);
    const token2 = verifyRes.body.data.session_token;

    const voteRes = await post('/vote/cast', {
      session_token: token2,
      candidate_id:  candidateIds[1], // vote for second candidate
    });
    if (voteRes.status !== 201) throw new Error(`Vote failed: ${voteRes.status}`);
    return { note: 'Voter 2 voted for candidate 2' };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  8. Admin results & dashboard'));
  // ──────────────────────────────────────────────────────

  await test('GET /admin/elections/:id/results → live results (admin)', async () => {
    const { status, body } = await get(`/admin/elections/${electionId}/results`, adminToken);
    if (status !== 200)          throw new Error(`Expected 200, got ${status}`);
    if (body.data.total_votes !== 2) throw new Error(`Expected 2 votes, got ${body.data.total_votes}`);
    const top = body.data.candidates[0];
    return { note: `Leading: ${top.full_name} with ${top.vote_count} vote(s) (${top.percentage}%)` };
  });

  await test('GET /vote/results/:id → blocked while election active', async () => {
    const { status } = await get(`/vote/results/${electionId}`);
    if (status !== 403) throw new Error(`Expected 403, got ${status}`);
  });

  await test('GET /admin/dashboard → summary stats', async () => {
    const { status, body } = await get('/admin/dashboard', adminToken);
    if (status !== 200)              throw new Error(`Expected 200, got ${status}`);
    if (body.data.total_voters < 2)  throw new Error('Expected at least 2 voters');
    return { note: `Voters: ${body.data.total_voters}, Elections: ${body.data.total_elections}` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  9. Close election → public results'));
  // ──────────────────────────────────────────────────────

  await test('PATCH /admin/elections/:id/status → close election', async () => {
    const { status, body } = await patch(
      `/admin/elections/${electionId}/status`,
      { status: 'closed' },
      adminToken
    );
    if (status !== 200) throw new Error(`Expected 200, got ${status}`);
    return { note: `Status: ${body.data.status}` };
  });

  await test('GET /vote/results/:id → public results now available', async () => {
    const { status, body } = await get(`/vote/results/${electionId}`);
    if (status !== 200)          throw new Error(`Expected 200, got ${status}`);
    if (body.data.total_votes !== 2) throw new Error(`Expected 2 total votes`);
    const winner = body.data.winner;
    return { note: `Winner: ${winner.full_name} (${winner.vote_count} votes, ${winner.percentage}%)` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  10. Audit logs'));
  // ──────────────────────────────────────────────────────

  await test('GET /admin/logs → election + fingerprint logs', async () => {
    const { status, body } = await get('/admin/logs', adminToken);
    if (status !== 200)  throw new Error(`Expected 200, got ${status}`);
    const actions = body.data.election_logs.map(l => l.action);
    return { note: `Actions logged: ${[...new Set(actions)].join(', ')}` };
  });

  // ──────────────────────────────────────────────────────
  console.log(bold('\n▶  11. Auth guards'));
  // ──────────────────────────────────────────────────────

  await test('GET /admin/dashboard → no token returns 401', async () => {
    const { status } = await get('/admin/dashboard');
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  await test('GET /admin/dashboard → fake token returns 401', async () => {
    const { status } = await get('/admin/dashboard', 'fake.jwt.token');
    if (status !== 401) throw new Error(`Expected 401, got ${status}`);
  });

  await test('GET /unknown-route → 404 with JSON body', async () => {
    const res  = await fetch('http://localhost:5000/api/v1/unknown');
    const body = await res.json();
    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    if (!body.message)      throw new Error('Expected message field');
  });

  // ──────────────────────────────────────────────────────
  //  SUMMARY
  // ──────────────────────────────────────────────────────
  const total = passed + failed;
  console.log(bold(cyan('\n══════════════════════════════════════════')));
  console.log(bold(`   Results: ${green(`${passed} passed`)}  ${failed > 0 ? red(`${failed} failed`) : ''}  / ${total} total`));
  console.log(bold(cyan('══════════════════════════════════════════\n')));

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error(red('\nTest runner crashed:'), err);
  process.exit(1);
});
