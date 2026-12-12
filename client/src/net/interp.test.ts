import { describe, expect, it } from 'vitest';
import { BUFFER_MAX, CLOCK_EASE, TELEPORT_M, interpolate, lerpAngle, nextOffset, pushSnap, type Snap } from './interp';

const snap = (ts: number, p: Snap['p'], c: Snap['c'] = null, f: Snap['f'] = '3F'): Snap => ({ f, ts, p, c });

describe('lerpAngle', () => {
  it('takes the short way around ±π', () => {
    expect(lerpAngle(0, 1, 0.5)).toBeCloseTo(0.5);
    const v = lerpAngle(3, -3, 0.5);   // 3 → -3 is 0.28 rad across π, not 6 rad back through 0
    expect(Math.abs(Math.abs(v) - Math.PI)).toBeLessThan(0.01);
    expect(lerpAngle(-3, 3, 0)).toBe(-3);
  });
});

describe('interpolate', () => {
  const a = snap(1000, [[1, 0, 0, 0, 0, 0], [2, 5, 5, 0, 0, 0]], [10, 0, 0, 0, 0]);
  const b = snap(1100, [[1, 1, 2, 1, 1, 1], [3, 7, 7, 0, 0, 2]], [11, 1, 1, 2, 1]);
  it('empty buffer → null', () => { expect(interpolate([], 0)).toBeNull(); });
  it('blends positions, codes from the newer snap', () => {
    const r = interpolate([a, b], 1050)!;
    expect(r.f).toBe('3F');
    const p1 = r.p.find((p) => p[0] === 1)!;
    expect(p1[1]).toBeCloseTo(0.5); expect(p1[2]).toBeCloseTo(1); expect(p1[3]).toBeCloseTo(0.5);
    expect(p1[4]).toBe(1); expect(p1[5]).toBe(1);
    expect(r.c![0]).toBeCloseTo(10.5); expect(r.c![3]).toBe(2); expect(r.c![4]).toBe(1);
  });
  it('someone missing from the older snap appears at the newer spot; someone gone from the newer one is dropped', () => {
    const r = interpolate([a, b], 1050)!;
    expect(r.p.find((p) => p[0] === 3)).toEqual([3, 7, 7, 0, 0, 2]);
    expect(r.p.find((p) => p[0] === 2)).toBeUndefined();
  });
  it('clamps before the first and after the last (no extrapolation)', () => {
    expect(interpolate([a, b], 0)!.p[0]![1]).toBe(0);
    expect(interpolate([a, b], 5000)!.p[0]![1]).toBe(1);
  });
  it('a jump farther than TELEPORT_M does not slide', () => {
    const far = snap(1100, [[1, TELEPORT_M + 1, 0, 0, 0, 0]]);
    expect(interpolate([a, far], 1050)!.p[0]![1]).toBe(0);
    expect(interpolate([a, far], 1100)!.p[0]![1]).toBe(TELEPORT_M + 1);
  });
  it('floor change → newer snap as is', () => {
    const up = snap(1100, [[1, 9, 9, 0, 0, 0]], null, '4F');
    const r = interpolate([a, up], 1050)!;
    expect(r.f).toBe('4F'); expect(r.p[0]![1]).toBe(9); expect(r.c).toBeNull();
  });
  it('does not mutate the buffer', () => {
    const r = interpolate([a, b], 1100)!;
    r.p[0]![1] = 99;
    expect(b.p[0]![1]).toBe(1);
  });
});

describe('pushSnap', () => {
  it('keeps ts order, replaces duplicates, caps the length', () => {
    const buf: Snap[] = [];
    pushSnap(buf, snap(200, [])); pushSnap(buf, snap(100, [])); pushSnap(buf, snap(300, []));
    expect(buf.map((s) => s.ts)).toEqual([100, 200, 300]);
    pushSnap(buf, snap(200, [[1, 0, 0, 0, 0, 0]]));
    expect(buf).toHaveLength(3); expect(buf[1]!.p).toHaveLength(1);
    for (let i = 0; i < BUFFER_MAX + 5; i++) pushSnap(buf, snap(1000 + i, []));
    expect(buf).toHaveLength(BUFFER_MAX);
    expect(buf.at(-1)!.ts).toBe(1000 + BUFFER_MAX + 4);
  });
  it('a newer snap on another floor drops the old floor at once; a late old-floor snap is ignored (T3-2)', () => {
    const buf: Snap[] = [];
    pushSnap(buf, snap(100, [[1, 0, 0, 0, 0, 0]])); pushSnap(buf, snap(200, [[1, 1, 0, 0, 0, 0]]));
    pushSnap(buf, snap(300, [[2, 9, 9, 0, 0, 0]], null, '4F'));
    expect(buf.map((s) => s.f)).toEqual(['4F', '4F', '4F']);   // next floor: kept as the new floor (T3-10), old people gone
    const r = interpolate(buf, 150)!;                  // render time still behind the switch → already the new floor
    expect(r.f).toBe('4F'); expect(r.p.map((p) => p[0])).toEqual([2]);
    pushSnap(buf, snap(250, [[1, 2, 0, 0, 0, 0]]));    // late packet from the old floor
    expect(buf.map((s) => s.ts)).toEqual([100, 200, 300]);
    pushSnap(buf, snap(400, [[3, 0, 0, 0, 0, 0]], null, '1F'));   // not the next floor (caught, release): cleared
    expect(buf.map((s) => s.ts)).toEqual([400]);
  });
  it('next floor: the chaser seen on the stairs keeps sliding, re-based to the new floor (cf, T3-10 ①)', () => {
    const buf: Snap[] = [];
    // 3F player sees the chaser on 3F's stairs; then walks up to 4F, where the chaser (still on 3F) shows with cf -1
    pushSnap(buf, { ...snap(100, [], [10, 0, 0, 0, 0]), f: '3F' });
    pushSnap(buf, { ...snap(200, [], [11, 0, 0, 0, 0]), f: '3F' });
    pushSnap(buf, { f: '4F', ts: 300, p: [[2, 9, 9, 0, 0, 0]], c: [12, 0, 0, 0, 0], cf: -1 });
    const r = interpolate(buf, 250)!;
    expect(r.f).toBe('4F'); expect(r.cf).toBe(-1);
    expect(r.c![0]).toBeCloseTo(11.5);                 // no freeze, no jump
    expect(r.p.map((p) => p[0])).toEqual([2]);
    expect(interpolate(buf, 150)!.c![0]).toBeCloseTo(10.5);
  });
});

describe('nextOffset', () => {
  it('takes the first and any larger sample at once, eases down otherwise', () => {
    expect(nextOffset(null, -50)).toBe(-50);
    expect(nextOffset(-50, -40)).toBe(-40);
    expect(nextOffset(-40, -140)).toBeCloseTo(-40 - 100 * CLOCK_EASE);
  });
});
