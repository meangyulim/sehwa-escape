import { RULES, WORLD } from '@sehwa/shared/constants';
import type { TeamStatus } from '@sehwa/shared/protocol';
import type { Rect } from '@sehwa/shared/types';
import type { fakeNet } from './fakeNet';
import { clock, colors, duration, floor, full, label, members, teamName, teamOf, ui, type Message, type Net } from './session';

const badge = (n: number) => `<span class="chip" style="--color:${colors[n]}">${teamName(n)}</span>`;
const keyIcons = (n: number) => Array.from({ length: RULES.KEYS_TO_WIN }, (_, i) =>
  `<i class="ico${i < n ? ' got' : ''}" style="--i:var(--i-key)"></i>`).join('');
const x = (v: number) => v * 10;
const z = (v: number) => v * 11;
// lantern glow, not a warning sign (ART 3-1)
const icon = `<circle r="19" fill="#ffc878" opacity=".22"/><circle r="12" fill="#ffc878" opacity=".35"/>
  <circle r="7.5" fill="#ffc878" stroke="#8a5a1c" stroke-width="2"/>`;

function plan(count: number) {
  function rect(r: Rect, fill: string) {
    return `<rect x="${x(r.x0)}" y="${z(r.z0)}" width="${x(r.x1-r.x0)}" height="${z(r.z1-r.z0)}" fill="${fill}"/>`;
  }
  return `<svg viewBox="-12 -91 ${x(WORLD.L)+24} 222" role="img" aria-label="${ui.floor}">
    <g stroke="#1e2a44" stroke-width="1.6" stroke-linejoin="round">
      <rect x="0" y="${-z(WORLD.CORRIDOR_HALF)}" width="${x(WORLD.L)}" height="${2*z(WORLD.CORRIDOR_HALF)}" fill="#e2dbc8"/>
      ${floor.rooms.map(({id,rect:r}) => rect(r, teamOf(id,count) ? colors[teamOf(id,count)]+'3a' : '#f8f4ea')).join('')}
      ${floor.stairs.map(r => rect(r,'#cbc1aa')).join('')}
    </g>
    <g text-anchor="middle" fill="#1e2a44" font-size="17">
      ${floor.rooms.map(({id,rect:r,name,type}) => {
        if (type !== 'classroom' && type !== 'wc') return '';
        const team = teamOf(id,count);
        return `<text x="${x((r.x0+r.x1)/2)}" y="${r.z0 > 0 ? 122 : -43}">${name}</text>
          ${team ? `<path stroke="${colors[team]}" stroke-width="6" d="M${x(r.x0)+3} 97H${x(r.x1)-3}"/>` : ''}`;
      }).join('')}
    </g><g class="points"></g></svg>`;
}

export function showTeacher(root: HTMLElement, net: Net, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  let players = welcome.players;
  let { phase, endsAt } = welcome;
  let board: TeamStatus[] = [];
  const count = demo?.count ?? RULES.MAX_TEAMS;
  const teams = Array.from({ length: count }, (_, i) => i+1);
  root.innerHTML = `<div class="desk">
    <header><span>${ui.room} <b class="code"></b></span><strong class="stamp"></strong><time></time>
      <div><button class="key amber" data-sfx="paper">${ui.start}</button><button class="key" data-sfx="paper">${ui.pause}</button><button class="key" data-sfx="paper">${ui.end}</button></div>
    </header>
    <section class="paper tape two map">
      <h2>${ui.floor}<span class="attendance"></span><span class="status">${ui.noPositions}</span></h2>
      ${plan(count)}
    </section>
    <section class="paper ranks">
      <h2>${ui.ranking}<span class="unassigned"></span><span role="alert"></span></h2>
      <table><thead><tr>${[ui.rank,ui.team,ui.members,ui.keys,ui.solved,ui.score].map(s=>`<th>${s}</th>`).join('')}</tr></thead>
      <tbody></tbody></table>
    </section><dialog class="paper"></dialog></div>`;
  const get = <E extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<E>(selector)!;
  const [start,pause,end] = Array.from(root.querySelectorAll('header button')) as [HTMLButtonElement,HTMLButtonElement,HTMLButtonElement];
  get('.code').textContent = welcome.room;
  start.onclick = () => net.send({ t:'admin', cmd:'start' });
  pause.onclick = () => net.send({ t:'admin', cmd:phase === 'paused' ? 'resume' : 'pause' });
  end.onclick = () => net.send({ t:'admin', cmd:'end' });
  const dialog = get<HTMLDialogElement>('dialog');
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
    get('strong').textContent = ui.phase[phase];
    start.disabled = phase !== 'lobby';
    pause.disabled = phase !== 'playing' && phase !== 'paused';
    pause.textContent = phase === 'paused' ? ui.resume : ui.pause;
    end.disabled = phase === 'ended';
    if (phase !== 'lobby') dialog.close();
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
        const el = document.createElement(demo && phase === 'lobby' ? 'button' : 'span');
        el.textContent = p.name;
        if (el instanceof HTMLButtonElement) el.onclick = () => choose(p.id);
        cell.append(el);
      }
    }
    const pending = get('.unassigned');
    if (demo && phase === 'lobby') {
      for (const p of members(players,0)) {
        const b = document.createElement('button');
        b.textContent = p.name;
        b.onclick = () => choose(p.id);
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
  const points = root.querySelector('.points')!;
  // [id,x,z] on this floor, chasers [x,z,state] on this floor
  function draw(people: [number,number,number][], chasers: [number,number,number][]) {
    const group = new Map(players.map(p => [p.id,p.team]));
    points.innerHTML = people.map(([id,px,pz]) =>
      `<circle cx="${x(px)}" cy="${z(pz)}" r="7" fill="${colors[group.get(id) ?? 0]}" stroke="#f8f4ea" stroke-width="2.5"/>`
    ).join('') + chasers.map(([cx,cz]) => `<g transform="translate(${x(cx)} ${z(cz)})">${icon}</g>`).join('');
    get('.status').textContent = chasers[0] ? `${ui.chaser} · ${ui.alerts[chasers[0][2]]}` : '';
  }
  net.on('snap', m => {   // fake net preview
    if (m.f === floor.id) draw(m.p.map(([id,px,pz]) => [id,px,pz]), m.c ? [[m.c[0],m.c[1],m.c[3]]] : []);
  });
  net.on('overview', m => {   // real server: every floor at NET.TEAM_HZ
    draw(m.p.filter(p => p[1] === floor.id).map(([id,,px,pz]) => [id,px,pz]),
      m.c.filter(c => c[0] === floor.id).map(([,,cx,cz,,state]) => [cx,cz,state]));
  });
  net.on('roster', m => { players = m.players; render(); });
  net.on('phase', m => { phase = m.phase; endsAt = m.endsAt; tick(); render(); });
  net.on('board', m => { board = m.teams; render(); });
  net.on('error', m => { get('[role=alert]').textContent = ui[m.code]; });
  net.on('end', m => { board = m.teams; phase = 'ended'; clearInterval(timer); tick(); render(); });
  tick();
  render();
}
