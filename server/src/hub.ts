// 접속 관리: hello(입장·교사 PIN·token 재접속), 지금 수업 방(T3-17: 서버에 하나, 방 코드 없음)·새 판, 메시지 속도 제한, 하트비트, 방 정리.
// ws 를 직접 모른다 — index.ts 가 Conn 으로 감싸 넘긴다(테스트는 가짜 Conn).
import { CLASS_NAME_MAX, RULES, type Difficulty } from '@sehwa/shared/constants';
import { CLOSE, TEACHER_ID, type C2S, type RoomMode, type S2C } from '@sehwa/shared/protocol';
import type { Shelf } from './board';
import { Hall } from './hall';
import { Room, type Conn, type Session } from './room';
import { SRV } from './tuning';
import { cleanName, cleanTeamName, parseC2S } from './validate';

interface Link extends Session {
  openedAt: number; tokens: number; refillAt: number; dropped: number;
  /** 지난 ping 뒤로 pong 이나 메시지가 왔는가 */
  alive: boolean; pingAt: number;
}

/** 같은 별명 확인 중(T5-9): 새 연결 next 가 hello 를 보냈는데 그 별명 자리의 옛 연결 old 가 접속 중 → old 에 ping, until 까지 답이 없으면 old 를 끊고 hello 를 다시 처리 */
interface Probe { next: Link; old: Link; hello: Extract<C2S, { t: 'hello' }>; until: number }

/** PIN 실패 기록(한 IP 또는 서버 전체) */
interface Fails { n: number; since: number; lockUntil: number }

export interface HubOptions {
  teacherPin?: string;
  newToken: () => string;
  pinEquals?: (a: string, b: string) => boolean;
  random?: () => number;
  /** 반마다 찾은 것을 두는 곳(T5-143). 없으면 수업 동안만 기억한다 */
  shelf?: Shelf;
  /** 선생님이 '이 기기 기억하기'를 고른 기기(T5-105): issue = 새 기억 표, ok = 아직 쓸 수 있는 표인가. 없으면 기억하지 않는다 */
  trust?: { issue(now: number, device: string): string; ok(pass: string, now: number, device: string): boolean };
}

export class Hub {
  readonly rooms = new Map<string, Room>();
  /** 지금 수업(T3-17). 학생 hello 는 모두 여기로. 없거나 끝난 판이면 학생은 error noClass 로 기다린다 */
  current: Room | null = null;
  /** token → 방 코드·플레이어 id(0 = 교사). 판이 끝나도 방이 지워질 때까지 남는다 */
  readonly tokens = new Map<string, { code: string; pid: number }>();
  /** 교사가 내보낸 학생의 자리표(T5-117) */
  private readonly sentOut = new Set<string>();
  /** 자유롭게 하는 수업(Hall)이 닫힐 때 그 반 학생들의 자리표 */
  private readonly past = new Set<string>();
  private readonly pending = new Set<Link>();
  private readonly links = new Set<Link>();
  private readonly probes: Probe[] = [];
  private readonly pinFails = new Map<string, Fails>();
  private readonly globalFails: Fails = { n: 0, since: 0, lockUntil: 0 };
  private readonly dayFails = new Map<string, Fails>();      // IP 마다 하루치
  /** 한 번이라도 맞는 PIN(이나 기억 표)으로 들어온 기기 표시. 이 기기는 자기 실패만 센다 — 같은 와이파이의 누가 계속 틀려도 안 잠긴다(T5-105 검수) */
  private readonly goodDevices = new Set<string>();
  private prunedAt = 0;

  constructor(private readonly opts: HubOptions) {}

  /** 서버가 막 켜졌다: 꺼지기 전에 교사가 열어 둔 수업이 있으면 그대로 다시 연다(T5-146). 하던 판은 이어지지 않는다 */
  reopen(now: number): void {
    const was = this.opts.shelf?.opened?.();
    if (!was || this.current) return;
    const room = this.createRoom('free', RULES.ROOM_NO_MAX, now);
    if (!(room instanceof Hall)) return;
    this.current = room;
    room.difficulty = was.level;
    if (was.name) room.nameClass(was.name);
    room.setState(was.held ? 'held' : 'open');
  }

