import { DIFFICULTIES, RULES } from '@sehwa/shared/constants';
import type { TeamStatus } from '@sehwa/shared/protocol';
import type { fakeNet } from './fakeNet';
import { clock, colors, duration, esc, label, members, rooms, teamName, ui, type Message, type Phase, type RoundNet } from './session';
import { landed, levelHelp, roomForm, type RoomForm } from './roomForm';
import { forgetDevice, keepRoomCount, remembered } from './entry';
import { renderBoard } from './teamBoard';
import { engine } from '../audio/engine';
import { broadcastChime, dayCut, endingMusic, nightClock, nightOpen, pauseSound, results, stopAllScenes, waitMusic } from '../audio/scenes';
import { epilogueAfterMs } from './sheetTime';
import { qrSvg } from './qr';
import { teacherMap } from './teacherMap';
import { previewOverview } from './teacherPreview';
import { teacherWatch } from './teacherWatch';
import { memoView } from '@sehwa/shared/memo';
import { canAnswer } from '@sehwa/shared/story';

const badge = (n: number) => `<span class="chip" style="--color:${colors[n]}">${esc(teamName(n))}</span>`;
const MOON = `<svg class="moon" viewBox="0 0 24 24" role="img" aria-label="${ui.desk.one}"><title>${ui.desk.one}</title><path d="M15 3a9.5 9.5 0 1 0 6 13A8 8 0 0 1 15 3z"/></svg>`;
/** a team that solved nothing for this long is marked: it may need a word from the teacher */
const STUCK_MIN = 4;
const keyIcons = (n: number) => Array.from({ length: RULES.KEYS_TO_WIN }, (_, i) =>
  `<i class="ico${i < n ? ' got' : ''}" style="--i:var(--i-key)"></i>`).join('');

/** 학생 입장 주소: 지금 열린 주소에서 교사 표시만 빼고 로비로(서버 지정 등 다른 값은 그대로). 코드에 박지 않는다 */
function joinUrl(): string {
  const q = new URLSearchParams(location.search);
  q.delete('teacher'); q.delete('pin'); q.delete('mode');
  return `${location.origin}${location.pathname}${q.size ? `?${q}` : ''}`;      // 주소 하나(T5-105)
}

