/**
 * Tiny fetch wrapper for the inspector backend.
 * All paths are relative — the SPA is served by the same Node HTTP server.
 */

export interface MnemoMeta {
  schemaVersion: string;
  embeddingModel: string;
  embeddingDim: number;
  createdAt: string;
  mnemoVersion: string;
  lainFamily: string;
}

export interface Stats {
  meta: MnemoMeta;
  counts: Record<'entities' | 'episodes' | 'facts' | 'provenance' | 'contradictions', number>;
  agents: { agent: string; n: number }[];
  factsByStatus: { status: string; n: number }[];
}

export interface EntityRow {
  id: number;
  uuid: string;
  name: string;
  kind: string;
  aliases: string | null;
  created_at: string;
  updated_at: string;
}

export interface EpisodeRow {
  id: number;
  uuid: string;
  occurred_at: string;
  recorded_at: string;
  agent: string;
  actor: string | null;
  content: string;
  confidence: number;
  source_ref: string | null;
  metadata: string | null;
}

export interface FactRow {
  uuid: string;
  entity: string;
  entity_kind: string;
  predicate: string;
  value: string;
  confidence: number;
  support: number;
  status: string;
  last_seen: string;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}: ${path}`);
  }
  return (await res.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as T;
  if (!res.ok) {
    throw new Error((json as { message?: string }).message ?? `${res.status} ${res.statusText}`);
  }
  return json;
}

export interface ContradictionRowApi {
  id: number;
  fact_a_id: number;
  fact_b_id: number;
  fact_a_uuid: string | null;
  fact_b_uuid: string | null;
  detected_at: string;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
}

export interface AuditRowApi {
  id: number;
  created_at: string;
  operation: string;
  agent: string;
  notes: string | null;
  fact_uuid: string | null;
  predicate: string | null;
  value: string | null;
  entity: string | null;
  entity_kind: string | null;
  episode_id: number | null;
}

export const api = {
  meta: () => get<MnemoMeta>('/api/meta'),
  stats: () => get<Stats>('/api/stats'),
  entities: (kind?: string) =>
    get<{ count: number; rows: EntityRow[] }>(
      `/api/entities?limit=500${kind !== undefined && kind !== '' ? `&kind=${encodeURIComponent(kind)}` : ''}`,
    ),
  episodes: (filter?: { actor?: string; agent?: string }) => {
    const params = new URLSearchParams({ limit: '500' });
    if (filter?.actor !== undefined && filter.actor !== '') params.set('actor', filter.actor);
    if (filter?.agent !== undefined && filter.agent !== '') params.set('agent', filter.agent);
    return get<{ count: number; rows: EpisodeRow[] }>(`/api/episodes?${params.toString()}`);
  },
  facts: (filter?: { entity?: string; status?: string }) => {
    const params = new URLSearchParams({ limit: '500' });
    if (filter?.entity !== undefined && filter.entity !== '') params.set('entity', filter.entity);
    if (filter?.status !== undefined) params.set('status', filter.status);
    return get<{ count: number; rows: FactRow[] }>(`/api/facts?${params.toString()}`);
  },
  contradictions: (unresolvedOnly: boolean) =>
    get<{ count: number; rows: ContradictionRowApi[] }>(
      `/api/contradictions?limit=500${unresolvedOnly ? '&unresolved_only=1' : ''}`,
    ),
  audit: (filter?: { agent?: string; operation?: string }) => {
    const params = new URLSearchParams({ limit: '500' });
    if (filter?.agent !== undefined && filter.agent !== '') params.set('agent', filter.agent);
    if (filter?.operation !== undefined && filter.operation !== '')
      params.set('operation', filter.operation);
    return get<{ count: number; rows: AuditRowApi[] }>(`/api/audit?${params.toString()}`);
  },
  sql: (sql: string, params: unknown[] = []) =>
    post<{ count: number; rows: Record<string, unknown>[] }>('/api/sql', { sql, params }),
};
