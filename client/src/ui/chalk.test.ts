// T5-73: the chalk plate over the start classroom's board must sit where the board is (the board is off the wall's middle by LAYOUT.BOARD_DZ).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { LAYOUT } from '@sehwa/shared/constants';
import { blackboard } from '../art/props';
import { createChalkBoard } from './chalk';

describe('start board writing', () => {
  beforeAll(() => {
    const g = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }), documentElement: { dataset: {} } });
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('stays inside the frame of the moved board', () => {
    const room = { id: '3-1', rect: { x0: 10, x1: 19, z0: 1.5, z1: 9 } } as RoomLayout;
    const board = createChalkBoard(new THREE.Scene(), room, 0, () => 1, undefined);
    const plate = blackboard().find((p) => p.key === 'board')!.g;
    plate.computeBoundingBox();
    const bz = (1.5 + 9) / 2 + LAYOUT.BOARD_DZ, half = plate.boundingBox!.max.z;
    for (const m of [board.back, board.mesh]) {
      const w = (m.geometry as THREE.PlaneGeometry).parameters.width;
      expect(m.position.z - w / 2).toBeGreaterThanOrEqual(bz - half - 1e-6);
      expect(m.position.z + w / 2).toBeLessThanOrEqual(bz + half + 1e-6);
    }
    board.dispose();
  });
});