export function showTeacher(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  let players = welcome.players;
  let { phase, endsAt } = welcome;
  let board: TeamStatus[] = [];
  const serverNow = () => net.live?.serverTime() ?? Date.now();
  engine.setClock(() => net.live?.serverTime() ?? null);
  let left = 0;     // T5-85: start was pressed and this many devices are still building the 3D (S starting)
  let only = 0;     // the team whose school is on the map (a school per team, T5-104); 0 = everybody
  const skel = welcome.memo ?? [], since = new Map<number, { n: number; at: number }>();     // when each team last solved something
  let pausedAt = 0;
  let count = welcome.teams, mode = welcome.mode ?? 'shared', difficulty = welcome.difficulty ?? 'normal';
  const teams = () => Array.from({ length: count }, (_, i) => i+1);
  root.innerHTML = `<div class="desk">
    <header><strong class="stamp"></strong><time></time>
      <div><button class="key amber" data-sfx="paper">${ui.start}</button><button class="key" data-sfx="paper">${ui.pause}</button><button class="key" data-sfx="paper">${ui.end}</button></div>
    </header>
    <div class="desk-sheets">
    <section class="paper tape two lobbyboard" hidden>
      <h2><span class="attendance"></span><span class="loading"></span><span class="unassigned"></span><span role="alert"></span></h2>
      <aside class="join-qr" aria-label="${ui.joinQr.label}"><strong>${ui.joinQr.title}</strong><div class="qr-art">${qrSvg(joinUrl())}</div><small>${ui.joinQr.hint}</small></aside>
      <div class="setup"><fieldset class="count"><legend>${ui.teamCount}</legend><button type="button" class="key step" data-step="-1" aria-label="${ui.room.fewer}">−</button><output class="room-count" aria-live="polite"></output><button type="button" class="key step" data-step="1" aria-label="${ui.room.more}">＋</button></fieldset>
      <fieldset class="mode"><legend>${ui.mode}</legend>${(['separate','shared'] as const).map(m => `<button type="button" class="key" data-mode="${m}">${ui[m]}</button>`).join('')}</fieldset>
      <fieldset class="difficulty"><legend>${ui.difficulty}</legend>${DIFFICULTIES.map(d => `<button type="button" class="key" data-difficulty="${d}">${ui[d]}</button>`).join('')}<button type="button" class="level-info">${ui.room.info.help}</button></fieldset>
      <button type="button" class="key open-all" data-sfx="paper">${ui.room.openAll}</button></div>
      <div class="lobby-board"></div>
      <p class="barred" hidden></p>
      <p class="device"><button type="button" class="forget">${ui.who.forget}</button></p>
    </section>
    <section class="paper tape two map">
      <h2>${ui.section}<span class="attendance"></span><span class="status">${ui.noPositions}</span></h2>
      <div class="team-tabs" role="group" aria-label="${ui.desk.pick}" hidden></div>
      <div class="team-tools" hidden></div>
      <div class="storeys"></div>
    </section>
    <section class="paper ranks">
      <h2>${ui.ranking}<span class="unassigned"></span><span role="alert"></span><button class="move-team" aria-pressed="false">${ui.out.tab}</button></h2>
      <table><thead><tr>${[ui.rank,ui.team,ui.members,ui.keys,ui.solved,ui.score].map(s=>`<th>${s}</th>`).join('')}</tr></thead>
      <tbody></tbody></table>
      <p class="barred" hidden></p>
    </section></div><dialog class="paper"></dialog></div>`;
  const get = <E extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<E>(selector)!;
  const [start,pause,end] = Array.from(root.querySelectorAll('header button')) as [HTMLButtonElement,HTMLButtonElement,HTMLButtonElement];
  let pressed = -Infinity;
  start.onclick = () => {
    if (left && performance.now() - pressed < 1200) return;     // the second tap of a double tap is not 'do not wait for them' (T5-85)
    pressed = performance.now();
    net.send({ t:'admin', cmd:phase === 'ended' ? 'new' : 'start' });
  };
  pause.onclick = () => net.send({ t:'admin', cmd:phase === 'paused' ? 'resume' : 'pause' });
  end.onclick = () => net.send({ t:'admin', cmd:'end' });
  const dialog = get<HTMLDialogElement>('dialog');
  const spectator = net.live ? teacherWatch(get('.desk'), net.live, net, () => players, () => phase, () => only) : null;
  const move = get<HTMLButtonElement>('.move-team');
  move.onclick = () => move.setAttribute('aria-pressed', String(move.getAttribute('aria-pressed') !== 'true'));
  function student(id: number) {
    if (phase === 'lobby' || !spectator || move.getAttribute('aria-pressed') === 'true') choose(id);
    else spectator.watch({ p:id });
  }
  dialog.onclose = () => move.setAttribute('aria-pressed','false');
  /** the paper a student's name opens: move to another team, or send them out (T5-117: asked once more, and the device can be kept out for this class) */
  function heading(text: string, name: string) {
    dialog.innerHTML = `<h2>${text}<span></span><button class="key" aria-label="${ui.close}">×</button></h2>`;
    dialog.querySelector('span')!.textContent = name;
    dialog.querySelector('button')!.onclick = () => dialog.close();
  }
  function choose(id: number) {
    const player = players.find(p => p.id === id);
    if (!player || phase === 'ended' || phase === 'intro') return;
    heading(ui.moveTeam, player.name);
    for (const n of teams()) {
      const opt = document.createElement('button');
      opt.className = 'key';
      opt.innerHTML = badge(n);
      opt.disabled = player.team === n;
      opt.onclick = () => { dialog.close(); (net.live ?? demo)?.move(id,n); };
      dialog.append(opt);
    }
    const out = document.createElement('button');
    out.type = 'button'; out.className = 'send-out'; out.textContent = ui.out.button; out.onclick = () => sendOut(id, player.name);
    dialog.append(out);
    if (!dialog.open) dialog.showModal();
  }
  function sendOut(id: number, name: string) {
    heading(ui.out.ask, name);
    for (const [cmd, text, note] of [['kick', ui.out.go, ui.out.goNote], ['bar', ui.out.bar, ui.out.barNote]] as const) {
      const row = document.createElement('div'), b = document.createElement('button'), small = document.createElement('small');
      row.className = 'out-row'; b.type = 'button'; b.className = 'key out'; b.textContent = text; small.textContent = note;
      b.onclick = () => { dialog.close(); net.send({ t:'admin', cmd, arg:id }); };
      row.append(b, small); dialog.append(row);
    }
    const stay = document.createElement('button');
    stay.type = 'button'; stay.className = 'key'; stay.textContent = ui.out.stay; stay.onclick = () => dialog.close();
    dialog.append(stay);
  }
  /** how many may not come back in for now, and one press to let them all in again. No names: this screen is often on the classroom TV */
  function barredLine(n: number) {
    root.querySelectorAll<HTMLElement>('.barred').forEach(p => {
      p.hidden = !n;
      const free = document.createElement('button');
      free.type = 'button'; free.textContent = ui.out.free; free.onclick = () => net.send({ t:'admin', cmd:'unbar' });
      p.replaceChildren(`${label(ui.out.list, n)} `, free);
    });
  }
  /** what the team is doing now, and for how long nothing was solved. No answers in it: the same words the team reads on its own memo */
  function nowText(team: number): { text: string; stuck: boolean } {
    const s = board.find(b => b.team === team), all = members(players, team);
    if (!all.length || (phase !== 'playing' && phase !== 'paused')) return { text: '', stuck: false };
    if (s?.escapedRank != null) return { text: ui.desk.out, stuck: false };
    const v = skel.length ? memoView(s ?? { team, solved: [], keys: [] }, skel).now : null;
    const what = v?.kind === 'exit' ? ui.desk.exit : v?.kind === 'row' ? v.row.goal.split(' \u2014 ')[0]! : '';
    const min = Math.floor(((phase === 'paused' && pausedAt ? pausedAt : serverNow()) - (since.get(team)?.at ?? serverNow())) / 60000);
    return { text: what && [what, min >= 1 ? label(ui.desk.mins, min) : ''].filter(Boolean).join(' · '), stuck: min >= STUCK_MIN };
  }
  function nowLines() {
    root.querySelectorAll<HTMLElement>('.now-task').forEach(e => {
      const { text, stuck } = nowText(Number(e.dataset.team));
      if (e.textContent !== text) e.textContent = text;
      e.classList.toggle('stuck', stuck);
    });
  }
  function count1() { for (const s of board) if (since.get(s.team)?.n !== s.solved.length) since.set(s.team, { n: s.solved.length, at: serverNow() }); }
  // ---------- rooms: names and difficulty (T5-105) ----------
  let form: RoomForm | null = null, sent: (() => boolean) | null = null;
  const separate = () => mode === 'separate';
  function edit(team: number) {
    const r = rooms.get(team);
    if (!net.live && !demo || form?.open || phase === 'ended') return;
    if (!r) { net.send({ t:'admin', cmd:'rooms', arg:team }); return; }
    form = roomForm({ host: root, signal: net.signal, team, title: ui.room.edit, ok: ui.room.save, name: r.name, level: r.level, levels: separate(),
      submit: (name, level) => { sent = () => landed(rooms.get(team), name, separate() ? level : null); if (sent()) { sent = null; form?.done(); return; } net.send({ t:'editTeam', team, name, ...(separate() ? { level } : {}) }); } });
  }
  /** under the tabs: the picked team's difficulty, changed at once even in the night */
  function tools() {
    const box = get('.team-tools'), r = rooms.get(only);
    box.hidden = !only || !r || !separate() || phase === 'ended';
    const key = box.hidden ? '' : JSON.stringify(r);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    if (!r || box.hidden) return box.replaceChildren();
    const name = document.createElement('button'); name.type = 'button'; name.className = 'rename'; name.textContent = ui.room.edit; name.onclick = () => edit(r.team);
    const info = document.createElement('button'); info.type = 'button'; info.className = 'level-info'; info.textContent = ui.room.info.help; info.onclick = () => levelHelp(root, net.signal, true, r.level);
    box.replaceChildren(Object.assign(document.createElement('span'), { textContent: ui.difficulty }), ...DIFFICULTIES.map(d => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lv'; b.textContent = ui[d]; b.setAttribute('aria-pressed', String(d === r.level));
      b.onclick = () => { if (d !== r.level) net.send({ t:'editTeam', team: r.team, level: d }); };
      return b;
    }), info, name);
  }
  function pick(team: number) { only = team; tabs(); map?.draw(); render(); }
  function tabs() {
    const box = get('.team-tabs'), on = mode === 'separate' && phase !== 'lobby', live = teams().filter(t => members(players, t).length);
    box.hidden = !on;
    if (!on || (only && !live.includes(only))) only = 0;
    tools();
    const key = `${live.map(teamName).join('\n')}|${only}`;
    if (!on || box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...[0, ...live].map(t => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.textContent = t ? teamName(t) : ui.allTeams;
      b.setAttribute('aria-pressed', String(t === only)); b.style.setProperty('--color', t ? colors[t]! : 'var(--ink-soft)');
      b.onclick = () => pick(t);
      return b;
    }));
  }
  let drawn: Phase | null = null;
  let ranksKey = '';     // what the table shows now: names are pressed to follow a student, so rows are not rebuilt for nothing (T5-104)
  let tune: boolean | null = null;     // the title tune is on while waiting; switched once, not on every redraw
  function render() {
    pauseSound(phase === 'paused');
    if ((phase === 'lobby') !== tune) { tune = phase === 'lobby'; waitMusic(tune); }     // the class speaker plays the waiting music (SOUND.md); the sound button turns it on
    get('strong').textContent = phase === 'intro' ? ui.day : ui.phase[phase];
    // T5-85: after 'start' the server waits a little for devices still building; pressing again starts at once
    start.textContent = phase === 'ended' ? ui.newRound : phase === 'lobby' && left ? label(ui.ready.force, left) : ui.start;
    const busy = players.filter(p => p.load !== undefined).length;
    get('.loading').textContent = phase !== 'lobby' || !players.length ? '' : busy ? label(ui.ready.devices, busy) : ui.ready.all;
    start.disabled = phase !== 'lobby' && phase !== 'ended';
    pause.disabled = phase !== 'playing' && phase !== 'paused';
    pause.textContent = phase === 'paused' ? ui.resume : ui.pause;
    end.disabled = phase === 'ended';
    move.hidden = !spectator || phase === 'lobby' || phase === 'ended' || phase === 'intro';
    const lobby = phase === 'lobby';
    tabs();
    get('.lobbyboard').hidden = !lobby; get('.map').hidden = lobby; get('.ranks').hidden = lobby;
    get('.desk-sheets').classList.toggle('waiting', lobby);
    if (phase !== drawn) { drawn = phase; dialog.close(); move.setAttribute('aria-pressed','false'); }      // not on every score: it closed under the teacher's finger
    const unset = label(ui.teamUnset,members(players,0).length);
    root.querySelectorAll('.attendance').forEach(e => e.textContent = label(ui.connected,players.length));
    root.querySelectorAll('.unassigned').forEach(e => e.textContent = unset);
    get('.room-count').textContent = label(ui.room.count, count);
    root.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => { const n = count + Number(b.dataset.step); b.disabled = phase !== 'lobby' || n < 1 || n > RULES.MAX_TEAMS; });
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.mode === mode)); b.disabled = phase !== 'lobby'; });
    root.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(b => { b.setAttribute('aria-pressed', String(separate() && rooms.size ? [...rooms.values()].every(r => r.level === b.dataset.difficulty) : b.dataset.difficulty === difficulty)); b.disabled = phase !== 'lobby'; });
    if (lobby) renderBoard(get('.lobby-board'), { count, players, pickPlayer: student, ignoreLimit: true, edit, make: n => net.send({ t:'admin', cmd:'rooms', arg:n }), levels: separate() });
    get<HTMLButtonElement>('.open-all').disabled = rooms.size >= count;
    get('.device').hidden = !remembered();
    const rows = teams().filter(t => phase === 'lobby' || members(players, t).length || board.some(b => b.team === t && b.solved.length)).map(team => board.find(t => t.team === team) ??
      { team, score:0, keys:[], solved:[], escapedRank:null });
    const compare = (a:TeamStatus,b:TeamStatus) =>
      (a.escapedRank ?? Infinity) - (b.escapedRank ?? Infinity) || b.score - a.score;
    rows.sort(compare);
    const tbody = get<HTMLTableSectionElement>('tbody');
    const key = JSON.stringify([phase, rows, mode, only, [...rooms.values()], players.map(p => [p.id,p.name,p.team,p.state === 'caught' || p.state === 'asleep' ? p.state : ''])]), same = key === ranksKey;
    ranksKey = key;
    if (!same) tbody.replaceChildren();
    if (!same) for (const row of rows) {
      const tr = tbody.insertRow();
      const rank = rows.findIndex(other => compare(row, other) === 0) + 1;
      if (row.team === only) tr.className = 'picked';
      tr.innerHTML = `<td>${phase === 'lobby' ? '–' : row.escapedRank ?? rank}</td><td>${badge(row.team)}</td>
        <td></td><td><span class="keys" aria-label="${row.keys.length} / ${RULES.KEYS_TO_WIN}">${keyIcons(row.keys.length)}</span>${canAnswer(row.solved) ? MOON : ''}</td><td>${row.solved.length}</td><td>${row.score}</td>`;
      const lv = rooms.get(row.team)?.level;
      if (separate() && lv && members(players,row.team).length) { const s = document.createElement('small'); s.className = 'lv-of'; s.textContent = ui[lv]; tr.cells[1]!.append(s); }
      const cell = tr.cells[2]!;
      for (const p of members(players,row.team)) {
        const el = document.createElement((spectator && phase !== 'ended') || (demo && phase === 'lobby') ? 'button' : 'span');
        el.textContent = p.name;
        if (phase !== 'ended' && (p.state === 'caught' || p.state === 'asleep')) { const m = document.createElement('i'); m.className = p.state; m.textContent = p.state === 'caught' ? ui.watchState[2]! : ui.desk.away; el.append(m); }
        if (el instanceof HTMLButtonElement) el.onclick = () => student(p.id);
        cell.append(el);
      }
      const now = document.createElement('small');
      now.className = 'now-task'; now.dataset.team = String(row.team); now.title = ui.desk.now;
      cell.append(now);
      if (mode === 'separate' && members(players,row.team).length) { const b = tr.cells[1]!; b.classList.add('pick'); b.onclick = () => pick(only === row.team ? 0 : row.team); }
    }
    nowLines();
    const pending = get('.ranks .unassigned');
    if (spectator && phase !== 'ended' && phase !== 'lobby') {
      for (const p of members(players,0)) {
        const b = document.createElement('button');
        b.textContent = p.name;
        b.onclick = () => student(p.id);
        pending.append(b);
      }
    }
    if (lobby) for (const p of members(players,0)) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = p.name; b.onclick = () => student(p.id);
      get('.lobbyboard .unassigned').append(b);
    }
  }
  function tick() {
    if (endsAt !== null && phase === 'playing') { get('time').textContent = clock((endsAt-Date.now())/1000); nightClock(serverNow(), endsAt); }
    else if (phase === 'ended') get('time').textContent = '–:–';
    nowLines();
  }
  get('time').textContent = clock(duration);
  const timer = setInterval(tick, 500);
  net.signal.addEventListener('abort', () => clearInterval(timer), { once:true });
  // The map is built when the night's team count is final (the count can still change while waiting).
  let map: ReturnType<typeof teacherMap> | null = null;
  const ensureMap = () => map ??= teacherMap(get('.map'), count, phase === 'lobby' ? 'playing' : phase, () => players, spectator?.watch, () => only);
  if (phase !== 'lobby') ensureMap();
  root.querySelectorAll<HTMLElement>('[data-step]').forEach(b => b.onclick = () => { const n = Math.min(RULES.MAX_TEAMS, Math.max(1, count + Number(b.dataset.step))); net.send({ t:'admin', cmd:'teams', arg:n }); });
  root.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => b.onclick = () => net.send({ t:'admin', cmd:'mode', arg:b.dataset.mode! }));
  get('.lobbyboard .level-info').onclick = () => levelHelp(root, net.signal, separate());
  root.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b => b.onclick = () => net.send({ t:'admin', cmd:'difficulty', arg:b.dataset.difficulty! }));
  net.on('setup', m => { if (m.teams !== count) keepRoomCount(m.teams); count = m.teams; mode = m.mode; difficulty = m.difficulty ?? difficulty; if (sent?.()) { sent = null; form?.done(); } root.querySelectorAll('.desk-sheets [role=alert]').forEach(e => { e.textContent = ''; }); render(); map?.draw(); });
  get<HTMLButtonElement>('.open-all').onclick = () => net.send({ t:'admin', cmd:'rooms' });
  get<HTMLButtonElement>('.forget').onclick = () => { forgetDevice(); const p = get('.device'); p.textContent = ui.who.forgot; };
  net.on('overview', m => ensureMap().update(m));
  // Only fakeNet sends single-floor snapshots to a teacher.
  if (new URLSearchParams(location.search).get('fake') === '1') {
    net.on('snap', m => ensureMap().update(previewOverview(m, phase)));
  }
  net.on('roster', m => { players = m.players; map?.draw(); render(); });
  net.on('barred', m => barredLine(m.names.length));
  net.on('starting', m => { left = m.left; render(); });
  net.on('phase', m => {
    if (phase === 'lobby' && m.phase !== 'lobby') ensureMap();
    if (m.phase === 'playing' && (phase === 'intro' || phase === 'lobby')) nightOpen({ late: false, solo: false, now: serverNow(), endsAt: m.endsAt });
    if (m.phase === 'paused') pausedAt = serverNow();
    if (m.phase === 'playing' && phase === 'paused' && pausedAt) { for (const s of since.values()) s.at += serverNow() - pausedAt; pausedAt = 0; }
    if (m.phase === 'playing' && phase !== 'paused') { since.clear(); for (const t of teams()) since.set(t, { n: 0, at: serverNow() }); }
    phase = m.phase; endsAt = m.endsAt; left = 0; tick(); render();
  });
  net.on('board', m => { board = m.teams; count1(); render(); });
  net.on('error', m => { if (form?.open && sent) { sent = null; form.fail(m.code === 'notAllowed' ? ui.room.gone : ui[m.code]); } else root.querySelectorAll('.desk-sheets [role=alert]').forEach(e => { e.textContent = ui[m.code]; }); });
  // class speaker: the day cut's bell and air, the five-minute chime, then the result sheet's pen (SOUND.md; no music at the end)
  let stopCut = () => {};
  net.on('intro', m => { stopCut(); stopCut = dayCut((m.ts - m.at) / 1000, m.at); });
  net.on('announce', m => { if (m.kind === 'timeWarn') broadcastChime(); });
  net.signal.addEventListener('abort', () => { stopCut(); stopAllScenes(); }, { once:true });
  net.on('end', m => { board = m.teams; phase = 'ended'; results(m.teams.filter(t => t.escapedRank !== null).length); clearInterval(timer); tick(); render();
    // the students' epilogue begins about now + the sheet: the class speaker joins its tune
    const since = serverNow() + epilogueAfterMs(players.length), wait = setTimeout(() => endingMusic(since), epilogueAfterMs(players.length));
    net.signal.addEventListener('abort', () => clearTimeout(wait), { once: true });
  });
  if ((phase === 'playing' || phase === 'paused') && endsAt !== null) nightOpen({ late: true, solo: false, now: serverNow(), endsAt });     // the desk was reopened in the middle of a night
  tick();
  render();
}