  open(conn: Conn, now: number): Session {
    const s: Link = { conn, room: null, pid: null, openedAt: now, tokens: SRV.MSG_BURST, refillAt: now, dropped: 0, alive: true, pingAt: now };
    this.pending.add(s);
    this.links.add(s);
    return s;
  }

  /** 연결이 닫혔다(ws close). 여러 번 불러도 된다 */
  close(sess: Session, now: number): void {
    this.pending.delete(sess as Link);
    this.links.delete(sess as Link);
    sess.room?.detach(sess, now);
  }

  /** ws pong */
  pong(sess: Session): void { (sess as Link).alive = true; }

  message(sess: Session, data: string, now: number): void {
    const s = sess as Link;
    s.alive = true;
    s.tokens = Math.min(SRV.MSG_BURST, s.tokens + ((now - s.refillAt) / 1000) * SRV.MSG_RATE);
    s.refillAt = now;
    if (s.tokens < 1) {
      if (++s.dropped > SRV.MSG_ABUSE) s.conn.close(CLOSE.ABUSE);
      return;
    }
    s.tokens -= 1;
    let raw: unknown;
    try { raw = JSON.parse(data); } catch { return; }
    const m = parseC2S(raw);
    if (!m) return;
    if (m.t === 'hello') return this.hello(s, m, now);
    if (m.t === 'admin' && m.cmd === 'new' && s.room instanceof Hall && s.pid === TEACHER_ID) return this.nextClass(s, s.room, m.arg, now);
    if (m.t === 'admin' && m.cmd === 'new' && s.room && s.pid === TEACHER_ID) return this.newGame(s, s.room, m.arg, now);
    if (s.room) s.room.handle(s, m, now);
  }

  tick(now: number): void {
    if (this.probes.length) this.settleProbes(now);
    for (const s of this.pending) {
      if (s.room) this.pending.delete(s);
      else if (now - s.openedAt > SRV.HELLO_TIMEOUT_MS) { this.pending.delete(s); s.conn.close(CLOSE.TIMEOUT); }
    }
    // 하트비트(반쪽 끊김: 태블릿 잠금·AP 이탈) + 방이 끊으라고 표시한 느린 연결
    let pings = 0;   // 한 틱에 SRV.PINGS_PER_TICK 개까지(한꺼번에 붙은 30명이 같은 틱에 ping 하지 않게, T3-10 ⑤). 나머지는 다음 틱
    for (const s of this.links) {
      if (s.dead) { this.kill(s, now); continue; }
      if (!s.conn.ping || now - s.pingAt < SRV.HEARTBEAT_MS) continue;
      if (!s.alive) { this.kill(s, now); continue; }
      if (pings++ >= SRV.PINGS_PER_TICK) continue;
      s.alive = false; s.pingAt = now;
      try { s.conn.ping(); } catch { this.kill(s, now); }
    }
    for (const room of this.rooms.values()) {
      room.tick(now);
      if (room.endedAt !== null && now - room.endedAt > SRV.ENDED_KEEP_MS) { room.closeAll(CLOSE.TIMEOUT); this.dropRoom(room); }
      else if (room.connections() === 0 && now - room.emptySince > SRV.ROOM_IDLE_MS && !(room instanceof Hall && room.opened)) { if (room instanceof Hall) room.closeAll(CLOSE.TIMEOUT); this.dropRoom(room); }
    }
    if (now - this.prunedAt > SRV.PIN_WINDOW_MS) {
      this.prunedAt = now;
      for (const [k, f] of this.pinFails) if (now - f.since > SRV.PIN_WINDOW_MS && now >= f.lockUntil) this.pinFails.delete(k);
      for (const [k, f] of this.dayFails) if (now - f.since > SRV.PIN_DAY_MS && now >= f.lockUntil) this.dayFails.delete(k);
    }
  }

  /** 연결을 바로 끊고(terminate) 방에서 뗀다. ws 의 close 이벤트가 뒤에 와도 아무 일 없다 */
  private kill(s: Link, now: number): void {
    s.dead = true;
    try { if (s.conn.terminate) s.conn.terminate(); else s.conn.close(); } catch { /* 이미 끊김 */ }
    this.close(s, now);
  }

