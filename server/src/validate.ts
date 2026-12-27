// 입력 검증 — 순수 함수만. 클라가 보낸 값은 여기를 거쳐야 방 상태에 들어간다 (CONTRACTS 4절).
import { readLook } from '@sehwa/shared/look';
import { DIFFICULTIES, PLAYER, RULES, TEAM_NAME_MAX, type Difficulty } from '@sehwa/shared/constants';
import type { ObjAction, FloorId, FloorLayout, Rect, Segment, Vec2, InteractableDef } from '@sehwa/shared/types';
import { FLOOR_INDEX, segmentsBlock } from '@sehwa/shared/layout';
import type { C2S } from '@sehwa/shared/protocol';
import { hasBadWord } from './badwords';
import { SRV } from './tuning';

// ---------------- 메시지 모양 ----------------
const FLOOR_IDS = Object.keys(FLOOR_INDEX) as FloorId[];
const ACTIONS: readonly ObjAction[] = ['open', 'close', 'on', 'off', 'pickup', 'eat', 'press'];
const ADMIN_CMDS = ['start', 'pause', 'resume', 'end', 'kick', 'bar', 'unbar', 'new', 'teams', 'mode', 'difficulty', 'rooms', 'hold', 'open', 'finish', 'class', 'clear'] as const;

type Obj = Record<string, unknown>;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isBit = (v: unknown): v is 0 | 1 => v === 0 || v === 1;
const isLevel = (v: unknown): v is Difficulty => typeof v === 'string' && (DIFFICULTIES as readonly string[]).includes(v);
const isFloor = (v: unknown): v is FloorId => typeof v === 'string' && (FLOOR_IDS as string[]).includes(v);

