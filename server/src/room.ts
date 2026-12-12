// 방 하나 = 건물 하나(GDD 3절). 방 상태·게임 루프(10Hz). ARCHITECTURE 5절, CONTRACTS 3절.
// 틱 순서: (입력은 메시지가 올 때 바로 반영) → 사물 시간 경과 → [추격자·잡힘: T2-3] → 타이머 → snap/team/board 방송.
// 시계(now, ms)는 바깥에서 넣는다 — 테스트가 가짜 시계로 돌린다.
import { NET, PLAYER, RULES } from '@sehwa/shared/constants';
import type { NoiseKind } from '@sehwa/shared/interactables';
import { annexEdge, floorExtent, getRoom } from '@sehwa/shared/layout';
import {
  CLOSE, POSTURE_CODE, STATE_CODE, TEACHER_ID,
  type C2S, type OverviewChaser, type PState, type PlayerInfo, type PoseTuple, type RoomMode, type S2C, type Spot, type TeamStatus,
} from '@sehwa/shared/protocol';
import type { FloorId, Vec2 } from '@sehwa/shared/types';
import { FLOORS, LAYOUT, LINES, OBJECTS } from './data';
import { SRV } from './tuning';
import { autoAssign, canReach, canThrow, checkMove, checkTeacherMove, checkTeam, freshMove, type MoveState } from './validate';
import { createWorld, diffs, interact, resetWorld, stepWorld, type ObjWorld } from './world';

export type Phase = 'lobby' | 'playing' | 'paused' | 'ended';

/** 연결 하나. ws 를 감싼 것(테스트는 가짜). close 의 code 는 protocol CLOSE(일부러 끊음 → 클라가 재접속하지 않음) */
export interface Conn { send(data: string): void; close(code?: number): void; buffered?(): number }
/** 연결의 서버 쪽 기록. pid: null = hello 전, 0 = 교사, 1~ = 플레이어 */
export interface Session { conn: Conn; room: Room | null; pid: number | null }

export interface Player {
  id: number; name: string; team: number; state: PState; style: number; token: string;
  sess: Session | null;
  f: FloorId; x: number; z: number; yaw: number; run: boolean; crouch: boolean;
  move: MoveState; correctedAt: number;
  chalk: boolean; lastLand: number; eatingUntil: number;
  asleepSince: number; wasState: PState; movedAsleep: boolean;
  caught: { line: string; releaseAt: number } | null;   // T2-3 이 채운다. 재접속 때 caught 를 다시 보낸다
}

/** 이 틱에 난 소리. T2-3 추격자 청각 입력(ChaserNoise)으로 넘긴다. */
export interface RoomNoise { world: number; floor: FloorId; pos: Vec2; kind: NoiseKind; by?: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const TEAM_EVERY = Math.max(1, Math.round(NET.TICK_HZ / NET.TEAM_HZ));

export class Room {
  phase: Phase = 'lobby';
  endsAt: number | null = null;
  private remainMs = 0;
  readonly players = new Map<number, Player>();
  readonly teachers = new Set<Session>();
  /** 0 = 방 전체가 함께 쓰는 사물 상태. separate 모드의 밤에는 조 번호별 */
  readonly worlds = new Map<number, ObjWorld>([[0, createWorld()]]);
  noises: RoomNoise[] = [];
  private nextId = 1;
  private ticks = 0;
  private lastBoard = 0;
  emptySince: number;

