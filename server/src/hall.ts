// 자유롭게 하는 수업(T5-143, 12/28 선생님: "수업 시간 동안에는 아이들이 방을 만들고 게임을 시작하는 거를 좀 자유롭게").
// Hall = 수업 하나 = 늘 대기실(phase lobby)인 Room. 학생의 방(조)이 시작을 누를 때마다 그 방만의 Room 을 하나 만들어 한 판(RULES.GAME_MIN)을 보내고, 끝나면 대기실로 돌아온다.
//  - 명단(players)은 수업 전체의 것이다. 판에 들어간 학생은 같은 Player 를 그 판도 함께 들고 있고, 연결(sess.room)이 그 판을 가리킨다(where).
//  - 방 번호는 수업 동안(기록이 있으면 다음 시간까지) 그대로다. 시작 교실과 색은 열 개를 돌려쓴다(constants.seatNo).
//  - 찾은 것은 board.ts 에 방마다 쌓인다. 앞 화면(screens)은 그것만 받는다: 학생 별명·위치는 보내지 않는다.
import { DIFFICULTIES, NET, RULES, CLASS_NAME_MAX, type Difficulty } from '@sehwa/shared/constants';
import { TEACHER_ID, type C2S, type ClassState, type News, type OverviewChaser, type S2C, type TeamRoom, type TeamStatus, type WatchTarget } from '@sehwa/shared/protocol';
import { getRoom } from '@sehwa/shared/layout';
import { HIDDEN } from '@sehwa/shared/story';
import type { FloorId } from '@sehwa/shared/types';
import { Board, type Shelf } from './board';
import { LAYOUT } from './data';
import { Room, refresh, type GameHost, type Player, type Session, type TeamInfo } from './room';
import { lobbyStyle } from './style';
import { SRV } from './tuning';
import { cleanTeamName } from './validate';

/** 앞 화면 연결의 pid: 교사도 학생도 아니다 → 아무 명령도 듣지 않는다 */
const SCREEN_ID = -1;
const TEAM_EVERY = Math.max(1, Math.round(NET.TICK_HZ / NET.TEAM_HZ));

export class Hall extends Room {
  /** 교사가 들어왔다고 열리지 않는다: '수업 열기'(admin open)를 눌러야 열린다(T5-146, 12/28 선생님) */
  state: ClassState = 'closed';
  /** 교사가 닫을 때까지: 아무도 없어도 지우지 않는다 */
  get opened(): boolean { return this.state === 'open' || this.state === 'held'; }
  /** 방 번호 → 지금 하는 판(시작을 누르고 준비를 기다리는 것부터 끝나기 전까지) */
  readonly games = new Map<number, Room>();
  /** 끝났지만 결과·크레딧을 보는 학생이 남아 있는 판 */
  private readonly over = new Set<Room>();
  /** 학생 id → 들어가 있는 판. 없으면 대기실 */
  private readonly where = new Map<number, Room>();
  /** 대기실에 (다시) 붙은 시각: 하던 방에 언제 넣을지 */
  private readonly since = new Map<number, number>();
  readonly screens = new Set<Session>();
  readonly board: Board;
  private rounds = 0;
  private setupDue = false;
  private sentAt = -Infinity;

  constructor(code: string, now: number, forget: (token: string) => void, private readonly shelf: Shelf | null, private readonly random: () => number = Math.random) {
    super(code, 'separate', RULES.ROOM_NO_MAX, now, forget);
    this.board = new Board(shelf, SRV.SAVE_GAP_MS);
  }
  protected override get free(): boolean { return true; }
  private get clock(): number { return this.lastTick ?? this.emptySince; }
  /** 연결된 채 대기실에 있는가 */
  private here(p: Player): boolean { return !!p.sess && p.sess.room === this; }

  // ---------------- 접속 ----------------
  protected override newRound(): string { return `${this.code}-${(this.rounds = (this.rounds ?? 0) + 1)}`; }
  override connections(): number { return super.connections() + this.screens.size; }