  private hello(s: Link, m: Extract<C2S, { t: 'hello' }>, now: number): void {
    if (s.room) return;   // 한 연결에 hello 는 한 번
    if (this.probes.some((q) => q.next === s)) return;   // 같은 별명 확인 중(T5-9)에 다시 온 hello 는 버린다
    // token 재접속: 방이 살아 있으면 이전 자리로. 모르는 token(서버 재시작 등)은 새 입장으로 처리
    if (m.token) {
      if (this.sentOut.has(m.token)) {      // 화면이 꺼졌거나 와이파이가 끊긴 사이에 내보낸 학생(T5-117): 새 학생으로 들이지 않고 알린다
        this.reply(s, { t: 'kicked', ...(this.current?.isBarred(m.device, now) ? { barred: true as const } : {}) });
        s.conn.close(CLOSE.KICKED);
        return;
      }
      if (this.past.has(m.token)) { this.reply(s, { t: 'kicked', over: true }); s.conn.close(CLOSE.KICKED); return; }      // 화면이 꺼진 사이에 그 수업이 끝났다(T5-143): 다음 반의 수업에 옛 별명으로 저절로 들어가지 않게
      const rec = this.tokens.get(m.token);
      const room = rec && this.rooms.get(rec.code);
      if (rec && room) {
        if (rec.pid === 0) { if (m.screen && room instanceof Hall) room.addScreen(s, m.token, now); else room.addTeacher(s, m.token, now); return; }
        const p = room.players.get(rec.pid);
        if (p) { if (m.device) p.device = m.device; room.attach(p, s, now); return; }
      }
    }
    if (m.role === 'teacher') return this.teacherHello(s, m, now);
    // 학생: hello.room 은 무시하고 지금 수업으로(T3-17)
    const name = cleanName(m.name);
    if (!name) return this.reply(s, { t: 'error', code: 'badName', msg: '이름은 1~8자, 바른 말로 써 주세요' });
    const room = this.current;
    if (!room || room.phase === 'ended' || (room instanceof Hall && !room.opened)) {
      s.openedAt = now;   // 기다리는 동안 다시 보내는 hello 마다 hello 시간 제한을 새로 센다
      return this.reply(s, { t: 'error', code: 'noClass', msg: '수업이 아직 열리지 않았어요. 잠시 기다려 주세요' });
    }
    if (room.isBarred(m.device, now)) return this.reply(s, { t: 'error', code: 'barred', msg: '선생님이 내보냈어요. 다시 들어오려면 선생님께 말씀드리세요' });
    // 같은 별명 = 같은 자리(T5-9, GDD 3-2 P-28): 탭을 닫았거나 기기를 바꿔 token 이 없어도, 그 별명 자리가 끊겨 있으면 그 자리로
    // (조·순번·잡힘·멋·위치 그대로, late 연출 없음). 접속 중이면 옛 연결에 ping 해 SRV.NAME_PROBE_MS 기다린다 — 답이 없으면(태블릿이 갑자기 꺼져
    // 반쯤 살아 있는 소켓) 끊고 새 연결이 잇고, 답이 오면 '이미 쓰는 별명'으로 거절. 새 자리를 만들어 명단에 두 줄이 되지 않게
    const same = room.byName(name);
    if (same) {
      if (!same.sess) { if (m.device) same.device = m.device; room.attach(same, s, now); return; }
      const old = same.sess as Link;
      if (!old.conn.ping || this.probes.some((q) => q.old === old)) return this.nameTaken(s);
      old.alive = false; old.pingAt = now;   // 이 ping 이 하트비트도 겸한다(다음 하트비트는 HEARTBEAT_MS 뒤)
      try { old.conn.ping(); } catch { this.kill(old, now); return this.hello(s, m, now); }
      s.openedAt = now;   // 기다리는 동안 hello 시간 제한에 걸리지 않게
      this.probes.push({ next: s, old, hello: m, until: now + SRV.NAME_PROBE_MS });
      return;
    }
    if (room.players.size >= RULES.MAX_PLAYERS) return this.reply(s, { t: 'error', code: 'full', msg: '방이 가득 찼어요' });
    const token = this.opts.newToken();
    const p = room.addPlayer(name, token, s, now, { device: m.device });   // 밤 진행 중에 들어오면 인원이 가장 적은 조로(room.addPlayer)
    this.tokens.set(token, { code: room.code, pid: p.id });
  }

