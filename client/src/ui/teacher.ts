import { DIFFICULTIES, RULES } from '@sehwa/shared/constants';
import type { TeamStatus } from '@sehwa/shared/protocol';
import type { fakeNet } from './fakeNet';
import { clock, colors, duration, label, members, teamName, ui, type Message, type RoundNet } from './session';
import { renderBoard } from './teamBoard';
import { engine } from '../audio/engine';
import { broadcastChime, dayCut, endingMusic, nightClock, nightOpen, pauseSound, results, stopAllScenes, waitMusic } from '../audio/scenes';
import { epilogueAfterMs } from './sheetTime';
import { qrSvg } from './qr';
import { teacherMap } from './teacherMap';
import { previewOverview } from './teacherPreview';
import { teacherWatch } from './teacherWatch';

const badge = (n: number) => `<span class="chip" style="--color:${colors[n]}">${teamName(n)}</span>`;
const keyIcons = (n: number) => Array.from({ length: RULES.KEYS_TO_WIN }, (_, i) =>
  `<i class="ico${i < n ? ' got' : ''}" style="--i:var(--i-key)"></i>`).join('');

/** 학생 입장 주소: 지금 열린 주소에서 교사 표시만 빼고 로비로(서버 지정 등 다른 값은 그대로). 코드에 박지 않는다 */
function joinUrl(): string {
  const q = new URLSearchParams(location.search);
  q.delete('teacher'); q.delete('pin'); q.set('mode', 'lobby');
  return `${location.origin}${location.pathname}?${q}`;
}

