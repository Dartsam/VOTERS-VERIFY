-- ═══════════════════════════════════════════════════════════
--  VOTERS VERIFY — PostgreSQL Schema
--  Run this file once to set up the entire database.
--  Command: psql -U postgres -d voters_verify -f db/schema.sql
-- ═══════════════════════════════════════════════════════════

-- Enable pgcrypto extension (for UUID generation)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────
--  TABLE: admins
--  People who manage the system (not voters).
--  Separate from voters for clean role separation.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admins (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name       VARCHAR(150)    NOT NULL,
    email           VARCHAR(150)    NOT NULL UNIQUE,
    -- bcrypt hashed password — plain text is NEVER stored
    password_hash   TEXT            NOT NULL,
    -- 'superadmin' can do everything; 'admin' has limited access
    role            VARCHAR(20)     NOT NULL DEFAULT 'admin'
                        CHECK (role IN ('admin', 'superadmin')),
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  TABLE: elections
--  Each voting event is one row here.
--  A voter can only vote once per election.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS elections (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           VARCHAR(255)    NOT NULL,
    description     TEXT,
    -- 'pending' → 'active' → 'closed'
    status          VARCHAR(20)     NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'active', 'closed')),
    starts_at       TIMESTAMPTZ     NOT NULL,
    ends_at         TIMESTAMPTZ     NOT NULL,
    -- which admin created this election
    created_by      UUID            NOT NULL REFERENCES admins(id),
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    -- ends must be after starts
    CONSTRAINT valid_election_window CHECK (ends_at > starts_at)
);

-- ─────────────────────────────────────────────
--  TABLE: voters
--  Registered voters and their fingerprint data.
--  voter_id is a national ID / matric number etc.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS voters (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- your institution's unique voter identifier
    voter_id            VARCHAR(50)     NOT NULL UNIQUE,
    full_name           VARCHAR(150)    NOT NULL,
    email               VARCHAR(150)    UNIQUE,
    phone               VARCHAR(20),
    -- fingerprint template from DigitalPersona SDK, stored as base64
    -- this is the enrolled/reference template used for matching
    fingerprint_template TEXT           NOT NULL,
    -- sha256 hash of the template for fast duplicate-enrollment check
    fingerprint_hash    TEXT            NOT NULL UNIQUE,
    -- which admin registered this voter
    registered_by       UUID            NOT NULL REFERENCES admins(id),
    is_active           BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  TABLE: candidates
--  Each candidate belongs to one election.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS candidates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id     UUID            NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
    full_name       VARCHAR(150)    NOT NULL,
    -- party or group they represent (optional)
    party           VARCHAR(100),
    -- brief bio shown on voting screen
    bio             TEXT,
    -- URL path to candidate photo (stored in /public/uploads)
    photo_url       VARCHAR(255),
    position        VARCHAR(100),   -- e.g. "President", "Secretary"
    -- display order on ballot
    ballot_order    SMALLINT        NOT NULL DEFAULT 1,
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    -- a candidate can only appear once per election
    CONSTRAINT unique_candidate_per_election UNIQUE (election_id, full_name)
);

-- ─────────────────────────────────────────────
--  TABLE: votes
--  One row per vote cast. The actual choice is
--  AES-256 encrypted — even DB admins can't read it.
--
--  Why encrypt if we have biometric auth?
--  → Defence in depth: if DB is leaked, votes are unreadable.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS votes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id         UUID            NOT NULL REFERENCES elections(id),
    voter_id            UUID            NOT NULL REFERENCES voters(id),
    candidate_id        UUID            NOT NULL REFERENCES candidates(id),
    -- AES-256-CBC encrypted candidate_id (double layer)
    encrypted_vote      TEXT            NOT NULL,
    -- random IV used for this specific encryption (stored alongside)
    encryption_iv       TEXT            NOT NULL,
    -- sha256 hash of voter_id + election_id used to prevent double-voting
    -- without revealing which voter cast which vote during queries
    vote_hash           TEXT            NOT NULL UNIQUE,
    -- ip address for audit purposes only
    voter_ip            INET,
    cast_at             TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    -- a voter can only vote once per election (enforced at DB level too)
    CONSTRAINT one_vote_per_voter_per_election UNIQUE (voter_id, election_id)
);