  constructor(readonly code: string, readonly mode: RoomMode, readonly teams: number, now: number,
    private readonly forget: (token: string) => void = () => {}) {
    this.emptySince = now;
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

  addPlayer(name: string, token: string, sess: Session, now: number): Player {
    const id = this.nextId++;
    const spot = this.spawnSpot(this.phase === 'lobby' ? SRV.LOBBY_FLOOR : SRV.NIGHT_FLOOR, id);
    const p: Player = {
      id, name, team: 0, state: 'free', style: 0, token, sess: null,
      f: spot.f, x: spot.x, z: spot.z, yaw: spot.yaw, run: false, crouch: false,
      move: freshMove(spot.f, spot.x, spot.z, now), correctedAt: -Infinity,
      chalk: false, lastLand: -Infinity, eatingUntil: 0,
      asleepSince: 0, wasState: 'free', movedAsleep: false, caught: null,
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
    p.move = freshMove(p.f, p.x, p.z, now); p.correctedAt = -Infinity;   // 클라는 welcome.pos 에서 다시 시작한다
    this.send(sess, { t: 'welcome', you: p.id, role: 'student', token: p.token, room: this.code, phase: this.phase, players: this.roster(), endsAt: this.endsAt, pos: { f: p.f, x: p.x, z: p.z, yaw: p.yaw }, teams: this.teams });
    this.send(sess, { t: 'objs', s: diffs(this.worldOf(p)) });
    if (p.state === 'caught' && p.caught) this.send(sess, { t: 'caught', id: p.id, line: p.caught.line, releaseAt: p.caught.releaseAt });
    this.broadcastRoster();
  }

  /** 연결이 끊겼다. 플레이어는 그 자리에서 '졸음'(잡히지 않음), 판이 끝날 때까지 상태를 보존한다. */
  detach(sess: Session, now: number): void {
    if (sess.pid === TEACHER_ID) { this.teachers.delete(sess); }
    else if (sess.pid !== null) {
      const p = this.players.get(sess.pid);
      if (p && p.sess === sess) {
        p.sess = null;
        if (p.state === 'free' || p.state === 'hidden') {
          p.wasState = 'free'; p.state = 'asleep'; p.asleepSince = now; p.movedAsleep = false;
        }
        this.broadcastRoster();
      }
    }
    sess.room = null; sess.pid = null;
    if (this.connections() === 0) this.emptySince = now;
  }

  // ---------------- 메시지 ----------------
  handle(sess: Session, m: C2S, now: number): void {
    if (sess.pid === TEACHER_ID) {
      if (m.t === 'admin') this.admin(sess, m.cmd, m.arg, now);
      else if (m.t === 'setTeam') this.setTeam(sess, m.id, m.team);
      return;
    }
    const p = sess.pid !== null ? this.players.get(sess.pid) : undefined;
    if (!p) return;
    switch (m.t) {
      case 'admin': case 'setTeam': return this.error(sess, 'notAllowed', '교사만 할 수 있어요');
      case 'pose': return this.onPose(p, m, now);
      case 'team': return this.onTeam(p, m.team);
      case 'interact': return this.onInteract(p, m.id, m.action, now);
      case 'throw': return this.onThrow(p, m.x, m.z);
      case 'land': return this.onLand(p, now);
      default: return;   // hide·puzzle·rescue·broadcast·useExit … 는 T2-3 이후
    }
  }

  private active(): boolean { return this.phase === 'lobby' || this.phase === 'playing'; }

  private onPose(p: Player, m: Extract<C2S, { t: 'pose' }>, now: number): void {
    if (!this.active() || p.state === 'escaped') return;
    const v = checkMove(FLOORS, p.move, m.f, m.x, m.z, now);
    if (v.ok) {
      p.move = v.next; p.f = m.f; p.x = m.x; p.z = m.z; p.yaw = m.yaw;
      p.run = m.run === 1; p.crouch = m.crouch === 1;
      return;
    }
    p.move = { ...p.move, t: now, budget: v.budget };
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
    if (!this.active() || p.state !== 'free' || !e || !canReach(p, e.floor, e.def)) return this.error(p.sess, 'notAllowed', '여기서는 할 수 없어요');
    if (e.def.kind === 'chalk' && p.chalk) return this.error(p.sess, 'notAllowed', '분필은 하나만 들 수 있어요');
    const wk = this.worldKey(p);
    const r = interact(this.world(wk), e, action, now, { run: p.run, crouch: p.crouch });
    if (!r.ok) return this.error(p.sess, r.code, r.code === 'cooldown' ? '잠시 뒤에 다시 해 보세요' : '여기서는 할 수 없어요');
    if (r.changed) this.toWorld(wk, { t: 'obj', id, state: r.state });
    if (r.noise) this.noise(wk, e.floor, e.def.pos, r.noise, p.id);
    if (r.loot) {
      if (r.loot === 'chalk') p.chalk = true;
      else p.eatingUntil = now + PLAYER.EAT_S * 1000;
      this.send(p.sess, { t: 'loot', id, item: r.loot });
    }
  }

  private onThrow(p: Player, x: number, z: number): void {
    if (!p.sess) return;
    if (!this.active() || p.state !== 'free' || !p.chalk || !canThrow(p, { x, z })) return this.error(p.sess, 'notAllowed', '던질 수 없어요');
    p.chalk = false;
    this.noise(this.worldKey(p), p.f, { x, z }, 'chalk', p.id);
  }

  private onLand(p: Player, now: number): void {
    if (!this.active() || p.state !== 'free' || p.crouch || now - p.lastLand < PLAYER.JUMP_MIN_S * 1000) return;
    p.lastLand = now;
    this.noise(this.worldKey(p), p.f, { x: p.x, z: p.z }, 'land', p.id);
  }

  // ---------------- 교사 ----------------
  private admin(sess: Session, cmd: Extract<C2S, { t: 'admin' }>['cmd'], arg: string | number | undefined, now: number): void {
    const bad = () => this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    switch (cmd) {
      case 'start': return this.phase === 'lobby' ? this.start(now) : bad();
      case 'pause':
        if (this.phase !== 'playing' || this.endsAt === null) return bad();
        this.remainMs = Math.max(0, this.endsAt - now); this.endsAt = null;
        return this.setPhase('paused');
      case 'resume':
        if (this.phase !== 'paused') return bad();
        this.endsAt = now + this.remainMs;
        return this.setPhase('playing');
      case 'end': return this.phase === 'ended' ? bad() : this.end();
      case 'kick': {
        const p = this.players.get(Number(arg));
        return p ? this.kick(p, now) : bad();
      }
    }
  }

  /** 교사가 학생 조를 옮긴다(낮 대기실에서만). 교실 위치는 보지 않고 정원만 지킨다. */
  private setTeam(sess: Session, id: number, team: number): void {
    const p = this.players.get(id);
    if (this.phase !== 'lobby' || !p) return this.error(sess, 'notAllowed', '지금은 조를 옮길 수 없어요');
    if (team === p.team) return;
    const v = checkTeacherMove(team, this.teams, this.members(team, p), this.players.size);
    if (!v.ok) return this.error(sess, v.code, v.code === 'full' ? '이 조는 자리가 다 찼어요' : '그런 조가 없어요');
    p.team = team;
    this.broadcastRoster();
  }

  private members(team: number, except: Player): number {
    let n = 0;
    for (const q of this.players.values()) if (q.team === team && q !== except) n++;
    return n;
  }

  private start(now: number): void {
    // 1) 조 미정 → 인원 적은 조부터 (GDD 3-1)
    const counts = Array.from({ length: this.teams }, () => 0);
    const none: Player[] = [];
    for (const p of this.players.values()) { if (p.team >= 1 && p.team <= this.teams) counts[p.team - 1]!++; else none.push(p); }
    autoAssign(counts, none.length).forEach((t, i) => { none[i]!.team = t; });
    // 2) 낮에 만진 사물은 밤 시작 때 원래대로
    for (const [id, state] of resetWorld(this.world(0), OBJECTS)) this.toWorld(0, { t: 'obj', id, state });
    if (this.mode === 'separate') for (let t = 1; t <= this.teams; t++) this.worlds.set(t, createWorld());
    // 3) 판 시작
    this.phase = 'playing';
    this.endsAt = now + RULES.GAME_MIN * 60_000;
    this.lastBoard = now;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: this.endsAt });
    this.broadcastRoster();
    this.toAll({ t: 'announce', kind: 'story', text: (LINES.prologue ?? []).join('\n') });
    // 4) 모두 밤 시작 층으로
    for (const p of this.players.values()) {
      p.chalk = false; p.eatingUntil = 0;
      this.place(p, this.spawnSpot(SRV.NIGHT_FLOOR, p.id), 'spawn', now);
    }
    this.toAll({ t: 'board', teams: this.teamStatus() });
  }

