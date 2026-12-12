// 입력 검증 — 순수 함수만. 클라가 보낸 값은 여기를 거쳐야 방 상태에 들어간다 (CONTRACTS 4절).
import { PLAYER } from '@sehwa/shared/constants';
import type { ObjAction, FloorId, FloorLayout, Layout, Rect, Vec2, InteractableDef } from '@sehwa/shared/types';
import { FLOOR_INDEX, getRoom, segmentsBlock } from '@sehwa/shared/layout';
import type { C2S } from '@sehwa/shared/protocol';
import { hasBadWord } from './badwords';
import { SRV } from './tuning';

// ---------------- 메시지 모양 ----------------
const FLOOR_IDS = Object.keys(FLOOR_INDEX) as FloorId[];
const ACTIONS: readonly ObjAction[] = ['open', 'close', 'on', 'off', 'lower', 'raise', 'push', 'pickup', 'eat', 'press'];
const ADMIN_CMDS = ['start', 'pause', 'resume', 'end', 'kick'] as const;

type Obj = Record<string, unknown>;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isBit = (v: unknown): v is 0 | 1 => v === 0 || v === 1;
const isFloor = (v: unknown): v is FloorId => typeof v === 'string' && (FLOOR_IDS as string[]).includes(v);

/** 받은 JSON 이 C2S 모양이면 그 값(필요한 필드만 복사), 아니면 null. 숫자 범위·권한은 방에서 따로 본다. */
export function parseC2S(raw: unknown): C2S | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Obj;
  switch (m.t) {
    case 'hello': {
      if (!isStr(m.room, 8) || !isStr(m.name, 64)) return null;
      if (m.role !== 'student' && m.role !== 'teacher') return null;
      if (m.token !== undefined && !isStr(m.token, 64)) return null;
      if (m.pin !== undefined && !isStr(m.pin, 64)) return null;
      if (m.mode !== undefined && m.mode !== 'shared' && m.mode !== 'separate') return null;
      if (m.teams !== undefined && !isInt(m.teams)) return null;
      return { t: 'hello', room: m.room, name: m.name, role: m.role, token: m.token as string | undefined, pin: m.pin as string | undefined, mode: m.mode as 'shared' | 'separate' | undefined, teams: m.teams as number | undefined };
    }
    case 'team':
      return isInt(m.team) ? { t: 'team', team: m.team } : null;
    case 'pose':
      if (!isFloor(m.f) || !isNum(m.x) || !isNum(m.z) || !isNum(m.yaw) || !isBit(m.run) || !isBit(m.crouch)) return null;
      return { t: 'pose', f: m.f, x: m.x, z: m.z, yaw: m.yaw, run: m.run, crouch: m.crouch };
    case 'hide':
      return m.spot === null || isStr(m.spot, 64) ? { t: 'hide', spot: m.spot as string | null } : null;
    case 'puzzleOpen':
      return isStr(m.id, 64) ? { t: 'puzzleOpen', id: m.id } : null;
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
    case 'useExit': return { t: 'useExit' };
    case 'interact':
      return isStr(m.id, 64) && ACTIONS.includes(m.action as ObjAction) ? { t: 'interact', id: m.id, action: m.action as ObjAction } : null;
    case 'throw':
      return isNum(m.x) && isNum(m.z) ? { t: 'throw', x: m.x, z: m.z } : null;
    case 'land': return { t: 'land' };
    case 'greet': return { t: 'greet' };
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
/** 공백 제거, 1~8자(코드포인트), 제어문자 없음, 금칙어 없음 → 정리된 이름. 아니면 null. */
export function cleanName(raw: string): string | null {
  const s = raw.replace(/\s+/gu, '');
  if (/\p{C}/u.test(s)) return null;
  const n = [...s].length;
  if (n < 1 || n > 8) return null;
  if (hasBadWord(s)) return null;
  return s;
}

// ---------------- 이동 ----------------
/** 서버가 기억하는 한 사람의 마지막 확정 위치와 이동 예산(m). */
export interface MoveState { f: FloorId; x: number; z: number; t: number; budget: number }

export const MAX_SPEED = PLAYER.RUN * SRV.SPEED_SLACK;
export const MAX_BUDGET = MAX_SPEED * SRV.MOVE_BURST_S + SRV.MOVE_BURST_M;

export function freshMove(f: FloorId, x: number, z: number, t: number): MoveState {
  return { f, x, z, t, budget: MAX_BUDGET };
}

function inRect(r: Rect, p: Vec2, m: number): boolean {
  return p.x >= r.x0 - m && p.x <= r.x1 + m && p.z >= r.z0 - m && p.z <= r.z1 + m;
}
/** 그 방 안(같은 층, 사각형 + slack) */
export function inRoom(pos: { f: FloorId; x: number; z: number }, room: { floor: FloorId; rect: Rect }, slack = 0): boolean {
  return pos.f === room.floor && inRect(room.rect, pos, slack);
}
const onStairs = (fl: FloorLayout, p: Vec2) => fl.stairs.some((r) => inRect(r, p, SRV.STAIR_MARGIN));

export type MoveVerdict = { ok: true; next: MoveState } | { ok: false; why: 'speed' | 'wall' | 'floor'; budget: number };

/**
 * pose 하나를 판정한다. 이동 예산 방식: 시간이 지나면 MAX_SPEED 만큼 예산이 쌓이고(상한 MAX_BUDGET), 움직인 거리만큼 쓴다.
 * 같은 층이면 벽(floor.walls)을 가로지르면 안 된다. 층을 바꾸면 위·아래 한 층이고, 두 위치 모두 계단실 안이어야 한다.
 * 닫힌 문은 이동 충돌에 넣지 않는다(CONTRACTS 4절: 클라 몫).
 */
export function checkMove(floors: ReadonlyMap<FloorId, FloorLayout>, prev: MoveState, f: FloorId, x: number, z: number, now: number): MoveVerdict {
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
    if (!from || Math.abs(FLOOR_INDEX[f] - FLOOR_INDEX[prev.f]) !== 1 || !onStairs(from, prev) || !onStairs(to, p)) {
      return { ok: false, why: 'floor', budget };
    }
  }
  return { ok: true, next: { f, x, z, t: now, budget: budget - dist } };
}

