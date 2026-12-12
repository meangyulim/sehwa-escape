// 교무부장님(추격자) 두뇌 — 규칙 기반, LLM 호출 없음. GDD 5절, CONTRACTS 3·4절.
//
// stepChaser(state, input) → { state, events } 는 순수 함수다. 입력 state 를 바꾸지 않고 새 state 를 돌려준다.
// Node API를 쓰지 않는다: 1단계에서는 클라이언트가 같은 코드를 로컬로 돌린다.
//
// 호출자(서버 방 루프 / 1단계 클라) 약속:
//  - 틱마다 같은 Layout, 플레이어 목록, 그 틱에 난 소리(noises), 지금 사물 상태(objs: 배치 때와 다른 것만)를 넘긴다.
//  - 달리기 발소리는 players[].run 으로 두뇌가 직접 듣는다(noises 에 'run' 을 넣어도 결과는 같다).
//  - 플레이어가 낸 소리는 noises[].by 에 그 id 를 넣는다: 무적(immune)·포기(ignore) 대상의 소리는 듣지 않는다.
//  - hide 를 받으면 canHide 로 먼저 판정한다: 지금 교무부장님 눈에 보이면 hidden 으로 바꾸지 않는다(GDD 4절).
//  - events 의 obj 는 교무부장님이 사물을 바꾼 것(문 열기·닫기, 불 끄기, 물 잠그기 …). 다음 틱 objs 에 반영하고 S2C obj 로 알린다.
//  - events 의 caught 는 잡힘. 대사는 say.key 로 data/lines.json 의 chaser[key] 에서 pickChaserLine 으로 고른다.
//
// 상태: PATROL(순찰·흔적 조사) → SUSPECT(소리 확인) → CHASE(시야 내 추격) → SEARCH(놓친 지점 수색) → PATROL.
// DAY(낮 대기실, P-14): 그 층만 순찰. 보지도 쫓지도 잡지도 않는다. 가까이서 달리는 학생에게 dayRun, greet 한 학생에게 합장 인사(dayBow).
// 순찰 중 지금 층에 쫓을 학생이 없으면 학생이 가장 많은 층으로 계단을 따라 옮겨 간다(밤만).
// 교무부장님은 점프하지 않는다 — 이동은 2D 길찾기 그래프(layout.nav)만 따른다.
import { CHASER, WORLD } from '@sehwa/shared/constants';
import { NOISE_RADIUS, OBJ, isTrace, panelSegment, sightWalls, type NoiseKind } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, findPath, getFloor, roomCenter, segmentsBlock, type PathPoint } from '@sehwa/shared/layout';
import { CHASER_STATE, type ChaserSayKey, type PState } from '@sehwa/shared/protocol';
import type { FloorId, FloorLayout, InteractableDef, Layout, ObjState, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';

export type ChaserMode = keyof typeof CHASER_STATE;
export type ChaserLineKey = 'suspect' | 'chaseStart' | 'lost' | 'caught';

export interface ChaserPlayer {
  id: number; floor: FloorId; pos: Vec2; state: PState;
  run?: boolean; crouch?: boolean;
  immune?: boolean;          // 구출 직후 무적(RESCUE_GRACE_S) — 쫓지도 잡지도 않는다
}
export interface ChaserNoise { floor: FloorId; pos: Vec2; kind: NoiseKind; by?: number }   // by = 소리 낸 플레이어 id(사물·엘리베이터 등은 생략)
export interface ChaserInput {
  layout: Layout;
  players: readonly ChaserPlayer[];
  noises?: readonly ChaserNoise[];
  objs?: ReadonlyMap<string, ObjState>;
  dt: number;
  speedMul?: number;         // 순찰·확인·수색 걸음 배율(시간이 지날수록 ↑, GDD 5절). 기본 1
  greet?: readonly number[]; // DAY: 이번 틱에 교무부장님에게 인사(C greet)한 플레이어 id. 같은 층·GREET_DIST 안인지는 두뇌가 본다
}
export type ChaserEvent =
  | { t: 'obj'; id: string; state: ObjState }
  | { t: 'caught'; id: number }
  | { t: 'say'; key: ChaserLineKey }
  | { t: 'daySay'; key: ChaserSayKey; to: number };   // 낮(DAY) 대사: to = 들은 학생 → 서버가 S chaserSay 로

export type ChaserTask =
  | { k: 'go'; to: PathPoint; fast: boolean; path: PathPoint[] | null; ifIn?: string }   // ifIn: 그 방 안에 있을 때만 간다(아니면 건너뜀)
  | { k: 'look'; left: number }
  | { k: 'revert'; id: string; left: number }
  | { k: 'tidy'; roomId: string }      // 그 방의 흔적을 되돌리는 작업들로 바뀐다
  | { k: 'arm' }                       // 놓친 지점 도착 → 수색 타이머 시작
  | { k: 'shut'; id: string };         // 직접 연 문 닫기 표지(앞의 go 가 실패하면 그 문은 포기)

export interface ChaserState {
  t: number; rng: number;
  mode: ChaserMode; floor: FloorId; pos: Vec2; yaw: number;
  tasks: ChaserTask[];
  door: { id: string; left: number } | null;            // 닫힌 문을 여는 중
  target: number | null; chaseS: number; lastSeen: PathPoint | null;
  suspectAt: PathPoint | null;
  searchLeft: number | null;                             // null = 아직 놓친 지점에 도착 전
  traces: Record<string, { roomId: string; floor: FloorId; until: number }>;
  ignore: Record<number, number>;                        // 포기한 플레이어 id → 이 시각까지 무시
  own: string[];                                         // 교무부장님이 직접 연 문(흔적으로 치지 않음, 지나간 뒤 닫는다)
  ownStuck: string[];                                    // own 중 닫으러 가는 길이 막혀 포기한 문(되풀이 방지)
  stuckS: number;
  pauseS: number;                                        // 잡은 뒤 멈춤(CATCH_PAUSE_S)·낮 인사(DAY_BOW_S) 남은 시간: 이 동안 보지도 듣지도 움직이지도 않는다
  sayAt: number;                                         // DAY: 마지막 dayRun 시각(t)
}
export interface ChaserStep { state: ChaserState; events: ChaserEvent[] }

const EPS = 1e-6;
const NUDGE = 0.05;                     // 벽 위의 점을 보는 쪽으로 살짝 당기는 기하 허용치
const EMPTY: ReadonlyMap<string, ObjState> = new Map();

/** mode 'DAY' = 낮 대기실의 교무부장님(잡지 않음). 밤은 기본 'PATROL' 로 새로 만든다 */
export function createChaser(floor: FloorId, pos: Vec2, seed = 1, yaw = 0, mode: 'PATROL' | 'DAY' = 'PATROL'): ChaserState {
  return {
    t: 0, rng: seed | 0, mode, floor, pos: { ...pos }, yaw, tasks: [], door: null,
    target: null, chaseS: 0, lastSeen: null, suspectAt: null, searchLeft: null, traces: {}, ignore: {}, own: [], ownStuck: [], stuckS: 0, pauseS: 0,
    sayAt: -1e9,
  };
}

/** snap 의 추격자 상태 코드 */
export function chaserCode(s: ChaserState): number { return CHASER_STATE[s.mode]; }

/** lines.json 의 chaser 묶음에서 key 대사 하나. r ∈ [0,1) */
export function pickChaserLine(lines: Partial<Record<string, string[]>>, key: ChaserLineKey | ChaserSayKey, r: number): string {
  const pool = lines[key] ?? [];
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))] ?? '';
}