  private nameTaken(s: Link): void {
    this.reply(s, { t: 'error', code: 'badName', msg: '이미 쓰는 별명이에요. 다른 별명을 써 주세요' });
  }

  /** 같은 별명 확인(T5-9): 새 연결이 떠났으면 그만, 옛 연결이 답했으면(pong·메시지) 거절, 기다림이 끝났으면 옛 연결을 끊고 hello 를 다시 처리 */
  private settleProbes(now: number): void {
    for (let i = this.probes.length - 1; i >= 0; i--) {
      const q = this.probes[i]!;
      const gone = !this.links.has(q.next) || q.next.dead || q.next.room !== null;
      const oldGone = !this.links.has(q.old) || q.old.room === null;
      if (!gone && !oldGone && !q.old.alive && now < q.until) continue;
      this.probes.splice(i, 1);
      if (gone) continue;
      if (!oldGone && q.old.alive) { this.nameTaken(q.next); continue; }
      if (!oldGone) this.kill(q.old, now);
      this.hello(q.next, q.hello, now);
    }
  }

  /** 교사 PIN(T2-5a ②, T5-105): 기기마다 PIN_WINDOW_MS 안에 PIN_FAIL_MAX 번 틀리면 그 기기만 PIN_LOCK_MS 동안 잠근다(IP·전체·하루 상한은 tuning).
   *  잠긴 동안은 맞는 PIN 도 받지 않는다. 기억한 기기(pass)와 교사 token 재접속은 PIN 을 묻지 않으므로 잠금과 상관없다. */
  private teacherHello(s: Link, m: Extract<C2S, { t: 'hello' }>, now: number): void {
    const known = !!m.pass && !!m.device && !!this.opts.trust?.ok(m.pass, now, m.device);
    if (!known) {
      const ip = s.conn.ip ?? '', dev = m.device ? `d:${m.device}` : `n:${ip}`;      // 표시가 없는 기기끼리는 한 묶음
      const locked = (f: Fails | undefined) => !!f && now < f.lockUntil, good = !!m.device && this.goodDevices.has(m.device);
      const refuse = (code: 'badPin' | 'pinLocked' | 'pinClosed', msg: string) => { this.reply(s, { t: 'error', code, msg }); s.conn.close(CLOSE.BAD_PIN); };
      if (m.pin !== undefined) {
        if (!good && locked(this.dayFails.get(ip))) return refuse('pinClosed', '이 와이파이에서는 오늘 PIN으로 들어올 수 없어요');
        if (locked(this.pinFails.get(dev)) || (!good && (locked(this.pinFails.get(`i:${ip}`)) || locked(this.globalFails)))) return refuse('pinLocked', 'PIN을 여러 번 틀렸어요. 1분 뒤에 다시 해 보세요');
      }
      const pin = this.opts.teacherPin;
      const eq = this.opts.pinEquals ?? ((a, b) => a === b);
      if (!pin || m.pin === undefined || !eq(m.pin, pin)) {
        if (pin && m.pin !== undefined) this.pinFailed(dev, ip, now);
        return refuse('badPin', '교사 PIN이 맞지 않아요');
      }
      this.pinFails.delete(dev);
    }
    if (m.device) { if (this.goodDevices.size >= 200) this.goodDevices.clear(); this.goodDevices.add(m.device); }
    // 기억한 기기로 주소만 열었을 때(PIN 을 넣지 않음), 학생들이 아직 결과를 보고 있으면 그 판에 붙는다. 새 수업은 '새 판'을 눌러야 열린다
    const cur = this.current;
    if (known && m.pin === undefined && cur?.phase === 'ended' && [...cur.players.values()].some((p) => p.sess)) return this.addTeacher(cur, s, now, m.keep && m.device ? this.opts.trust?.issue(now, m.device) : undefined, m.screen);
    // 끝나지 않은 지금 수업이 있으면 거기에 붙고, 없으면 새로 연다(T3-17). hello.room 은 무시
    const room = this.openClass(m.screen ? 'free' : m.mode ?? 'shared', m.teams ?? SRV.TEAMS_DEFAULT, now);
    if (!room) return this.reply(s, { t: 'error', code: 'full', msg: '지금은 수업을 열 수 없어요. 잠시 뒤에 다시 해 보세요' });
    this.addTeacher(room, s, now, m.keep && m.device ? this.opts.trust?.issue(now, m.device) : undefined, m.screen);
  }