// ---------------- 조 정하기 (GDD 3-1) ----------------
/** 조 정원 = max(4, 올림(접속 인원 ÷ 조 수)) */
export function teamCapacity(players: number, teams: number): number {
  return Math.max(SRV.TEAM_CAP_MIN, Math.ceil(players / teams));
}

export type TeamVerdict = { ok: true } | { ok: false; code: 'notAllowed' | 'full' };

/**
 * 낮 대기실에서 team 을 받을 수 있는가. 1~teams 조, 낮 대기실 층의 그 조 교실(SRV.TEAM_ROOMS[team-1]) 안,
 * 그 조 인원(본인 제외)이 정원 미만.
 */
/** 교사가 조를 옮길 때(setTeam): 1~teams 조, 정원 미만. 교실 위치는 보지 않는다. */
export function checkTeacherMove(team: number, teams: number, members: number, players: number): TeamVerdict {
  if (!Number.isInteger(team) || team < 1 || team > teams) return { ok: false, code: 'notAllowed' };
  if (members >= teamCapacity(players, teams)) return { ok: false, code: 'full' };
  return { ok: true };
}

export function checkTeam(layout: Layout, team: number, teams: number, pos: { f: FloorId; x: number; z: number },
  members: number, players: number): TeamVerdict {
  if (!Number.isInteger(team) || team < 1 || team > teams) return { ok: false, code: 'notAllowed' };
  const room = getRoom(layout, SRV.TEAM_ROOMS[team - 1] ?? '');
  if (!room || room.floor !== pos.f || !inRect(room.rect, pos, SRV.TEAM_ROOM_SLACK)) return { ok: false, code: 'notAllowed' };
  if (members >= teamCapacity(players, teams)) return { ok: false, code: 'full' };
  return { ok: true };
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
/** 같은 층, 사물과 PLAYER.REACH(+여유) 안 */
export function canReach(pos: { f: FloorId; x: number; z: number }, objFloor: FloorId, def: InteractableDef): boolean {
  return pos.f === objFloor && Math.hypot(pos.x - def.pos.x, pos.z - def.pos.z) <= PLAYER.REACH + SRV.REACH_SLACK;
}

export function canThrow(pos: Vec2, target: Vec2): boolean {
  return Math.hypot(pos.x - target.x, pos.z - target.z) <= PLAYER.THROW_RANGE;
}
