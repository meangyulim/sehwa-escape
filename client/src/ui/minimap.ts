import { NET, WORLD } from '@sehwa/shared/constants';
import { FLOOR_INDEX, floorExtent, getFloor } from '@sehwa/shared/layout';
import type { PlayerInfo } from '@sehwa/shared/protocol';
import type { FloorId, FloorLayout, Rect, Vec2 } from '@sehwa/shared/types';
import type { RemoteView } from './remote';
import { colors, label, layout, teamOf, ui, type Message, type Net } from './session';
import './minimap.css';

export interface MapPlayer { floorId: FloorId; pos: Vec2; yaw: number }
interface Group {
  welcome: Message<'welcome'>;
  net: Net;
  remote: RemoteView;
  players(): PlayerInfo[];
}

const ink = '#1e2a44';
const paper = '#f3eee2';

function floorName(f: FloorLayout, x: number, z: number, withRoom = false) {
  if (f.id === 'B1') return ui.basement;
  const mezz = f.rooms.find(({ dy, rect: r }) =>
    dy && x >= r.x0 && x <= r.x1 && z >= r.z0 && z < r.z1);
  const num = FLOOR_INDEX[f.id] + 1 + (mezz ? 0.5 : 0);
  const name = label(ui.floorNumber, num);
  if (!mezz || !withRoom) return name;
  const room = mezz.type === 'cafeteria' || mezz.type === 'hall' ? ui.mezzanine[mezz.type] : mezz.name;
  return name + ' ' + room;
}

// Static ink layer. Use the actual walls, including the gaps at doors and stair entrances.
function drawPlan(canvas: HTMLCanvasElement, f: FloorLayout, teams: number) {
  const width = floorExtent(f);
  const north = Math.min(...f.stairs.map(s => s.z0), ...f.rooms.map(r => r.rect.z0));
  const south = Math.max(...f.rooms.map(r => r.rect.z1));
  const height = south - north;
  canvas.width = 1200;
  canvas.height = f.rooms.some(r => r.dy) ? 384 : 240;
  // Leave space for the arrow at outer walls. Keep the partial sixth floor compact.
  const sz = (canvas.height - 96) / height;
  const sx = Math.min((canvas.width - 96) / width, sz * 1.5);
  const x = (v: number) => canvas.width / 2 + (v - width / 2) * sx;
  const z = (v: number) => 48 + (v - north) * sz;
  const ctx = canvas.getContext('2d')!;
  function fill(r: Rect, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x(r.x0), z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sz);
  }
  fill({ x0: 0, x1: width, z0: -WORLD.CORRIDOR_HALF, z1: WORLD.CORRIDOR_HALF }, '#e2dbc8');
  for (const { id, rect: r } of f.rooms) {
    const team = teamOf(id, teams);
    fill(r, team ? colors[team] + '3a' : '#fbf8ef');
    if (team) {
      ctx.fillStyle = colors[team]!;
      ctx.fillRect(x(r.x0) + 2, z(r.z1) - 8, (r.x1 - r.x0) * sx - 4, 6);
    }
  }
  for (const r of f.stairs) {
    fill(r, '#cbc1aa');
    ctx.fillStyle = '#817c71';
    for (let i = 1; i < 5; i++) {
      ctx.fillRect(x(r.x0), z(r.z0 + (r.z1 - r.z0) * i / 5), (r.x1 - r.x0) * sx, 3);
    }
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (const { a, b } of f.walls) {
    ctx.moveTo(x(a.x), z(a.z));
    ctx.lineTo(x(b.x), z(b.z));
  }
  ctx.stroke();
  return { x, z };
}

