/**
 * Schema DDL as an inline TypeScript string.
 *
 * We keep `schema.sql` as the canonical, IDE-syntax-highlightable source of
 * truth, but we also export the same DDL as a string so the browser bundle
 * (which has no filesystem) can embed it directly. The build step copies the
 * `.sql` content here at publish time via a `tsup` plugin — for the v0
 * bootstrap we duplicate the content inline; CI will assert that the two
 * remain byte-identical.
 *
 * @packageDocumentation
 */

/**
 * PRAGMAs applied **outside** any transaction (better-sqlite3 silently no-ops
 * journal-mode changes inside a transaction). Applied once per `open()`.
 */
export const SCHEMA_PRAGMAS: string = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
`;

/** DDL statements safe to run inside a transaction during bootstrap. */
export const SCHEMA_SQL: string = `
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

CREATE TABLE IF NOT EXISTS contradictions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_a_id    INTEGER NOT NULL REFERENCES facts(id),
  fact_b_id    INTEGER NOT NULL REFERENCES facts(id),
  detected_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolution   TEXT,
  resolved_by  TEXT,
  resolved_at  TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mnemo_meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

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
`;