/** 받은 JSON 이 C2S 모양이면 그 값(필요한 필드만 복사), 아니면 null. 숫자 범위·권한은 방에서 따로 본다. */
export function parseC2S(raw: unknown): C2S | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Obj;
  switch (m.t) {
    case 'hello': {
      if ((m.room !== undefined && !isStr(m.room, 8)) || !isStr(m.name, 64)) return null;   // room: 옛 클라 호환, 무시(T3-17)
      if (m.role !== 'student' && m.role !== 'teacher') return null;
      if (m.token !== undefined && !isStr(m.token, 64)) return null;
      if (m.pin !== undefined && !isStr(m.pin, 64)) return null;
      if (m.mode !== undefined && m.mode !== 'shared' && m.mode !== 'separate' && m.mode !== 'free') return null;
      if (m.teams !== undefined && !isInt(m.teams)) return null;
      if ((m.device !== undefined && !isStr(m.device, 40)) || (m.pass !== undefined && !isStr(m.pass, 128)) || (m.keep !== undefined && typeof m.keep !== 'boolean')) return null;
      return { t: 'hello', name: m.name, role: m.role, token: m.token as string | undefined, pin: m.pin as string | undefined, mode: m.mode as 'shared' | 'separate' | 'free' | undefined, teams: m.teams as number | undefined,
        ...(m.device ? { device: m.device as string } : {}), ...(m.keep === true ? { keep: true as const } : {}), ...(m.pass ? { pass: m.pass as string } : {}), ...(m.screen === true ? { screen: true as const } : {}) };
    }
    case 'team':
      return isInt(m.team) ? { t: 'team', team: m.team } : null;
    case 'makeTeam':
      return isStr(m.name, 40) && isLevel(m.level) && (m.team === undefined || isInt(m.team)) ? { t: 'makeTeam', name: m.name, level: m.level, ...(m.team !== undefined ? { team: m.team as number } : {}) } : null;
    case 'editTeam':
      if (!isInt(m.team) || (m.name !== undefined && !isStr(m.name, 40)) || (m.level !== undefined && !isLevel(m.level))) return null;
      return { t: 'editTeam', team: m.team, ...(m.name !== undefined ? { name: m.name as string } : {}), ...(m.level !== undefined ? { level: m.level as Difficulty } : {}) };
    case 'go': return { t: 'go' };   // 자유롭게 하는 수업(T5-143)
    case 'back': return typeof m.stay === 'boolean' ? { t: 'back', stay: m.stay } : null;
    case 'found': return isStr(m.who, 16) ? { t: 'found', who: m.who } : null;
    case 'load': return isInt(m.pct) && m.pct >= 0 && m.pct <= 100 ? { t: 'load', pct: m.pct } : null;   // 화면 준비(T5-85)
    case 'flash': return typeof m.on === 'boolean' ? { t: 'flash', on: m.on } : null;   // 손전등 켜고 끄기(T5-89)
    case 'look': return readLook(m.look) ? { t: 'look', look: m.look as number } : null;   // 거울 앞에서 고른 모습(T5-118)
    case 'pose':
      if (!isFloor(m.f) || !isNum(m.x) || !isNum(m.z) || !isNum(m.yaw) || !isBit(m.run) || !isBit(m.crouch)) return null;
      return { t: 'pose', f: m.f, x: m.x, z: m.z, yaw: m.yaw, run: m.run, crouch: m.crouch };
    case 'hide':
      return m.spot === null || isStr(m.spot, 64) ? { t: 'hide', spot: m.spot as string | null } : null;
    case 'puzzleOpen':
      return isStr(m.id, 64) ? { t: 'puzzleOpen', id: m.id, ...(m.peek === true ? { peek: true } : {}), ...(m.clue === true ? { clue: true as const } : {}) } : null;
    case 'puzzleTry': {
      if (!isStr(m.id, 64)) return null;
      const a = m.answer;
      const ok = isStr(a, 64)
        || (Array.isArray(a) && a.length <= 32 && (a.every((x) => isStr(x, 64)) || a.every(isInt)));
      return ok ? { t: 'puzzleTry', id: m.id, answer: a as string | string[] | number[] } : null;
    }
    case 'syncPress':
      return isStr(m.id, 64) && isStr(m.roomId, 64) && typeof m.down === 'boolean' ? { t: 'syncPress', id: m.id, roomId: m.roomId, down: m.down } : null;
    case 'rescue':
      return isInt(m.target) && typeof m.hold === 'boolean' ? { t: 'rescue', target: m.target, hold: m.hold } : null;
    case 'standUp': return { t: 'standUp' };
    case 'broadcast': return isFloor(m.floor) ? { t: 'broadcast', floor: m.floor } : null;
    case 'useExit': return { t: 'useExit', ...(typeof m.answer === 'boolean' ? { answer: m.answer } : {}) };
    case 'interact':
      return isStr(m.id, 64) && ACTIONS.includes(m.action as ObjAction) ? { t: 'interact', id: m.id, action: m.action as ObjAction } : null;
    case 'throw':
      return isNum(m.x) && isNum(m.z) ? { t: 'throw', x: m.x, z: m.z } : null;
    case 'land': return { t: 'land' };
    case 'greet': return { t: 'greet' };
    case 'style':   // 멋 부리기(T4-7): 비트 합(0~255 정수), at = 거울(화장실 수도꼭지) 사물 id
      if (!isInt(m.style) || m.style < 0 || m.style > 255 || (m.at !== undefined && !isStr(m.at, 64))) return null;
      return m.at === undefined ? { t: 'style', style: m.style } : { t: 'style', style: m.style, at: m.at as string };
    case 'wipe': return typeof m.hold === 'boolean' ? { t: 'wipe', hold: m.hold } : null;
    case 'watch': {
      const w = m.target;
      if (w === null) return { t: 'watch', target: null };
      if (typeof w !== 'object' || w === undefined || Array.isArray(w)) return null;
      const o = w as Obj, keys = Object.keys(o);
      if (keys.length !== 1) return null;
      if (keys[0] === 'p' && isInt(o.p)) return { t: 'watch', target: { p: o.p } };
      if (keys[0] === 'c' && isInt(o.c)) return { t: 'watch', target: { c: o.c } };
      return null;
    }
    case 'setTeam':
      return isInt(m.id) && isInt(m.team) ? { t: 'setTeam', id: m.id, team: m.team } : null;
    case 'admin': {
      if (!(ADMIN_CMDS as readonly unknown[]).includes(m.cmd)) return null;
      if (m.arg !== undefined && !isStr(m.arg, 64) && !isNum(m.arg)) return null;
      return { t: 'admin', cmd: m.cmd as (typeof ADMIN_CMDS)[number], arg: m.arg as string | number | undefined };
    }
    default: return null;
  }
}

