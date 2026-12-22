import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Gov } from './quality';

let m: typeof import('./quality');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  m = await import('./quality');
});
const run = (g: Gov, ...w: [number, number?][]) => w.reduce((s, [avg, j]) => m.govern(s, avg, j ?? 6), g);

describe('auto quality (T5-76)', () => {
  it('a fast device is left alone', () => { expect(run(m.freshGov('high'), [16.7], [17], [16.7])).toMatchObject({ tier: 'high', scale: 1 }); });
  it('slow: resolution first, and it stays there when that helped', () => {
    const g = run(m.freshGov('high'), [36], [28]);
    expect(g.tier).toBe('high'); expect(g.scale).toBeCloseTo(0.85);
    expect(run(g, [27], [26]).scale).toBeCloseTo(0.85);
  });
  it('resolution did not help (slow CPU): high drops to low at full resolution, low gets its pixels back and stops trying', () => {
    expect(run(m.freshGov('high'), [36], [35.5])).toMatchObject({ tier: 'low', scale: 1 });
    const g = run(m.freshGov('low'), [36], [35.5]);
    expect(g).toMatchObject({ tier: 'low', scale: 1, stuck: true });
    expect(run(g, [36], [36], [36]).scale).toBe(1);
  });
  it('very slow on high goes straight to low', () => { expect(run(m.freshGov('high'), [60]).tier).toBe('low'); });
  it('never below the minimum', () => { let g = m.freshGov('low'); for (let t = 90; t > 35; t *= 0.9) g = m.govern(g, t, 8); expect(g.scale).toBeGreaterThanOrEqual(0.55 - 1e-6); });
  it('a screen locked at 30 Hz is not slow', () => { expect(run(m.freshGov('high'), [33.3, 0.6], [33.4, 0.5])).toMatchObject({ tier: 'high', scale: 1 }); });
  it('raises after a long good run, once: slow again right after = stays down for good', () => {
    let g = run(m.freshGov('high'), [36], [28]);
    for (let i = 0; i < 6; i++) g = m.govern(g, 16.7, 1);
    expect(g.scale).toBe(1);
    g = run(g, [36], [28]);
    for (let i = 0; i < 20; i++) g = m.govern(g, 16.7, 1);
    expect(g.scale).toBeCloseTo(0.85);
  });
});
