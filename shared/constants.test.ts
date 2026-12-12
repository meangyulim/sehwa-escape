import { describe, expect, it } from 'vitest';
import { NET, WORLD } from './constants';
import { STYLE_BIT, STYLE_MASK } from './protocol';

describe('constants', () => {
  it('style bits are 3 distinct bits covered by STYLE_MASK (GDD 4-2)', () => {
    const bits = Object.values(STYLE_BIT);
    expect(bits).toHaveLength(3);
    expect(bits.reduce((a, b) => a | b, 0)).toBe(STYLE_MASK);
    for (const b of bits) expect(b & (b - 1)).toBe(0);
  });
  it('server port matches deployment (8787)', () => {
    expect(NET.PORT).toBe(8787);
  });
  it('building length is positive', () => {
    expect(WORLD.L).toBeGreaterThan(0);
  });
});