// ───────────── 작은 도구 ─────────────

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function rand(s: ChaserState): number {          // mulberry32, 상태에 시드 보관 → 결정적
  let a = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

const stateOf = (objs: ReadonlyMap<string, ObjState>, o: InteractableDef) => objs.get(o.id) ?? o.state;

interface LayoutIndex { objs: Map<string, InteractableDef>; patrol: Map<FloorId, Vec2[]> }
const indexCache = new WeakMap<Layout, LayoutIndex>();
const NO_PATROL = new Set(['locked', 'elevator']);

function indexOf(layout: Layout): LayoutIndex {
  let idx = indexCache.get(layout);
  if (!idx) {
    idx = { objs: new Map(), patrol: new Map() };
    for (const f of layout.floors) {
      for (const o of f.objects) idx.objs.set(o.id, o);
      const pts = layout.nav.filter((n) => n.floor === f.id).map((n) => n.pos)
        .filter((p) => { const r = roomAt(f, p); return !r || !NO_PATROL.has(r.type); });
      idx.patrol.set(f.id, pts);
    }
    indexCache.set(layout, idx);
  }
  return idx;
}

function roomAt(fl: FloorLayout, p: Vec2): RoomLayout | undefined {
  return fl.rooms.find((r) => p.x > r.rect.x0 - EPS && p.x < r.rect.x1 + EPS && p.z > r.rect.z0 - EPS && p.z < r.rect.z1 + EPS);
}

/** 방의 복도 쪽 벽 z (남쪽 줄 z0=+1.5, 북쪽 줄 z1=-1.5). 없으면 null */
function corridorWallZ(r: RoomLayout): number | null {
  if (Math.abs(r.rect.z0 - WORLD.CORRIDOR_HALF) < EPS) return r.rect.z0;
  if (Math.abs(r.rect.z1 + WORLD.CORRIDOR_HALF) < EPS) return r.rect.z1;
  return null;
}

// ───────────── 시야 ─────────────

interface View { fl: FloorLayout; objs: ReadonlyMap<string, ObjState>; walls: Segment[]; peek: Segment[] | null }

function makeView(fl: FloorLayout, objs: ReadonlyMap<string, ObjState>): View {
  return { fl, objs, walls: sightWalls(fl, (id) => objs.get(id)), peek: null };
}

/** 창 엿보기용 벽: 블라인드가 올라간 방의 복도 쪽 벽(창)을 뺀 시야 벽. 웅크린 사람은 창턱에 가려 안 보인다.
 *  창은 건물 벽에만 있다 — 닫힌 문짝은 창 구간 안에 있어도 그대로 가린다 */
function peekWalls(v: View): Segment[] {
  if (v.peek) return v.peek;
  const wins: { z: number; x0: number; x1: number }[] = [];
  for (const o of v.fl.objects) {
    if (o.kind !== 'blind' || stateOf(v.objs, o) !== 'up') continue;
    const r = v.fl.rooms.find((q) => q.id === o.roomId);
    const z = r ? corridorWallZ(r) : null;
    if (r && z !== null) wins.push({ z, x0: r.rect.x0, x1: r.rect.x1 });
  }
  const out: Segment[] = [];
  for (const w of v.fl.walls) {
    const z = w.a.z;
    if (!wins.length || Math.abs(z - w.b.z) > EPS) { out.push(w); continue; }
    let pieces: [number, number][] = [[Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)]];
    for (const win of wins) {
      if (Math.abs(win.z - z) > EPS) continue;
      pieces = pieces.flatMap(([a, b]): [number, number][] => {
        const res: [number, number][] = [];
        if (win.x0 > a + EPS) res.push([a, Math.min(b, win.x0)]);
        if (win.x1 < b - EPS) res.push([Math.max(a, win.x1), b]);
        return res.filter(([p, q]) => q - p > EPS);
      });
    }
    for (const [a, b] of pieces) out.push({ a: { x: a, z }, b: { x: b, z } });
  }
  for (const o of v.fl.objects) {                       // 닫힌·잠긴 문짝(sightWalls 와 같은 규칙)
    const block = OBJ[o.kind].blocksSightWhen;
    if (!OBJ[o.kind].span || !block || !block.includes(stateOf(v.objs, o))) continue;
    const seg = panelSegment(o);
    if (seg) out.push(seg);
  }
  v.peek = out;
  return out;
}

