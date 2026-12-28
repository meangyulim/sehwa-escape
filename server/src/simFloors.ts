// 여러 층 추격 시뮬레이션(T3-2, GDD 5절 P-24 목표): 봇 30명 · RULES.GAME_MIN 분 · 건물 전체.
// 목표: 학생 1인당 잡힘 1~3회, 긴장 공백(교무부장님이 내 층에 없는 연속 시간) 중앙값 ≤ 240초, 끼임 0.
// 순수 함수 — 서버 방 루프 없이 두뇌(stepChaser)만 돌린다. 실행: npx tsx server/scripts/sim-floors.ts --games 5 --seed 1
// 봇 단순화: 문은 통과한다(교무부장님만 문을 연다), 퍼즐 대신 방에서 10~40초 머문다, 구출 없이 60초 뒤 스스로 일어난다.
// 퍼즐 앞 서 있기(T4-6, P-25): standS > 0 이면 방을 고를 때 standRate 확률로 퍼즐 방(data/puzzles.json)에 가서 standS 초 서 있는다 — 숨지 않고, 쫓길 때만 달아난다.
// 숨기(T3-69): 그 방의 은신처(정원 안)에만, 교무부장님 눈에 안 보일 때만 숨는다(은신처 앞으로 바로 옮김). 은신처가 없는 방에서는 숨지 않는다.
//  쫓기다 따돌린 봇 절반(hideRoll)은 달아나는 길에 은신처 있는 방을 지나면 거기 숨는다 — 수색 중 열기(②)가 실제로 일어나게.
// 틴트 봐주기(T5-34, GDD 4-2 지표): tint > 0 이면 그 비율의 봇이 틴트를 바르고 시작한다(시야 +STYLE.SIGHT.TINT). 틴트 채 잡히면 교무실 대신
//  그 자리에서 STYLE.WIPE_S 서 있고(무적 + RESCUE_GRACE_S) 틴트가 지워진다. retint(기본 true)면 다 닦은 뒤 봐주기가 남는 한 거울에서 곧바로
//  다시 바른 것으로 친다(봐주기를 가장 많이 쓰는 쪽 = 교무실행이 가장 적은 쪽). 잡힘 사건 = 교무실행 + 봐주기.
import { CHASER, DIFFICULTY, NET, PLAYER, RULES, STYLE, type Difficulty } from '@sehwa/shared/constants';
import { STYLE_BIT } from '@sehwa/shared/protocol';
import { FLOOR_INDEX, findPath, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import type { FloorId, ObjState, Vec2 } from '@sehwa/shared/types';
import { chaserSees, createChaser, stepChaser, type ChaserNoise, type ChaserPlayer, type ChaserState } from './chaser';
import { BUILDING, LAYOUT, PUZZLES, START_ROOMS } from './data';
import { canSpare } from './style';
import { SRV } from './tuning';

const DT = 1 / NET.TICK_HZ;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** 같은 문을 이 시간 안에 이만큼 다시 열면 왕복 끼임으로 본다(순찰·수색으로 가끔 다시 여는 것은 넘지 않는다) */
const LOOP_WINDOW_S = 60, LOOP_OPENS = 4;

export interface SimOptions {
  bots?: number; minutes?: number; difficulty?: Difficulty;   // difficulty 기본 'normal'(T3-28)
  standS?: number;      // 퍼즐 앞 서 있는 시간(초). 0(기본)이면 끔 — T4-6
  standRate?: number;   // 다음 방을 고를 때 퍼즐 방을 고를 확률(기본 0.5)
  tint?: number;        // 틴트를 바르고 시작하는 봇 비율 0~1(기본 0) — T5-34
  retint?: boolean;     // 봐주기로 닦은 뒤 봐주기가 남으면 곧바로 다시 바름(기본 true)
}
export interface SimResult {
  seed: number; bots: number; seconds: number;
  catchesPerBot: number;          // 학생 1인당 잡힘 사건(교무실행 + 봐주기, T5-34)
  officePerBot: number;           // 그중 교무실행
  sparesPerBot: number;           // 그중 틴트 봐주기(그 자리에서 닦고 풀려남)
  hideCatchesPerBot: number;      // 그중 은신처에서 데려간 잡힘(T3-69)
  standCatchesPerBot: number;     // 그중 퍼즐 앞에 서 있다가(또는 거기서 쫓겨 달아나다) 잡힘(T4-6)
  stands: number;                 // 퍼즐 앞 서 있기 시작 횟수(판 합계)
  opens: { seen: number; search: number };   // 은신처 열기 시작 횟수(본 은신처 ① / 수색 ②)
  gaps: number[];                 // 긴장 공백 구간(초) 전부
  gapMedian: number;
  stuckSeconds: number;           // 끼임 시간 합: 걷기 작업 중 STUCK_S 넘게 제자리(실패로 작업이 매 틱 버려져도) + 문 왕복(doorLoopSeconds)
  doorLoopSeconds: number;        // 같은 문을 LOOP_WINDOW_S 안에 LOOP_OPENS 번 넘게 다시 연 왕복 구간(T3-10 ②, 1f-admin)
  loopDoors: Record<string, number>;   // 문별 왕복 끼임(초) — 어느 문인지 찾기용(T5-59)
  floorTime: Partial<Record<FloorId, number>>;   // 교무부장님이 층마다 있던 시간(초)
}

interface Bot extends ChaserPlayer {
  route: PathPoint[]; wait: number; fleeing: boolean; hideRoll: boolean; stamina: number;
  releaseAt: number; immuneUntil: number; catches: number; gapStart: number | null;
  spares: number; spareUntil: number;   // 틴트 봐주기 쓴 수·그 자리에서 닦기가 끝나는 시각(T5-34)
  toPuzzle: boolean;     // 퍼즐 방으로 가는 중이거나 그 앞에 서 있는 중
  fromPuzzle: boolean;   // 퍼즐 앞에서 쫓겨 달아나는 중(잡힘 집계용)
}

function mulberry(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROOMS = LAYOUT.floors.flatMap((f) => f.rooms.filter((r) => r.doors.length && r.type !== 'locked' && r.type !== 'elevator'));
const FLOOR_IDS = LAYOUT.floors.map((f) => f.id).sort((a, b) => FLOOR_INDEX[a] - FLOOR_INDEX[b]);
const HOLD_ROOM = getRoom(LAYOUT, BUILDING.holdRoomId)!;
/** 퍼즐이 놓인 방(시작 교실 사물함 '@start' 는 조별 시작 교실, 동시 스위치는 두 방) */
const PUZZLE_ROOMS = [...new Set(PUZZLES.flatMap((p) => p.syncRoomIds ?? (p.roomId === '@start' ? START_ROOMS : [p.roomId])))]
  .map((id) => ROOMS.find((r) => r.id === id)).filter((r): r is (typeof ROOMS)[number] => !!r);
const SPOTS = LAYOUT.floors.flatMap((f) => f.hideSpots.map((h) => ({ ...h, floor: f.id, def: f.objects.find((o) => o.id === h.id)! })));

/** 봇이 있는 방의 은신처 중 자리가 남은 가장 가까운 곳에 숨는다 — 교무부장님에게 보이는 중이면 숨지 않는다. 숨었으면 true */
function tryHide(b: Bot, bots: readonly Bot[], c: ChaserState, objs: ReadonlyMap<string, ObjState>, t: number, hid: number[]): boolean {
  const room = ROOMS.find((r) => r.floor === b.floor && b.pos.x > r.rect.x0 && b.pos.x < r.rect.x1 && b.pos.z > r.rect.z0 && b.pos.z < r.rect.z1);
  if (!room) return false;
  const spot = SPOTS.filter((h) => h.roomId === room.id && bots.filter((q) => q.state === 'hidden' && q.hide === h.id).length < h.capacity)
    .sort((a, q) => dist(a.pos, b.pos) - dist(q.pos, b.pos))[0];
  if (!spot || chaserSees(LAYOUT, c, { ...b, state: 'free' }, objs)) return false;
  b.pos = { x: spot.pos.x + spot.def.dir.x * 0.5, z: spot.pos.z + spot.def.dir.z * 0.5 };
  b.state = 'hidden'; b.hide = spot.id; b.hideAt = t; hid.push(b.id);
  return true;
}
const unhide = (b: Bot) => { if (b.state === 'hidden') { b.state = 'free'; delete b.hide; } };

function pickRoom(rnd: () => number, floor: FloorId): PathPoint {
  const i = FLOOR_IDS.indexOf(floor);
  const r = rnd();
  const f = r < 0.7 ? floor : FLOOR_IDS[Math.max(0, Math.min(FLOOR_IDS.length - 1, i + (r < 0.9 ? -1 : 1)))]!;   // 대체로 아래로 내려간다
  const list = ROOMS.filter((q) => q.floor === f);
  const room = list[Math.floor(rnd() * list.length)] ?? ROOMS[0]!;
  return { floor: room.floor, pos: roomCenter(room) };
}

/** 퍼즐 방 하나: 70% 같은 층(있으면), 아니면 아무 퍼즐 방 */
function pickPuzzle(rnd: () => number, floor: FloorId): PathPoint | null {
  const here = PUZZLE_ROOMS.filter((q) => q.floor === floor);
  const list = here.length && rnd() < 0.7 ? here : PUZZLE_ROOMS;
  const room = list[Math.floor(rnd() * list.length)];
  return room ? { floor: room.floor, pos: roomCenter(room) } : null;
}

function route(b: Bot, to: PathPoint): void {
  b.route = (findPath(LAYOUT, { floor: b.floor, pos: b.pos }, to) ?? []).slice(1).map((q) => ({ floor: q.floor, pos: { ...q.pos } }));
}

/** 쫓기면: 교무부장님에게서 먼 방(같은 층 또는 계단으로 위·아래층)으로 달린다 */
function flee(b: Bot, c: ChaserState, rnd: () => number): void {
  const opts = ROOMS.filter((r) => Math.abs(FLOOR_INDEX[r.floor] - FLOOR_INDEX[b.floor]) <= 1)
    .map((r) => ({ floor: r.floor, pos: roomCenter(r) }))
    .filter((p) => p.floor !== c.floor || dist(p.pos, c.pos) > dist(b.pos, c.pos) + 8);
  if (!opts.length) return;
  const atPuzzle = b.toPuzzle && !b.route.length;
  route(b, opts[Math.floor(rnd() * opts.length)]!);
  b.fleeing = true; b.wait = 0; b.hideRoll = rnd() < 0.5;
  b.fromPuzzle = atPuzzle; b.toPuzzle = false;
}

function move(b: Bot, speed: number): void {
  let budget = speed * DT;
  while (budget > 1e-6 && b.route.length) {
    const wp = b.route[0]!, d = dist(b.pos, wp.pos);
    if (d <= budget) { b.pos = { ...wp.pos }; b.floor = wp.floor; b.route.shift(); budget -= d; }
    else { b.pos = { x: b.pos.x + ((wp.pos.x - b.pos.x) / d) * budget, z: b.pos.z + ((wp.pos.z - b.pos.z) / d) * budget }; budget = 0; }
  }
}

export function simulate(seed: number, opts: SimOptions = {}): SimResult {
  const rnd = mulberry(seed);
  const n = opts.bots ?? 30, seconds = (opts.minutes ?? RULES.GAME_MIN) * 60;
  const tune = DIFFICULTY[opts.difficulty ?? 'normal'];
  const standS = opts.standS ?? 0, standRate = opts.standRate ?? 0.5;
  const tint = opts.tint ?? 0, retint = opts.retint ?? true;
  const bots: Bot[] = Array.from({ length: n }, (_, i) => {
    const r = getRoom(LAYOUT, SRV.NIGHT_ROOMS[i % SRV.NIGHT_ROOMS.length]!)!;
    const c = roomCenter(r);
    return { id: i + 1, floor: r.floor, pos: { x: c.x, z: c.z + (rnd() - 0.5) * 3 }, state: 'free', route: [], wait: rnd() * 20, fleeing: false, hideRoll: false,
      stamina: tune.STAMINA_S, releaseAt: 0, immuneUntil: 0, catches: 0, gapStart: null, toPuzzle: false, fromPuzzle: false,
      spares: 0, spareUntil: -1, ...(i < Math.round(n * tint) ? { style: STYLE_BIT.TINT } : {}) };
  });
  let c = createChaser(HOLD_ROOM.floor, roomCenter(HOLD_ROOM), seed, 0, 'PATROL', 'main', tune);
  const objs = new Map<string, ObjState>();
  const gaps: number[] = [];
  const floorTime: Partial<Record<FloorId, number>> = {};
  let stuck = 0, still = 0, loopS = 0, hideCatches = 0, standCatches = 0, stands = 0, opensSeen = 0, opensSearch = 0;
  const opens = new Map<string, number[]>();   // 교무부장님이 연 문 → 연 시각들(LOOP_WINDOW_S 안)
  const loopDoors: Record<string, number> = {};
  const ticks = Math.round(seconds / DT);
  for (let k = 0; k < ticks; k++) {
    const t = k * DT;
    // 봇
    const noises: ChaserNoise[] = [];
    const hid: number[] = [];
    for (const b of bots) {
      if (b.spareUntil >= 0) {   // 봐주기: 그 자리에서 닦는 중
        if (t < b.spareUntil) continue;
        b.spareUntil = -1;
        b.style = (b.style ?? 0) & ~STYLE_BIT.TINT;
        if (retint && b.spares < STYLE.SPARE_MAX) b.style |= STYLE_BIT.TINT;   // 거울에서 다시 바름
      }
      if (b.state === 'caught') {
        if (t >= b.releaseAt) {
          b.state = 'free'; b.immuneUntil = t + CHASER.RESCUE_GRACE_S;
          b.floor = HOLD_ROOM.floor; b.pos = roomCenter(HOLD_ROOM); b.route = []; b.wait = 0;
        }
        continue;
      }
      const chased = c.mode === 'CHASE' && c.target === b.id;
      if (chased && !b.fleeing) { unhide(b); flee(b, c, rnd); }
      if (b.fleeing && !chased && b.hideRoll && tryHide(b, bots, c, objs, t, hid)) { b.route = []; b.fleeing = false; b.run = false; b.wait = 8 + rnd() * 10; continue; }
      if (b.fleeing && !chased && c.mode !== 'SEARCH') b.fleeing = false;
      const running = b.fleeing && b.stamina > 0 && b.route.length > 0;
      b.stamina = running ? b.stamina - DT : Math.min(tune.STAMINA_S, b.stamina + (DT * tune.STAMINA_S) / tune.STAMINA_REGEN_S);
      b.run = running;
      if (b.route.length) { unhide(b); move(b, running ? PLAYER.RUN : PLAYER.WALK); continue; }
      if (b.fleeing) { b.fleeing = false; b.fromPuzzle = false; if (rnd() < 0.5) tryHide(b, bots, c, objs, t, hid); b.wait = 8 + rnd() * 10; continue; }
      b.wait -= DT;
      if (b.wait <= 0) {
        b.toPuzzle = false;
        const p = standS > 0 && rnd() < standRate ? pickPuzzle(rnd, b.floor) : null;
        if (p) { route(b, p); b.toPuzzle = true; b.wait = standS; stands++; continue; }   // 퍼즐 앞에서는 숨지 않는다
        route(b, pickRoom(rnd, b.floor)); b.wait = 10 + rnd() * 30; if (rnd() < 0.25 && !b.route.length) tryHide(b, bots, c, objs, t, hid);
      }
    }
    // 교무부장님
    const players: ChaserPlayer[] = bots.map((b) => ({ id: b.id, floor: b.floor, pos: b.pos, state: b.state, run: b.run, immune: t < b.immuneUntil,
      ...(b.state === 'hidden' && b.hide ? { hide: b.hide, hideAt: b.hideAt } : {}),
      ...(b.style ? { style: b.style } : {}), ...(canSpare(b.style ?? 0, b.spares) ? { spare: true } : {}) }));
    const elapsed = t / (RULES.GAME_MIN * 60);
    const prevPos = c.pos, prevTask = c.tasks[0]?.k, prevMode = c.mode;
    const r = stepChaser(c, { layout: LAYOUT, players, noises, objs, dt: DT, hid, speedMul: 1 + tune.SPEEDUP_MAX * Math.min(1, elapsed),
      avoid: t < CHASER.OPENING_S ? SRV.NIGHT_FLOOR : undefined });
    c = r.state;
    for (const e of r.events) {
      if (e.t === 'obj') {
        if (e.state === 'open' && objs.get(e.id) !== 'open') {
          const l = (opens.get(e.id) ?? []).filter((x) => t - x <= LOOP_WINDOW_S);
          if (l.length >= LOOP_OPENS - 1) { loopS += t - l[l.length - 1]!; loopDoors[e.id] = (loopDoors[e.id] ?? 0) + t - l[l.length - 1]!; }   // 왕복 한 번(직전에 연 뒤로)을 끼임으로
          l.push(t); opens.set(e.id, l);
        }
        objs.set(e.id, e.state);
      }
      else if (e.t === 'hideOpen' && e.step === 'start') { if (e.why === 'seen') opensSeen++; else opensSearch++; }
      else if (e.t === 'caught') {
        const b = bots.find((q) => q.id === e.id)!;
        if (e.line === 'foundHide') hideCatches++;
        if (canSpare(b.style ?? 0, b.spares)) {   // 틴트 봐주기(T5-34): 그 자리에서 WIPE_S, 무적, 교무실 안 감
          unhide(b); b.spares++; b.spareUntil = t + STYLE.WIPE_S; b.immuneUntil = b.spareUntil + CHASER.RESCUE_GRACE_S;
          b.route = []; b.fleeing = false; b.run = false; b.toPuzzle = false; b.fromPuzzle = false; b.wait = 0;
          continue;
        }
        if ((b.toPuzzle && !b.route.length) || b.fromPuzzle) standCatches++;
        b.state = 'caught'; delete b.hide; b.catches++; b.route = []; b.fleeing = false; b.toPuzzle = false; b.fromPuzzle = false; b.releaseAt = t + RULES.SELF_RELEASE_S;
        b.floor = HOLD_ROOM.floor; b.pos = roomCenter(HOLD_ROOM);
      }
    }
    floorTime[c.floor] = (floorTime[c.floor] ?? 0) + DT;
    // 끼임: 걷기 작업 중(또는 작업이 없어 매 틱 새로 세우는 중) 제자리 — 문 여는 중·멈춤·둘러보기·되돌리기 제외
    const idle = prevTask === undefined || prevTask === 'go' || prevTask === 'tidy' || prevTask === 'shut';
    const walking = idle && c.mode === prevMode && c.mode !== 'DAY' && !c.door && c.pauseS <= 0 && c.tasks[0]?.k !== 'look' && c.tasks[0]?.k !== 'revert'
      && dist(prevPos, c.pos) < 1e-6;
    still = walking ? still + DT : 0;
    if (still > CHASER.STUCK_S) stuck += DT;
    // 긴장 공백: 자유로운(숨은 포함) 봇이 교무부장님과 다른 층에 있는 연속 시간
    for (const b of bots) {
      const away = (b.state === 'free' || b.state === 'hidden') && b.floor !== c.floor;
      if (away && b.gapStart === null) b.gapStart = t;
      else if (!away && b.gapStart !== null) { gaps.push(t - b.gapStart); b.gapStart = null; }
    }
  }
  for (const b of bots) if (b.gapStart !== null) gaps.push(seconds - b.gapStart);
  const sorted = [...gaps].sort((a, b) => a - b);
  const gapMedian = sorted.length ? sorted[Math.floor(sorted.length / 2)]! : 0;
  const office = bots.reduce((s, b) => s + b.catches, 0), spared = bots.reduce((s, b) => s + b.spares, 0);
  return { seed, bots: n, seconds, catchesPerBot: (office + spared) / n, officePerBot: office / n, sparesPerBot: spared / n, hideCatchesPerBot: hideCatches / n, standCatchesPerBot: standCatches / n, stands, opens: { seen: opensSeen, search: opensSearch }, gaps, gapMedian, stuckSeconds: stuck + loopS, doorLoopSeconds: loopS, loopDoors, floorTime };
}