  private end(): void {
    this.phase = 'ended'; this.endsAt = null;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: null });
    this.toAll({ t: 'end', teams: this.teamStatus() });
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
          this.place(p, this.spawnSpot(SRV.NIGHT_FLOOR, p.id), 'spawn', now);
        }
      }
      if (this.endsAt !== null && now >= this.endsAt) this.end();
    }
    if (this.phase === 'ended') { this.noises = []; return; }
    this.broadcastSnaps(now);
    if (this.ticks % TEAM_EVERY === 0) { this.broadcastTeams(); this.broadcastOverview(now); }
    if (this.phase === 'playing' && now - this.lastBoard >= SRV.BOARD_S * 1000) {
      this.lastBoard = now;
      this.toAll({ t: 'board', teams: this.teamStatus() });
    }
    this.noises = [];
  }

  private broadcastSnaps(now: number): void {
    const groups = new Map<string, { f: FloorId; p: PoseTuple[]; to: Session[] }>();
    for (const p of this.players.values()) {
      const key = `${this.worldKey(p)}|${p.f}`;
      let g = groups.get(key);
      if (!g) { g = { f: p.f, p: [], to: [] }; groups.set(key, g); }
      const posture = p.crouch ? POSTURE_CODE.CROUCH : p.run ? POSTURE_CODE.RUN : POSTURE_CODE.STAND;
      g.p.push([p.id, r2(p.x), r2(p.z), r2(p.yaw), STATE_CODE[p.state], posture]);
      if (p.sess) g.to.push(p.sess);
    }
    for (const g of groups.values()) {
      if (g.to.length === 0) continue;
      const msg: S2C = { t: 'snap', f: g.f, ts: now, p: g.p, c: null };   // c: 추격자 — T2-3
      this.sendRaw(g.to, JSON.stringify(msg), true);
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
    const c: OverviewChaser[] = [];   // 추격자 — T2-3 이 [층, 세계, x, z, yaw, 상태, 대상] 으로 채운다
    this.sendRaw([...this.teachers], JSON.stringify({ t: 'overview', ts: now, p, c } satisfies S2C), true);
  }

  // ---------------- 도움 ----------------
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
    p.move = freshMove(s.f, s.x, s.z, now); p.correctedAt = now;
    this.send(p.sess, { t: 'correct', f: s.f, x: s.x, z: s.z, yaw: s.yaw, why });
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
    return Array.from({ length: this.teams }, (_, i) => ({ team: i + 1, keys: [], solved: [], score: 0, escapedRank: null }));
  }

  private toWorld(wk: number, msg: S2C): void {
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.worldKey(p) === wk) to.push(p.sess);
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
  /** droppable: 느린 연결에는 건너뛰어도 되는 메시지(snap·team) */
  private sendRaw(to: Session[], data: string, droppable = false): void {
    for (const s of to) {
      if (droppable && (s.conn.buffered?.() ?? 0) > SRV.SLOW_BUF) continue;
      try { s.conn.send(data); } catch { /* 끊긴 연결: close 이벤트가 정리한다 */ }
    }
  }
}
