// T3-46: 방 꾸밈 표가 건물의 모든 방(교실·화장실·현관·엘리베이터·반층 방 제외)을 빠짐없이 덮는지, 'done' 이 실제 꾸밈 함수와 같은지.
import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import { buildLayout } from '@sehwa/shared/layout';
import type { BuildingDef } from '@sehwa/shared/types';
import { ROOM_DECOR } from './roomDecor';
import { DONE_ROOM_IDS } from './special';

const layout = buildLayout(building as unknown as BuildingDef);
const SKIP = new Set(['classroom', 'wc', 'exit', 'elevator']);
const ids = layout.floors.flatMap((f) => f.rooms.filter((r) => !SKIP.has(r.type) && !((r.dy ?? 0) > 0)).map((r) => r.id));

describe('room decor table', () => {
  it('lists every decorable room and nothing else', () => {
    expect([...Object.keys(ROOM_DECOR)].sort()).toEqual([...ids].sort());
  });
  it("'done' rooms match the builders in special.ts", () => {
    const done = Object.entries(ROOM_DECOR).filter(([, s]) => s === 'done').map(([k]) => k).sort();
    expect([...DONE_ROOM_IDS].sort()).toEqual(done);
  });
});