  override addTeacher(sess: Session, token: string, now: number, pass?: string): void {
    super.addTeacher(sess, token, now, pass);
    this.greet(sess);
  }
  /** 교실 앞 화면. 명단은 비워 보낸다 */
  addScreen(sess: Session, token: string, now: number, pass?: string): void {
    sess.room = this; sess.pid = SCREEN_ID;
    this.screens.add(sess);
    this.send(sess, { t: 'welcome', you: TEACHER_ID, role: 'teacher', token, room: this.code, free: true, phase: 'lobby', ts: now, players: [], endsAt: null, pos: null, teams: this.teams, mode: this.mode, difficulty: this.difficulty, rooms: this.roomList(), ...(pass ? { pass } : {}) });
    this.greet(sess);
  }
  private greet(sess: Session): void {
    this.send(sess, this.klass(!this.screens.has(sess)));
    this.send(sess, { t: 'board', teams: this.teamStatus() });
    if (this.board.last) this.send(sess, { t: 'news', news: this.board.last });
  }
  private klass(names: boolean): S2C { return { t: 'klass', name: this.board.name, state: this.state, ...(names ? { names: this.board.names() } : {}) }; }
  private tellKlass(): void {
    const plain = JSON.stringify(this.klass(false)), to: Session[] = [...this.screens];
    for (const p of this.players.values()) if (this.here(p)) to.push(p.sess!);
    if (to.length) this.sendRaw(to, plain);
    if (this.teachers.size) this.sendRaw([...this.teachers], JSON.stringify(this.klass(true)));
  }

  /** 판에 들어가 있는 학생이면 그 판으로, 아니면 대기실로 */
  override attach(p: Player, sess: Session, now: number, late = false): void {
    const g = this.where.get(p.id);
    if (g) { g.attach(p, sess, now, late); this.rosterDue = true; return; }
    this.since.set(p.id, now);
    super.attach(p, sess, now);
    this.send(sess, this.klass(false));
    this.setupDue = true;
  }
  override detach(sess: Session, now: number): void {
    if (this.screens.delete(sess)) { sess.room = null; sess.pid = null; return; }
    if (sess.pid === TEACHER_ID) for (const g of this.games.values()) g.watches.delete(sess);
    super.detach(sess, now);
    this.setupDue = true;
  }
  override closeAll(code: number): void {
    for (const s of this.screens) { s.room = null; s.pid = null; try { s.conn.close(code); } catch { /* 끊김 */ } }
    this.screens.clear();
    super.closeAll(code);
    this.games.clear(); this.over.clear(); this.where.clear();
    this.board.flush();
  }
  /** 다음 수업으로 넘길 교사와 앞 화면. 학생에게는 첫 화면으로 돌아가라고 알린다 */
  handOver(now: number): { teachers: Session[]; screens: Session[] } {
    const teachers = [...this.teachers], screens = [...this.screens];
    for (const s of [...teachers, ...screens]) this.detach(s, now);
    for (const p of this.players.values()) if (p.sess) this.send(p.sess, { t: 'kicked', over: true });
    this.board.flush();
    return { teachers, screens };
  }

  // ---------------- 메시지 ----------------
  override handle(sess: Session, m: C2S, now: number): void {
    if (this.screens.has(sess)) return;
    if (sess.pid !== TEACHER_ID && sess.pid !== null && (m.t === 'go' || m.t === 'back')) {
      const p = this.players.get(sess.pid);
      if (p) { if (m.t === 'go') this.go(p, now); else this.back(p, m.stay, now); }
      return;
    }
    super.handle(sess, m, now);
  }