export function showTeacher(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  let players = welcome.players;
  let { phase, endsAt } = welcome;
  let board: TeamStatus[] = [];
  const serverNow = () => net.live?.serverTime() ?? Date.now();
  engine.setClock(() => net.live?.serverTime() ?? null);
  let left = 0;     // T5-85: start was pressed and this many devices are still building the 3D (S starting)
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
      <div class="setup"><fieldset class="count"><legend>${ui.teamCount}</legend>${[4,5,6].map(n => `<button type="button" class="key" data-teams="${n}">${label(ui.teamName,n)}</button>`).join('')}</fieldset>
      <fieldset class="mode"><legend>${ui.mode}</legend>${(['shared','separate'] as const).map(m => `<button type="button" class="key" data-mode="${m}">${ui[m]}</button>`).join('')}</fieldset>
      <fieldset class="difficulty"><legend>${ui.difficulty}</legend>${DIFFICULTIES.map(d => `<button type="button" class="key" data-difficulty="${d}">${ui[d]}</button>`).join('')}</fieldset></div>
      <div class="lobby-board"></div>
    </section>
    <section class="paper tape two map">
      <h2>${ui.section}<span class="attendance"></span><span class="status">${ui.noPositions}</span></h2>
      <div class="storeys"></div>
    </section>
    <section class="paper ranks">
      <h2>${ui.ranking}<span class="unassigned"></span><span role="alert"></span><button class="move-team" aria-pressed="false">${ui.moveTeam}</button></h2>
      <table><thead><tr>${[ui.rank,ui.team,ui.members,ui.keys,ui.solved,ui.score].map(s=>`<th>${s}</th>`).join('')}</tr></thead>
      <tbody></tbody></table>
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
  const spectator = net.live ? teacherWatch(get('.desk'), net.live, net, () => players, () => phase) : null;
  const move = get<HTMLButtonElement>('.move-team');
  move.onclick = () => move.setAttribute('aria-pressed', String(move.getAttribute('aria-pressed') !== 'true'));
  function student(id: number) {
    if (phase === 'lobby' || !spectator || move.getAttribute('aria-pressed') === 'true') choose(id);
    else spectator.watch({ p:id });
  }
  dialog.onclose = () => move.setAttribute('aria-pressed','false');
  function choose(id: number) {
    const player = players.find(p => p.id === id);
    if (!player || phase === 'ended' || phase === 'intro') return;
    dialog.innerHTML = `<h2>${ui.moveTeam}<span></span><button class="key" aria-label="${ui.close}">×</button></h2>`;
    dialog.querySelector('span')!.textContent = player.name;
    dialog.querySelector('button')!.onclick = () => dialog.close();
    for (const n of teams()) {
      const opt = document.createElement('button');
      opt.className = 'key';
      opt.innerHTML = badge(n);
      opt.disabled = player.team === n;
      opt.onclick = () => { dialog.close(); (net.live ?? demo)?.move(id,n); };
      dialog.append(opt);
    }
    dialog.showModal();
  }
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
    get('.lobbyboard').hidden = !lobby; get('.map').hidden = lobby; get('.ranks').hidden = lobby;
    get('.desk-sheets').classList.toggle('waiting', lobby);
    if (phase !== 'lobby') { dialog.close(); move.setAttribute('aria-pressed','false'); }
    const unset = label(ui.teamUnset,members(players,0).length);
    root.querySelectorAll('.attendance').forEach(e => e.textContent = label(ui.connected,players.length));
    root.querySelectorAll('.unassigned').forEach(e => e.textContent = unset);
    root.querySelectorAll<HTMLButtonElement>('[data-teams]').forEach(b => { b.setAttribute('aria-pressed', String(+b.dataset.teams! === count)); b.disabled = phase !== 'lobby'; });
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.mode === mode)); b.disabled = phase !== 'lobby'; });
    root.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.difficulty === difficulty)); b.disabled = phase !== 'lobby'; });
    if (lobby) renderBoard(get('.lobby-board'), { count, players, pickPlayer: student, ignoreLimit: true });
    const rows = teams().map(team => board.find(t => t.team === team) ??
      { team, score:0, keys:[], solved:[], escapedRank:null });
    const compare = (a:TeamStatus,b:TeamStatus) =>
      (a.escapedRank ?? Infinity) - (b.escapedRank ?? Infinity) || b.score - a.score;
    rows.sort(compare);
    const tbody = get<HTMLTableSectionElement>('tbody');
    tbody.replaceChildren();
    for (const row of rows) {
      const tr = tbody.insertRow();
      const rank = rows.findIndex(other => compare(row, other) === 0) + 1;
      tr.innerHTML = `<td>${phase === 'lobby' ? '–' : row.escapedRank ?? rank}</td><td>${badge(row.team)}</td>
        <td></td><td><span class="keys" aria-label="${row.keys.length} / ${RULES.KEYS_TO_WIN}">${keyIcons(row.keys.length)}</span></td><td>${row.solved.length}</td><td>${row.score}</td>`;
      const cell = tr.cells[2]!;
      for (const p of members(players,row.team)) {
        const el = document.createElement((spectator && phase !== 'ended') || (demo && phase === 'lobby') ? 'button' : 'span');
        el.textContent = p.name;
        if (el instanceof HTMLButtonElement) el.onclick = () => student(p.id);
        cell.append(el);
      }
    }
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
  }
  get('time').textContent = clock(duration);
  const timer = setInterval(tick, 500);
  net.signal.addEventListener('abort', () => clearInterval(timer), { once:true });
  // The map is built when the night's team count is final (the count can still change while waiting).
  let map: ReturnType<typeof teacherMap> | null = null;
  const ensureMap = () => map ??= teacherMap(get('.map'), count, phase === 'lobby' ? 'playing' : phase, () => players, spectator?.watch);
  if (phase !== 'lobby') ensureMap();
  root.querySelectorAll<HTMLElement>('[data-teams]').forEach(b => b.onclick = () => net.send({ t:'admin', cmd:'teams', arg:+b.dataset.teams! }));
  root.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => b.onclick = () => net.send({ t:'admin', cmd:'mode', arg:b.dataset.mode! }));
  root.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b => b.onclick = () => net.send({ t:'admin', cmd:'difficulty', arg:b.dataset.difficulty! }));
  net.on('setup', m => { count = m.teams; mode = m.mode; difficulty = m.difficulty ?? difficulty; render(); });
  net.on('overview', m => ensureMap().update(m));
  // Only fakeNet sends single-floor snapshots to a teacher.
  if (new URLSearchParams(location.search).get('fake') === '1') {
    net.on('snap', m => ensureMap().update(previewOverview(m, phase)));
  }
  net.on('roster', m => { players = m.players; map?.draw(); render(); });
  net.on('starting', m => { left = m.left; render(); });
  net.on('phase', m => {
    if (phase === 'lobby' && m.phase !== 'lobby') ensureMap();
    if (m.phase === 'playing' && (phase === 'intro' || phase === 'lobby')) nightOpen({ late: false, solo: false, now: serverNow(), endsAt: m.endsAt });
    phase = m.phase; endsAt = m.endsAt; left = 0; tick(); render();
  });
  net.on('board', m => { board = m.teams; render(); });
  net.on('error', m => { get('[role=alert]').textContent = ui[m.code]; });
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