function inFov(s: ChaserState, p: Vec2): boolean {
  const dx = p.x - s.pos.x, dz = p.z - s.pos.z;
  if (Math.hypot(dx, dz) < EPS) return true;
  return Math.abs(wrap(Math.atan2(dz, dx) - s.yaw)) <= (CHASER.FOV_DEG * Math.PI) / 360;
}

/** 원뿔 시야(FOV_DEG, SIGHT) + 벽·닫힌 문 가림 + 창 엿보기. 숨은 사람은 쫓던 중 시야 안에서 숨었을 때만 보인다 */
function sees(s: ChaserState, p: ChaserPlayer, v: View, chasing: boolean): boolean {
  if (p.floor !== s.floor) return false;
  if (p.state !== 'free' && !(p.state === 'hidden' && chasing)) return false;
  if (dist(s.pos, p.pos) > CHASER.SIGHT || !inFov(s, p.pos)) return false;
  if (!segmentsBlock(v.walls, s.pos, p.pos)) return true;
  // 창 엿보기: 웅크리면 창턱에 가려진다. 단 창으로 쫓기던 중 숨은 사람은 계속 보인다(시야 안에서 숨음)
  if (p.crouch && p.state !== 'hidden') return false;
  return !segmentsBlock(peekWalls(v), s.pos, p.pos);
}

/** 서버 판정용: 지금 교무부장님 눈에 이 플레이어가 보이는가 (쫓던 대상은 숨어 있어도 시야 안이면 보인다) */
export function chaserSees(layout: Layout, s: ChaserState, p: ChaserPlayer, objs: ReadonlyMap<string, ObjState> = EMPTY): boolean {
  return sees(s, p, makeView(getFloor(layout, s.floor), objs), s.mode === 'CHASE' && s.target === p.id);
}