  private readonly gameHost: GameHost = {
    solved: (room, id, now) => { this.found(room.own!.team, id, now); this.boardDue = true; },
    ended: (room, now) => this.ended(room, now),
    changed: () => { this.rosterDue = true; this.boardDue = true; this.setupDue = true; },
    asked: (p, m, now) => {
      if (m.t === 'go') this.go(p, now);
      else if (m.t === 'back') this.back(p, m.stay, now);
      else this.foundTeacher(p, m.who);
    },
    found: (team) => this.board.found(team),
  };

  private found(team: number, from: string, at: number): void {
    const news = this.board.add(team, this.teamRooms.get(team)?.name ?? '', from, at);
    if (!news) return;
    this.tellNews(news);
    this.setupDue = true;
    this.games.get(team)?.tellSetup();
  }
  private tellNews(news: News): void {
    this.board.last = news;
    const to = [...this.teachers, ...this.screens];
    if (to.length) this.sendRaw(to, JSON.stringify({ t: 'news', news } satisfies S2C));
  }
  private foundTeacher(p: Player, who: string): void {
    const g = this.where.get(p.id), r = Object.hasOwn(HIDDEN, who) ? getRoom(LAYOUT, HIDDEN[who]!) : undefined, k = SRV.FOUND_REACH;
    if (!g || g.phase !== 'playing' || !r || p.f !== r.floor || p.x < r.rect.x0 - k || p.x > r.rect.x1 + k || p.z < r.rect.z0 - k || p.z > r.rect.z1 + k) return;
    this.found(p.team, `teacher:${who}`, this.clock);
  }

  // ---------------- 시작과 끝 ----------------
  /** 방장이 시작을 눌렀다. 이미 준비를 기다리는 중이면 바로 시작 */
  private go(p: Player, now: number): void {
    const sess = p.sess!, g = this.games.get(p.team);
    if (g) { if (g.phase === 'lobby' && this.headOf(p.team) === p.id) g.press(now); return; }
    if (this.where.has(p.id)) return;      // 끝난 판의 결과를 보는 중: 대기실로 돌아온 뒤에
    if (p.team < 1 || !this.teamRooms.has(p.team)) return this.error(sess, 'notAllowed', '먼저 방을 골라 주세요');
    if (this.state !== 'open') return this.error(sess, 'held', this.state === 'held' ? '지금은 새로 시작할 수 없어요. 선생님이 열어 주시면 시작할 수 있어요' : '오늘은 여기까지예요');
    if (this.headOf(p.team) !== p.id) return this.error(sess, 'notAllowed', '방장이 시작할 수 있어요');
    this.launch(p.team, now);
  }
  private launch(team: number, now: number): void {
    const info: TeamInfo = this.teamRooms.get(team)!;
    const g = new Room(this.newCode(), 'separate', this.teams, now, () => {}, { team, host: this.gameHost });
    g.difficulty = info.level;
    g.teamRooms.set(team, info);
    this.games.set(team, g);
    for (const p of [...this.players.values()].sort((a, b) => a.id - b.id)) if (p.team === team && !this.where.has(p.id)) this.enter(p, g, now);
    g.press(now);
    this.tellNews({ kind: 'start', team, name: info.name, at: now });
    this.setupDue = true;
  }
  private enter(p: Player, g: Room, now: number): void {
    this.where.set(p.id, g); this.since.delete(p.id);
    g.admit(p, now);
    this.rosterDue = true; this.setupDue = true;
  }
  /** 판의 번호(문제의 답을 고르는 씨앗): 이 수업에서 지금 쓰지 않는 것 */
  private newCode(): string {
    const used = new Set([this.code, ...[...this.games.values(), ...this.over].map((g) => g.code)]);
    const draw = () => String(1000 + Math.floor(this.random() * 9000));
    let c = draw();
    while (used.has(c) && used.size < 900) c = draw();
    return c;
  }
  private ended(g: Room, now: number): void {
    const team = g.own!.team, s = g.statusOf(team).outS;
    if (this.games.get(team) === g) this.games.delete(team);
    this.over.add(g);
    g.dropWatchers();
    if (s !== undefined) this.tellNews({ kind: 'home', team, name: this.teamRooms.get(team)?.name ?? '', s, at: now });
    this.setupDue = true; this.rosterDue = true; this.boardDue = true;
  }
  /** 대기실로: 끝난 판에서(stay = 같은 방으로 한 판 더), 하던 판에서 나가기, 대기실에서 방 나오기 */
  private back(p: Player, stay: boolean, now: number): void {
    const g = this.where.get(p.id);
    if (!g) {
      if (stay || p.team < 1) return;
      p.team = 0;
      this.tidyRooms(); this.broadcastRoster();
      return;
    }
    const ended = g.phase === 'ended';
    this.pull(p, g, now);
    if (!stay || !ended) p.team = 0;
    this.toHall(p, now);
  }
  /** 판에서 꺼낸다. 남은 학생이 없으면 그 판을 접는다 */
  private pull(p: Player, g: Room, now: number): void {
    this.where.delete(p.id);
    g.leave(p, now);
    if (g.players.size === 0) this.fold(g);
    this.setupDue = true; this.rosterDue = true; this.boardDue = true;
  }
  private fold(g: Room): void {
    g.dropWatchers();
    this.over.delete(g);
    if (this.games.get(g.own!.team) === g) this.games.delete(g.own!.team);
  }
  private toHall(p: Player, now: number): void {
    refresh(p, now);
    p.style = lobbyStyle(p.style); p.round = this.newRound();
    if (p.team > 0 && !this.teamRooms.has(p.team)) this.openRoom(p.team, { head: p.id });
    this.tidyRooms();
    if (p.sess) this.attach(p, p.sess, now); else p.sess = null;
    this.broadcastRoster();
  }

