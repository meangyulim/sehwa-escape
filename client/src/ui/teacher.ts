import { RULES } from '@sehwa/shared/constants';
import type { TeamStatus } from '@sehwa/shared/protocol';
import type { fakeNet } from './fakeNet';
import { clock, colors, duration, full, label, members, teamName, ui, type Message, type RoundNet } from './session';
import { teacherMap } from './teacherMap';
import { previewOverview } from './teacherPreview';
import { teacherWatch } from './teacherWatch';

const badge = (n: number) => `<span class="chip" style="--color:${colors[n]}">${teamName(n)}</span>`;
const keyIcons = (n: number) => Array.from({ length: RULES.KEYS_TO_WIN }, (_, i) =>
  `<i class="ico${i < n ? ' got' : ''}" style="--i:var(--i-key)"></i>`).join('');

export function showTeacher(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  let players = welcome.players;
  let { phase, endsAt } = welcome;
  let board: TeamStatus[] = [];
  const count = welcome.teams;
  const teams = Array.from({ length: count }, (_, i) => i+1);
  root.innerHTML = `<div class="desk">
    <header><strong class="stamp"></strong><time></time>
      <div><button class="key amber" data-sfx="paper">${ui.start}</button><button class="key" data-sfx="paper">${ui.pause}</button><button class="key" data-sfx="paper">${ui.end}</button></div>
    </header>
    <div class="desk-sheets">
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
  start.onclick = () => net.send({ t:'admin', cmd:phase === 'ended' ? 'new' : 'start' });
  pause.onclick = () => net.send({ t:'admin', cmd:phase === 'paused' ? 'resume' : 'pause' });
  end.onclick = () => net.send({ t:'admin', cmd:'end' });
  const dialog = get<HTMLDialogElement>('dialog');
  const spectator = net.live ? teacherWatch(get('.desk'), net.live, net, () => players, () => phase) : null;
  const move = get<HTMLButtonElement>('.move-team');
  move.onclick = () => move.setAttribute('aria-pressed', String(move.getAttribute('aria-pressed') !== 'true'));
  function student(id: number) {
    if (!spectator || move.getAttribute('aria-pressed') === 'true') choose(id);
    else spectator.watch({ p:id });
  }
  dialog.onclose = () => move.setAttribute('aria-pressed','false');
  function choose(id: number) {
    const player = players.find(p => p.id === id);
    if (!demo || !player || phase !== 'lobby') return;
    dialog.innerHTML = `<h2>${ui.moveTeam}<span></span><button class="key" aria-label="${ui.close}">×</button></h2>`;
    dialog.querySelector('span')!.textContent = player.name;
    dialog.querySelector('button')!.onclick = () => dialog.close();
    for (const n of teams) {
      const opt = document.createElement('button');
      opt.className = 'key';
      opt.innerHTML = badge(n);
      opt.disabled = player.team === n || full(players,n,count);
      opt.onclick = () => { dialog.close(); demo.move(id,n); };
      dialog.append(opt);
    }
    dialog.showModal();
  }
  function render() {
    get('strong').textContent = phase === 'intro' ? ui.day : ui.phase[phase];
    start.textContent = phase === 'ended' ? ui.newRound : ui.start;
    start.disabled = phase !== 'lobby' && phase !== 'ended';
    pause.disabled = phase !== 'playing' && phase !== 'paused';
    pause.textContent = phase === 'paused' ? ui.resume : ui.pause;
    end.disabled = phase === 'ended';
    move.hidden = !spectator || phase !== 'lobby';
    if (phase !== 'lobby') { dialog.close(); move.setAttribute('aria-pressed','false'); }
    get('.attendance').textContent = label(ui.people,players.length);
    get('.unassigned').textContent = label(ui.teamUnset,members(players,0).length);
    const rows = teams.map(team => board.find(t => t.team === team) ??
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
    const pending = get('.unassigned');
    if ((demo && phase === 'lobby') || (spectator && phase !== 'ended')) {
      for (const p of members(players,0)) {
        const b = document.createElement('button');
        b.textContent = p.name;
        b.onclick = () => student(p.id);
        pending.append(b);
      }
    }
  }
  function tick() {
    if (endsAt !== null && phase === 'playing') get('time').textContent = clock((endsAt-Date.now())/1000);
    else if (phase === 'ended') get('time').textContent = '–:–';
  }
  get('time').textContent = clock(duration);
  const timer = setInterval(tick, 500);
  net.signal.addEventListener('abort', () => clearInterval(timer), { once:true });
  const map = teacherMap(get('.map'), count, phase, () => players, spectator?.watch);
  net.on('overview', map.update);
  // Only fakeNet sends single-floor snapshots to a teacher.
  if (new URLSearchParams(location.search).get('fake') === '1') {
    net.on('snap', m => map.update(previewOverview(m, phase)));
  }
  net.on('roster', m => { players = m.players; map.draw(); render(); });
  net.on('phase', m => {
    if (phase === 'lobby' && m.phase === 'playing') map.expand(null);
    phase = m.phase; endsAt = m.endsAt; tick(); render();
  });
  net.on('board', m => { board = m.teams; render(); });
  net.on('error', m => { get('[role=alert]').textContent = ui[m.code]; });
  net.on('end', m => { board = m.teams; phase = 'ended'; clearInterval(timer); tick(); render(); });
  tick();
  render();
}