/**
 * 서버 hide 판정(GDD 4절 '시야 안에서 숨으면 들킴', CONTRACTS 3절 4): 숨기 직전 모습(free)으로
 * 교무부장님 눈에 보이면 false — 서버는 hidden 으로 바꾸지 않는다. 상태(PATROL·SUSPECT·SEARCH·CHASE)와 무관.
 * 무적(구출 직후)·포기 대상은 쫓기지 않으므로 숨을 수 있다.
 */
export function canHide(layout: Layout, s: ChaserState, p: ChaserPlayer, objs: ReadonlyMap<string, ObjState> = EMPTY): boolean {
  if (p.immune || s.ignore[p.id] !== undefined) return true;
  return !sees(s, { ...p, state: 'free' }, makeView(getFloor(layout, s.floor), objs), false);
}

const targetable = (s: ChaserState, p: ChaserPlayer) =>
  (p.state === 'free' || p.state === 'hidden') && !p.immune && s.ignore[p.id] === undefined;

// ───────────── 흔적 ─────────────

/** 흔적을 알아보는 지점: 문은 문 자리, 불·전자칠판은 복도 쪽 창의 빛, 그 외는 사물 자리 */
function noticePoint(s: ChaserState, fl: FloorLayout, o: InteractableDef): Vec2 {
  let p = o.pos;
  if (o.kind !== 'door' && OBJ[o.kind].lightWhen) {
    const r = fl.rooms.find((q) => q.id === o.roomId);
    const z = r ? corridorWallZ(r) : null;
    if (r && z !== null) {
      const m = Math.min(0.5, (r.rect.x1 - r.rect.x0) / 2);
      p = { x: Math.min(r.rect.x1 - m, Math.max(r.rect.x0 + m, s.pos.x)), z };
    }
  }
  const d = dist(p, s.pos);
  return d < EPS ? p : { x: p.x + ((s.pos.x - p.x) / d) * NUDGE, z: p.z + ((s.pos.z - p.z) / d) * NUDGE };
}

function noticeTraces(s: ChaserState, v: View): void {
  for (const o of v.fl.objects) {
    if (!OBJ[o.kind].trace || s.traces[o.id] || s.own.includes(o.id)) continue;
    if (!isTrace(o, stateOf(v.objs, o))) continue;
    const p = noticePoint(s, v.fl, o);
    if (dist(s.pos, p) > CHASER.TRACE_NOTICE || !inFov(s, p) || segmentsBlock(v.walls, s.pos, p)) continue;
    s.traces[o.id] = { roomId: o.roomId, floor: v.fl.id, until: s.t + CHASER.TRACE_MEMORY_S };
  }
}

// ───────────── 상태 전환 ─────────────

function enterPatrol(s: ChaserState): void {
  s.mode = 'PATROL'; s.target = null; s.chaseS = 0; s.searchLeft = null; s.suspectAt = null; s.tasks = [];
}

const go = (to: PathPoint, fast: boolean, ifIn?: string): ChaserTask =>
  ({ k: 'go', to: { floor: to.floor, pos: { ...to.pos } }, fast, path: null, ...(ifIn !== undefined ? { ifIn } : {}) });

/** 이 플레이어의 소리를 무시하는가: 무적(구출 직후)·포기 대상 */
function deaf(s: ChaserState, inp: ChaserInput, id: number | undefined): boolean {
  if (id === undefined) return false;
  if (s.ignore[id] !== undefined) return true;
  return !!inp.players.find((p) => p.id === id)?.immune;
}

function heard(s: ChaserState, inp: ChaserInput): PathPoint | null {
  let best: PathPoint | null = null, bestD = Infinity;
  const consider = (floor: FloorId, pos: Vec2, radius: number) => {
    if (floor !== s.floor) return;
    const d = dist(s.pos, pos);
    if (d <= radius && d < bestD) { best = { floor, pos }; bestD = d; }
  };
  for (const n of inp.noises ?? []) if (!deaf(s, inp, n.by)) consider(n.floor, n.pos, NOISE_RADIUS[n.kind]);
  for (const p of inp.players) if (p.run && p.state === 'free' && !p.immune && s.ignore[p.id] === undefined) consider(p.floor, p.pos, CHASER.HEAR_RUN);
  return best;
}

/** 지금 층에 쫓을 수 있는 학생이 없고 다른 층에 있으면, 그런 학생이 가장 많은 층(같으면 가까운 층). 아니면 null */
function busierFloor(s: ChaserState, players: readonly ChaserPlayer[]): FloorId | null {
  const n = new Map<FloorId, number>();
  for (const p of players) if (targetable(s, p)) n.set(p.floor, (n.get(p.floor) ?? 0) + 1);
  if ((n.get(s.floor) ?? 0) > 0) return null;
  let best: FloorId | null = null, bestN = 0, bestD = Infinity;
  for (const [f, k] of n) {
    const d = Math.abs(FLOOR_INDEX[f] - FLOOR_INDEX[s.floor]);
    if (k > bestN || (k === bestN && d < bestD)) { best = f; bestN = k; bestD = d; }
  }
  return best;
}

