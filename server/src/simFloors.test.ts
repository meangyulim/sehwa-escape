import { describe, expect, it } from 'vitest';
import { simulate } from './simFloors';

describe('여러 층 시뮬(T3-2) — 짧은 판', () => {
  it('봇 30명 5분: 끼임 0, 교무부장님이 여러 층을 돈다', () => {
    const r = simulate(1, { bots: 30, minutes: 5 });
    expect(r.stuckSeconds).toBe(0);
    expect(Object.keys(r.floorTime).length).toBeGreaterThanOrEqual(3);
    expect(r.gaps.length).toBeGreaterThan(0);
  });
});
