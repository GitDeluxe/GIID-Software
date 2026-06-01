/**
 * CRUD helpers for the `entities` table.
 *
 * An **entity** is anything the AI keeps facts about: a person, a place, a
 * concept, a project, a system. Entities are upserted by `(name, kind)` —
 * the canonical natural key — so callers can pass the same name twice without
 * worrying about duplicates.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import { MnemoError } from './errors.js';
import { newEntityUuid } from './ids.js';
import type { EntityUuid } from './types.js';

/**
 * Default `kind` used when a caller does not supply one. Chosen as a neutral
 * label that does not pretend the entity is a person.
 */
export const DEFAULT_ENTITY_KIND = 'concept' as const;

/** Input shape for {@link upsertEntity}. */
export interface UpsertEntityInput {
  /** Display name. Required, must be non-empty. */
  name: string;
  /** Discriminator (`person`, `place`, `project`, …). Defaults to `concept`. */
  kind?: string;
  /** Optional list of alternative names. Stored as JSON. */
  aliases?: readonly string[];
}

/** Raw row shape returned by the engine. Field names mirror the SQL columns. */
export interface EntityRow {
  id: number;
  uuid: EntityUuid;
  name: string;
  kind: string;
  aliases: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Insert an entity if `(name, kind)` is new, otherwise return the existing row
 * (and merge aliases additively if provided).
 *
 * Idempotent: calling twice with the same `(name, kind)` returns the same row.
 *
 * @example
 * ```ts
 * const e = upsertEntity(db, { name: 'Greg', kind: 'person' });
 * console.log(e.uuid, e.id);
 * ```
 */
export function upsertEntity(db: MnemoDatabase, input: UpsertEntityInput): EntityRow {
  if (input.name.length === 0) {
    throw new MnemoError('INVALID_ARGUMENT', 'entity name must be non-empty');
  }
  const kind = input.kind ?? DEFAULT_ENTITY_KIND;

  return db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM entities WHERE name = ? AND kind = ?')
      .get<EntityRow>(input.name, kind);

    if (existing !== undefined) {
      if (input.aliases !== undefined && input.aliases.length > 0) {
        const current = parseAliases(existing.aliases);
        const merged = Array.from(new Set([...current, ...input.aliases])).sort();
        db.prepare(
          "UPDATE entities SET aliases = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
        ).run(JSON.stringify(merged), existing.id);
        existing.aliases = JSON.stringify(merged);
      }
      return existing;
    }

    const uuid = newEntityUuid();
    const aliasesJson =
      input.aliases !== undefined && input.aliases.length > 0
        ? JSON.stringify([...input.aliases].sort())
        : null;

    const info = db
      .prepare('INSERT INTO entities (uuid, name, kind, aliases) VALUES (?, ?, ?, ?)')
      .run(uuid, input.name, kind, aliasesJson);

    return {
      id: Number(info.lastInsertRowid),
      uuid,
      name: input.name,
      kind,
      aliases: aliasesJson,
      // Approximate; the actual SQL DEFAULT timestamp lives in the DB.
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  });
}

/** Look up an entity by `(name, kind)`. Returns `undefined` if absent. */
export function getEntityByName(
  db: MnemoDatabase,
  name: string,
  kind: string = DEFAULT_ENTITY_KIND,
): EntityRow | undefined {
  return db
    .prepare('SELECT * FROM entities WHERE name = ? AND kind = ?')
    .get<EntityRow>(name, kind);
}

/** Look up an entity by its UUID. */
export function getEntityByUuid(db: MnemoDatabase, uuid: EntityUuid): EntityRow | undefined {
  return db.prepare('SELECT * FROM entities WHERE uuid = ?').get<EntityRow>(uuid);
}

/** Options for {@link listEntities}. */
export interface ListEntitiesOptions {
  /** Restrict to a given `kind`. */
  kind?: string;
  /** Maximum number of rows. Default: 100. */
  limit?: number;
  /** Offset for pagination. Default: 0. */
  offset?: number;
}

/** Return entities sorted by `name`. */
export function listEntities(db: MnemoDatabase, opts: ListEntitiesOptions = {}): EntityRow[] {
  const limit = opts.limit ?? 100;
  const offset = opts.offset ?? 0;
  if (opts.kind !== undefined) {
    return db
      .prepare('SELECT * FROM entities WHERE kind = ? ORDER BY name ASC LIMIT ? OFFSET ?')
      .all<EntityRow>(opts.kind, limit, offset);
  }
  return db
    .prepare('SELECT * FROM entities ORDER BY name ASC LIMIT ? OFFSET ?')
    .all<EntityRow>(limit, offset);
}

// ─── helpers ──────────────────────────────────────────────────────────────

function parseAliases(json: string | null): string[] {
  if (json === null || json === '') return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