/** 할 일이 비었을 때 다음 계획 */
function plan(s: ChaserState, layout: Layout, players: readonly ChaserPlayer[] = []): void {
  const fl = getFloor(layout, s.floor);
  if (s.mode === 'SUSPECT') { enterPatrol(s); }
  if (s.mode === 'SEARCH') {
    if (s.searchLeft === null) s.searchLeft = CHASER.SEARCH_S;   // 놓친 지점에 못 갔다(길 막힘·끼임) → 이 자리에서 수색 시작
    if (s.searchLeft <= EPS) { enterPatrol(s); }
    else {
      const c = s.lastSeen?.pos ?? s.pos;
      const pts = (indexOf(layout).patrol.get(s.floor) ?? []).filter((p) => dist(p, c) <= CHASER.SEARCH_RADIUS);
      const p = pts[Math.floor(rand(s) * pts.length)];
      s.tasks = p ? [go({ floor: s.floor, pos: p }, false), { k: 'look', left: CHASER.SEARCH_LOOK_S }] : [{ k: 'look', left: CHASER.SEARCH_LOOK_S }];
      return;
    }
  }
  // PATROL: 직접 열어 두고 지나온 문(같은 층, 가까운 순)부터 바깥에서 닫는다 — 영구 개방 방지(GDD 4-1절)
  let door: InteractableDef | undefined, doorD = Infinity;
  for (const o of fl.objects) {
    if (!s.own.includes(o.id) || s.ownStuck.includes(o.id)) continue;
    if (dist(o.pos, s.pos) < doorD) { door = o; doorD = dist(o.pos, s.pos); }
  }
  if (door) { s.tasks = [...closeTasks(fl.id, door), { k: 'shut', id: door.id }]; return; }
  // 기억하는 흔적이 있는 방(같은 층, 가까운 순)을 먼저 살핀다
  let room: RoomLayout | undefined, roomD = Infinity;
  for (const tr of Object.values(s.traces)) {
    if (tr.floor !== s.floor) continue;
    const r = fl.rooms.find((q) => q.id === tr.roomId);
    if (r && dist(roomCenter(r), s.pos) < roomD) { room = r; roomD = dist(roomCenter(r), s.pos); }
  }
  if (room) {
    for (const [id, tr] of Object.entries(s.traces)) if (tr.roomId === room.id) delete s.traces[id];
    s.tasks = [go({ floor: s.floor, pos: roomCenter(room) }, false), { k: 'look', left: CHASER.TRACE_INSPECT_S }, { k: 'tidy', roomId: room.id }];
    return;
  }
  // 지금 층이 비었으면 학생이 있는 층으로 옮겨 간다(낮에는 그 층만)
  const hop = s.mode === 'DAY' ? null : busierFloor(s, players);
  if (hop) {
    const far = indexOf(layout).patrol.get(hop) ?? [];
    const q = far[Math.floor(rand(s) * far.length)];
    if (q) { s.tasks = [go({ floor: hop, pos: q }, false)]; return; }
  }
  const pts = indexOf(layout).patrol.get(s.floor) ?? [];
  let p = pts[Math.floor(rand(s) * pts.length)];
  for (let i = 0; i < 3 && p && dist(p, s.pos) < CHASER.SAME_SPOT; i++) p = pts[Math.floor(rand(s) * pts.length)];
  s.tasks = p ? [go({ floor: s.floor, pos: p }, false)] : [{ k: 'look', left: CHASER.SEARCH_LOOK_S }];
}

/** 방의 흔적을 되돌리는 작업: 안쪽 사물(불·물·전자칠판) 먼저, 문은 마지막에 바깥에서 닫는다 */
function tidyTasks(s: ChaserState, layout: Layout, objs: ReadonlyMap<string, ObjState>, roomId: string): ChaserTask[] {
  for (const [id, tr] of Object.entries(s.traces)) if (tr.roomId === roomId) delete s.traces[id];
  const fl = layout.floors.find((f) => f.objects.some((o) => o.roomId === roomId));
  if (!fl) return [];
  const list = fl.objects.filter((o) => o.roomId === roomId && OBJ[o.kind].chaserReverts && isTrace(o, stateOf(objs, o)));
  const byDist = (a: InteractableDef, b: InteractableDef) => dist(a.pos, s.pos) - dist(b.pos, s.pos);
  const inner = list.filter((o) => o.kind !== 'door').sort(byDist);
  const doors = list.filter((o) => o.kind === 'door').sort(byDist);
  const out: ChaserTask[] = [];
  for (const o of [...inner, ...doors]) out.push(...closeTasks(fl.id, o));
  return out;
}