  // ---------------- 방 ----------------
  /** 방장이 대기실에 없으면(결과를 보는 중·끊김) 대기실에 있는 조원 가운데 먼저 온 학생이 그동안 대신한다. 시작을 눌러 준비를 기다리는 방도 대기실로 친다 */
  protected override headOf(team: number): number {
    const id = this.teamRooms.get(team)?.head ?? 0, h = this.players.get(id);
    const near = (q: Player) => this.here(q) || (!!q.sess && this.where.get(q.id)?.phase === 'lobby');
    if (h && near(h)) return id;
    let first = 0;
    for (const q of this.players.values()) if (q.team === team && near(q) && (!first || q.id < first)) first = q.id;
    return first || id;
  }
  protected override watchingEnd(p: Player): boolean { const g = this.where.get(p.id); return !!g && g.phase === 'ended'; }
  protected override openRoom(team: number, o: Partial<TeamInfo> = {}): TeamInfo {
    const kept = this.board.recs.get(team);      // 찾은 것이 남아 있는 방을 이어서 연다: 이름도 그대로
    return super.openRoom(team, { ...(kept && !o.name ? { name: kept.name } : {}), ...o });
  }
  /** 같은 이름의 기록이 남아 있으면 그 방을 이어서, 아니면 아무도 쓰지 않은 가장 작은 번호 */
  protected override freeTeams(name: string): number[] {
    const kept = this.board.byName(cleanTeamName(name) ?? ''), all = super.freeTeams(name);
    if (kept && all.includes(kept.team)) return [kept.team];
    const fresh = all.filter((t) => !this.board.recs.has(t));
    return fresh.length ? fresh : all;
  }
  /** 있는 방이나, 찾은 것이 남아 있는 방에만 들어간다. 새 방은 makeTeam 으로 */
  protected override onTeam(p: Player, team: number): void {
    if (p.sess && !this.teamRooms.has(team) && !this.board.recs.has(team)) return this.error(p.sess, 'notAllowed', '그 방은 이제 없어요');
    super.onTeam(p, team);
  }
  protected override makeRoom(p: Player, raw: string, level: Difficulty): void {
    super.makeRoom(p, raw, level);
    this.board.rename(p.team, this.teamRooms.get(p.team)?.name ?? '');
  }
  override editRoom(sess: Session, team: number, raw: string | undefined, level: Difficulty | undefined, teacher: boolean): void {
    const g = this.games.get(team);
    if (g && level !== undefined) g.editRoom(sess, team, undefined, level, teacher);      // 그 판의 교무부장님이 바로 달라진다(TeamInfo 는 같은 것을 함께 쓴다)
    super.editRoom(sess, team, raw, g ? undefined : level, teacher);
    this.board.rename(team, this.teamRooms.get(team)?.name ?? '');
    g?.tellSetup();
  }
  protected override roomList(): TeamRoom[] {
    const list: TeamRoom[] = [...this.teamRooms].map(([team, r]) => {
      const g = this.games.get(team), found = this.board.found(team);
      return { team, name: r.name, level: r.level, head: this.headOf(team), ...(g ? { live: g.live() } : {}), ...(found ? { found } : {}) };
    });
    for (const [team, r] of this.board.recs) if (!this.teamRooms.has(team)) list.push({ team, name: r.name, level: this.difficulty, head: 0, found: this.board.found(team)!, kept: true });
    return list.sort((a, b) => a.team - b.team);
  }
  /** 교사 화면·앞 화면의 열쇠 수: 지금 하는 판만 */
  override teamStatus(): TeamStatus[] { return [...this.games].sort((a, b) => a[0] - b[0]).map(([team, g]) => g.statusOf(team)); }