export function createMinimap(root: HTMLElement, group?: Group) {
  const sign = document.createElement('span');
  sign.className = 'paper floor-sign';
  sign.setAttribute('role', 'status');
  (root.querySelector('.team') ?? root).append(sign);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'paper minimap';
  button.dataset.sfx = 'paper';
  button.innerHTML = '<span class="map-plan"><canvas></canvas><canvas></canvas></span><span class="map-edge"></span>';
  const plan = button.querySelector('canvas')!;
  const dots = button.querySelector<HTMLCanvasElement>('canvas:last-child')!;
  const ctx = dots.getContext('2d')!;
  const edge = button.querySelector<HTMLElement>('.map-edge')!;
  root.append(button);

  let floor: FloorLayout | undefined;
  let project: ReturnType<typeof drawPlan>;
  let mates: Message<'team'>['mates'] = [];
  let expanded = false;
  let next = 0;
  group?.net.on('team', m => { mates = m.mates; });

  function resize() {
    const divisor = expanded ? 1 : 3;
    dots.width = plan.width / divisor;
    dots.height = plan.height / divisor;
    ctx.scale(1 / divisor, 1 / divisor);
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', expanded ? ui.foldMap : ui.expandMap);
    next = 0;
  }
  button.onclick = () => { expanded = !expanded; resize(); };

  function drawGroup(f: FloorLayout, radius: number) {
    if (!group) return;
    const { welcome, remote } = group;
    const players = group.players();
    const team = players.find(p => p.id === welcome.you)?.team;
    const elsewhere = new Map<string, number>();
    const snap = remote.snapshot;
    if (team) for (const p of players) {
      if (p.id === welcome.you || p.team !== team || p.state === 'asleep' || p.state === 'escaped') continue;
      // Prefer the 10 Hz interpolated pose. Team packets also cover floors outside snap.
      const pose = snap?.f === f.id && snap.p.find(t => t[0] === p.id);
      const mate = mates.find(t => t[0] === p.id);
      if (pose || mate?.[1] === f.id) {
        const x = pose ? pose[1] : mate![2];
        const z = pose ? pose[2] : mate![3];
        ctx.beginPath();
        ctx.arc(project.x(x), project.z(z), radius, 0, 2 * Math.PI);
        ctx.fillStyle = colors[team]!;
        ctx.fill();
        ctx.strokeStyle = paper;
        ctx.lineWidth = radius * .32;
        ctx.stroke();
      } else if (mate) {
        const [, id, x, z] = mate;
        const direction = FLOOR_INDEX[id] > FLOOR_INDEX[f.id] ? ui.floorAbove : ui.floorBelow;
        const text = direction.replace('{floor}', floorName(getFloor(layout, id), x, z));
        elsewhere.set(text, (elsewhere.get(text) ?? 0) + 1);
      }
    }
    const text = Array.from(elsewhere, ([s, n]) => n > 1 ? s + ' ×' + n : s).join('  ');
    if (edge.textContent !== text) {
      edge.textContent = text;
      edge.style.setProperty('--color', colors[team ?? 0]!);
    }
  }

  function update(now: number, player: MapPlayer, pos = player.pos) {
    if (floor?.id !== player.floorId) {
      floor = getFloor(layout, player.floorId);
      project = drawPlan(plan, floor, group?.welcome.teams ?? 0);
      resize();
    }
    if (now < next) return;
    next = now + 1000 / NET.POSE_HZ;
    const name = floorName(floor, pos.x, pos.z, true);
    if (sign.textContent !== name) {
      if (sign.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sign.animate([{ transform: 'perspective(120px) rotateX(-65deg)' }, { transform: 'none' }], 220);
      }
      sign.textContent = name;
    }
    ctx.clearRect(0, 0, plan.width, plan.height);
    // Keep the arrow legible on the smaller landscape phone plan.
    const radius = expanded ? Math.min(22, Math.max(10, 8000 / innerHeight)) : 24;
    drawGroup(floor, radius);
    ctx.save();
    ctx.translate(project.x(pos.x), project.z(pos.z));
    ctx.rotate(-player.yaw);
    ctx.scale(radius, radius);
    ctx.beginPath();
    ctx.moveTo(0, -1.9);
    ctx.lineTo(1.25, 1.2);
    ctx.lineTo(0, .7);
    ctx.lineTo(-1.25, 1.2);
    ctx.closePath();
    ctx.fillStyle = '#ffc878';
    ctx.fill();
    ctx.lineWidth = .4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.restore();
  }
  return { update };
}
