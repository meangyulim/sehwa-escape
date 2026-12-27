// Student waiting screen (GDD 3-1, P-26): 2D only, no 3D on screen, no render loop. Team cards -> the teacher presses start -> game.ts.
// In a free class (T5-143) every room starts by itself: whoever leads it presses 'start', and a friend who comes later is let into the game under way (S welcome again, same round).
// T5-85: while this is up the 3D is built behind it in small slices (prepare.ts) and the server is told (C load), so 'start' is instant.
// Only the hand-over at the bottom is load-bearing for the start flow: when the class starts, call startGame(root, net, welcome, {...}, ready).
import type { fakeNet } from './fakeNet';
import type { GameStart, Stage } from './game';
import { landed, roomForm, type RoomForm } from './roomForm';
import { full, klass, label, members, rooms, solo, ui, type Message, type RoundNet } from './session';
import type { S2C } from '@sehwa/shared/protocol';
import { freeOrder, renderBoard } from './teamBoard';
import { createDress, summary } from './dress';
import { refoldBars } from './fullscreen';
import { onPress } from './press';
import { lookOf, readLook } from '@sehwa/shared/look';
import { engine } from '../audio/engine';
import { waitMusic } from '../audio/scenes';

export function showLobby(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>, stage?: Stage) {
  const { signal } = net;
  const free = !!welcome.free, F = ui.free;
  let now = welcome;      // the latest welcome of this round
  let players = welcome.players, phase = welcome.phase, teams = welcome.teams, note = '', noteTimer = 0;
  let built = 0, starting = 0, entering = false, failed = false;     // T5-85: 3D built 0..1, devices the class still waits for after 'start', the class started, no 3D here
  let mode = welcome.mode;
  let difficulty = welcome.difficulty;   // T3-28: the latest S setup wins; the game reads its stamina values
  engine.setClock(() => net.live?.serverTime() ?? null);     // T5-85: the class's music follows the server clock, so thirty devices play one tune
  /** how many devices sound in this classroom. A game under way only names its own team: the class is still there (T5-143) */
  let crowd = 0;
  const hear = () => { crowd = free ? Math.max(crowd, players.length) : players.length; engine.setCrowd(crowd); };
  hear();
  const count = () => net.live?.count ?? demo?.count ?? teams;
  const mine = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const cover = document.createElement('div');
  cover.className = 'wait2d';
  cover.innerHTML = '<header><h2></h2><div class="who"><span class="count"></span><span class="ready"><i></i><b></b></span></div></header><p class="wait-note" role="status"></p><div></div><footer class="wait-foot"><button type="button" class="key wait-leave" data-sfx="paper" hidden></button><div class="dr-strip" hidden></div><button type="button" class="key amber wait-go" data-sfx="paper" hidden></button></footer>';
  root.replaceChildren(cover);
  setTimeout(() => { if (!signal.aborted) refoldBars(); }, 900);      // after the keyboard has gone
  const title = cover.querySelector('h2')!;
  const people = cover.querySelector<HTMLElement>('.count')!;
  const readyEl = cover.querySelector<HTMLElement>('.ready')!;
  const noteEl = cover.querySelector<HTMLElement>('.wait-note')!;
  const board = cover.querySelector<HTMLElement>('.wait-note + div')!;
  const strip = cover.querySelector<HTMLElement>('.dr-strip')!;
  const go = cover.querySelector<HTMLButtonElement>('.wait-go')!, leave = cover.querySelector<HTMLButtonElement>('.wait-leave')!;
  // T5-109: once I sit in a room there is nothing left to do here: the line under the headline teaches the controls, one tip at a time
  const tips = matchMedia('(pointer: coarse)').matches ? ui.waitTips : [`${ui.coach.keys}. ${ui.coach.mouse}.`, ...ui.waitTips.slice(2)];
  let tip = 0;
  const tipping = () => !note && !starting && !entering && !failed && phase === 'lobby' && mine() > 0 && !(free && klass.state === 'done');
  /** 둘째 줄은 내 방의 난이도 한 줄: 방을 만들지 않은 조원은 난이도 설명을 볼 자리가 없다(T5-110) */
  const tipNow = () => { const lv = mode === 'separate' ? rooms.get(mine())?.level : difficulty, list = lv ? [tips[0]!, `${ui[lv]}: ${ui.room.info[lv].tip}`, ...tips.slice(1)] : tips; return list[tip % list.length]!; };
  /** the same words again are not written again: every roster (thirty students choosing their looks) would repaint the whole screen */
  const put = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
  const paintNote = () => { const t = tipping(); noteEl.classList.toggle('tip', t); put(noteEl, t ? tipNow() : note || (starting && !entering ? label(ui.ready.wait, starting) : free && klass.state === 'done' && phase === 'lobby' ? F.doneNote : '')); };
  const tipTimer = setInterval(() => { tip++; if (tipping() && cover.isConnected) paintNote(); }, 6000);
  signal.addEventListener('abort', () => clearInterval(tipTimer), { once: true });
  // ---------- in front of the mirror (T5-118): how I look, seen at once. Opens by itself the first time I sit in a room; the class starting closes it ----------
  const self = () => players.find(p => p.id === welcome.you);
  const dress = createDress({
    root, signal, send: m => net.send(m),
    mine: () => { const p = self(); return { look: lookOf(p ?? { id: welcome.you }), chosen: readLook(p?.look) !== null, style: p?.style ?? 0, team: p?.team ?? 0 }; },
    onChange: open => { render(); if (!open) ready(); },
  });
  const stripText = document.createElement('span'), toMirror = document.createElement('button');
  toMirror.type = 'button'; toMirror.className = 'key'; toMirror.dataset.sfx = 'paper'; toMirror.textContent = ui.dress.open; onPress(toMirror, () => { if (phase === 'lobby') dress.open(); });
  strip.append(Object.assign(document.createElement('b'), { textContent: ui.dress.mine }), stripText, toMirror);
  const alone = solo && !new URLSearchParams(location.search).has('mirror');      // ?mode=solo&mirror=1: to look at the mirror without a class
  let greeted = alone || (() => { try { return !solo && sessionStorage.getItem('sehwa.mirror') !== null; } catch { return false; } })();      // alone nobody sees me: only when I ask for it
  function greet() {
    if (greeted || phase !== 'lobby' || !(mine() || solo) || form?.open || failed) return;
    greeted = true;
    try { sessionStorage.setItem('sehwa.mirror', '1'); } catch { /* private mode */ }
    setTimeout(() => { if (phase === 'lobby' && !signal.aborted && !form?.open) dress.open(); }, 700);
  }
  signal.addEventListener('abort', () => { clearTimeout(noteTimer); waitMusic(false); }, { once: true });
  function say(text: string) {
    note = text; noteEl.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => { note = ''; render(); }, 2600);
  }
  function headline(): string {
    if (failed) return ui.ready.fail;
    if (phase === 'ended') return ui.phase.ended;
    if (entering) return ui.ready.enter;
    if (starting) return ui.ready.soon;
    if (free) return freeLine();
    return mine() ? ui.waitStart : rooms.size < count() ? ui.pickTeam : ui.pickRoom;
  }
  // ---------- a free class (T5-143): the room's leader starts it ----------
  const room = () => rooms.get(mine());
  const lead = () => { const r = room(); return !!r && r.head === welcome.you; };
  function freeLine(): string {
    const r = room();
    if (klass.state === 'done') return F.done;
    if (!r) return ui.pickTeam;
    if (r.live) return F.join;
    if (klass.state === 'held') return F.held;
    return !lead() ? F.member : members(players, mine()).length > 1 ? F.head : F.alone;
  }
  let pressed = -Infinity;
  go.onclick = () => {
    if (performance.now() - pressed < 1200) return;      // the second tap of a double tap is not 'do not wait for them'
    pressed = performance.now();
    net.send({ t: 'go' });
  };
  leave.textContent = F.leave;
  leave.onclick = () => net.send({ t: 'back', stay: false });
  function footer() {
    const on = free && phase === 'lobby' && !entering && !failed;
    go.hidden = !on || !lead() || (!starting && (!!room()?.live || klass.state !== 'open'));
    put(go, starting ? F.now : F.go);
    leave.hidden = !on || !mine();
  }
  // ---------- make a room, or change the one I lead (T5-105) ----------
  let form: RoomForm | null = null, waiting: (() => boolean) | null = null;      // what tells that the server took it
  const levels = () => mode === 'separate';
  function openForm(team: number, own: boolean) {
    if (phase !== 'lobby' || form?.open) return;
    const r = own ? rooms.get(team) : undefined;
    if (!own && !team) while (rooms.has(++team)) { /* the number the next room will get */ }
    form = roomForm({
      host: root, signal, team, title: own ? ui.room.edit : ui.room.make, ok: own ? ui.room.save : ui.room.ok, name: r?.name ?? '', level: r?.level ?? difficulty ?? 'easy', levels: levels(),
      submit: (name, level) => {
        const lv = levels() ? level : null;
        waiting = () => own ? landed(rooms.get(team), name, lv) : [...rooms.values()].some(r => r.head === welcome.you && landed(r, name, lv));
        if (own && waiting()) { waiting = null; form?.done(); return; }      // nothing changed
        net.send(own ? { t: 'editTeam', team, name, ...(levels() ? { level } : {}) } : { t: 'makeTeam', name, level, team });
      },
    });
  }
  function renderReady() {
    const done = built >= 1;
    readyEl.classList.toggle('done', done);
    readyEl.style.setProperty('--p', String(built));
    readyEl.lastElementChild!.textContent = done ? ui.ready.done : ui.ready.busy.replace('{p}', String(Math.floor(built * 100)));
  }
  // The title tune: on while waiting, off once when that ends. Not on every redraw — this screen keeps hearing the roster after the hand-over,
  // and used to stop the day's and the night's music with every change in it (T5-85).
  let tune: boolean | null = null;
  function music() {
    const on = phase === 'lobby';
    if (on !== tune) { tune = on; waitMusic(on); }
  }
  function render() {
    music();
    if (started && !cover.isConnected) return;     // the game took over: this screen is gone, only its ears are left
    put(title, headline());
    readyEl.hidden = failed;
    put(people, label(ui.connected, players.length));
    paintNote();
    dress.sync();
    strip.hidden = phase !== 'lobby' || !(mine() || solo);
    footer();
    put(stripText, summary(dress.now.look, dress.now.style));
    if (phase !== 'lobby') dress.leave(); else greet();
    renderBoard(board, {
      count: count(), players, mine: mine(), me: welcome.you, levels: levels(), ...(free ? { order: freeOrder(players, mine(), klass.state !== 'done'), now: net.live?.serverTime() ?? Date.now() } : {}),
      make: n => openForm(n, false), edit: n => openForm(n, true),
      pick: n => {
        if (phase !== 'lobby' || (free && starting)) return;
        if (mine() !== n && full(players, n)) { say(ui.teamFull); return; }
        if (mine() !== n) net.send({ t: 'team', team: n });
      },
    });
  }
  let started = false;
  render();
  renderReady();
  net.on('roster', m => { players = m.players; hear(); render(); });
  if (free) {
    net.on('klass', () => render());      // entry.ts has written it down already
    const minutes = setInterval(() => { if (cover.isConnected) render(); }, 10000);      // 'n minutes in' on the cards
    signal.addEventListener('abort', () => clearInterval(minutes), { once: true });
  }
  net.on('setup', m => { teams = m.teams; mode = m.mode; difficulty = m.difficulty ?? difficulty; if (waiting?.()) { waiting = null; form?.done(); } render(); });
  net.on('error', m => {
    const text = m.code === 'full' ? (rooms.size >= count() && waiting ? ui.room.none : ui.teamFull) : m.code === 'nameTaken' || m.code === 'badTeamName' ? ui[m.code] : m.code === 'notAllowed' && waiting ? ui.room.gone : m.code === 'held' ? ui.held : '';
    if (!text) return;
    waiting = null;
    if (form?.open) form.fail(text); else say(text);
  });

  // ---------- build the 3D behind this screen (T5-85) ----------
  let told = 0;
  const report = (pct: number) => { told = pct; if (phase === 'lobby') net.send({ t: 'load', pct }); };
  report(0);
  /** built, and (alone) done in front of the mirror: a solo round starts as soon as this device says it is ready */
  function ready() { if (built >= 1 && !(solo && dress.isOpen)) report(100); }
  const loading = import('./game');
  const noScreen = (e: unknown) => {     // no WebGL, or the code did not arrive: say so at once, and do not keep the class waiting for this device
    if (signal.aborted || failed) return;
    console.error(e);
    failed = true; report(100); render();
  };
  const prep = loading.then(game => game.prepareGame({
    signal, onFail: noScreen, roster: () => ({ players, me: welcome.you }),
    onProgress: p => {
      const was = built;
      built = p;
      renderReady();
      if (p >= 1 && was < 1) ready();
    },
  }));
  prep.catch(noScreen);
  net.on('starting', m => { starting = m.left; render(); });

  // ---------- hand-over: the class started ----------
  let seat: Message<'correct'> | undefined, intro: Message<'intro'> | undefined, story = '';
  net.on('correct', m => { if (m.why === 'spawn') seat = m; });
  net.on('intro', m => { intro = m; });
  net.on('announce', m => { if (m.kind === 'story') story = m.text; });
  // Said once, right after welcome or while the 3D was still being built: open doors, 'you are caught', the chalk in my hand. startGame listens
  // only after the build, so a student who reloaded in the night stood behind doors that looked closed, or sat in the office without cocoa
  // and with no way to stand up (T5-104). Kept in order and told to the game as soon as it listens.
  const early: S2C[] = [];
  const ONCE = ['objs', 'obj', 'loot', 'caught', 'rescued', 'spared', 'teamStatus', 'board'] as const;
  const deaf = [...ONCE.map(t => net.on(t, m => { early.push(m as S2C); })), net.on('correct', m => { if (m.why !== 'spawn') early.push(m); })];
  let endsAt = welcome.endsAt;
  /** my room's game is over and this page has nothing of it to show (reloaded on the results, or still building when it ended): back to the waiting room, same room (T5-143) */
  const home = () => net.send({ t: 'back', stay: true });
  async function begin() {
    if (started || phase === 'lobby') return;
    if (phase === 'ended') { if (free) home(); return; }
    started = entering = true;
    form?.done();
    render();
    const firstSeen = performance.now();
    const game = await loading, ready = await (await prep).finish();     // already built for whoever waited; the rest finish here, the bar still moving
    if (signal.aborted) return;
    if (free && (phase as string) === 'ended') { home(); return; }
    const start: GameStart = { demo, cover, firstSeen, phase, players, intro, seat, story, difficulty, mode, stage };
    deaf.forEach(off => off());
    const ears: Array<[S2C['t'], (m: never) => void]> = [];
    const all: RoundNet = { ...net, on: (type, handler) => { ears.push([type, handler as (m: never) => void]); return net.on(type, handler); } };
    game.startGame(root, all, { ...now, endsAt }, start, ready);
    for (const m of early.splice(0)) for (const [type, handler] of [...ears]) if (type === m.t) handler(m as never);
  }
  // the same round again: a reconnect, or my room's game was already under way and has let me in (T5-143)
  net.on('welcome', m => {
    if (started || m.room !== welcome.room || m.you !== welcome.you) return;
    now = m; players = m.players; phase = m.phase; endsAt = m.endsAt; teams = m.teams; mode = m.mode; difficulty = m.difficulty ?? difficulty;
    report(told);      // the server forgets it with the old connection, and would not wait for this device
    render();
    begin().catch(noScreen);
  });
  net.on('phase', m => { phase = m.phase; endsAt = m.endsAt; render(); begin().catch(noScreen); });
  net.on('end', () => { phase = 'ended'; render(); });
  begin().catch(noScreen);
}