  // ---------------- 보내기 ----------------
  protected override toAll(msg: S2C): void {
    super.toAll(msg);
    if (this.screens.size && msg.t !== 'roster') this.sendRaw([...this.screens], JSON.stringify(msg));      // 별명은 앞 화면에 보내지 않는다
  }
  private toStaff(msg: S2C): void {
    const to = [...this.teachers, ...this.screens];
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }

  // ---------------- 교사 ----------------
  override admin(sess: Session, cmd: Extract<C2S, { t: 'admin' }>['cmd'], arg: string | number | undefined, now: number): void {
    const bad = () => this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    const one = typeof arg === 'number' ? this.games.get(arg) : undefined, some = typeof arg === 'number' ? (one ? [one] : []) : [...this.games.values()];
    switch (cmd) {
      case 'start': {
        if (!this.opened) return bad();
        if (typeof arg === 'number') {
          if (one) return one.phase === 'lobby' ? one.press(now) : bad();
          return this.waiting(arg) ? this.launch(arg, now) : bad();
        }
        this.seat([...this.players.values()].filter((p) => p.team < 1 && this.here(p)), [...this.teamRooms.keys()].filter((t) => !this.games.has(t)), this.freeTeams(''));
        this.tidyRooms();
        for (const t of [...this.teamRooms.keys()].sort((a, b) => a - b)) { const g = this.games.get(t); if (g) { if (g.phase === 'lobby') g.press(now); } else if (this.waiting(t)) this.launch(t, now); }
        return this.broadcastRoster();
      }
      case 'pause': case 'resume': {
        const ok = some.filter((g) => g.phase === (cmd === 'pause' ? 'playing' : 'paused'));
        if (!ok.length) return bad();
        for (const g of ok) g.admin(sess, cmd, undefined, now);
        return this.tellSetup();
      }
      case 'end':
        if (!some.length) return bad();
        for (const g of some) this.stop(g, now);
        return this.tellSetup();
      case 'hold': case 'open': case 'finish':
        if (cmd !== 'open' && !this.opened) return bad();
        if (cmd === 'open' && arg !== undefined && arg !== this.board.name) {      // 반 이름과 함께 열기: 쓸 수 없는 이름이면 열지 않는다
          const name = this.named(arg);
          if (!name) return this.error(sess, 'badTeamName', '쓸 수 없는 반 이름이에요');
          this.nameClass(name);
        }
        this.setState(cmd === 'hold' ? 'held' : cmd === 'open' ? 'open' : 'done');
        if (cmd === 'finish') { for (const g of [...this.games.values()]) this.stop(g, now); this.board.flush(); }
        this.tellKlass();
        return this.tellSetup();
      case 'rooms': {
        const t = this.freeTeams('')[0];
        if (t === undefined) return bad();
        this.openRoom(t, { keep: true });
        return this.tidyRooms();
      }
      case 'difficulty':      // 새로 여는 방의 처음 값과, 아직 시작하지 않은 방
        if (typeof arg !== 'string' || !(DIFFICULTIES as readonly string[]).includes(arg)) return bad();
        this.difficulty = arg as Difficulty;
        for (const [t, r] of this.teamRooms) if (!this.games.has(t)) r.level = this.difficulty;
        this.remember();
        return this.tellSetup();
      case 'class': {
        const name = this.named(arg);
        if (!name) return bad();
        if (name !== this.board.name) this.nameClass(name);
        return;
      }
      case 'clear': this.board.clear(); for (const g of this.games.values()) g.tellSetup(); this.tellKlass(); return this.tellSetup();
      case 'kick': case 'bar': {
        const p = this.players.get(Number(arg)), g = p && this.where.get(p.id);
        if (p && g) this.pull(p, g, now);
        return super.admin(sess, cmd, arg, now);
      }
      case 'unbar': return super.admin(sess, cmd, arg, now);
      default: return bad();      // teams·mode 는 이 수업에 없다. new 는 Hub 가 받는다
    }
  }
  /** 적을 수 있는 반 이름인가. 다른 반의 기록 위에는 적지 않는다: 다음 수업으로 열어야 한다 */
  private named(arg: unknown): string | null {
    const name = typeof arg === 'string' ? cleanTeamName(arg, CLASS_NAME_MAX) : null;
    return !name || (this.board.name && this.board.name !== name && this.board.recs.size) ? null : name;
  }
  setState(state: ClassState): void { this.state = state; this.remember(); }
  /** 열려 있는 수업을 적어 둔다(닫으면 지운다): 서버가 다시 켜져도 Hub.reopen 이 그대로 연다 */
  private remember(): void { this.shelf?.setOpened?.(this.opened ? { name: this.board.name, level: this.difficulty, ...(this.state === 'held' ? { held: true as const } : {}) } : null); }
  /** 반 이름을 적는다: 그 반의 지난 기록이 이어진다 */
  nameClass(name: string): void {
    this.board.open(name, new Map([...this.teamRooms].map(([t, r]) => [t, r.name])));
    if (this.opened) this.remember();
    for (const g of this.games.values()) g.tellSetup();
    this.tellKlass();
    this.tellSetup();
  }
  /** 대기실에서 시작을 기다릴 학생이 있는 방 */
  private waiting(team: number): boolean {
    if (!this.teamRooms.has(team) || this.games.has(team)) return false;
    for (const p of this.players.values()) if (p.team === team && this.here(p)) return true;
    return false;
  }
  /** 교사가 판을 끝낸다. 아직 시작 전(준비를 기다리는 중)이면 대기실로 되돌린다 */
  private stop(g: Room, now: number): void {
    if (g.phase !== 'lobby') { if (g.phase !== 'ended') g.end(now); return; }
    for (const p of [...g.players.values()]) { this.pull(p, g, now); this.toHall(p, now); }
  }
  protected override setTeam(sess: Session, id: number, team: number, now: number): void {
    const p = this.players.get(id);
    if (!p || !Number.isInteger(team) || team < 0 || team > this.teams) return this.error(sess, 'notAllowed', '지금은 방을 옮길 수 없어요');
    if (team === p.team) return;
    const g = this.where.get(id);
    if (g) this.pull(p, g, now);
    p.team = team;
    if (team > 0 && !this.teamRooms.has(team)) this.openRoom(team, { head: id });
    if (g) return this.toHall(p, now);
    this.tidyRooms(); this.broadcastRoster();
  }
  override onWatch(sess: Session, target: WatchTarget | null): void {
    const g = target === null ? undefined : 'p' in target ? this.where.get(target.p) : this.games.get(target.c);
    if (target !== null && (!g || g.phase === 'lobby' || g.phase === 'ended')) return this.error(sess, 'notAllowed', '지금은 따라갈 수 없어요');
    for (const q of this.games.values()) if (q !== g) q.watches.delete(sess);
    if (g) g.onWatch(sess, target); else this.send(sess, { t: 'watching', target: null, world: null });
  }

