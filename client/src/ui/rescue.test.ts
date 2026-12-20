import { describe, expect, it } from 'vitest';
import { STATE_CODE, type PoseTuple } from '@sehwa/shared/protocol';
import { pickRescueTarget } from './rescue';

const pose = (id: number, x: number, z: number, state: number): PoseTuple => [id, x, z, 0, state, 0];
const teams: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 1 };
const teamOf = (id: number) => teams[id];

describe('rescue hand target (T5-56)', () => {
  const snap = [pose(1, 84.6, 8.6, STATE_CODE.free), pose(2, 86.2, 5.8, STATE_CODE.caught), pose(3, 85, 6, STATE_CODE.caught)];
  it('any distance inside the waiting room: the far corner (26.5 m) still gets the caught teammate', () => {
    expect(pickRescueTarget(snap, 1, 1, teamOf, { x: 57.9, z: 1.9 }, true)).toBe(2);
    expect(pickRescueTarget(snap, 1, 1, teamOf, { x: 84.6, z: 8.6 }, true)).toBe(2);
  });
  it('not outside the room, not other teams, not free teammates, not myself; nearest of several', () => {
    expect(pickRescueTarget(snap, 1, 1, teamOf, { x: 57.9, z: 1.9 }, false)).toBe(0);
    expect(pickRescueTarget(snap, 1, 2, teamOf, { x: 57.9, z: 1.9 }, true)).toBe(3);
    expect(pickRescueTarget([pose(1, 0, 0, STATE_CODE.free), pose(4, 1, 0, STATE_CODE.free)], 1, 1, teamOf, { x: 0, z: 0 }, true)).toBe(0);
    expect(pickRescueTarget([pose(2, 10, 0, STATE_CODE.caught), pose(4, 3, 0, STATE_CODE.caught)], 1, 1, teamOf, { x: 0, z: 0 }, true)).toBe(4);
    expect(pickRescueTarget(snap, 1, 0, teamOf, { x: 85, z: 6 }, true)).toBe(0);
  });
});
