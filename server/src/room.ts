// 방 하나 = 건물 하나(GDD 3절). 방 상태·게임 루프(10Hz). ARCHITECTURE 5절, CONTRACTS 3절.
// 틱 순서: (입력은 메시지가 올 때 바로 반영) → 사물 시간 경과 → 구출 진행 → 추격자·잡힘(T2-3) → 타이머 → snap/team/hint/board 방송.
// 추격자는 세계(0 = 공용, separate 모드 밤은 조 번호)마다 하나. 낮(lobby)은 DAY 모드(잡지 않음, P-14), 밤 시작 때 대기 방에서 새로 시작한다.
// 시계(now, ms)는 바깥에서 넣는다 — 테스트가 가짜 시계로 돌린다.
import { CHASER, NET, PLAYER, RULES, SCORE, WORLD } from '@sehwa/shared/constants';
import type { NoiseKind } from '@sehwa/shared/interactables';
import { sightWalls } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, annexEdge, floorExtent, getRoom, hideCapacity, holdSeats, roomCenter, segmentsBlock, stairZone, type PathPoint } from '@sehwa/shared/layout';
import {
  CLOSE, NO_TARGET, POSTURE_CODE, STATE_CODE, TEACHER_ID,
  type C2S, type ChaserSayKey, type ChaserTuple, type OverviewChaser, type PState, type PlayerInfo, type PoseTuple, type RoomMode, type S2C, type Spot, type TeamStatus, type WatchTarget,
} from '@sehwa/shared/protocol';
import type { FloorId, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';
import { canHide, chaserCode, createChaser, pickChaserLine, stepChaser, type ChaserPlayer, type ChaserState } from './chaser';
import { BUILDING, FLOORS, LAYOUT, LINES, OBJECTS, SPECIALS } from './data';
import { SRV } from './tuning';
import { autoAssign, canReach, canThrow, checkMove, checkTeacherMove, checkTeam, freshMove, inRoom, type MoveState } from './validate';
import { createWorld, diffs, interact, resetWorld, setState, stepWorld, type ObjWorld } from './world';

export type Phase = 'lobby' | 'playing' | 'paused' | 'ended';

/** 연결 하나. ws 를 감싼 것(테스트는 가짜). close 의 code 는 protocol CLOSE(일부러 끊음 → 클라가 재접속하지 않음) */
export interface Conn {
  send(data: string): void; close(code?: number): void; buffered?(): number;
  /** ws ping(하트비트). 없으면 하트비트를 하지 않는다(테스트 가짜 연결) */
  ping?(): void;
  /** 닫기 핸드셰이크 없이 바로 끊기(반쪽 끊김·막힌 연결) */
  terminate?(): void;
  /** 연결한 쪽 IP(교사 PIN 시도 제한, validate clientIp) */
  readonly ip?: string;
}
/** 연결의 서버 쪽 기록. pid: null = hello 전, 0 = 교사, 1~ = 플레이어. dead = 끊기로 한 연결(다음 Hub 틱이 정리) */
export interface Session { conn: Conn; room: Room | null; pid: number | null; dead?: boolean }

export interface Player {
  id: number; name: string; team: number; state: PState; style: number; token: string;
  sess: Session | null;
  f: FloorId; x: number; z: number; yaw: number; run: boolean; crouch: boolean;
  move: MoveState; correctedAt: number;
  chalk: string | null;                                  // 들고 있는 분필 사물 id(재접속 때 loot 로 다시 알린다)
  lastLand: number; lastGreet: number;
  eatingUntil: number; eatAt: { f: FloorId; x: number; z: number };   // 간식 먹는 동안(PLAYER.EAT_S) 그 자리에 묶인다
  /** 서버가 정한 위치(place). 이 근처 pose 가 올 때까지 옛 pose 는 버린다(T2-5a ④) */
  anchor: Spot | null;
  asleepSince: number; wasState: PState; movedAsleep: boolean;
  caught: { line: string; releaseAt: number } | null;   // 잡혀 있는 동안. 재접속 때 caught 를 다시 보낸다
  graceUntil: number;                                    // 풀려난 뒤 무적 끝 시각(RESCUE_GRACE_S)
  hideSpot: string | null;                               // 숨은 은신처 사물 id
  hideTravel: number;                                    // 숨은 뒤 움직인 거리 합(SRV.HIDE_TRAVEL)
  rescue: { target: number; since: number } | null;      // 구출 중(C rescue hold=true)
  items: Set<string>;                                    // 가진 아이템(퍼즐 보상, T4-1이 채운다). 방송실 열쇠 broadcastKey 등
  seat: number | null;                                   // 잡혀 앉은 대기석 번호(HOLD_SEATS index). 자리가 모자라면 null(holdSpot)
  hint: string; hintAt: number;                          // 마지막으로 보낸 chaserHint(층|near, '' = 아직)와 그 시각
  soloAt: number;                                        // 혼자인 층의 snap 을 마지막으로 보낸 틱(아니면 -Infinity)
}

/** 교사 관전(T3-16): 따라가는 대상과 지금 그 대상의 세계·층(틱마다 갱신) */
export interface Watch { target: WatchTarget; wk: number; f: FloorId }

/** 이 틱에 난 소리. T2-3 추격자 청각 입력(ChaserNoise)으로 넘긴다. */
export interface RoomNoise { world: number; floor: FloorId; pos: Vec2; kind: NoiseKind; by?: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TEAM_EVERY = Math.max(1, Math.round(NET.TICK_HZ / NET.TEAM_HZ));
const CHASER_LINES = (LINES.chaser ?? {}) as Partial<Record<string, string[]>>;
const BROADCAST_LINES = (Array.isArray(LINES.broadcast) ? LINES.broadcast : []) as string[];
/** 방송실(puzzles.json specials kind 'broadcast'). 없으면 방송은 언제나 거부 */
const BROADCAST = SPECIALS.find((q) => q.kind === 'broadcast');
const BROADCAST_ROOM = BROADCAST ? getRoom(LAYOUT, BROADCAST.roomId) : undefined;
const floorName = (f: FloorId) => BUILDING.floors.find((q) => q.id === f)?.name ?? f;
const HIDE_FULL = typeof (LINES.ui as { hideFull?: unknown } | undefined)?.hideFull === 'string' ? (LINES.ui as { hideFull: string }).hideFull : '이미 누가 숨어 있어요';

/** 잡힌 사람이 가는 대기 방(BuildingDef.holdRoomId, GDD 4절). 없으면 서버가 뜨지 않는다 */
function holdRoom(): RoomLayout {
  const r = getRoom(LAYOUT, BUILDING.holdRoomId);
  if (!r) throw new Error(`holdRoomId ${BUILDING.holdRoomId} 방이 없습니다`);
  return r;
}
export const HOLD = holdRoom();
/** 대기석(T3-4, BuildingDef.holdSeats): 잡힌 사람은 이 순서대로 빈자리에 앉는다 */
export const HOLD_SEATS = holdSeats(LAYOUT, BUILDING);

/** 대기 방 안 자리. 같은 i 는 같은 자리 */
export function holdSpot(i: number): Spot {
  const r = HOLD.rect, c = roomCenter(HOLD), m = SRV.HOLD_MARGIN, k = SRV.HOLD_SPREAD;
  const x = clamp(c.x + ((i % 3) - 1) * k, r.x0 + m, r.x1 - m);
  const z = clamp(c.z + ((Math.floor(i / 3) % 3) - 1) * k, r.z0 + m, r.z1 - m);
  return { f: HOLD.floor, x: r2(x), z: r2(z), yaw: 0 };
}

/** 풀려난 자리: 대기 방의 복도 쪽 문 바로 밖(복도). 복도 쪽 문이 없으면 방 가운데 */
export function releaseSpot(i: number): Spot {
  const d = HOLD.doors.find((q) => Math.abs(Math.abs(q.pos.z) - WORLD.CORRIDOR_HALF) < 0.01);
  if (!d) { const c = roomCenter(HOLD); return { f: HOLD.floor, x: r2(c.x), z: r2(c.z), yaw: 0 }; }
  const x = d.pos.x + ((i % 3) - 1) * SRV.RELEASE_SPREAD;
  return { f: HOLD.floor, x: r2(x), z: r2(d.pos.z - Math.sign(d.pos.z) * SRV.RELEASE_OUT), yaw: 0 };
}

/** 계단의 예고(GDD 5절 P-24): 교무부장님이 계단실 안이면 그 계단이 이어진 바로 위·아래층에서도 보인다(snap.c).
 *  그 층에서 보이는 면만(T3-10 ①): 위층에서는 이 층의 올라가는 계단·위 층참, 아래층에서는 내려가는 계단·아래 층참. 입구 구역은 바닥에 가려진다 */
export function onStairsFrom(c: ChaserState, f: FloorId): boolean {
  const d = FLOOR_INDEX[f] - FLOOR_INDEX[c.floor];
  if (Math.abs(d) !== 1) return false;
  const here = FLOORS.get(c.floor), there = FLOORS.get(f);
  if (!here || !there) return false;
  const st = here.stairs.find((r) => c.pos.x > r.x0 && c.pos.x < r.x1 && c.pos.z > r.z0 && c.pos.z < r.z1);
  if (!st || !there.stairs.some((r) => Math.abs(r.x0 - st.x0) < 0.01 && Math.abs(r.z0 - st.z0) < 0.01)) return false;
  const z = stairZone(st, c.pos);
  return d > 0 ? z === 'up' || (z === 'landing' && c.lvl > 0) : z === 'down' || (z === 'landing' && c.lvl < 0);
}

export function chaserTuple(c: ChaserState): ChaserTuple {
  return [r2(c.pos.x), r2(c.pos.z), r2(c.yaw), chaserCode(c), c.mode === 'CHASE' && c.target !== null ? c.target : NO_TARGET];
}

export class Room {
  phase: Phase = 'lobby';
  endsAt: number | null = null;
  private remainMs = 0;
  readonly players = new Map<number, Player>();
  readonly teachers = new Set<Session>();
  /** 0 = 방 전체가 함께 쓰는 사물 상태. separate 모드의 밤에는 조 번호별 */
  readonly worlds = new Map<number, ObjWorld>([[0, createWorld()]]);
  /** 세계별 교무부장님. 낮은 0 하나(DAY), 밤은 shared 0 / separate 조 번호 */
  readonly chasers = new Map<number, ChaserState>();
  /** 관전 중인 교사 연결(T3-16). 연결 단위 — 교사가 다시 접속하면 watch 를 다시 보내야 한다 */
  readonly watches = new Map<Session, Watch>();
  noises: RoomNoise[] = [];
  private greets: number[] = [];
  /** 세계별 마지막 방송 시각(ms, RULES.BROADCAST_COOLDOWN_S) / 이번 틱 방송이 부른 층 / 보조 순찰자가 부른 지점(다음 틱 교무부장님에게) */
  private readonly broadcastAt = new Map<number, number>();
  private lures = new Map<number, FloorId>();
  private calls = new Map<number, PathPoint[]>();
  /** 잡힘·풀려남 뒤의 roster·board 는 다음 틱들로 미뤄 한 틱에 방 전체 방송이 몰리지 않게 한다(틱 ≤5ms) */
  private rosterDue = false;
  private boardDue = false;
  private readonly scores: number[];
  private nextId = 1;
  private ticks = 0;
  private lastBoard = 0;
  private lastTick: number | null = null;
  private pausedAt = 0;
  emptySince: number;
  /** 판이 끝난 시각. Hub 가 SRV.ENDED_KEEP_MS 뒤 방을 정리한다 */
  endedAt: number | null = null;

  constructor(readonly code: string, readonly mode: RoomMode, readonly teams: number, now: number,
    private readonly forget: (token: string) => void = () => {}) {
    this.emptySince = now;
    this.scores = Array.from({ length: teams }, () => 0);
    const day = this.spawnSpot(SRV.LOBBY_FLOOR, 0);
    this.chasers.set(0, createChaser(day.f, { x: day.x, z: 0 }, this.seed(0), 0, 'DAY'));
  }

  // ---------------- 접속 ----------------
  connections(): number {
    let n = this.teachers.size;
    for (const p of this.players.values()) if (p.sess) n++;
    return n;
  }

  addTeacher(sess: Session, token: string): void {
    sess.room = this; sess.pid = TEACHER_ID;
    this.teachers.add(sess);
    this.send(sess, { t: 'welcome', you: TEACHER_ID, role: 'teacher', token, room: this.code, phase: this.phase, players: this.roster(), endsAt: this.endsAt, pos: null, teams: this.teams });
    if (this.phase !== 'lobby') this.send(sess, { t: 'board', teams: this.teamStatus() });
  }

  /** 밤(시작 뒤)에 들어온 사람은 인원이 가장 적은 조로(GDD 3-1 시작 때 자동 배정과 같은 원칙, T2-5a ③) */
  addPlayer(name: string, token: string, sess: Session, now: number): Player {
    const id = this.nextId++;
    const team = this.phase === 'lobby' ? 0 : autoAssign(this.teamCounts(), 1)[0]!;
    const spot = this.phase === 'lobby' ? this.spawnSpot(SRV.LOBBY_FLOOR, id) : this.nightSpot(team, id);
    const p: Player = {
      id, name, team, state: 'free', style: 0, token, sess: null,
      f: spot.f, x: spot.x, z: spot.z, yaw: spot.yaw, run: false, crouch: false,
      move: freshMove(spot.f, spot.x, spot.z, now), correctedAt: -Infinity,
      chalk: null, lastLand: -Infinity, lastGreet: -Infinity, eatingUntil: 0, eatAt: { f: spot.f, x: spot.x, z: spot.z }, anchor: null,
      asleepSince: 0, wasState: 'free', movedAsleep: false, caught: null,
      graceUntil: 0, hideSpot: null, hideTravel: 0, rescue: null, items: new Set(), seat: null, hint: '', hintAt: -Infinity, soloAt: -Infinity,
    };
    this.players.set(id, p);
    this.attach(p, sess, now);
    return p;
  }

  /** 새 연결을 플레이어에 붙인다(처음 입장·token 재접속). 같은 token 의 옛 연결은 끊는다. */
  attach(p: Player, sess: Session, now: number): void {
    const old = p.sess;
    if (old && old !== sess) { old.room = null; old.pid = null; old.conn.close(CLOSE.REPLACED); }
    p.sess = sess; sess.room = this; sess.pid = p.id;
    if (p.state === 'asleep') p.state = p.wasState;
    p.move = freshMove(p.f, p.x, p.z, now); p.correctedAt = -Infinity; p.anchor = null;   // 클라는 welcome.pos 에서 다시 시작한다
    p.hint = ''; p.soloAt = -Infinity;   // 새 연결에는 chaserHint·snap 을 다음 틱에 바로
    this.send(sess, { t: 'welcome', you: p.id, role: 'student', token: p.token, room: this.code, phase: this.phase, players: this.roster(), endsAt: this.endsAt, pos: { f: p.f, x: p.x, z: p.z, yaw: p.yaw }, teams: this.teams });
    this.send(sess, { t: 'objs', s: diffs(this.worldOf(p)) });
    // 재접속 복구(T2-5a ③): 들고 있던 분필, 순위표, 잡혀 있으면 코코아
    if (p.chalk) this.send(sess, { t: 'loot', id: p.chalk, item: 'chalk' });
    if (this.phase !== 'lobby') this.send(sess, { t: 'board', teams: this.teamStatus() });
    if (p.state === 'caught' && p.caught) this.send(sess, { t: 'caught', id: p.id, line: p.caught.line, releaseAt: p.caught.releaseAt });
    this.rosterDue = true;   // 다른 사람들에게는 다음 틱에(30명이 한꺼번에 다시 붙어도 roster 는 틱당 한 번)
  }

  /** 연결이 끊겼다. 플레이어는 그 자리에서 '졸음'(잡히지 않음), 판이 끝날 때까지 상태를 보존한다. */
  detach(sess: Session, now: number): void {
    if (sess.pid === TEACHER_ID) { this.teachers.delete(sess); this.watches.delete(sess); }
    else if (sess.pid !== null) {
      const p = this.players.get(sess.pid);
      if (p && p.sess === sess) {
        p.sess = null; p.rescue = null;
        if (p.state === 'free' || p.state === 'hidden') {
          p.wasState = 'free'; p.state = 'asleep'; p.asleepSince = now; p.movedAsleep = false; p.hideSpot = null;
        }
        this.rosterDue = true;
      }
    }
    sess.room = null; sess.pid = null;
    if (this.connections() === 0) this.emptySince = now;
  }

  // ---------------- 메시지 ----------------
  handle(sess: Session, m: C2S, now: number): void {
    if (sess.pid === TEACHER_ID) {
      if (m.t === 'admin') this.admin(sess, m.cmd, m.arg, now);
      else if (m.t === 'setTeam') this.setTeam(sess, m.id, m.team, now);
      else if (m.t === 'watch') this.onWatch(sess, m.target);
      return;
    }
    const p = sess.pid !== null ? this.players.get(sess.pid) : undefined;
    if (!p) return;
    switch (m.t) {
      case 'admin': case 'setTeam': case 'watch': return this.error(sess, 'notAllowed', '교사만 할 수 있어요');
      case 'pose': return this.onPose(p, m, now);
      case 'team': return this.onTeam(p, m.team);
      case 'interact': return this.onInteract(p, m.id, m.action, now);
      case 'throw': return this.onThrow(p, m.x, m.z, now);
      case 'land': return this.onLand(p, now);
      case 'hide': return this.onHide(p, m.spot, now);
      case 'rescue': return this.onRescue(p, m.target, m.hold, now);
      case 'standUp': return this.onStandUp(p, now);
      case 'greet': return this.onGreet(p, now);
      case 'broadcast': return this.onBroadcast(p, m.floor, now);
      default: return;   // puzzle·useExit … 는 T4
    }
  }

  private active(): boolean { return this.phase === 'lobby' || this.phase === 'playing'; }

  private onPose(p: Player, m: Extract<C2S, { t: 'pose' }>, now: number): void {
    if (!this.active() || p.state === 'escaped' || p.state === 'caught') return;   // 잡힌 사람은 대기 방 자리에 앉아 있다
    if (p.anchor) {   // 서버가 옮긴 직후: 새 자리 근처 pose 가 올 때까지 날아오던 옛 pose 는 버린다
      const a = p.anchor;
      if (m.f !== a.f || Math.hypot(m.x - a.x, m.z - a.z) > SRV.ANCHOR_R) {
        if (now - p.correctedAt >= SRV.ANCHOR_RESEND_MS) {
          p.correctedAt = now;
          this.send(p.sess, { t: 'correct', f: a.f, x: a.x, z: a.z, yaw: null, why: 'speed' });
        }
        return;
      }
      p.anchor = null;
    }
    const v = checkMove(FLOORS, p.move, m.f, m.x, m.z, now, { run: m.run === 1, crouch: m.crouch === 1 });
    const e = p.eatAt;
    const stuck = now < p.eatingUntil && (m.f !== e.f || Math.hypot(m.x - e.x, m.z - e.z) > SRV.EAT_DRIFT);   // 간식 먹는 동안은 제자리
    if (v.ok && !stuck) {
      const moved = Math.hypot(m.x - p.x, m.z - p.z);
      p.move = v.next; p.f = m.f; p.x = m.x; p.z = m.z; p.yaw = m.yaw;
      p.run = v.posture === 'run'; p.crouch = v.posture === 'crouch';   // 조용한 자세라면서 빠르면 서버는 달리기로 본다
      if (p.state === 'hidden') {   // 은신처에서 손 닿는 거리 밖·벽 너머로 나가거나 많이 움직이면 나온 것으로 본다
        p.hideTravel += moved;
        const h = p.hideSpot ? OBJECTS.get(p.hideSpot) : undefined;
        if (!h || p.hideTravel > SRV.HIDE_TRAVEL || !canReach(p, h.floor, h.def, this.blockers(this.worldKey(p), h.floor, h.def.id))) {
          p.state = 'free'; p.hideSpot = null; this.rosterDue = true;
        }
      }
      return;
    }
    p.move = { ...p.move, t: now, budget: v.ok ? v.next.budget + Math.hypot(m.x - p.move.x, m.z - p.move.z) : v.budget };
    if (now - p.correctedAt < SRV.CORRECT_GRACE_MS) return;   // 되돌림 직후 날아오던 옛 pose
    p.correctedAt = now;
    this.send(p.sess, { t: 'correct', f: p.f, x: p.x, z: p.z, yaw: null, why: 'speed' });
  }

  private onTeam(p: Player, team: number): void {
    if (!p.sess) return;
    if (this.phase !== 'lobby') return this.error(p.sess, 'notAllowed', '시작한 뒤에는 조를 바꿀 수 없어요');
    if (team === p.team) return;
    const v = checkTeam(LAYOUT, team, this.teams, p, this.members(team, p), this.players.size);
    if (!v.ok) return this.error(p.sess, v.code, v.code === 'full' ? '이 조는 자리가 다 찼어요' : '조 교실 자리에 앉아야 해요');
    p.team = team;
    this.broadcastRoster();
  }

  private onInteract(p: Player, id: string, action: Parameters<typeof interact>[2], now: number): void {
    if (!p.sess) return;
    const e = OBJECTS.get(id);
    const wk = this.worldKey(p);
    if (!this.active() || p.state !== 'free' || now < p.eatingUntil || !e || !canReach(p, e.floor, e.def, this.blockers(wk, e.floor, e.def.id))) {
      return this.error(p.sess, 'notAllowed', '여기서는 할 수 없어요');
    }
    if (e.def.kind === 'chalk' && p.chalk) return this.error(p.sess, 'notAllowed', '분필은 하나만 들 수 있어요');
    const r = interact(this.world(wk), e, action, now, { run: p.run, crouch: p.crouch });
    if (!r.ok) return this.error(p.sess, r.code, r.code === 'cooldown' ? '잠시 뒤에 다시 해 보세요' : '여기서는 할 수 없어요');
    if (r.changed) this.toWorld(wk, { t: 'obj', id, state: r.state });
    if (r.noise) this.noise(wk, e.floor, e.def.pos, r.noise, p.id);
    if (r.loot) {
      if (r.loot === 'chalk') p.chalk = id;
      else { p.eatingUntil = now + PLAYER.EAT_S * 1000; p.eatAt = { f: p.f, x: p.x, z: p.z }; }
      this.send(p.sess, { t: 'loot', id, item: r.loot });
    }
  }

  private onThrow(p: Player, x: number, z: number, now: number): void {
    if (!p.sess) return;
    if (!this.active() || p.state !== 'free' || !p.chalk || now < p.eatingUntil || !canThrow(p, { x, z }, this.blockers(this.worldKey(p), p.f))) {
      return this.error(p.sess, 'notAllowed', '던질 수 없어요');
    }
    p.chalk = null;
    this.noise(this.worldKey(p), p.f, { x, z }, 'chalk', p.id);
  }

  private onLand(p: Player, now: number): void {
    if (!this.active() || p.state !== 'free' || p.crouch || now - p.lastLand < PLAYER.JUMP_MIN_S * 1000) return;
    p.lastLand = now;
    this.noise(this.worldKey(p), p.f, { x: p.x, z: p.z }, 'land', p.id);
  }

  /** 숨기·나오기(CONTRACTS 3절 4). 밤에는 그 순간 교무부장님 눈에 보이면 무효 */
  private onHide(p: Player, spot: string | null, now: number): void {
    if (!p.sess) return;
    if (spot === null) {
      if (p.state === 'hidden') { p.state = 'free'; p.hideSpot = null; this.rosterDue = true; }
      return;
    }
    const e = OBJECTS.get(spot);
    const wk = this.worldKey(p);
    if (!this.active() || p.state !== 'free' || now < p.eatingUntil || !e || e.def.kind !== 'hideSpot'
      || !canReach(p, e.floor, e.def, this.blockers(wk, e.floor, e.def.id))) {
      return this.error(p.sess, 'notAllowed', '여기서는 숨을 수 없어요');
    }
    let inside = 0;   // 은신처 정원(T3-4 데이터, 기본 1)
    for (const q of this.players.values()) if (q !== p && q.state === 'hidden' && q.hideSpot === spot && this.worldKey(q) === wk) inside++;
    const fl = FLOORS.get(e.floor);
    if (!fl || inside >= hideCapacity(fl, spot)) return this.error(p.sess, 'notAllowed', HIDE_FULL);
    if (this.phase === 'playing') {
      const c = this.chasers.get(this.worldKey(p));
      if (c && !canHide(LAYOUT, c, this.chaserPlayer(p, now), this.worldOf(p).states)) return this.error(p.sess, 'notAllowed', '교무부장님이 보고 있어요');
    }
    p.state = 'hidden'; p.hideSpot = spot; p.hideTravel = 0;
    this.rosterDue = true;
  }

  /** 전교 방송(GDD 5절 (a), CONTRACTS 3절 7): 밤, free, 방송실 안, 방송실 열쇠(requiresItem) 보유, 있는 층, 세계별 쿨다운.
   *  그 세계의 교무부장님이 다음 틱에 그 층으로 간다. announce 는 그 세계 플레이어 + 교사 */
  private onBroadcast(p: Player, floor: FloorId, now: number): void {
    if (!p.sess) return;
    if (this.phase !== 'playing' || p.state !== 'free' || now < p.eatingUntil || !BROADCAST || !BROADCAST_ROOM || !FLOORS.has(floor)
      || !inRoom(p, BROADCAST_ROOM)) {   // 방 안(여유 없음): 복도 벽 바로 밖에서 벽 너머로 방송하지 못하게(T3-10 ④)
      return this.error(p.sess, 'notAllowed', '여기서는 방송할 수 없어요');
    }
    if (BROADCAST.requiresItem && !p.items.has(BROADCAST.requiresItem)) return this.error(p.sess, 'notAllowed', '방송실 열쇠가 필요해요');
    const wk = this.worldKey(p);
    const last = this.broadcastAt.get(wk);
    if (last !== undefined && now - last < RULES.BROADCAST_COOLDOWN_S * 1000) return this.error(p.sess, 'cooldown', '방송 장비가 아직 뜨거워요');
    this.broadcastAt.set(wk, now);
    this.lures.set(wk, floor);
    const line = BROADCAST_LINES[Math.floor(Math.random() * BROADCAST_LINES.length)] ?? '';
    const msg = JSON.stringify({ t: 'announce', kind: 'broadcast', text: line.replaceAll('{floor}', floorName(floor)), floor } satisfies S2C);
    const to: Session[] = [...this.teachers];
    for (const q of this.players.values()) if (q.sess && this.worldKey(q) === wk) to.push(q.sess);
    this.sendRaw(to, msg);
  }

  /** 낮 greet: 같은 층 교무부장님과 사이에 벽이 없을 때만, 한 사람당 GREET_GAP_MS 에 한 번(거리는 stepChaser 가 GREET_DIST 로 본다) */
  private onGreet(p: Player, now: number): void {
    if (this.phase !== 'lobby' || p.state !== 'free' || now - p.lastGreet < SRV.GREET_GAP_MS || this.greets.includes(p.id)) return;
    const c = this.chasers.get(0), fl = FLOORS.get(p.f);
    if (!c || !fl || c.floor !== p.f || segmentsBlock(fl.walls, p, c.pos)) return;
    p.lastGreet = now;
    this.greets.push(p.id);
  }

  /** 구출(GDD 4절): 같은 조원이 대기 방 안에서 RESCUE_HOLD_S 동안 hold. 완료 판정은 tick 의 stepRescues */
  private onRescue(p: Player, target: number, hold: boolean, now: number): void {
    if (!p.sess) return;
    if (!hold) { if (p.rescue?.target === target) p.rescue = null; return; }
    const q = this.players.get(target);
    if (this.phase !== 'playing' || p.state !== 'free' || !q || q === p || q.team !== p.team || q.state !== 'caught'
      || !inRoom(p, HOLD)) {   // 대기 방 안(여유 없음): 문을 열지 않고 벽 너머에서 구출하지 못하게(T3-10 ④, P-24 ①)
      return this.error(p.sess, 'notAllowed', '지금은 구출할 수 없어요');
    }
    if (p.rescue?.target !== target) p.rescue = { target, since: now };
  }

  /** 코코아를 다 마시고 스스로 일어나기(P-23): releaseAt 이후만 */
  private onStandUp(p: Player, now: number): void {
    if (!p.sess) return;
    if (this.phase !== 'playing' || p.state !== 'caught' || !p.caught || now < p.caught.releaseAt) {
      return this.error(p.sess, 'notAllowed', '아직 코코아가 남았어요');
    }
    this.release(p, null, now);
  }

  // ---------------- 교사 ----------------
  private admin(sess: Session, cmd: Extract<C2S, { t: 'admin' }>['cmd'], arg: string | number | undefined, now: number): void {
    const bad = () => this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    switch (cmd) {
      case 'start': return this.phase === 'lobby' ? this.start(now) : bad();
      case 'pause':
        if (this.phase !== 'playing' || this.endsAt === null) return bad();
        this.remainMs = Math.max(0, this.endsAt - now); this.endsAt = null; this.pausedAt = now;
        for (const p of this.players.values()) p.rescue = null;   // 일시정지 화면이 손 떼기(hold=false)를 가로챌 수 있다 → 재개 후 다시 눌러야
        return this.setPhase('paused');
      case 'resume':
        if (this.phase !== 'paused') return bad();
        this.endsAt = now + this.remainMs;
        this.setPhase('playing');
        return this.shiftTimers(now - this.pausedAt);
      case 'end': return this.phase === 'ended' ? bad() : this.end(now);
      case 'new': return bad();   // 새 판은 Hub 가 받는다(T3-17). 여기 오면 지금 수업이 아닌 방
      case 'kick': {
        const p = this.players.get(Number(arg));
        return p ? this.kick(p, now) : bad();
      }
    }
  }

  /** 교사가 학생 조를 옮긴다(판이 끝나기 전까지, T2-5a ③). 교실 위치는 보지 않고 정원만 지킨다.
   *  밤에 옮기면 그 사람의 구출은 취소되고, separate 모드면 새 조의 세계로 간다(사물 상태를 obj 로 맞춰 준다). */
  private setTeam(sess: Session, id: number, team: number, now: number): void {
    const p = this.players.get(id);
    if (this.phase === 'ended' || !p) return this.error(sess, 'notAllowed', '지금은 조를 옮길 수 없어요');
    if (team === p.team) return;
    const v = checkTeacherMove(team, this.teams, this.members(team, p), this.players.size);
    if (!v.ok) return this.error(sess, v.code, v.code === 'full' ? '이 조는 자리가 다 찼어요' : '그런 조가 없어요');
    const from = this.worldKey(p);
    p.team = team; p.rescue = null;
    for (const q of this.players.values()) if (q.rescue?.target === p.id) q.rescue = null;
    const to = this.worldKey(p);
    if (from !== to) {
      if (p.state === 'hidden') { p.state = 'free'; p.hideSpot = null; }
      const a = this.world(from), b = this.world(to), out: Session[] = p.sess ? [p.sess] : [];
      for (const oid of new Set([...a.states.keys(), ...b.states.keys()])) {
        const o = OBJECTS.get(oid);
        if (!o) continue;
        const ns = b.states.get(oid) ?? o.def.state;
        if (ns !== (a.states.get(oid) ?? o.def.state)) this.sendRaw(out, JSON.stringify({ t: 'obj', id: oid, state: ns } satisfies S2C));
      }
      // 잡혀 있던 학생은 새 세계의 빈 대기석으로(T3-10 ④: 옛 자리 번호 그대로면 새 조 학생과 한 자리에 겹친다)
      if (p.state === 'caught') this.place(p, this.seatFor(p), 'caught', now);
    }
    this.broadcastRoster();
  }

  /** 교사 관전 시작·바꾸기·그만두기(T3-16). 없는 대상·끝난 판은 error notAllowed. 시작·바꿀 때 watching + 그 세계 objs */
  private onWatch(sess: Session, target: WatchTarget | null): void {
    if (target === null) {
      this.watches.delete(sess);
      return this.send(sess, { t: 'watching', target: null, world: null });
    }
    const at = this.phase === 'ended' ? null : this.locate(target);
    if (!at) return this.error(sess, 'notAllowed', '지금은 따라갈 수 없어요');
    this.watches.set(sess, { target, wk: at.wk, f: at.f });
    this.send(sess, { t: 'watching', target, world: at.wk });
    this.send(sess, { t: 'objs', s: diffs(this.world(at.wk)) });
  }

  /** 관전 대상이 지금 있는 세계·층. 없으면 null(강퇴된 학생, 사라진 세계의 교무부장님). 끊긴(졸음) 학생은 몸이 남아 있어 계속 따라간다 */
  private locate(target: WatchTarget): { wk: number; f: FloorId } | null {
    if ('p' in target) {
      const p = this.players.get(target.p);
      return p ? { wk: this.worldKey(p), f: p.f } : null;
    }
    const c = this.chasers.get(target.c);
    return c ? { wk: target.c, f: c.floor } : null;
  }

  /** 틱마다 관전 대상의 세계·층을 다시 본다: 세계가 바뀌면 watching + objs, 대상이 사라지면 watching null(gone) */
  private updateWatches(): void {
    for (const [sess, w] of this.watches) {
      const at = this.locate(w.target);
      if (!at) {
        this.watches.delete(sess);
        this.send(sess, { t: 'watching', target: null, world: null, gone: true });
        continue;
      }
      w.f = at.f;
      if (at.wk !== w.wk) {
        w.wk = at.wk;
        this.send(sess, { t: 'watching', target: w.target, world: at.wk });
        this.send(sess, { t: 'objs', s: diffs(this.world(at.wk)) });
      }
    }
  }

  /** 일시정지 동안 개인 시계(코코아·무적·구출·간식)는 흐르지 않는다. 잡힌 사람의 늦춘 releaseAt 은 caught 로 다시 알린다 */
  private shiftTimers(ms: number): void {
    for (const [wk, t] of this.broadcastAt) this.broadcastAt.set(wk, t + ms);
    for (const p of this.players.values()) {
      if (p.graceUntil > this.pausedAt) p.graceUntil += ms;
      if (p.eatingUntil > this.pausedAt) p.eatingUntil += ms;
      if (p.rescue) p.rescue.since += ms;
      if (p.state === 'asleep' && !p.movedAsleep) p.asleepSince = p.asleepSince < this.pausedAt ? p.asleepSince + ms : this.pausedAt + ms;
      if (p.state === 'caught' && p.caught) {
        p.caught.releaseAt += ms;
        this.toAll({ t: 'caught', id: p.id, line: p.caught.line, releaseAt: p.caught.releaseAt });
      }
    }
  }

  /** counts[i] = i+1조 인원 */
  private teamCounts(): number[] {
    const counts = Array.from({ length: this.teams }, () => 0);
    for (const p of this.players.values()) if (p.team >= 1 && p.team <= this.teams) counts[p.team - 1]!++;
    return counts;
  }

  private members(team: number, except: Player): number {
    let n = 0;
    for (const q of this.players.values()) if (q.team === team && q !== except) n++;
    return n;
  }

  private start(now: number): void {
    // 1) 조 미정 → 인원 적은 조부터 (GDD 3-1)
    const none = [...this.players.values()].filter((p) => p.team < 1 || p.team > this.teams);
    autoAssign(this.teamCounts(), none.length).forEach((t, i) => { none[i]!.team = t; });
    // 2) 낮에 만진 사물은 밤 시작 때 원래대로
    for (const [id, state] of resetWorld(this.world(0), OBJECTS)) this.toWorld(0, { t: 'obj', id, state });
    if (this.mode === 'separate') for (let t = 1; t <= this.teams; t++) this.worlds.set(t, createWorld());
    // 3) 교무부장님: 낮(DAY)을 끝내고 세계마다 대기 방(교무실)에서 밤 순찰 시작
    this.chasers.clear(); this.broadcastAt.clear(); this.lures.clear(); this.calls.clear();
    const start = roomCenter(HOLD);
    if (this.mode === 'separate') for (let t = 1; t <= this.teams; t++) this.chasers.set(t, createChaser(HOLD.floor, start, this.seed(t)));
    else this.chasers.set(0, createChaser(HOLD.floor, start, this.seed(0)));
    this.scores.fill(0);
    // 4) 판 시작
    this.phase = 'playing';
    this.endsAt = now + RULES.GAME_MIN * 60_000;
    this.lastBoard = now;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: this.endsAt });
    this.broadcastRoster();
    this.toAll({ t: 'announce', kind: 'story', text: (LINES.prologue ?? []).join('\n') });
    // 5) 모두 밤 시작 층으로
    for (const p of this.players.values()) {
      p.chalk = null; p.items.clear(); p.eatingUntil = 0; p.graceUntil = 0; p.rescue = null; p.hideSpot = null;
      if (p.state === 'hidden') p.state = 'free';
      this.place(p, this.nightSpot(p.team, p.id), 'spawn', now);
    }
    this.toAll({ t: 'board', teams: this.teamStatus() });
  }

  private end(now: number): void {
    this.phase = 'ended'; this.endsAt = null; this.endedAt = now;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: null });
    this.toAll({ t: 'end', teams: this.teamStatus() });
  }

  /** 방을 정리할 때: 남은 연결을 모두 code 로 닫는다(클라는 재접속하지 않는다) */
  closeAll(code: number): void {
    const all: Session[] = [...this.teachers];
    for (const p of this.players.values()) if (p.sess) { all.push(p.sess); p.sess = null; }
    this.teachers.clear(); this.watches.clear();
    for (const s of all) { s.room = null; s.pid = null; try { s.conn.close(code); } catch { /* 끊김 */ } }
  }

  private kick(p: Player, now: number): void {
    const s = p.sess;
    this.players.delete(p.id);
    this.forget(p.token);
    if (s) { s.room = null; s.pid = null; s.conn.close(CLOSE.KICKED); }
    if (this.connections() === 0) this.emptySince = now;
    this.broadcastRoster();
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.toAll({ t: 'phase', phase, endsAt: this.endsAt });
  }

  // ---------------- 루프 ----------------
  tick(now: number): void {
    this.ticks++;
    const dt = this.lastTick === null ? 1 / NET.TICK_HZ : clamp((now - this.lastTick) / 1000, 0, SRV.MAX_DT_S);
    this.lastTick = now;
    if (this.rosterDue) { this.rosterDue = false; this.broadcastRoster(); }
    else if (this.boardDue) { this.boardDue = false; this.lastBoard = now; this.toAll({ t: 'board', teams: this.teamStatus() }); }
    // 사물 시간 경과 (낮에도 돈다: 사물 연습)
    if (this.active()) {
      for (const [wk, w] of this.worlds) {
        const s = stepWorld(w, OBJECTS, now);
        for (const [id, state] of s.changes) this.toWorld(wk, { t: 'obj', id, state });
        for (const n of s.noises) this.noise(wk, n.e.floor, n.e.def.pos, n.kind);
      }
    }
    if (this.phase === 'playing') {
      // 끊긴 사람은 ASLEEP_MOVE_S 뒤 밤 시작 층으로 (ARCHITECTURE 4절)
      for (const p of this.players.values()) {
        if (p.state === 'asleep' && !p.movedAsleep && now - p.asleepSince >= SRV.ASLEEP_MOVE_S * 1000) {
          p.movedAsleep = true;
          this.place(p, this.nightSpot(p.team, p.id), 'spawn', now);
        }
      }
      this.stepRescues(now);
    }
    if (this.active()) this.stepChasers(now, dt);
    this.greets = [];
    if (this.phase === 'playing' && this.endsAt !== null && now >= this.endsAt) this.end(now);
    if (this.phase === 'ended') { this.noises = []; return; }
    if (this.watches.size) this.updateWatches();
    this.broadcastSnaps(now);
    if (this.ticks % TEAM_EVERY === 0) { this.broadcastTeams(); this.broadcastOverview(now); }
    if (this.active()) this.broadcastHints(now);
    if (this.phase === 'playing' && now - this.lastBoard >= SRV.BOARD_S * 1000) {
      this.lastBoard = now;
      this.toAll({ t: 'board', teams: this.teamStatus() });
    }
    this.noises = [];
  }

  /** 구출 진행: 조건이 깨지면 취소, RESCUE_HOLD_S 채우면 풀어 준다(구출자 조 +SCORE.RESCUE) */
  private stepRescues(now: number): void {
    for (const p of this.players.values()) {
      const r = p.rescue;
      if (!r) continue;
      const q = this.players.get(r.target);
      if (!p.sess || p.state !== 'free' || !q || q.state !== 'caught' || q.team !== p.team || !inRoom(p, HOLD)) { p.rescue = null; continue; }
      if (now - r.since < RULES.RESCUE_HOLD_S * 1000) continue;
      p.rescue = null;
      this.addScore(p.team, SCORE.RESCUE);
      this.release(q, p.id, now);
      this.boardDue = true;
    }
  }

  /** 세계마다 교무부장님 한 틱: 그 세계 플레이어·소리·사물 상태·방송·부름 → 사물 되돌림·잡힘·낮 대사 */
  private stepChasers(now: number, dt: number): void {
    const speedMul = this.phase === 'playing' ? 1 + CHASER.SPEEDUP_MAX * this.elapsed(now) : 1;
    const lures = this.lures, calls = this.calls;
    this.lures = new Map(); this.calls = new Map();
    for (const [wk, c] of this.chasers) {
      const players: ChaserPlayer[] = [];
      for (const p of this.players.values()) if (this.worldKey(p) === wk) players.push(this.chaserPlayer(p, now));
      const w = this.world(wk);
      const r = stepChaser(c, {
        layout: LAYOUT, players, dt, speedMul, objs: w.states,
        noises: this.noises.filter((n) => n.world === wk),
        greet: c.mode === 'DAY' ? this.greets : undefined,
        broadcast: lures.get(wk), calls: calls.get(wk),
        avoid: this.phase === 'playing' && this.elapsed(now) * RULES.GAME_MIN * 60 < CHASER.OPENING_S ? SRV.NIGHT_FLOOR : undefined,
      });
      this.chasers.set(wk, r.state);
      for (const e of r.events) {
        if (e.t === 'obj') {
          const o = OBJECTS.get(e.id);
          if (o && setState(w, o, e.state, now)) this.toWorld(wk, { t: 'obj', id: e.id, state: e.state });
        } else if (e.t === 'caught') {
          const p = this.players.get(e.id);
          if (p && this.phase === 'playing' && (p.state === 'free' || p.state === 'hidden')) this.catchPlayer(p, now);
        } else if (e.t === 'daySay') {
          this.chaserSay(wk, r.state.floor, e.key, e.to);
        } else if (e.t === 'call') {   // 보조 순찰자(Q-9, 아직 방에 두지 않음) → 다음 틱 교무부장님에게
          const l = this.calls.get(wk) ?? [];
          l.push(e.at); this.calls.set(wk, l);
        }
      }
    }
  }

  /** 잡힘(GDD 4절): 대기 방으로, 조 −50, 방 전체에 caught(코코아 releaseAt) */
  private catchPlayer(p: Player, now: number): void {
    const line = pickChaserLine(CHASER_LINES, 'caught', Math.random());
    p.state = 'caught'; p.hideSpot = null; p.rescue = null; p.eatingUntil = 0;
    p.caught = { line, releaseAt: now + RULES.SELF_RELEASE_S * 1000 };
    this.addScore(p.team, SCORE.CAUGHT);
    this.place(p, this.seatFor(p), 'caught', now);
    this.toAll({ t: 'caught', id: p.id, line, releaseAt: p.caught.releaseAt });
    this.rosterDue = true; this.boardDue = true;
  }

  /** 그 세계에서 비어 있는 첫 대기석(p.seat 에 적는다). 자리가 모자라면 holdSpot */
  private seatFor(p: Player): Spot {
    const wk = this.worldKey(p), used = new Set<number>();
    for (const q of this.players.values()) if (q !== p && q.state === 'caught' && q.seat !== null && this.worldKey(q) === wk) used.add(q.seat);
    const i = HOLD_SEATS.findIndex((_, k) => !used.has(k));
    p.seat = i >= 0 ? i : null;
    const seat = i >= 0 ? HOLD_SEATS[i]! : null;
    return seat ? { f: HOLD.floor, x: r2(seat.x), z: r2(seat.z), yaw: 0 } : holdSpot(p.id);
  }

  /** 풀려남(구출 by=구출자 / 스스로 by=null): 대기 방 문 앞 + RESCUE_GRACE_S 무적 */
  private release(p: Player, by: number | null, now: number): void {
    p.state = 'free'; p.caught = null; p.seat = null; p.graceUntil = now + CHASER.RESCUE_GRACE_S * 1000;
    this.place(p, releaseSpot(p.id), 'release', now);
    if (!p.sess) { p.wasState = 'free'; p.state = 'asleep'; p.asleepSince = now; p.movedAsleep = false; }
    for (const q of this.players.values()) if (q.rescue?.target === p.id) q.rescue = null;
    this.toAll({ t: 'rescued', id: p.id, by });
    this.rosterDue = true;
  }

  private chaserSay(wk: number, f: FloorId, key: ChaserSayKey, to: number): void {
    const line = pickChaserLine(CHASER_LINES, key, Math.random());
    const out: Session[] = [];
    for (const p of this.players.values()) if (p.sess && p.f === f && this.worldKey(p) === wk) out.push(p.sess);
    if (out.length) this.sendRaw(out, JSON.stringify({ t: 'chaserSay', f, key, line, to } satisfies S2C));
  }

  /** chaserHint: 내 세계의 교무부장님이 있는 층과 가까움(같은 층 SIGHT 안). 바뀔 때만 보낸다(T3-10 ⑤) —
   *  층은 바로(계단의 예고 높이를 클라가 그 층으로 잡게), near 만 바뀌면 SRV.HINT_GAP_MS 에 한 번까지. 새 연결은 첫 틱에 */
  private broadcastHints(now: number): void {
    let cache: Map<string, string> | null = null;
    for (const p of this.players.values()) {
      if (!p.sess) continue;
      const c = this.chasers.get(this.worldKey(p));
      if (!c) continue;
      const near = c.floor === p.f && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) <= CHASER.SIGHT;
      const key = `${c.floor}|${near}`;
      if (key === p.hint) continue;
      if (p.hint.startsWith(`${c.floor}|`) && now - p.hintAt < SRV.HINT_GAP_MS) continue;
      cache ??= new Map();
      let data = cache.get(key);
      if (!data) cache.set(key, (data = JSON.stringify({ t: 'chaserHint', floor: c.floor, near } satisfies S2C)));
      p.hint = key; p.hintAt = now;
      this.sendRaw([p.sess], data);
    }
  }

  /** snap 10Hz(같은 세계·층). 그 층에 나 혼자이고 교무부장님도 안 보이면 SRV.SOLO_SNAP_EVERY 틱에 한 번(시계 맞춤용, T3-10 ⑤).
   *  관전 중인 교사(T3-16)는 대상의 세계·층 snap 을 같은 문자열로 함께 받는다 — 혼자 줄이기는 학생 본인에게만(교사에게는 그 한 명이 볼거리) */
  private broadcastSnaps(now: number): void {
    const groups = new Map<string, { f: FloorId; p: PoseTuple[]; to: Session[]; who: Player[]; watch: Session[] }>();
    for (const p of this.players.values()) {
      const key = `${this.worldKey(p)}|${p.f}`;
      let g = groups.get(key);
      if (!g) { g = { f: p.f, p: [], to: [], who: [], watch: [] }; groups.set(key, g); }
      const posture = p.crouch ? POSTURE_CODE.CROUCH : p.run ? POSTURE_CODE.RUN : POSTURE_CODE.STAND;
      g.p.push([p.id, r2(p.x), r2(p.z), r2(p.yaw), STATE_CODE[p.state], posture]);
      if (p.sess) { g.to.push(p.sess); g.who.push(p); }
    }
    for (const [sess, w] of this.watches) {   // 학생이 없는 층의 교무부장님을 따라가면 p 가 빈 snap
      const key = `${w.wk}|${w.f}`;
      let g = groups.get(key);
      if (!g) { g = { f: w.f, p: [], to: [], who: [], watch: [] }; groups.set(key, g); }
      g.watch.push(sess);
    }
    for (const [key, g] of groups) {
      if (g.to.length === 0 && g.watch.length === 0) continue;
      const ch = this.chasers.get(Number(key.slice(0, key.indexOf('|'))));
      const c = ch && (ch.floor === g.f || onStairsFrom(ch, g.f)) ? chaserTuple(ch) : null;
      let to = g.to;
      if (g.p.length === 1 && !c && g.who.length === 1) {
        const me = g.who[0]!;
        if (this.ticks - me.soloAt < SRV.SOLO_SNAP_EVERY) to = [];
        else me.soloAt = this.ticks;
      } else for (const q of g.who) q.soloAt = -Infinity;
      if (g.watch.length) to = to.length ? [...to, ...g.watch] : g.watch;
      if (to.length === 0) continue;
      const msg: S2C = c && ch!.floor !== g.f ? { t: 'snap', f: g.f, ts: now, p: g.p, c, cf: FLOOR_INDEX[ch!.floor] - FLOOR_INDEX[g.f] } : { t: 'snap', f: g.f, ts: now, p: g.p, c };
      this.sendRaw(to, JSON.stringify(msg), true);
    }
  }

  private broadcastTeams(): void {
    const by = new Map<number, Player[]>();
    for (const p of this.players.values()) {
      if (p.team < 1) continue;
      let l = by.get(p.team);
      if (!l) by.set(p.team, (l = []));
      l.push(p);
    }
    for (const list of by.values()) {
      const to = list.filter((p) => p.sess).map((p) => p.sess!);
      if (to.length === 0) continue;
      const msg: S2C = { t: 'team', mates: list.map((p) => [p.id, p.f, r2(p.x), r2(p.z), STATE_CODE[p.state]]) };
      this.sendRaw(to, JSON.stringify(msg), true);
    }
  }

  /** 교사 평면도: 모든 층의 플레이어 전원 + 추격자 전부. 교사가 없으면 만들지 않는다. */
  private broadcastOverview(now: number): void {
    if (this.teachers.size === 0) return;
    const p: [number, FloorId, number, number, number][] = [];
    for (const q of this.players.values()) p.push([q.id, q.f, r2(q.x), r2(q.z), STATE_CODE[q.state]]);
    const c: OverviewChaser[] = [];
    for (const [wk, ch] of this.chasers) { const [x, z, yaw, code, target] = chaserTuple(ch); c.push([ch.floor, wk, x, z, yaw, code, target]); }
    this.sendRaw([...this.teachers], JSON.stringify({ t: 'overview', ts: now, p, c } satisfies S2C), true);
  }

  // ---------------- 도움 ----------------
  private seed(wk: number): number { return (Number(this.code) || 1) * 31 + wk; }

  /** 판 진행 비율 0~1 (일시정지 제외) */
  private elapsed(now: number): number {
    if (this.endsAt === null) return 0;
    const total = RULES.GAME_MIN * 60_000;
    return clamp(1 - (this.endsAt - now) / total, 0, 1);
  }

  chaserPlayer(p: Player, now: number): ChaserPlayer {
    return { id: p.id, floor: p.f, pos: { x: p.x, z: p.z }, state: p.state, run: p.run, crouch: p.crouch, immune: now < p.graceUntil };
  }

  private addScore(team: number, v: number): void {
    if (team >= 1 && team <= this.teams) this.scores[team - 1]! += v;
  }
  worldKey(p: Player): number {
    return this.mode === 'separate' && this.phase !== 'lobby' && p.team >= 1 ? p.team : 0;
  }
  private world(wk: number): ObjWorld {
    let w = this.worlds.get(wk);
    if (!w) this.worlds.set(wk, (w = createWorld()));
    return w;
  }
  worldOf(p: Player): ObjWorld { return this.world(this.worldKey(p)); }

  /** 서버가 위치를 정한다(시작·졸음 이동·T2-3 잡힘/풀려남). 연결돼 있으면 correct 를 보낸다. */
  place(p: Player, s: Spot, why: 'spawn' | 'caught' | 'release', now: number): void {
    p.f = s.f; p.x = s.x; p.z = s.z; p.yaw = s.yaw; p.run = false; p.crouch = false;
    p.move = freshMove(s.f, s.x, s.z, now); p.correctedAt = now; p.anchor = { ...s };
    this.send(p.sess, { t: 'correct', f: s.f, x: s.x, z: s.z, yaw: s.yaw, why });
  }

  /** 밤 시작 자리(GDD 5절 P-24): n조 = 밤 시작 층 SRV.NIGHT_ROOMS[n-1] 교실 앞(칠판과 첫 줄 책상 사이). 교실이 없으면 복도 */
  nightSpot(team: number, i: number): Spot {
    const r = getRoom(LAYOUT, SRV.NIGHT_ROOMS[team - 1] ?? '');
    if (!r || r.floor !== SRV.NIGHT_FLOOR) return this.spawnSpot(SRV.NIGHT_FLOOR, i);
    const m = SRV.HOLD_MARGIN, k = (i * 0.618034) % 1;
    const z = r.rect.z0 + m + (r.rect.z1 - r.rect.z0 - 2 * m) * k;
    return { f: r.floor, x: r2(r.rect.x0 + SRV.NIGHT_FRONT), z: r2(z), yaw: 0 };
  }

  /** 복도 시작 위치. 낮 대기실은 조 교실 앞 복도, 밤은 복도 전체에 고르게. 같은 i 는 같은 자리. */
  spawnSpot(floor: FloorId, i: number): Spot {
    const fl = FLOORS.get(floor) ?? FLOORS.get(SRV.LOBBY_FLOOR)!;
    let x0 = annexEdge(fl) + SRV.SPAWN_EDGE, x1 = floorExtent(fl) - SRV.SPAWN_EDGE;
    if (fl.id === SRV.LOBBY_FLOOR) {
      const rooms = SRV.TEAM_ROOMS.slice(0, this.teams).map((id) => getRoom(LAYOUT, id)).filter((r) => r && r.floor === fl.id);
      if (rooms.length > 0) { x0 = Math.min(...rooms.map((r) => r!.rect.x0)); x1 = Math.max(...rooms.map((r) => r!.rect.x1)); }
    }
    const k = (i * 0.618034) % 1;                 // 황금비 수열: 사람 수와 상관없이 고르게 퍼짐
    const z = (((i % 5) - 2) / 2) * SRV.SPAWN_Z;
    return { f: fl.id, x: r2(x0 + (x1 - x0) * k), z: r2(z), yaw: 0 };
  }

  private noise(world: number, floor: FloorId, pos: Vec2, kind: NoiseKind, by?: number): void {
    this.noises.push({ world, floor, pos, kind, by });
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && p.f === floor && this.worldKey(p) === world) to.push(p.sess);
    if (to.length) this.sendRaw(to, JSON.stringify({ t: 'noise', f: floor, x: r2(pos.x), z: r2(pos.z), kind } satisfies S2C));
  }

  roster(): PlayerInfo[] {
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, state: p.state, style: p.style }));
  }
  private broadcastRoster(): void { this.toAll({ t: 'roster', players: this.roster() }); }

  teamStatus(): TeamStatus[] {
    return Array.from({ length: this.teams }, (_, i) => ({ team: i + 1, keys: [], solved: [], score: this.scores[i] ?? 0, escapedRank: null }));
  }

  /** 그 세계·층에서 사람 사이를 막는 것: 층의 벽 + 지금 닫히거나 잠긴 문(내린 블라인드). except = 판정 대상 사물 자신 */
  private blockers(wk: number, f: FloorId, except?: string): Segment[] {
    const fl = FLOORS.get(f);
    if (!fl) return [];
    const w = this.world(wk);
    return sightWalls(fl, (id) => (id === except ? 'open' : w.states.get(id)));
  }

  /** 그 세계의 플레이어 + 그 세계를 관전 중인 교사(T3-16) */
  private toWorld(wk: number, msg: S2C): void {
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.worldKey(p) === wk) to.push(p.sess);
    for (const [sess, w] of this.watches) if (w.wk === wk) to.push(sess);
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }
  /** 플레이어 전원 + 교사 (roster·phase·board·announce·end) */
  private toAll(msg: S2C): void {
    const to: Session[] = [...this.teachers];
    for (const p of this.players.values()) if (p.sess) to.push(p.sess);
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }
  private error(sess: Session, code: Extract<S2C, { t: 'error' }>['code'], msg: string): void {
    this.send(sess, { t: 'error', code, msg });
  }
  private send(sess: Session | null, msg: S2C): void {
    if (sess) this.sendRaw([sess], JSON.stringify(msg));
  }
  /** droppable: 느린 연결에는 건너뛰어도 되는 메시지(snap·team). 버퍼가 HARD_BUF 를 넘은 연결은 끊는다(다음 Hub 틱이 졸음 처리) */
  private sendRaw(to: Session[], data: string, droppable = false): void {
    for (const s of to) {
      if (s.dead) continue;
      const buf = s.conn.buffered?.() ?? 0;
      if (buf > SRV.HARD_BUF) {
        s.dead = true;
        try { if (s.conn.terminate) s.conn.terminate(); else s.conn.close(); } catch { /* 이미 끊김 */ }
        continue;
      }
      if (droppable && buf > SRV.SLOW_BUF) continue;
      try { s.conn.send(data); } catch { /* 끊긴 연결: close 이벤트가 정리한다 */ }
    }
  }
}
