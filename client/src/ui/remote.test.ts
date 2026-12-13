import { describe, expect, it } from 'vitest';
import { looksOf } from './remote';

describe('remote student looks (T3-58)', () => {
  it('is stable per id and in range', () => {
    for (let id = 1; id <= 40; id++) {
      const a = looksOf(id), b = looksOf(id);
      expect(a).toEqual(b);
      expect([0, 1, 2]).toContain(a.hair);
      expect(a.hoodie).toBeGreaterThanOrEqual(0); expect(a.hoodie).toBeLessThan(3);
    }
  });
  it('a team filled round-robin (4~6 teams, 30 students) is not all one hair style', () => {
    for (const teams of [4, 5, 6]) for (let t = 0; t < teams; t++) {
      const styles = new Set<number>();
      for (let id = 1 + t; id <= 30; id += teams) styles.add(looksOf(id).hair);
      expect(styles.size, `teams=${teams} team=${t + 1}`).toBeGreaterThanOrEqual(2);
    }
  });
});
