/**
 * UUIDv7 generators — typed per-entity to prevent accidental cross-use.
 *
 * UUIDv7 is preferred over v4 because it is time-ordered, which means SQLite
 * indexes on `uuid` columns stay locality-friendly under load. See ADR-0003.
 *
 * @packageDocumentation
 */

import { uuidv7 } from 'uuidv7';
import type { EntityUuid, EpisodeUuid, FactUuid } from './types.js';

/** Generate a fresh entity UUID. */
export const newEntityUuid = (): EntityUuid => uuidv7() as EntityUuid;

/** Generate a fresh episode UUID. */
export const newEpisodeUuid = (): EpisodeUuid => uuidv7() as EpisodeUuid;

/** Generate a fresh fact UUID. */
export const newFactUuid = (): FactUuid => uuidv7() as FactUuid;
