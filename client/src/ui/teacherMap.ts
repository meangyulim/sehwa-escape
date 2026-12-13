import { WORLD } from '@sehwa/shared/constants';
import { annexEdge, floorExtent } from '@sehwa/shared/layout';
import type { OverviewChaser, OverviewPlayer, PlayerInfo, WatchTarget } from '@sehwa/shared/protocol';
import type { FloorId, FloorLayout, Rect, RoomLayout } from '@sehwa/shared/types';
import { colors, label, layout, teamName, teamOf, ui, type Message, type Phase } from './session';

const floors = [...layout.floors].sort((a,b) => b.y - a.y);
const x = (v: number) => v * 10;
const z = (v: number) => v * 11;
const roomName = (room: RoomLayout) => room.type === 'hall' || room.type === 'cafeteria'
  ? ui.mezzanine[room.type] : room.name;
const status = ([,world,,,,state]: OverviewChaser) =>
  [world ? teamName(world) : '', ui.alerts[state]].filter(Boolean).join(' ');

// Keep the plan geometry fixed between network updates. Include the full depth
// of the mezzanine and use the actual east wall on the partial sixth floor.
function plan(floor: FloorLayout, count: number) {
  const width = floorExtent(floor);
  const top = Math.min(...floor.rooms.map(r => r.rect.z0), ...floor.stairs.map(r => r.z0));
  const bottom = Math.max(...floor.rooms.map(r => r.rect.z1), ...floor.stairs.map(r => r.z1));
  function rect(r: Rect, fill: string) {
    return `<rect x="${x(r.x0)}" y="${z(r.z0)}" width="${x(r.x1-r.x0)}" height="${z(r.z1-r.z0)}" fill="${fill}"/>`;
  }
  const corridor = { x0: annexEdge(floor), x1: width, z0: -WORLD.CORRIDOR_HALF, z1: WORLD.CORRIDOR_HALF };
  const title = ui.planTitle.replace('{floor}',floor.id);
  const size = width < WORLD.L ? 16 : 26;
  return `<svg viewBox="-16 ${z(top)-16} ${x(width)+32} ${z(bottom-top)+54}" role="img" aria-label="${title}">
    <g stroke="#1e2a44" stroke-width="1.6" stroke-linejoin="round">
      ${rect(corridor, '#e2dbc8')}
      ${floor.rooms.map(({id,rect:r}) => {
        const team = teamOf(id,count);
        return rect(r, team ? colors[team]+'3a' : '#f8f4ea');
      }).join('')}
      ${floor.stairs.map(r => rect(r,'#cbc1aa')).join('')}
    </g>
    <g text-anchor="middle" fill="#1e2a44" font-size="${size}">
      ${floor.rooms.map(room => {
        const { id, rect:r, type } = room;
        const team = teamOf(id,count);
        const name = roomName(room);
        const y = r.z1 > 0 ? z(bottom)+29 : z(r.z0)+31;
        const fits = name.length * size * (type === 'classroom' ? .54 : 1) < x(r.x1-r.x0);
        return `${fits ? `<text class="${type === 'classroom' ? '' : 'room-label'}" x="${x((r.x0+r.x1)/2)}" y="${y}">${name}</text>` : ''}
          ${team ? `<path stroke="${colors[team]}" stroke-width="6" d="M${x(r.x0)+3} ${z(r.z1)-3}H${x(r.x1)-3}"/>` : ''}`;
      }).join('')}
    </g><g class="points"></g></svg>`;
}

function planPoints(people: OverviewPlayer[], chasers: OverviewChaser[], teams: Map<number,number>) {
  return people.map(([id,,px,pz]) =>
    `<circle data-player="${id}" cx="${x(px)}" cy="${z(pz)}" r="12" fill="${colors[teams.get(id) ?? 0]}" stroke="#f8f4ea" stroke-width="3"/>`
  ).join('') + chasers.map(([,world,cx,cz]) => `<g data-chaser="${world}" transform="translate(${x(cx)} ${z(cz)})">
    <circle r="32" fill="#ffc878" opacity=".25"/><circle r="22" fill="#ffc878" opacity=".4"/>
    <circle r="14" fill="#ffc878" stroke="#8a5a1c" stroke-width="3"/></g>`).join('');
}