  /** 교사 admin new(T3-17): 끝난 판 다음 새 판. 지금 수업의 끝난 판에서만 */
  private newGame(s: Link, room: Room, arg: string | number | undefined, now: number): void {
    if (room !== this.current || room.phase !== 'ended') return this.reply(s, { t: 'error', code: 'notAllowed', msg: '판이 끝난 뒤에 새 판을 열 수 있어요' });
    const teams = typeof arg === 'number' && Number.isInteger(arg) ? arg : room.teams;
    if (!this.openClass(room.mode, teams, now, room.difficulty)) this.reply(s, { t: 'error', code: 'full', msg: '지금은 새 판을 열 수 없어요' });
  }

  /** 자유롭게 하는 수업의 다음 수업(T5-143, 교사 admin new, arg = 반 이름): 교사와 앞 화면은 새 수업으로, 학생은 첫 화면으로 돌려보낸다(다음 시간의 다른 학생일 수 있다) */
  private nextClass(s: Link, old: Hall, arg: string | number | undefined, now: number): void {
    const name = arg === undefined || arg === '' ? '' : cleanTeamName(String(arg), CLASS_NAME_MAX);
    if (name === null) return this.reply(s, { t: 'error', code: 'badTeamName', msg: '쓸 수 없는 반 이름이에요' });
    const room = this.createRoom('free', RULES.ROOM_NO_MAX, now);
    if (!(room instanceof Hall)) return this.reply(s, { t: 'error', code: 'full', msg: '지금은 새 수업을 열 수 없어요' });
    room.difficulty = old.difficulty;
    const { teachers, screens } = old.handOver(now);
    old.closeAll(CLOSE.KICKED);
    this.dropRoom(old);
    this.current = room;
    if (name) room.nameClass(name);
    room.setState('open');
    for (const t of teachers) this.addTeacher(room, t, now);
    for (const t of screens) this.addTeacher(room, t, now, undefined, true);
  }

  /** 지금 수업을 돌려준다. 없거나 끝난 판이면 새 방을 열고, 끝난 판에 붙어 있던 연결(교사·학생)은 새 방으로 옮긴다.
   *  옛 방은 바로 지운다 — 끊겨 있던 학생의 옛 token 은 사라져 다음 hello 때 새로 들어온다 */
  private openClass(mode: RoomMode | 'free', teams: number, now: number, difficulty?: Difficulty): Room | null {
    const old = this.current;
    if (old && old.phase !== 'ended') return old;
    const room = this.createRoom(mode, teams, now);
    if (!room) return null;
    if (difficulty) room.difficulty = difficulty;   // 새 판(admin new)은 난이도 그대로(T3-28). 새 수업은 DIFFICULTY_DEFAULT
    this.current = room;
    if (!old) return room;
    const teachers = [...old.teachers];
    const students = [...old.players.values()].filter((p) => p.sess).map((p) => ({ name: p.name, sess: p.sess!, known: { device: p.device, look: p.look } }));      // 고른 모습은 새 판에도(T5-118)
    room.barred = old.barred;
    for (const t of teachers) old.detach(t, now);
    for (const st of students) old.detach(st.sess, now);
    this.dropRoom(old);
    for (const t of teachers) this.addTeacher(room, t, now);
    for (const st of students) {
      if (room.players.size >= RULES.MAX_PLAYERS) { st.sess.conn.close(CLOSE.TIMEOUT); continue; }
      const token = this.opts.newToken();
      const p = room.addPlayer(st.name, token, st.sess, now, st.known);
      this.tokens.set(token, { code: room.code, pid: p.id });
    }
    return room;
  }

