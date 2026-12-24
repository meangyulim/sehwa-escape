import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import { buildLayout, getFloor, getRoom, pathsTo, roomCenter } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId } from '@sehwa/shared/types';
import { mapName, wayText } from './mapText';

const layout = buildLayout(building as unknown as BuildingDef);
const say = (f: FloorId, x: number, z: number, id: string, dy = 0) => { const r = getRoom(layout, id)!; return wayText(getFloor(layout, r.floor), r, getFloor(layout, f), { x, z }, pathsTo(layout, { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 })({ floor: f, pos: { x, z }, dy })!); };
describe('지도의 한 줄 (T5-110)', () => {
  it('다른 층이면 가까운 계단과 몇 층', () => {
    expect(say('5F', 74, 0, '4f-council')).toMatchObject({ title: '4층 학생회실', how: '가운데 계단으로 한 층 내려가요.' });
    expect(say('5F', 24, 5, '4f-council').how).toBe('서쪽 계단으로 한 층 내려가요.');
    expect(say('1F', 110, 0, '3-1').how).toMatch(/계단으로 네 층 올라가요\.$/);
    expect(say('2F', 80, 0, 'b1-physics').how).toMatch(/계단으로 두 층 내려가요\.$/);
  });
  it('강당과 식당은 반 층', () => {
    expect(say('4F', 20, 0, 'm45-hall')).toMatchObject({ title: '4.5층 강당', how: '서쪽 계단으로 반 층 올라가요.' });
    expect(say('3F', 16, -20, 'm25-cafeteria', 1.8).how).toBe('서쪽 계단으로 한 층 내려가요.');
    expect(say('1F', 60, 0, 'm25-cafeteria').how).toMatch(/계단으로 한 층 반 올라가요\.$/);
  });
  it('타야 할 계단은 내 자리가 아니라 그 계단이다(강당 한쪽 끝에서도 노란색)', () => { const w = say('4F', 26, -20, '2-3', 1.8), s = getFloor(layout, '4F').stairs.find((q) => w.stair! >= q.x0 && w.stair! <= q.x1); expect(w.how).toMatch(/^서쪽 계단으로/); expect(s).toBeDefined(); });
  it('같은 층, 바로 그 방', () => {
    expect(say('4F', 60, 0, '4f-music').how).toBe('지금 있는 층이에요.');
    const r = getRoom(layout, '4f-music')!, c = roomCenter(r); expect(say('4F', c.x, c.z, '4f-music').how).toBe('지금 있는 방이에요.');
  });
  it('길을 아직 모르면 계단 이름 없이', () => { const r = getRoom(layout, '1f-chem')!; expect(wayText(getFloor(layout, '1F'), r, getFloor(layout, '3F'), { x: 60, z: 0 }, []).how).toBe('두 층 내려가요.'); });
  it('방 이름은 모두 적힌다(엘리베이터와 이름 없는 방만 뺀다)', () => { for (const f of layout.floors) for (const r of f.rooms) expect(mapName(r.name) === '', `${r.id} ${r.name}`).toBe(r.name === '엘리베이터' || r.name === '(이름 없음)'); });
});
