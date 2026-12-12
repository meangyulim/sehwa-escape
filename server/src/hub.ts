// 접속 관리: hello(입장·교사 PIN·token 재접속), 방 만들기·라우팅, 메시지 속도 제한, 빈 방 정리.
// ws 를 직접 모른다 — index.ts 가 Conn 으로 감싸 넘긴다(테스트는 가짜 Conn).
import { RULES } from '@sehwa/shared/constants';
import { CLOSE, type C2S, type RoomMode, type S2C } from '@sehwa/shared/protocol';
import { Room, type Conn, type Session } from './room';
import { SRV } from './tuning';
import { cleanName, parseC2S } from './validate';

interface Link extends Session { openedAt: number; tokens: number; refillAt: number; dropped: number }

export interface HubOptions {
  teacherPin?: string;
  newToken: () => string;
  pinEquals?: (a: string, b: string) => boolean;
  random?: () => number;
}

export class Hub {
  readonly rooms = new Map<string, Room>();
  /** token → 방 코드·플레이어 id(0 = 교사). 판이 끝나도 방이 지워질 때까지 남는다 */
  readonly tokens = new Map<string, { code: string; pid: number }>();
  private readonly pending = new Set<Link>();

  constructor(private readonly opts: HubOptions) {}

  open(conn: Conn, now: number): Session {
    const s: Link = { conn, room: null, pid: null, openedAt: now, tokens: SRV.MSG_BURST, refillAt: now, dropped: 0 };
    this.pending.add(s);
    return s;
  }

  close(sess: Session, now: number): void {
    this.pending.delete(sess as Link);
    sess.room?.detach(sess, now);
  }

  message(sess: Session, data: string, now: number): void {
    const s = sess as Link;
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
    if (s.room) s.room.handle(s, m, now);
  }

  tick(now: number): void {
    for (const s of this.pending) {
      if (s.room) this.pending.delete(s);
      else if (now - s.openedAt > SRV.HELLO_TIMEOUT_MS) { this.pending.delete(s); s.conn.close(CLOSE.TIMEOUT); }
    }
    for (const room of this.rooms.values()) {
      room.tick(now);
      if (room.connections() === 0 && now - room.emptySince > SRV.ROOM_IDLE_MS) this.dropRoom(room);
    }
  }

  private hello(s: Link, m: Extract<C2S, { t: 'hello' }>, now: number): void {
    if (s.room) return;   // 한 연결에 hello 는 한 번
    // token 재접속: 방이 살아 있으면 이전 자리로. 모르는 token(서버 재시작 등)은 새 입장으로 처리
    if (m.token) {
      const rec = this.tokens.get(m.token);
      const room = rec && this.rooms.get(rec.code);
      if (rec && room) {
        if (rec.pid === 0) { room.addTeacher(s, m.token); return; }
        const p = room.players.get(rec.pid);
        if (p) { room.attach(p, s, now); return; }
      }
    }
    if (m.role === 'teacher') {
      const pin = this.opts.teacherPin;
      const eq = this.opts.pinEquals ?? ((a, b) => a === b);
      if (!pin || m.pin === undefined || !eq(m.pin, pin)) {
        this.reply(s, { t: 'error', code: 'badPin', msg: '교사 PIN이 맞지 않아요' });
        s.conn.close(CLOSE.BAD_PIN);
        return;
      }
      let room: Room | undefined;
      if (m.room === '') room = this.createRoom(m.mode ?? 'shared', m.teams ?? SRV.TEAMS_DEFAULT, now);
      else room = this.rooms.get(m.room);
      if (!room) return this.reply(s, { t: 'error', code: 'roomNotFound', msg: '그런 방이 없어요' });
      const token = this.opts.newToken();
      this.tokens.set(token, { code: room.code, pid: 0 });
      room.addTeacher(s, token);
      return;
    }
    const room = this.rooms.get(m.room);
    if (!room) return this.reply(s, { t: 'error', code: 'roomNotFound', msg: '그런 방이 없어요' });
    const name = cleanName(m.name);
    if (!name) return this.reply(s, { t: 'error', code: 'badName', msg: '이름은 1~8자, 바른 말로 써 주세요' });
    if (room.phase === 'ended') return this.reply(s, { t: 'error', code: 'notAllowed', msg: '이미 끝난 판이에요' });
    if (room.players.size >= RULES.MAX_TEAMS * RULES.MAX_PER_TEAM) return this.reply(s, { t: 'error', code: 'full', msg: '방이 가득 찼어요' });
    const token = this.opts.newToken();
    const p = room.addPlayer(name, token, s, now);
    this.tokens.set(token, { code: room.code, pid: p.id });
  }

  /** 4자리 숫자 방 코드 (ARCHITECTURE 4절) */
  createRoom(mode: RoomMode, teams: number, now: number): Room {
    const rnd = this.opts.random ?? Math.random;
    let code = String(1000 + Math.floor(rnd() * 9000));
    while (this.rooms.has(code)) code = String(1000 + Math.floor(rnd() * 9000));
    const room = new Room(code, mode, Math.min(RULES.MAX_TEAMS, Math.max(SRV.TEAMS_MIN, teams)), now, (t) => this.tokens.delete(t));
    this.rooms.set(code, room);
    return room;
  }

  private dropRoom(room: Room): void {
    this.rooms.delete(room.code);
    for (const [t, rec] of this.tokens) if (rec.code === room.code) this.tokens.delete(t);
  }

  private reply(s: Session, msg: S2C): void {
    try { s.conn.send(JSON.stringify(msg)); } catch { /* 끊김 */ }
  }

  stats(): { rooms: number; players: number; conns: number } {
    let players = 0, conns = this.pending.size;
    for (const r of this.rooms.values()) { players += r.players.size; conns += r.connections(); }
    return { rooms: this.rooms.size, players, conns };
  }
}
