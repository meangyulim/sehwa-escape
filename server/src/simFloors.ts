// 여러 층 추격 시뮬레이션(T3-2, GDD 5절 P-24 목표): 봇 30명 · 27분 · 건물 전체.
// 목표: 학생 1인당 잡힘 1~3회, 긴장 공백(교무부장님이 내 층에 없는 연속 시간) 중앙값 ≤ 240초, 끼임 0.
// 순수 함수 — 서버 방 루프 없이 두뇌(stepChaser)만 돌린다. 실행: npx tsx server/scripts/sim-floors.ts --games 5 --seed 1
// 봇 단순화: 문은 통과한다(교무부장님만 문을 연다), 퍼즐 대신 방에서 10~40초 머문다, 구출 없이 60초 뒤 스스로 일어난다.
import { CHASER, NET, PLAYER, RULES } from '@sehwa/shared/constants';
import { FLOOR_INDEX, findPath, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import type { FloorId, ObjState, Vec2 } from '@sehwa/shared/types';
import { createChaser, stepChaser, type ChaserNoise, type ChaserPlayer, type ChaserState } from './chaser';
import { BUILDING, LAYOUT } from './data';
import { SRV } from './tuning';

const DT = 1 / NET.TICK_HZ;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

export interface SimOptions { bots?: number; minutes?: number }
export interface SimResult {
  seed: number; bots: number; seconds: number;
  catchesPerBot: number;          // 학생 1인당 잡힘
  gaps: number[];                 // 긴장 공백 구간(초) 전부
  gapMedian: number;
  stuckSeconds: number;           // 걷기 작업 중 STUCK_S 넘게 제자리였던 시간 합
  floorTime: Partial<Record<FloorId, number>>;   // 교무부장님이 층마다 있던 시간(초)
}

interface Bot extends ChaserPlayer {
  route: PathPoint[]; wait: number; fleeing: boolean; stamina: number;
  releaseAt: number; immuneUntil: number; catches: number; gapStart: number | null;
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

function pickRoom(rnd: () => number, floor: FloorId): PathPoint {
  const i = FLOOR_IDS.indexOf(floor);
  const r = rnd();
  const f = r < 0.7 ? floor : FLOOR_IDS[Math.max(0, Math.min(FLOOR_IDS.length - 1, i + (r < 0.9 ? -1 : 1)))]!;   // 대체로 아래로 내려간다
  const list = ROOMS.filter((q) => q.floor === f);
  const room = list[Math.floor(rnd() * list.length)] ?? ROOMS[0]!;
  return { floor: room.floor, pos: roomCenter(room) };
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
  route(b, opts[Math.floor(rnd() * opts.length)]!);
  b.fleeing = true; b.wait = 0;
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
  const bots: Bot[] = Array.from({ length: n }, (_, i) => {
    const r = getRoom(LAYOUT, SRV.NIGHT_ROOMS[i % SRV.NIGHT_ROOMS.length]!)!;
    const c = roomCenter(r);
    return { id: i + 1, floor: r.floor, pos: { x: c.x, z: c.z + (rnd() - 0.5) * 3 }, state: 'free', route: [], wait: rnd() * 20, fleeing: false,
      stamina: PLAYER.STAMINA_S, releaseAt: 0, immuneUntil: 0, catches: 0, gapStart: null };
  });
  let c = createChaser(HOLD_ROOM.floor, roomCenter(HOLD_ROOM), seed);
  const objs = new Map<string, ObjState>();
  const gaps: number[] = [];
  const floorTime: Partial<Record<FloorId, number>> = {};
  let stuck = 0, still = 0;
  const ticks = Math.round(seconds / DT);
  for (let k = 0; k < ticks; k++) {
    const t = k * DT;
    // 봇
    const noises: ChaserNoise[] = [];
    for (const b of bots) {
      if (b.state === 'caught') {
        if (t >= b.releaseAt) {
          b.state = 'free'; b.immuneUntil = t + CHASER.RESCUE_GRACE_S;
          b.floor = HOLD_ROOM.floor; b.pos = roomCenter(HOLD_ROOM); b.route = []; b.wait = 0;
        }
        continue;
      }
      const chased = c.mode === 'CHASE' && c.target === b.id;
      if (chased && !b.fleeing) { if (b.state === 'hidden') b.state = 'free'; flee(b, c, rnd); }
      if (b.fleeing && !chased && c.mode !== 'SEARCH') b.fleeing = false;
      const running = b.fleeing && b.stamina > 0 && b.route.length > 0;
      b.stamina = running ? b.stamina - DT : Math.min(PLAYER.STAMINA_S, b.stamina + (DT * PLAYER.STAMINA_S) / PLAYER.STAMINA_REGEN_S);
      b.run = running;
      if (b.route.length) { if (b.state === 'hidden') b.state = 'free'; move(b, running ? PLAYER.RUN : PLAYER.WALK); continue; }
      if (b.fleeing) { b.fleeing = false; if (rnd() < 0.5) b.state = 'hidden'; b.wait = 8 + rnd() * 10; continue; }
      b.wait -= DT;
      if (b.wait <= 0) { route(b, pickRoom(rnd, b.floor)); b.wait = 10 + rnd() * 30; if (rnd() < 0.25 && !b.route.length) b.state = 'hidden'; }
    }
    // 교무부장님
    const players: ChaserPlayer[] = bots.map((b) => ({ id: b.id, floor: b.floor, pos: b.pos, state: b.state, run: b.run, immune: t < b.immuneUntil }));
    const elapsed = t / (RULES.GAME_MIN * 60);
    const prevPos = c.pos, prevTask = c.tasks[0]?.k;
    const r = stepChaser(c, { layout: LAYOUT, players, noises, objs, dt: DT, speedMul: 1 + CHASER.SPEEDUP_MAX * Math.min(1, elapsed),
      avoid: t < CHASER.OPENING_S ? SRV.NIGHT_FLOOR : undefined });
    c = r.state;
    for (const e of r.events) {
      if (e.t === 'obj') objs.set(e.id, e.state);
      else if (e.t === 'caught') {
        const b = bots.find((q) => q.id === e.id)!;
        b.state = 'caught'; b.catches++; b.route = []; b.fleeing = false; b.releaseAt = t + RULES.SELF_RELEASE_S;
        b.floor = HOLD_ROOM.floor; b.pos = roomCenter(HOLD_ROOM);
      }
    }
    floorTime[c.floor] = (floorTime[c.floor] ?? 0) + DT;
    // 끼임: 걷기 작업 중 제자리(문 여는 중·멈춤 제외)
    const walking = prevTask === 'go' && !c.door && c.pauseS <= 0 && dist(prevPos, c.pos) < 1e-6;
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
  return { seed, bots: n, seconds, catchesPerBot: bots.reduce((s, b) => s + b.catches, 0) / n, gaps, gapMedian, stuckSeconds: stuck, floorTime };
}