// ---------------- 닉네임 ----------------
/** 공백과, 눈에 안 보이는 한글 채움 문자·점자 빈칸 */
const BLANK = /[\s\u115f\u1160\u3164\uffa0\u2800]+/gu;
/** 공백 제거, 1~8자(코드포인트), 제어문자 없음, 금칙어 없음 → 정리된 이름. 아니면 null. */
export function cleanName(raw: string): string | null {
  const s = raw.normalize('NFC').replace(BLANK, '');
  if (/\p{C}/u.test(s)) return null;
  const n = [...s].length;
  if (n < 1 || n > 8) return null;
  if (hasBadWord(s)) return null;
  return s;
}

/** 조 이름(T5-105): 앞뒤 공백을 떼고 사이 공백은 하나로, TEAM_NAME_MAX 글자까지, 제어문자·금칙어 없음. '' = 이름을 안 지음('N조'). 안 되면 null */
export function cleanTeamName(raw: string, max: number = TEAM_NAME_MAX): string | null {
  const s = raw.normalize('NFC').replace(BLANK, ' ').trim();
  if (/\p{C}/u.test(s) || [...s].length > max) return null;
  return hasBadWord(s.replace(/\s+/gu, '')) ? null : s;
}

// ---------------- 이동 ----------------
/** 서버가 기억하는 한 사람의 마지막 확정 위치와 이동 예산(m).
 *  budget = 달리기 예산(넘으면 되돌림). walk·crouch = 걷기·웅크림 속도 예산: 조용한 자세(run 0·crouch 1)라면서 그보다 빨리 움직이면
 *  자세를 믿지 않는다(T2-5a ④ — 되돌리지는 않고 서버가 달리기로 본다). */
export interface MoveState { f: FloorId; x: number; z: number; t: number; budget: number; walk: number; crouch: number }

export const MAX_SPEED = PLAYER.RUN * SRV.SPEED_SLACK;
export const MAX_BUDGET = MAX_SPEED * SRV.MOVE_BURST_S + SRV.MOVE_BURST_M;
const WALK_SPEED = PLAYER.WALK * SRV.SPEED_SLACK, WALK_BUDGET = WALK_SPEED * SRV.MOVE_BURST_S + SRV.MOVE_BURST_M;
const CROUCH_SPEED = PLAYER.CROUCH * SRV.SPEED_SLACK, CROUCH_BUDGET = CROUCH_SPEED * SRV.MOVE_BURST_S + SRV.MOVE_BURST_M;

export function freshMove(f: FloorId, x: number, z: number, t: number): MoveState {
  return { f, x, z, t, budget: MAX_BUDGET, walk: WALK_BUDGET, crouch: CROUCH_BUDGET };
}

function inRect(r: Rect, p: Vec2, m: number): boolean {
  return p.x >= r.x0 - m && p.x <= r.x1 + m && p.z >= r.z0 - m && p.z <= r.z1 + m;
}
/** 그 방 안(같은 층, 사각형 + slack) */
export function inRoom(pos: { f: FloorId; x: number; z: number }, room: { floor: FloorId; rect: Rect }, slack = 0): boolean {
  return pos.f === room.floor && inRect(room.rect, pos, slack);
}
/** 층을 바꿀 수 있는 자리: 계단실(STAIR_MARGIN) 또는 반층 방(그 층 소속, 계단참 문으로 이어짐) */
const nearStairs = (fl: FloorLayout, p: Vec2) => fl.stairs.some((r) => inRect(r, p, SRV.STAIR_MARGIN))
  || fl.rooms.some((r) => r.dy !== undefined && inRect(r.rect, p, 0));

/** 선분 a→b 가 사각형 r(+m) 안에 있는 구간 [t0, t1](0..1). 안 지나면 null */
function clipRect(r: Rect, a: Vec2, b: Vec2, m: number): [number, number] | null {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [p, q] of [[-dx, a.x - (r.x0 - m)], [dx, r.x1 + m - a.x], [-dz, a.z - (r.z0 - m)], [dz, r.z1 + m - a.z]] as const) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
  }
  return t0 <= t1 ? [t0, t1] : null;
}

/**
 * 층 바꿈 이동(T3-10 ④): 두 층에 다 있는 계단실 안의 한 점 m 에서 층이 바뀐다고 보고, prev→m 은 전 층 벽, m→p 는 새 층 벽에 막히지 않아야 한다.
 * 반층 방 문(아래층 벽에만 뚫림)을 한 pose 안에 층 바꿈과 함께 넘어도 되돌리지 않는다. m 후보는 계단실 안 구간의 양 끝·가운데.
 */
