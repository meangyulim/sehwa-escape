// 길잡이가 가리킬 곳과 길 따라가기(T5-110). 화면이 없는 순수 계산이라 시험이 쉽다.
import { detour } from '@sehwa/shared/furniture';
import { getFloor, getRoom, type PathPoint } from '@sehwa/shared/layout';
import type { FloorId, Footprint, Layout, Rect, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';
import { stepRooms, type MemoNow, type MemoStep } from '@sehwa/shared/memo';

/** 지금 할 일을 하러 갈 방(들). 단서가 다른 방에 있고 아직 손에 없으면 그 방부터, 손에 있으면 푸는 방. 두 방이면 가까운 쪽으로 간다.
 *  mates = 다른 조원이 서 있는 방: 동시 스위치는 아무도 없는 쪽으로 */
export function goalRooms(now: MemoNow, skel: readonly MemoStep[], team: number, inHand: (id: string) => boolean, mates: ReadonlySet<string>, exit: string): string[] {
  if (!now || !team) return [];
  if (now.kind === 'exit') return [exit];
  const s = skel.find((q) => q.id === now.row.id);
  if (!s) return [];
  const r = stepRooms(s, team);
  if (s.kind === 'sync') { const free = r.puzzle.filter((q) => !mates.has(q)); return free.length ? free : r.puzzle; }
  return s.clueRoom && !s.held && !inHand(s.id) ? [r.clue] : r.puzzle;
}

/** 어느 층이든 그 자리의 방 id. 복도·계단이면 null */
export function roomOf(layout: Layout, floor: FloorId, x: number, z: number): string | null {
  return getFloor(layout, floor).rooms.find(({ rect: r }) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.id ?? null;
}

const inside = (r: Rect, p: Vec2): boolean => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
/** 방 하나만 담은 작은 층: 책상을 돌아가는 격자를 층 전체로 만들면 느린 태블릿에서 0.2초쯤 멈춘다 */
function justRoom(layout: Layout, room: RoomLayout, prints: readonly Footprint[], all: readonly Segment[]): Layout {
  const r = room.rect, near: Rect = { x0: r.x0 - 1.5, x1: r.x1 + 1.5, z0: r.z0 - 1.5, z1: r.z1 + 1.5 }, walls: Segment[] = [];
  const cx = (v: number) => Math.max(near.x0, Math.min(near.x1, v)), cz = (v: number) => Math.max(near.z0, Math.min(near.z1, v));
  for (const w of all) {
    if (Math.max(w.a.x, w.b.x) < near.x0 || Math.min(w.a.x, w.b.x) > near.x1 || Math.max(w.a.z, w.b.z) < near.z0 || Math.min(w.a.z, w.b.z) > near.z1) continue;
    walls.push({ ...w, a: { x: cx(w.a.x), z: cz(w.a.z) }, b: { x: cx(w.b.x), z: cz(w.b.z) } });
  }
  return { floors: [{ ...getFloor(layout, room.floor), walls, rooms: [room], stairs: [] }], nav: [], furniture: { [room.floor]: [...prints] } };
}
/** 찾은 길을 학생이 걷는 길로 다듬는다: 내가 선 방에서는 가운데를 거치지 않고 책상을 돌아 바로 문으로, 갈 방은 문 안쪽까지만(들어서면 방 안 이름표가 이어받는다).
 *  prints = 그 방의 가구 자리(월드의 충돌 상자), walls = 그 층의 벽(월드의 것: 화장실 칸막이와 가림벽은 배치도에 없다) */
export function tidyPath(layout: Layout, path: readonly PathPoint[], goalId: string, prints: (room: RoomLayout) => readonly Footprint[], walls: (room: RoomLayout) => readonly Segment[] = r => getFloor(layout, r.floor).walls, small: Map<string, Layout> = new Map()): PathPoint[] {
  let out = [...path];
  const goal = getRoom(layout, goalId), at = goal ? out.findIndex((p, i) => i > 0 && p.floor === goal.floor && inside(goal.rect, p.pos)) : -1;
  if (at > 0) out = out.slice(0, at + 1);
  const me = out[0]!, id = roomOf(layout, me.floor, me.pos.x, me.pos.z), room = id ? getRoom(layout, id) : undefined;
  if (!room || room.id === goalId) return out;
  let k = 0; while (k + 1 < out.length && out[k + 1]!.floor === room.floor && inside(room.rect, out[k + 1]!.pos)) k++;
  if (!k) return out;
  let mini = small.get(room.id); if (!mini) small.set(room.id, mini = justRoom(layout, room, prints(room), walls(room)));
  const dy = room.dy ?? 0;      // 돌아가는 점에는 높이가 없다: 반 층 방에서 다른 층으로 알고 지나온 모서리를 다시 가리켰다
  return [...detour(mini, [me, out[k]!]).map(p => p.dy === undefined ? { ...p, dy } : p), ...out.slice(k + 1)];
}

/** 이만큼(m) 넘게 높이가 다르면 같은 길이 아니다: 계단실은 위아래 층의 같은 자리를 여러 번 지난다(강당 계단에서 한 바퀴를 건너뛰었다) */
const LEVEL = 1.2;
/** 길은 매번 찾지 않는다: 찾은 길을 따라가고, 벗어나면 다시 찾는다 */
export class Route {
  private path: readonly PathPoint[] = [];
  private at = 0;
  private off = 0;
  private key = '';
  /** 다시 찾은 횟수(시험용) */
  finds = 0;
  /** 지금 향하는 방(두 방이면 가까운 쪽) */
  room: string | null = null;
  /** height = 그 점의 월드 높이 */
  constructor(private readonly find: (from: PathPoint, room: string) => PathPoint[] | null, private readonly height: (p: PathPoint) => number) {}
  /** 그 구간까지의 거리. 높이가 다르면 아주 멀다 */
  private away(me: PathPoint, a: PathPoint, b: PathPoint): number {
    const px = me.pos.x, pz = me.pos.z, dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - a.pos.x) * dx + (pz - a.pos.z) * dz) / l2)) : 0;
    const ha = this.height(a), y = ha + (this.height(b) - ha) * t;
    return Math.abs(y - this.height(me)) > LEVEL ? Infinity : Math.hypot(a.pos.x + dx * t - px, a.pos.z + dz * t - pz);
  }
  private search(me: PathPoint, rooms: readonly string[]): void {
    let best: PathPoint[] = [], len = Infinity; this.room = rooms[0] ?? null;
    for (const room of rooms) {
      const p = this.find(me, room); this.finds++;
      if (!p) continue;
      let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i]!.pos.x - p[i - 1]!.pos.x, p[i]!.pos.z - p[i - 1]!.pos.z);
      if (l < len) { len = l; best = p; this.room = room; }
    }
    this.path = best; this.at = 0; this.off = 0;
  }
  /** 내 자리부터 남은 길. 갈 곳이 없으면 빈 배열 */
  step(dt: number, me: PathPoint, rooms: readonly string[]): readonly PathPoint[] {
    const key = rooms.join('|');
    if (key !== this.key) { this.key = key; if (rooms.length) this.search(me, rooms); else { this.path = []; this.room = null; } }
    if (this.path.length < 2) return [];
    let best = -1, d = 2.5;
    for (let i = this.at; i < Math.min(this.path.length - 1, this.at + 8); i++) {
      const a = this.path[i]!, b = this.path[i + 1]!;
      const k = this.away(me, a, b); if (k < d - .05) { d = k; best = i; }
    }
    if (best >= 0) { this.at = best; this.off = 0; } else if ((this.off += dt) > .6) this.search(me, rooms);
    return this.path.length < 2 ? [] : [me, ...this.path.slice(this.at + 1)];
  }
}