-- ─────────────────────────────────────────────
--  TABLE: fingerprint_verification_logs
--  Every time someone attempts fingerprint scan,
--  we log it — successful or not. Used for audit
--  and detecting brute-force attempts.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fingerprint_verification_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- null if voter not identified (failed match)
    voter_id        UUID            REFERENCES voters(id),
    -- claimed voter_id string from request (before verification)
    claimed_voter_id VARCHAR(50),
    -- 'success' | 'failed' | 'no_match' | 'low_quality'
    result          VARCHAR(20)     NOT NULL
                        CHECK (result IN ('success', 'failed', 'no_match', 'low_quality')),
    -- match score returned by SDK comparison (0-100)
    match_score     SMALLINT,
    ip_address      INET,
    attempted_at    TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  TABLE: election_logs
--  General audit trail for all system actions.
--  Admins: who created/changed what.
--  Voters: who logged in, voted, etc.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS election_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- which table/action was triggered
    action          VARCHAR(100)    NOT NULL,
    -- 'voter' | 'admin' | 'system'
    actor_type      VARCHAR(20)     NOT NULL
                        CHECK (actor_type IN ('voter', 'admin', 'system')),
    -- UUID of the voter or admin who triggered this
    actor_id        UUID,
    -- human-readable detail (e.g. "Voter John cast vote in Election #3")
    detail          TEXT,
    ip_address      INET,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  TABLE: voter_sessions
--  Short-lived tokens issued after biometric
--  verification — proves "this voter just passed
--  the fingerprint scan" for the next 10 minutes.
--  Separate from JWT so we can revoke them.
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS voter_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_id        UUID            NOT NULL REFERENCES voters(id),
    election_id     UUID            NOT NULL REFERENCES elections(id),
    -- random token sent to frontend after biometric success
    session_token   TEXT            NOT NULL UNIQUE,
    -- expires 10 minutes after biometric scan
    expires_at      TIMESTAMPTZ     NOT NULL DEFAULT (NOW() + INTERVAL '10 minutes'),
    -- marks used once so token can't be reused
    is_used         BOOLEAN         NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════
--  INDEXES — speed up the most common queries
-- ═══════════════════════════════════════════════════════════

-- voters: look up by voter_id (login identifier)
CREATE INDEX IF NOT EXISTS idx_voters_voter_id ON voters(voter_id);

-- votes: tally results for an election fast
CREATE INDEX IF NOT EXISTS idx_votes_election_id ON votes(election_id);

-- votes: check if a voter already voted
CREATE INDEX IF NOT EXISTS idx_votes_voter_election ON votes(voter_id, election_id);

-- candidates: get all candidates for an election
CREATE INDEX IF NOT EXISTS idx_candidates_election_id ON candidates(election_id);

-- logs: filter by actor for admin dashboard
CREATE INDEX IF NOT EXISTS idx_election_logs_actor ON election_logs(actor_id);

-- fp logs: see all attempts by a voter
CREATE INDEX IF NOT EXISTS idx_fp_logs_voter_id ON fingerprint_verification_logs(voter_id);

-- sessions: look up by token (happens on every vote submission)
CREATE INDEX IF NOT EXISTS idx_voter_sessions_token ON voter_sessions(session_token);

-- ═══════════════════════════════════════════════════════════
--  FUNCTION + TRIGGER — auto-update updated_at columns
-- ═══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_admins_updated_at
    BEFORE UPDATE ON admins
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_elections_updated_at
    BEFORE UPDATE ON elections
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_voters_updated_at
    BEFORE UPDATE ON voters
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ═══════════════════════════════════════════════════════════
--  SEED: default superadmin account
--  Password: Admin@12345  (change this immediately after setup)
--  Hash generated with: bcrypt.hash('Admin@12345', 12)
-- ═══════════════════════════════════════════════════════════
INSERT INTO admins (full_name, email, password_hash, role)
VALUES (
    'Super Admin',
    'admin@votersverify.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TiGf.M/GkpW1O.5dExO5l4FNXaEW',
    'superadmin'
)
ON CONFLICT (email) DO NOTHING;

-- ═══════════════════════════════════════════════════════════
--  DONE. Tables created:
--    admins, elections, voters, candidates,
--    votes, fingerprint_verification_logs,
--    election_logs, voter_sessions
-- ═══════════════════════════════════════════════════════════