function floorCrossOk(from: FloorLayout, to: FloorLayout, a: Vec2, b: Vec2): boolean {
  const EDGE = 0.02;
  for (const r of from.stairs) {
    if (!to.stairs.some((q) => Math.abs(q.x0 - r.x0) < 0.01 && Math.abs(q.z0 - r.z0) < 0.01)) continue;
    const c = clipRect(r, a, b, SRV.STAIR_MARGIN);
    if (!c) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len === 0) return true;   // 제자리에서 층만 바꿈(계단참)
    const e = Math.min(EDGE / len, (c[1] - c[0]) / 2);
    for (const t of [c[0] + e, (c[0] + c[1]) / 2, c[1] - e]) {
      const m = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      if (!segmentsBlock(from.walls, a, m) && !segmentsBlock(to.walls, m, b)) return true;
    }
  }
  return false;
}

/** 서버가 정한 자세(POSTURE): 보낸 자세가 그 속도로 설명되지 않으면 더 시끄러운 쪽으로 올린다 */
export type Posture = 'stand' | 'run' | 'crouch';
export type MoveVerdict = { ok: true; next: MoveState; posture: Posture } | { ok: false; why: 'speed' | 'wall' | 'floor'; budget: number };

/**
 * pose 하나를 판정한다. 이동 예산 방식: 시간이 지나면 MAX_SPEED 만큼 예산이 쌓이고(상한 MAX_BUDGET), 움직인 거리만큼 쓴다.
 * 같은 층이면 벽(floor.walls)을 가로지르면 안 된다. 층을 바꾸면 위·아래 한 층이고, 두 위치 모두 계단실 안(STAIR_MARGIN) 또는 그 층 반층 방이며
 * 계단실 안 한 점에서 층이 바뀐 것으로 보고 전 층 벽·새 층 벽을 나눠 본다(floorCrossOk). 닫힌 문은 이동 충돌에 넣지 않는다(CONTRACTS 4절: 클라 몫).
 * claim(보낸 run·crouch)이 있으면 걷기·웅크림 예산도 따로 본다: 넘으면 posture 를 올린다(crouch → stand → run).
 */
export function checkMove(floors: ReadonlyMap<FloorId, FloorLayout>, prev: MoveState, f: FloorId, x: number, z: number, now: number,
  claim: { run: boolean; crouch: boolean } = { run: true, crouch: false }): MoveVerdict {
  const dt = Math.max(0, now - prev.t) / 1000;
  const budget = Math.min(MAX_BUDGET, prev.budget + dt * MAX_SPEED);
  const dist = Math.hypot(x - prev.x, z - prev.z);
  if (dist > budget) return { ok: false, why: 'speed', budget };
  const to = floors.get(f);
  if (!to) return { ok: false, why: 'floor', budget };
  const p = { x, z };
  if (f === prev.f) {
    if (dist > 0 && segmentsBlock(to.walls, prev, p)) return { ok: false, why: 'wall', budget };
  } else {
    const from = floors.get(prev.f);
    if (!from || Math.abs(FLOOR_INDEX[f] - FLOOR_INDEX[prev.f]) !== 1 || !nearStairs(from, prev) || !nearStairs(to, p)
      || !floorCrossOk(from, to, prev, p)) {
      return { ok: false, why: 'floor', budget };
    }
  }
  // 조용한 자세 예산: 달리는 중(claim.run)에는 쓰지 않는다(달리다 멈춘 첫 pose 가 걷기 예산을 넘지 않게)
  let walk = Math.min(WALK_BUDGET, prev.walk + dt * WALK_SPEED);
  let crouch = Math.min(CROUCH_BUDGET, prev.crouch + dt * CROUCH_SPEED);
  let posture: Posture = claim.crouch ? 'crouch' : claim.run ? 'run' : 'stand';
  if (posture !== 'run') {
    walk -= dist; crouch -= dist;
    if (posture === 'crouch' && crouch < 0) posture = 'stand';
    if (posture === 'stand' && walk < 0) posture = 'run';
    walk = Math.max(0, walk); crouch = Math.max(0, crouch);
  }
  return { ok: true, next: { f, x, z, t: now, budget: budget - dist, walk, crouch }, posture };
}

