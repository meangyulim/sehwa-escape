import { describe, expect, it } from 'vitest';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import { HEART, Heart, heartAt, heartMode } from './heart';

describe('heart (GDD 4-3 3)', () => {
  it('chase: 60 bpm / 0.3 at 14 m, 120 bpm / 1.0 at 3 m and closer, even in between', () => {
    expect(heartAt('chase', 14)).toEqual({ bpm: 60, vol: 0.3, depth: 0 });
    expect(heartAt('chase', 3)).toEqual({ bpm: 120, vol: 1, depth: 1 });
    expect(heartAt('chase', 1)?.bpm).toBe(120);
    expect(heartAt('chase', 14.5)).toBeNull();
    const mid = heartAt('chase', 8.5)!;
    expect(mid.bpm).toBeCloseTo(90); expect(mid.vol).toBeCloseTo(0.65); expect(mid.depth).toBeCloseTo(0.5);
  });
  it('hide: 6 m far end, and the squeeze never deepens', () => {
    expect(heartAt('hide', 6.1)).toBeNull();
    expect(heartAt('hide', 6)).toEqual({ bpm: 60, vol: 0.3, depth: 0 });
    expect(heartAt('hide', 3)).toEqual({ bpm: 120, vol: 1, depth: 0 });
  });
  it('mode: chased student, or a hidden one; patrol/suspect with nobody hiding is silent', () => {
    expect(heartMode({ mode: CHASER_STATE.CHASE, target: 5 }, 5, false)).toBe('chase');
    expect(heartMode({ mode: CHASER_STATE.CHASE, target: 5 }, 5, true)).toBe('chase');
    expect(heartMode({ mode: CHASER_STATE.CHASE, target: 6 }, 5, true)).toBe('hide');
    expect(heartMode({ mode: CHASER_STATE.SEARCH, target: 0 }, 5, true)).toBe('hide');
    expect(heartMode({ mode: CHASER_STATE.PATROL, target: 0 }, 5, false)).toBeNull();
    expect(heartMode(null, 5, true)).toBeNull();
  });
  it('beats follow the rate and fade out over FADE_S', () => {
    const beats: number[] = [];
    const h = new Heart(v => beats.push(v));
    let t = 0;
    for (; t < 4; t += 0.05) h.update(0.05, 'chase', 3);          // 120 bpm = 2 per second
    expect(beats.length).toBeGreaterThanOrEqual(7); expect(beats.length).toBeLessThanOrEqual(9);
    const n = beats.length;
    for (let i = 0; i < Math.ceil((HEART.FADE_S + 0.5) / 0.05); i++) h.update(0.05, null, 99);
    const after = beats.length;
    expect(after).toBeGreaterThan(n);                              // still beating while it fades
    expect(beats[after - 1]!).toBeLessThan(0.5);
    for (let i = 0; i < 40; i++) h.update(0.05, null, 99);
    expect(beats.length).toBe(after);                              // then silent
  });
});
