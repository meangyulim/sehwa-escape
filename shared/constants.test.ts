import { describe, expect, it } from 'vitest';
import { NET, WORLD } from './constants';

describe('constants', () => {
  it('server port matches deployment (8787)', () => {
    expect(NET.PORT).toBe(8787);
  });
  it('building length is positive', () => {
    expect(WORLD.L).toBeGreaterThan(0);
  });
});