// ---------------- 조 정하기 (GDD 3-1) ----------------
export type TeamVerdict = { ok: true } | { ok: false; code: 'notAllowed' | 'full' };

/** 대기 화면 방 카드(GDD 3-1): 1~teams 번 방, 그 방 인원(본인 제외)이 정원(RULES.MAX_PER_TEAM, T5-105) 미만. 자리(위치)는 보지 않는다 — 대기 중에는 위치가 없다 */
export function checkTeam(team: number, teams: number, members: number): TeamVerdict {
  if (!Number.isInteger(team) || team < 1 || team > teams) return { ok: false, code: 'notAllowed' };
  if (members >= RULES.MAX_PER_TEAM) return { ok: false, code: 'full' };
  return { ok: true };
}

/** 교사가 조를 옮길 때(setTeam): 1~teams 조. 정원은 보지 않는다(T3-20 — 실제 수업의 조에 맞추는 용도) */
export function checkTeacherMove(team: number, teams: number): TeamVerdict {
  return Number.isInteger(team) && team >= 1 && team <= teams ? { ok: true } : { ok: false, code: 'notAllowed' };
}

/** 시작 때 조 미정인 사람을 인원이 적은 조부터(같으면 번호 작은 조) 넣는다. counts[i] = i+1조 인원. 순서대로 배정한 조 번호 배열. */
export function autoAssign(counts: readonly number[], unassigned: number): number[] {
  const c = [...counts];
  const out: number[] = [];
  for (let k = 0; k < unassigned; k++) {
    let best = 0;
    for (let i = 1; i < c.length; i++) if (c[i]! < c[best]!) best = i;
    c[best]!++;
    out.push(best + 1);
  }
  return out;
}

// ---------------- 사물·던지기 ----------------
/** 벽 가림을 볼 사물 쪽 점들. 문은 양쪽(방·복도), 벽 사물은 dir(방 안쪽·엘리베이터 버튼은 복도 쪽)으로 REACH_INSET 나온 점, 그 밖은 제자리 */
export function reachPoints(def: InteractableDef): Vec2[] {
  const k = SRV.REACH_INSET, f = { x: def.pos.x + def.dir.x * k, z: def.pos.z + def.dir.z * k };
  switch (def.kind) {
    case 'door': return [f, { x: def.pos.x - def.dir.x * k, z: def.pos.z - def.dir.z * k }];
    case 'lightSwitch': case 'chalk': case 'elevatorCall': return [f];
    default: return [def.pos];
  }
}

/**
 * 같은 층, 사물과 PLAYER.REACH(+여유) 안. walls 를 주면 벽·닫힌 문 너머의 사물은 안 된다(T2-5a ④):
 * reachPoints 중 하나라도 플레이어에서 가리지 않고 보여야 한다. walls 에는 그 사물 자신의 문짝을 넣지 않는다.
 */
export function canReach(pos: { f: FloorId; x: number; z: number }, objFloor: FloorId, def: InteractableDef, walls?: readonly Segment[]): boolean {
  if (pos.f !== objFloor || Math.hypot(pos.x - def.pos.x, pos.z - def.pos.z) > (def.reach ?? PLAYER.REACH) + SRV.REACH_SLACK) return false;
  return !walls || reachPoints(def).some((q) => !segmentsBlock(walls, pos, q));
}

/** THROW_RANGE 안이고, walls 를 주면 벽·닫힌 문을 넘지 않는다(건물 밖으로도 못 던진다) */
export function canThrow(pos: Vec2, target: Vec2, walls?: readonly Segment[]): boolean {
  if (Math.hypot(pos.x - target.x, pos.z - target.z) > PLAYER.THROW_RANGE) return false;
  return !walls || !segmentsBlock(walls, pos, target);
}

// ---------------- 접속 ----------------
/** 연결한 사람의 IP. 터널(cloudflared)은 localhost 에서 들어오므로 그때만 CF-Connecting-IP 를 믿는다(밖에서 직접 온 연결의 헤더는 무시). */
export function clientIp(remote: string | undefined, header: string | string[] | undefined): string {
  const r = remote ?? '';
  const loop = r === '127.0.0.1' || r === '::1' || r === '::ffff:127.0.0.1';
  const h = Array.isArray(header) ? header[0] : header;
  return loop && h && h.length <= 64 ? h.trim() : r;
}
