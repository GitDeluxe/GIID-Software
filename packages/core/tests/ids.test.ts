import { describe, expect, it } from 'vitest';
import { newEntityUuid, newEpisodeUuid, newFactUuid } from '../src/index.node.js';

describe('UUID generators', () => {
  it('produce RFC 9562 v7 strings', () => {
    const u = newEntityUuid();
    expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('are monotonically ordered when generated in sequence', () => {
    const a = newEpisodeUuid();
    const b = newEpisodeUuid();
    const c = newEpisodeUuid();
    expect([a, b, c].sort()).toEqual([a, b, c]);
  });

  it('are unique across types', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      seen.add(newEntityUuid());
      seen.add(newEpisodeUuid());
      seen.add(newFactUuid());
    }
    expect(seen.size).toBe(300);
  });
});
