// 학교 지도의 글(T5-110): 방 이름, 계단 이름, '어디로 어떻게 가는지' 한 줄. 화면이 없는 순수 계산이라 시험이 쉽다
import { FLOOR_INDEX, type PathPoint } from '@sehwa/shared/layout';
import type { FloorLayout, RoomLayout, Vec2 } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';

const ui = lines.ui;
export const M = ui.map;
export function floorName(f: FloorLayout, x: number, z: number, withRoom = false): string {
  if (f.id === 'B1') return ui.basement;
  const mezz = f.rooms.find(({ dy, rect: r }) => dy && x >= r.x0 && x <= r.x1 && z >= r.z0 && z < r.z1);
  const name = ui.floorNumber.replace('{n}', String(FLOOR_INDEX[f.id] + 1 + (mezz ? 0.5 : 0)));
  if (!mezz || !withRoom) return name;
  return name + ' ' + (mezz.type === 'cafeteria' || mezz.type === 'hall' ? ui.mezzanine[mezz.type] : mezz.name);
}
/** 지도에 적을 짧은 이름: 다 적으면 방보다 길다. 빈 글자 = 안 적는 방 */
const SHORT = M.short as Record<string, string>;
export const mapName = (name: string): string => M.skip.includes(name) ? '' : SHORT[name] ?? name;
/** 계단 이름: 서쪽부터 */
export const stairName = (x: number): string => M.stairs[x < 45 ? 0 : x < 100 ? 1 : 2]!;

export interface WayText { title: string; how: string; /** 타야 할 계단의 x */ stair: number | null }
/** 갈 방으로 가는 말. 그 방 안이면 '지금 이 방', 같은 층이면 '이 층', 아니면 어느 계단으로 몇 층. path = 내 자리부터 남은 길 */
export function wayText(goalFloor: FloorLayout, goal: RoomLayout, floor: FloorLayout, pos: Vec2, path: readonly PathPoint[]): WayText {
  const inside = (r: RoomLayout) => pos.x >= r.rect.x0 && pos.x <= r.rect.x1 && pos.z >= r.rect.z0 && pos.z <= r.rect.z1;
  const title = `${floorName(goalFloor, (goal.rect.x0 + goal.rect.x1) / 2, (goal.rect.z0 + goal.rect.z1) / 2)} ${mapName(goal.name)}`;
  if (goal.floor === floor.id && inside(goal)) return { title, how: M.inside, stair: null };
  const to = FLOOR_INDEX[goal.floor] + (goal.dy ? .5 : 0), from = FLOOR_INDEX[floor.id] + (floor.rooms.some(r => r.dy && inside(r)) ? .5 : 0);
  if (to === from) return { title, how: M.here, stair: null };
  const n = Math.abs(to - from), whole = M.count[Math.floor(n) - 1] ?? '', far = n < 1 ? M.half : n % 1 ? M.andHalf.replace('{n}', whole) : whole;
  const st = path.map(q => q.floor === floor.id ? floor.stairs.find(s => q.pos.x >= s.x0 && q.pos.x <= s.x1 && q.pos.z >= s.z0 && q.pos.z <= s.z1) : undefined).find(s => s), p = st && (st.x0 + st.x1) / 2;
  const text = p ? (to > from ? M.up : M.down).replace('{stair}', stairName(p)) : to > from ? M.upMore : M.downMore;
  return { title, how: text.replace('{n}', far), stair: p ?? null };
}