  private addTeacher(room: Room, s: Session, now: number, pass?: string, screen = false): void {
    const token = this.opts.newToken();
    this.tokens.set(token, { code: room.code, pid: TEACHER_ID });
    if (screen && room instanceof Hall) room.addScreen(s, token, now, pass); else room.addTeacher(s, token, now, pass);
  }

  private pinFailed(dev: string, ip: string, now: number): void {
    const of = (map: Map<string, Fails>, k: string) => { let f = map.get(k); if (!f) map.set(k, (f = { n: 0, since: now, lockUntil: 0 })); return f; };
    const hit = (g: Fails, max: number, window: number, lock: number) => {
      if (now - g.since > window) { g.n = 0; g.since = now; }
      if (++g.n >= max) { g.lockUntil = now + lock; g.n = 0; g.since = now; }
    };
    hit(of(this.pinFails, dev), SRV.PIN_FAIL_MAX, SRV.PIN_WINDOW_MS, SRV.PIN_LOCK_MS);
    hit(of(this.pinFails, `i:${ip}`), SRV.PIN_IP_MAX, SRV.PIN_WINDOW_MS, SRV.PIN_LOCK_MS);
    hit(this.globalFails, SRV.PIN_GLOBAL_MAX, SRV.PIN_WINDOW_MS, SRV.PIN_LOCK_MS);
    hit(of(this.dayFails, ip), SRV.PIN_DAY_MAX, SRV.PIN_DAY_MS, SRV.PIN_DAY_MS);
  }

  /** 4자리 숫자 방 코드 (ARCHITECTURE 4절, T3-17부터는 서버 안쪽 판 번호). 방이 MAX_ROOMS 개면 null. 무작위로 몇 번 뽑고 안 되면 빈 코드를 차례로 찾는다 */
  createRoom(mode: RoomMode | 'free', teams: number, now: number): Room | null {
    if (this.rooms.size >= SRV.MAX_ROOMS) return null;
    const rnd = this.opts.random ?? Math.random;
    let code = '';
    for (let i = 0; i < 20 && (code === '' || this.rooms.has(code)); i++) code = String(1000 + Math.floor(rnd() * 9000));
    for (let c = 1000; this.rooms.has(code) && c <= 9999; c++) code = String(c);
    const room = mode === 'free' ? new Hall(code, now, (t) => this.sendOut(t), this.opts.shelf ?? null, rnd) : new Room(code, mode, Math.min(RULES.MAX_TEAMS, Math.max(SRV.TEAMS_MIN, teams)), now, (t) => this.sendOut(t));
    this.rooms.set(code, room);
    return room;
  }

  /** 내보낸 학생의 자리표: 그 자리는 없어졌고, 이 표로 다시 오면 '내보냈어요'를 듣는다 */
  private sendOut(token: string): void {
    this.tokens.delete(token);
    this.keep(this.sentOut, token);
  }
  private keep(set: Set<string>, token: string): void {
    set.add(token);
    if (set.size > SRV.SENT_OUT_MAX) set.delete(set.values().next().value!);      // 오래된 것부터 잊는다
  }

  private dropRoom(room: Room): void {
    this.rooms.delete(room.code);
    if (this.current === room) this.current = null;
    for (const [t, rec] of this.tokens) if (rec.code === room.code) { this.tokens.delete(t); if (room instanceof Hall && rec.pid !== TEACHER_ID) this.keep(this.past, t); }
  }

  private reply(s: Session, msg: S2C): void {
    try { s.conn.send(JSON.stringify(msg)); } catch { /* 끊김 */ }
  }

  stats(): { rooms: number; games?: number; players: number; conns: number } {
    let players = 0, conns = this.pending.size;
    for (const r of this.rooms.values()) { players += r.players.size; conns += r.connections(); }
    let games = 0;
    for (const r of this.rooms.values()) if (r instanceof Hall) games += r.games.size;
    return { rooms: this.rooms.size, ...(games ? { games } : {}), players, conns };
  }
}