  // ---------------- 틱 ----------------
  override tick(now: number): void {
    this.ticks++; this.lastTick = now;
    if (this.connections() > 0) this.emptySince = now;
    for (const g of [...this.games.values(), ...this.over]) g.tick(now);
    this.joinRunning(now);
    if (this.ticks % NET.TICK_HZ === 0) { this.passHeads(now); this.sweep(now); this.board.flush(now); }
    if (this.lookAt && now >= this.lookAt) { this.lookAt = 0; this.rosterDue = true; }
    if (now - this.sentAt >= SRV.KLASS_GAP_MS && (this.rosterDue || this.setupDue || this.boardDue)) {
      this.sentAt = now;
      if (this.setupDue) { this.setupDue = false; this.tellSetup(); }
      if (this.rosterDue) { this.rosterDue = false; this.broadcastRoster(); }
      if (this.boardDue) { this.boardDue = false; this.toStaff({ t: 'board', teams: this.teamStatus() }); }
    }
    if (this.teachers.size && this.games.size && this.ticks % TEAM_EVERY === 0) {
      const p: [number, FloorId, number, number, number][] = [], c: OverviewChaser[] = [];
      for (const g of this.games.values()) if (g.phase !== 'lobby') g.overview(p, c);
      this.sendRaw([...this.teachers], JSON.stringify({ t: 'overview', ts: now, p, c } satisfies S2C), true);
    }
  }
  /** 하고 있는 방에 든 학생을 그 판으로. 낮 컷·밤이면 3D 가 준비된 뒤에: 준비하는 동안 몸이 서 있다 잡히지 않게 */
  private joinRunning(now: number): void {
    if (!this.games.size) return;
    for (const p of [...this.players.values()]) {
      const g = p.team > 0 && this.here(p) ? this.games.get(p.team) : undefined;
      if (!g || g.phase === 'ended') continue;
      if (g.phase === 'lobby' || (p.load === null ? now - (this.since.get(p.id) ?? 0) >= SRV.JOIN_WAIT_MS : p.load >= 100)) this.enter(p, g, now);
    }
  }
  /** 오래 끊긴 학생과 아무도 없는 판을 치운다 */
  private sweep(now: number): void {
    let gone = false;
    for (const g of [...this.games.values(), ...this.over]) {
      if (g.connections() > 0 || now - g.emptySince < SRV.GAME_AWAY_MS) continue;
      for (const p of [...g.players.values()]) { this.where.delete(p.id); g.players.delete(p.id); this.drop(p); }
      this.fold(g); gone = true;
      this.setupDue = true; this.rosterDue = true; this.boardDue = true;
    }
    for (const p of [...this.players.values()]) if (!p.sess && !this.where.has(p.id) && now - p.asleepSince >= SRV.HALL_AWAY_MS) { this.drop(p); gone = true; }
    if (gone) { this.tidyRooms(); this.rosterDue = true; }
    // 끝난 판에 남은 학생 가운데 끊긴 지 오래된 학생도
    for (const g of this.over) for (const p of [...g.players.values()]) if (!p.sess && now - p.asleepSince >= SRV.HALL_AWAY_MS) { this.pull(p, g, now); this.drop(p); this.tidyRooms(); }
  }
  private drop(p: Player): void { this.players.delete(p.id); this.since.delete(p.id); }
}