function storey(floor: FloorLayout) {
  const button = document.createElement('button');
  button.className = 'storey';
  button.dataset.sfx = 'paper';
  button.dataset.floor = floor.id;
  const mezz = floor.rooms.find(r => r.dy);
  const width = floorExtent(floor);
  const position = (v: number) => 100 * v / WORLD.L;
  button.innerHTML = `<b>${floor.id}</b><span class="headcount">–</span>
    <span class="landing">${mezz ? `<span>${roomName(mezz)} <b>–</b></span><span class="occupants"></span>` : ''}</span>
    <span class="corridor">
      <span class="wing" style="width:${position(width)}%">
        ${floor.stairs.map(r => `<i style="left:${100*r.x0/width}%;width:${100*(r.x1-r.x0)/width}%"></i>`).join('')}
      </span>
      <span class="occupants"></span>
    </span>
    <span class="patrol"></span>`;
  const total = button.querySelector('.headcount')!;
  const half = button.querySelector('.landing b');
  const halfDots = button.querySelector('.landing .occupants');
  const track = button.querySelector('.corridor .occupants')!;
  const patrol = button.querySelector('.patrol')!;
  function draw(people: OverviewPlayer[], chasers: OverviewChaser[], teams: Map<number,number>) {
    const onLanding = (px: number, pz: number) => mezz && px >= mezz.rect.x0 && px <= mezz.rect.x1 &&
      pz >= mezz.rect.z0 && pz < mezz.rect.z1;
    const dots: string[] = [], inset: string[] = [];
    // Stagger nearby dots vertically without changing their east-west position.
    const lanes = [-Infinity,-Infinity,-Infinity];
    for (const [id,,px,pz] of people.sort((a,b) => a[2]-b[2])) {
      const color = colors[teams.get(id) ?? 0];
      if (onLanding(px,pz)) {
        inset.push(`<i data-player="${id}" style="background:${color}"></i>`);
      } else {
        let lane = lanes.findIndex(last => px-last >= 4);
        if (lane < 0) lane = lanes.indexOf(Math.min(...lanes));
        lanes[lane] = px;
        dots.push(`<i data-player="${id}" style="background:${color};left:${position(px)}%;top:${[0,-11,11][lane]}px"></i>`);
      }
    }
    total.textContent = label(ui.people,people.length);
    if (half) half.textContent = String(inset.length);
    for (const c of chasers) {
      const marker = `<i data-chaser="${c[1]}" class="lantern" style="left:${position(c[2])}%" title="${status(c)}"></i>`;
      if (onLanding(c[2],c[3])) inset.push(marker);
      else dots.push(marker);
    }
    if (halfDots) halfDots.innerHTML = inset.join('');
    track.innerHTML = dots.join('');
    patrol.textContent = chasers.map(status).join(' · ');
    button.classList.toggle('occupied', people.length > 0);
  }
  return { floor, button, draw };
}

export function teacherMap(root: HTMLElement, count: number, phase: Phase, roster: () => PlayerInfo[],
  watch?: (target: WatchTarget) => void) {
  const list = root.querySelector('.storeys')!;
  const summary = root.querySelector('.status')!;
  const rows = floors.map(storey);
  const detail = document.createElement('div');
  detail.className = 'floor-plan';
  const names = document.createElement('div');
  names.className = 'plan-names';
  let lastNames = '';
  function legend(people: OverviewPlayer[], chasers: OverviewChaser[]) {
    const entries = roster().filter(p => people.some(([id]) => id === p.id))
      .map(p => ({ key:'player', id:p.id, name:p.name, color:colors[p.team] }));
    for (const [,world] of chasers) entries.push({ key:'chaser', id:world,
      name: world ? `${teamName(world)} ${ui.chaser}` : ui.chaser, color:'var(--amber)' });
    const key = JSON.stringify(entries);
    if (key === lastNames) return;
    lastNames = key;
    names.replaceChildren(...entries.map(entry => {
      const b = document.createElement('button');
      b.dataset[entry.key] = String(entry.id);
      b.style.setProperty('--color', entry.color!);
      b.textContent = entry.name;
      return b;
    }));
  }
  // Keep a generous touch area without letting a neighbour's hit box cover a dot.
  function pick(e: MouseEvent, area: HTMLElement) {
    if (!watch) return false;
    const selector = '[data-player],[data-chaser]';
    let dot = (e.target as Element).closest(selector);
    if (!dot && e.detail) {
      let distance = 22;
      for (const item of area.querySelectorAll(selector)) {
        const r = item.getBoundingClientRect();
        const d = Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2);
        if (d < distance) { dot = item; distance = d; }
      }
    }
    if (!dot) return false;
    const p = dot.getAttribute('data-player');
    watch(p ? {p:Number(p)} : {c:Number(dot.getAttribute('data-chaser'))});
    return true;
  }
  detail.onclick = e => pick(e,detail);
  let current: Message<'overview'> | undefined;
  let open: FloorId | null = null;
  function draw() {
    if (!current) return;
    const { p, c } = current;
    const teams = new Map(roster().map(player => [player.id,player.team]));
    summary.textContent = c.length === 1 ? `${ui.chaser} · ${c[0]![0]} ${status(c[0]!)}` : c.length ? ui.chaser : '';
    for (const row of rows) {
      const id = row.floor.id;
      const people = p.filter(player => player[1] === id);
      const chasers = c.filter(chaser => chaser[0] === id);
      row.draw(people,chasers,teams);
      if (open === id) {
        detail.querySelector('.points')!.innerHTML = planPoints(people,chasers,teams);
        if (watch) legend(people,chasers);
      }
    }
  }
  function expand(id: FloorId | null) {
    open = id;
    detail.remove();
    for (const { floor, button } of rows) {
      const active = floor.id === open;
      button.setAttribute('aria-expanded', String(active));
      button.title = active ? ui.foldMap : ui.expandMap;
      if (active) {
        detail.innerHTML = plan(floor,count);
        if (watch) detail.append(names);
        button.after(detail);
      }
    }
    draw();
  }
  for (const { floor, button } of rows) {
    list.append(button);
    button.onclick = e => {
      if (!pick(e,button) && !root.closest('.spectating')) expand(open === floor.id ? null : floor.id);
    };
  }
  expand(phase === 'lobby' ? '3F' : null);
  return { expand, draw, update(m: Message<'overview'>) { current = m; draw(); } };
}