/** 사물 앞(문은 방 바깥쪽)에 서서 처음 상태로 되돌리는 작업.
 *  문: 그 방 안에 있으면 먼저 그 문 안쪽으로 가서 그 문으로 나간다 — 길찾기가 닫힌 다른 문으로 돌아 나가며 새로 여는 것을 막는다 */
function closeTasks(floor: FloorId, o: InteractableDef): ChaserTask[] {
  const at = (k: number): PathPoint => ({ floor, pos: { x: o.pos.x + o.dir.x * k, z: o.pos.z + o.dir.z * k } });
  if (o.kind !== 'door') return [go(at(CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
  return [go(at(CHASER.STAND_OFF), false, o.roomId), go(at(-CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
}

// ───────────── 이동 ─────────────

/** a→b 가 가로지르는 닫힌·잠긴 문 */
function crossedDoor(v: View, a: Vec2, b: Vec2): InteractableDef | null {
  for (const o of v.fl.objects) {
    const block = OBJ[o.kind].blocksSightWhen;
    if (!OBJ[o.kind].span || !block || !block.includes(stateOf(v.objs, o))) continue;
    const seg = panelSegment(o);
    if (seg && segmentsBlock([seg], a, b)) return o;
  }
  return null;
}

type GoResult = 'done' | 'busy' | 'fail';

function doGo(s: ChaserState, task: Extract<ChaserTask, { k: 'go' }>, layout: Layout, objs: ReadonlyMap<string, ObjState>, budget: number): GoResult {
  if (!task.path) {
    const p = findPath(layout, { floor: s.floor, pos: s.pos }, task.to);
    if (!p) return 'fail';
    task.path = p.slice(1).map((q) => ({ floor: q.floor, pos: { ...q.pos } }));
  }
  let v: View | null = null;
  while (budget > EPS && task.path.length) {
    const wp = task.path[0]!;
    const d = dist(s.pos, wp.pos);
    const step = Math.min(budget, d);
    const nxt = d < EPS ? { ...wp.pos } : { x: s.pos.x + ((wp.pos.x - s.pos.x) / d) * step, z: s.pos.z + ((wp.pos.z - s.pos.z) / d) * step };
    if (wp.floor === s.floor && step > EPS) {
      if (!v || v.fl.id !== s.floor) v = makeView(getFloor(layout, s.floor), objs);
      if (segmentsBlock(v.fl.walls, s.pos, nxt)) return 'fail';          // 벽을 뚫는 경로는 버린다(끼임 방지)
      const door = crossedDoor(v, s.pos, nxt);
      if (door) {
        if (stateOf(objs, door) === 'locked') return 'fail';
        s.door = { id: door.id, left: CHASER.DOOR_OPEN_S };
        s.yaw = Math.atan2(door.pos.z - s.pos.z, door.pos.x - s.pos.x);
        return 'busy';
      }
    }
    if (step > EPS) s.yaw = Math.atan2(nxt.z - s.pos.z, nxt.x - s.pos.x);
    s.pos = nxt; budget -= step;
    if (step >= d - EPS) { s.pos = { ...wp.pos }; s.floor = wp.floor; task.path.shift(); }
  }
  return task.path.length ? 'busy' : 'done';
}

function runTasks(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, ev: ChaserEvent[]): void {
  const dt = inp.dt;
  if (s.door) {
    s.door.left -= dt;
    if (s.door.left <= EPS) {
      const def = indexOf(inp.layout).objs.get(s.door.id);
      if (def && stateOf(objs, def) === 'closed') { ev.push({ t: 'obj', id: def.id, state: 'open' }); s.own.push(def.id); }
      s.door = null;
    }
    return;
  }
  for (let guard = 0; guard < 8 && s.tasks.length; guard++) {
    const task = s.tasks[0]!;
    switch (task.k) {
      case 'arm': s.searchLeft = CHASER.SEARCH_S; s.tasks.shift(); continue;
      case 'shut': s.tasks.shift(); continue;
      case 'tidy': s.tasks.splice(0, 1, ...tidyTasks(s, inp.layout, objs, task.roomId)); continue;
      case 'look':
        s.yaw = wrap(s.yaw + CHASER.LOOK_SPIN * dt);
        task.left -= dt;
        if (task.left <= EPS) s.tasks.shift();
        return;
      case 'revert': {
        task.left -= dt;
        if (task.left > EPS) return;
        s.tasks.shift();
        const def = indexOf(inp.layout).objs.get(task.id);
        if (def && stateOf(objs, def) !== def.state) ev.push({ t: 'obj', id: def.id, state: def.state });
        s.own = s.own.filter((id) => id !== task.id);
        return;
      }
      case 'go': {
        if (task.ifIn !== undefined && roomAt(getFloor(inp.layout, s.floor), s.pos)?.id !== task.ifIn) { s.tasks.shift(); continue; }
        const speed = task.fast ? CHASER.CHASE : CHASER.WALK * (inp.speedMul ?? 1);
        const r = doGo(s, task, inp.layout, objs, speed * dt);
        if (r === 'fail') {
          const shut = s.tasks.find((q): q is Extract<ChaserTask, { k: 'shut' }> => q.k === 'shut');
          if (shut) s.ownStuck.push(shut.id);
          s.tasks = [];
        }
        else if (r === 'done') s.tasks.shift();
        return;
      }
    }
  }
}

// ───────────── 한 틱 ─────────────

/** 이번 틱 obj 이벤트를 덮어쓴 사물 상태 */
function withEvents(objs: ReadonlyMap<string, ObjState>, ev: readonly ChaserEvent[]): ReadonlyMap<string, ObjState> {
  if (!ev.some((e) => e.t === 'obj')) return objs;
  const m = new Map(objs);
  for (const e of ev) if (e.t === 'obj') m.set(e.id, e.state);
  return m;
}

export function stepChaser(prev: ChaserState, inp: ChaserInput): ChaserStep {
  const s = structuredClone(prev);
  const ev: ChaserEvent[] = [];
  const dt = Math.max(0, inp.dt);
  const objs = inp.objs ?? EMPTY;
  const idx = indexOf(inp.layout);
  s.t += dt;
  for (const [k, until] of Object.entries(s.ignore)) if (until <= s.t) delete s.ignore[Number(k)];
  for (const [k, tr] of Object.entries(s.traces)) if (tr.until <= s.t) delete s.traces[k];
  const stillOpen = (id: string) => { const d = idx.objs.get(id); return !!d && stateOf(objs, d) !== d.state; };
  s.own = s.own.filter(stillOpen);
  s.ownStuck = s.ownStuck.filter((id) => s.own.includes(id));

  // 0) 잡은 뒤 멈춤: CATCH_PAUSE_S 동안 그 자리에 서 있는다(옆 학생 시야·소리로 덮어쓰지 않음)
  if (s.pauseS > EPS) {
    s.pauseS -= dt;
    if (s.pauseS > EPS) { s.stuckS = 0; return { state: s, events: ev }; }
    s.pauseS = 0;
  }

  if (s.mode === 'DAY') { stepDay(s, inp, objs, ev); return { state: s, events: ev }; }

  if (s.mode === 'SEARCH' && s.searchLeft !== null) {
    s.searchLeft -= dt;
    if (s.searchLeft <= EPS) enterPatrol(s);
  }

  const v = makeView(getFloor(inp.layout, s.floor), objs);
  const startPos = { ...s.pos };

  // 1) 시야: 쫓던 대상이 보이면 계속, 아니면 보이는 가장 가까운 대상
  let seen: ChaserPlayer | null = null;
  if (s.mode === 'CHASE' && s.target !== null) {
    const p = inp.players.find((q) => q.id === s.target);
    if (p && targetable(s, p) && sees(s, p, v, true)) seen = p;
  }
  if (!seen) {
    let bestD = Infinity;
    for (const p of inp.players) {
      if (!targetable(s, p) || !sees(s, p, v, false)) continue;
      const d = dist(s.pos, p.pos);
      if (d < bestD) { seen = p; bestD = d; }
    }
  }

  if (seen) {
    if (s.mode !== 'CHASE') ev.push({ t: 'say', key: 'chaseStart' });
    if (seen.id !== s.target) s.chaseS = 0;
    s.mode = 'CHASE'; s.target = seen.id; s.searchLeft = null; s.suspectAt = null;
    s.lastSeen = { floor: seen.floor, pos: { ...seen.pos } };
    s.chaseS += dt;
    if (s.chaseS >= CHASER.MAX_CHASE_SAME_S - EPS) {            // 공정성: 같은 대상 20초 → 포기
      s.ignore[seen.id] = s.t + CHASER.GIVE_UP_IGNORE_S;
      enterPatrol(s);
    } else {
      s.tasks = [go(s.lastSeen, true)];
    }
  } else if (s.mode === 'CHASE') {                                // 놓쳤다 → 놓친 지점으로 달려가 수색
    ev.push({ t: 'say', key: 'lost' });
    s.mode = 'SEARCH'; s.searchLeft = null;
    s.tasks = s.lastSeen ? [go(s.lastSeen, true), { k: 'arm' }] : [{ k: 'arm' }];
  }

  // 2) 청각: 추격 중이 아니면 들린 곳(가장 가까운 소리)을 확인하러 간다
  if (s.mode !== 'CHASE') {
    const n = heard(s, inp);
    const same = n && s.mode === 'SUSPECT' && s.suspectAt && dist(s.suspectAt.pos, n.pos) <= CHASER.SAME_SPOT;
    if (n && !same) {
      if (s.mode !== 'SUSPECT') ev.push({ t: 'say', key: 'suspect' });
      s.mode = 'SUSPECT'; s.suspectAt = n; s.searchLeft = null;
      const r = roomAt(v.fl, n.pos);
      s.tasks = [go(n, false), { k: 'look', left: CHASER.SUSPECT_LOOK_S }, ...(r ? [{ k: 'tidy', roomId: r.id } as const] : [])];
    }
    noticeTraces(s, v);
  }

  // 3) 계획·실행
  if (!s.door && s.tasks.length === 0) plan(s, inp.layout, inp.players);
  runTasks(s, inp, objs, ev);

  // 4) 잡기: 1.2m 안 + 벽·창·닫힌 문에 가리지 않음(이번 틱 이동·문 열기 반영, 창 엿보기 없음)
  if (s.mode === 'CHASE' && s.target !== null) {
    const p = inp.players.find((q) => q.id === s.target);
    if (p && p.floor === s.floor && targetable(s, p) && dist(s.pos, p.pos) <= CHASER.CATCH_DIST
      && !segmentsBlock(makeView(getFloor(inp.layout, s.floor), withEvents(objs, ev)).walls, s.pos, p.pos)) {
      ev.push({ t: 'caught', id: p.id }, { t: 'say', key: 'caught' });
      enterPatrol(s);
      s.door = null; s.stuckS = 0;
      s.yaw = Math.atan2(p.pos.z - s.pos.z, p.pos.x - s.pos.x);
      s.pauseS = CHASER.CATCH_PAUSE_S;
    }
  }

  // 5) 끼임 방지
  unstick(s, startPos, dt);
  return { state: s, events: ev };
}

/** 걷기 작업 중인데 STUCK_S 동안 제자리면 계획을 버린다 */
function unstick(s: ChaserState, startPos: Vec2, dt: number): void {
  const walking = !s.door && s.tasks[0]?.k === 'go';
  s.stuckS = walking && dist(startPos, s.pos) < EPS ? s.stuckS + dt : 0;
  if (s.stuckS > CHASER.STUCK_S) { s.tasks = []; s.stuckS = 0; }
}

/** 낮(DAY): 인사 받기 → 달리는 학생 꾸중(LINE_GAP_S 에 한 번) → 그 층 순찰. 시야·청각·흔적·잡기 없음 */
function stepDay(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, ev: ChaserEvent[]): void {
  for (const id of inp.greet ?? []) {
    const p = inp.players.find((q) => q.id === id);
    if (!p || p.floor !== s.floor || p.state !== 'free' || dist(p.pos, s.pos) > CHASER.GREET_DIST) continue;
    s.yaw = Math.atan2(p.pos.z - s.pos.z, p.pos.x - s.pos.x);
    s.pauseS = CHASER.DAY_BOW_S; s.stuckS = 0;
    ev.push({ t: 'daySay', key: 'dayBow', to: p.id });
    return;
  }
  if (s.t - s.sayAt >= CHASER.LINE_GAP_S - EPS) {
    let walls: Segment[] | null = null, best: ChaserPlayer | null = null, bestD = Infinity;
    for (const p of inp.players) {
      if (!p.run || p.state !== 'free' || p.floor !== s.floor) continue;
      const d = dist(p.pos, s.pos);
      if (d > CHASER.DAY_SCOLD_DIST || d >= bestD) continue;
      walls ??= makeView(getFloor(inp.layout, s.floor), objs).walls;
      if (!segmentsBlock(walls, s.pos, p.pos)) { best = p; bestD = d; }
    }
    if (best) { ev.push({ t: 'daySay', key: 'dayRun', to: best.id }); s.sayAt = s.t; }
  }
  const startPos = { ...s.pos };
  if (!s.door && s.tasks.length === 0) plan(s, inp.layout, inp.players);
  runTasks(s, inp, objs, ev);
  unstick(s, startPos, inp.dt);
}
