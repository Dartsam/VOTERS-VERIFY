-- ═══════════════════════════════════════════════════════════
--  VOTERS VERIFY — Database Module (Module 4)
--  Complete schema for all 6 system modules
--
--  Run once:
--  psql -U postgres -d voters_verify -f database/schema.sql
-- ═══════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────
--  MODULE 5: ADMIN MODULE
--  Admins who manage the system
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admins (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name     VARCHAR(150) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    password_hash TEXT         NOT NULL,
    role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                      CHECK (role IN ('admin', 'superadmin')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  MODULE 1: REGISTRATION MODULE
--  Voter personal details + biometric data
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS voters (
    id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Personal details
    voter_id             VARCHAR(50)  NOT NULL UNIQUE,  -- matric/staff no.
    full_name            VARCHAR(150) NOT NULL,
    email                VARCHAR(150) UNIQUE,
    phone                VARCHAR(20),
    date_of_birth        DATE,
    gender               VARCHAR(10)  CHECK (gender IN ('male','female','other')),
    address              TEXT,
    -- Biometric data (Module 2)
    fingerprint_template TEXT         NOT NULL,         -- base64 DP template
    fingerprint_hash     TEXT         NOT NULL UNIQUE,  -- sha256 for dupe check
    -- Meta
    registered_by        UUID         NOT NULL REFERENCES admins(id),
    is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  MODULE 5: ADMIN MODULE
--  Elections managed by admins
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS elections (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    title       VARCHAR(255) NOT NULL,
    description TEXT,
    status      VARCHAR(20)  NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','active','closed')),
    starts_at   TIMESTAMPTZ  NOT NULL,
    ends_at     TIMESTAMPTZ  NOT NULL,
    created_by  UUID         NOT NULL REFERENCES admins(id),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_window CHECK (ends_at > starts_at)
);

-- ─────────────────────────────────────────────
--  MODULE 5: ADMIN MODULE
--  Candidates per election
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS candidates (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id  UUID        NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
    full_name    VARCHAR(150) NOT NULL,
    party        VARCHAR(100),
    position     VARCHAR(100),
    bio          TEXT,
    photo_url    VARCHAR(255),
    ballot_order SMALLINT    NOT NULL DEFAULT 1,
    is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_candidate_per_election UNIQUE (election_id, full_name)
);

-- ─────────────────────────────────────────────
--  MODULE 2: BIOMETRIC MODULE
--  Short-lived tokens issued after fingerprint
--  verification — proves scan was done before voting
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS biometric_sessions (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_id      UUID        NOT NULL REFERENCES voters(id),
    election_id   UUID        NOT NULL REFERENCES elections(id),
    session_token TEXT        NOT NULL UNIQUE,
    expires_at    TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '10 minutes'),
    is_used       BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  MODULE 2: BIOMETRIC MODULE
--  Every fingerprint scan attempt logged
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS biometric_logs (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_id         UUID        REFERENCES voters(id),  -- null if no match
    claimed_voter_id VARCHAR(50),                        -- what they typed
    result           VARCHAR(20) NOT NULL
                         CHECK (result IN ('success','failed','no_match','low_quality')),
    match_score      SMALLINT,   -- 0-100 from SDK
    ip_address       INET,
    attempted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
--  MODULE 3: VOTING MODULE
--  One encrypted vote per voter per election
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS votes (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id    UUID        NOT NULL REFERENCES elections(id),
    voter_id       UUID        NOT NULL REFERENCES voters(id),
    candidate_id   UUID        NOT NULL REFERENCES candidates(id),
    -- AES-256 encrypted candidate_id (defence in depth)
    encrypted_vote TEXT        NOT NULL,
    encryption_iv  TEXT        NOT NULL,
    -- sha256(voter_id + election_id) — DB-level double-vote prevention
    vote_hash      TEXT        NOT NULL UNIQUE,
    voter_ip       INET,
    cast_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT one_vote_per_election UNIQUE (voter_id, election_id)
);

-- ─────────────────────────────────────────────
--  MODULE 6: RESULTS MODULE
--  Cached result snapshots for performance
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS result_snapshots (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id     UUID        NOT NULL REFERENCES elections(id) UNIQUE,
    snapshot_data   JSONB       NOT NULL,   -- full results as JSON
    total_votes     INTEGER     NOT NULL DEFAULT 0,
    winner_id       UUID        REFERENCES candidates(id),
    generated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_final        BOOLEAN     NOT NULL DEFAULT FALSE  -- true when election closed
);

-- ─────────────────────────────────────────────
--  MODULE 5: ADMIN MODULE
--  Full audit trail — every system action
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    module     VARCHAR(30) NOT NULL,  -- 'registration','biometric','voting','admin','results'
    action     VARCHAR(100) NOT NULL,
    actor_type VARCHAR(20) NOT NULL CHECK (actor_type IN ('voter','admin','system')),
    actor_id   UUID,
    detail     TEXT,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════
--  INDEXES
-- ═══════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_voters_voter_id       ON voters(voter_id);
CREATE INDEX IF NOT EXISTS idx_votes_election_id     ON votes(election_id);
CREATE INDEX IF NOT EXISTS idx_votes_voter_election  ON votes(voter_id, election_id);
CREATE INDEX IF NOT EXISTS idx_candidates_election   ON candidates(election_id);
CREATE INDEX IF NOT EXISTS idx_biometric_sessions_token ON biometric_sessions(session_token);
CREATE INDEX IF NOT EXISTS idx_biometric_logs_voter  ON biometric_logs(voter_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module     ON audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor      ON audit_logs(actor_id);

-- ═══════════════════════════════════════════════════════════
--  AUTO-UPDATE updated_at TRIGGER
-- ═══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_admins_updated_at
    BEFORE UPDATE ON admins FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE OR REPLACE TRIGGER trg_voters_updated_at
    BEFORE UPDATE ON voters FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE OR REPLACE TRIGGER trg_elections_updated_at
    BEFORE UPDATE ON elections FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ═══════════════════════════════════════════════════════════
--  SEED: Default superadmin
--  Email: admin@votersverify.com | Password: Admin@12345
-- ═══════════════════════════════════════════════════════════
INSERT INTO admins (full_name, email, password_hash, role)
VALUES (
    'Super Admin',
    'admin@votersverify.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TiGf.M/GkpW1O.5dExO5l4FNXaEW',
    'superadmin'
) ON CONFLICT (email) DO NOTHING;
