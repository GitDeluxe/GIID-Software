-- ═══════════════════════════════════════════════════════════════════════════
--  Mnemo canonical schema — v1.0.0
--  @giid/lain-mnemo
--
--  Layered model:
--    L1 entities         — what the AI knows about
--    L2 episodes         — dated raw facts, immutable
--    L3 facts            — consolidated semantic claims, versioned, mutable
--    L4 provenance       — full audit trail
--    L5 contradictions   — explicit conflict tracking
--    L6 mnemo_meta       — database-level metadata + Lain family magic header
--
--  See docs/CDC.md §3 for the rationale of each layer and
--  docs/ADR/0003-schema-versioning.md for the versioning contract.
-- ═══════════════════════════════════════════════════════════════════════════

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

-- ───────────────────────────────────────────────────────────────────────────
-- L1 — ENTITIES
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS entities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid        TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,
  aliases     TEXT,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(name, kind)
);

CREATE INDEX IF NOT EXISTS idx_entities_kind ON entities(kind);
CREATE INDEX IF NOT EXISTS idx_entities_uuid ON entities(uuid);

-- ───────────────────────────────────────────────────────────────────────────
-- L2 — EPISODES
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS episodes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid         TEXT UNIQUE NOT NULL,
  occurred_at  TIMESTAMP NOT NULL,
  recorded_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent        TEXT NOT NULL,
  actor        TEXT,
  content      TEXT NOT NULL,
  embedding    BLOB,
  confidence   REAL DEFAULT 1.0 CHECK(confidence BETWEEN 0 AND 1),
  source_ref   TEXT,
  metadata     TEXT
);

CREATE INDEX IF NOT EXISTS idx_episodes_occurred ON episodes(occurred_at);
CREATE INDEX IF NOT EXISTS idx_episodes_actor    ON episodes(actor);
CREATE INDEX IF NOT EXISTS idx_episodes_agent    ON episodes(agent);

-- ───────────────────────────────────────────────────────────────────────────
-- L3 — FACTS
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS facts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid            TEXT UNIQUE NOT NULL,
  entity_id       INTEGER REFERENCES entities(id) ON DELETE CASCADE,
  predicate       TEXT NOT NULL,
  value           TEXT NOT NULL,
  value_embedding BLOB,
  support_count   INTEGER DEFAULT 1,
  confidence      REAL DEFAULT 1.0,
  first_seen      TIMESTAMP NOT NULL,
  last_seen       TIMESTAMP NOT NULL,
  decay_score     REAL DEFAULT 1.0,
  status          TEXT DEFAULT 'active',
  revision        INTEGER DEFAULT 1,
  parent_id       INTEGER REFERENCES facts(id),
  UNIQUE(entity_id, predicate, value, revision)
);

CREATE INDEX IF NOT EXISTS idx_facts_entity    ON facts(entity_id);
CREATE INDEX IF NOT EXISTS idx_facts_predicate ON facts(predicate);
CREATE INDEX IF NOT EXISTS idx_facts_status    ON facts(status);
CREATE INDEX IF NOT EXISTS idx_facts_decay     ON facts(decay_score);

-- ───────────────────────────────────────────────────────────────────────────
-- L4 — PROVENANCE
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS provenance (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_id      INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  episode_id   INTEGER REFERENCES episodes(id),
  operation    TEXT NOT NULL,
  agent        TEXT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes        TEXT
);

CREATE INDEX IF NOT EXISTS idx_provenance_fact    ON provenance(fact_id);
CREATE INDEX IF NOT EXISTS idx_provenance_episode ON provenance(episode_id);

-- ───────────────────────────────────────────────────────────────────────────
-- L5 — CONTRADICTIONS
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS contradictions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_a_id    INTEGER NOT NULL REFERENCES facts(id),
  fact_b_id    INTEGER NOT NULL REFERENCES facts(id),
  detected_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolution   TEXT,
  resolved_by  TEXT,
  resolved_at  TIMESTAMP
);

-- ───────────────────────────────────────────────────────────────────────────
-- L6 — MNEMO_META
--   `lain_family` is the magic header. The SDK refuses to open a file whose
--   family does not match its own (see docs/ADR/0003-schema-versioning.md).
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS mnemo_meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- Seed values are inserted by the SDK at init time (not here, because
-- CURRENT_TIMESTAMP and __VERSION__ have to be evaluated in the runtime).

-- ───────────────────────────────────────────────────────────────────────────
-- VIEWS
-- ───────────────────────────────────────────────────────────────────────────

CREATE VIEW IF NOT EXISTS v_active_facts AS
SELECT f.*, e.name AS entity_name, e.kind AS entity_kind
FROM facts f
JOIN entities e ON f.entity_id = e.id
WHERE f.status = 'active'
ORDER BY f.confidence DESC, f.decay_score DESC;

CREATE VIEW IF NOT EXISTS v_recent_episodes AS
SELECT * FROM episodes
ORDER BY occurred_at DESC
LIMIT 100;

CREATE VIEW IF NOT EXISTS v_fact_with_provenance AS
SELECT
  f.uuid AS fact_uuid,
  e.name AS entity,
  f.predicate,
  f.value,
  f.confidence,
  f.support_count,
  GROUP_CONCAT(p.agent || '@' || p.created_at, ' | ') AS provenance_chain
FROM facts f
JOIN entities e ON f.entity_id = e.id
LEFT JOIN provenance p ON p.fact_id = f.id
GROUP BY f.id;

-- ───────────────────────────────────────────────────────────────────────────
-- TRIGGERS — kept stub-only in v1.0.0; consolidation logic ships in v1.1.
-- ───────────────────────────────────────────────────────────────────────────

-- CREATE TRIGGER trg_facts_touch_last_seen ...   (v1.1)
-- CREATE TRIGGER trg_provenance_auto_log ...     (v1.1)
