import { NET, WORLD } from '@sehwa/shared/constants';
import { FLOOR_INDEX, floorExtent, getFloor, getRoom, type PathPoint } from '@sehwa/shared/layout';
import { startRoomOf } from '@sehwa/shared/memo';
import type { PlayerInfo } from '@sehwa/shared/protocol';
import type { FloorId, FloorLayout, Rect, Vec2 } from '@sehwa/shared/types';
import { M, floorName, mapName, stairName, wayText, type WayText } from './mapText';
import { createPaperSheet } from './paperSheet';
import { onTapThrough } from './press';
import type { RemoteView } from './remote';
import { colorOf, klass, label, layout, teamOf, ui, type Message, type Net } from './session';
import './minimap.css';

export interface MapPlayer { floorId: FloorId; pos: Vec2; yaw: number }
interface Group {
  welcome: Message<'welcome'>;
  net: Net;
  remote: RemoteView;
  players(): PlayerInfo[];
  signal: AbortSignal;
  /** 지금 할 일이 있는 방과 거기까지 남은 길(way.ts). 큰 지도를 펴 두었거나 화살표가 나오는 난이도에서만 안다 */
  goal(): string | null;
  path(): readonly PathPoint[];
  /** 길을 알려 주는 난이도(아주 쉬움): 작은 지도에도 갈 방을 칠해 둔다 */
  led(): boolean;
}

const ink = '#1e2a44';
const paper = '#f3eee2';
const GOAL = '#ffbf47';

interface Mark { goal: string | null; /** 타야 할 계단의 x */ stair: number | null }
// Static ink layer. Use the actual walls, including the gaps at doors and stair entrances.
/** big = 큰 지도(방 이름까지), k = 그림을 몇 배로 촘촘히(크게 보기). 자리는 k 와 상관없이 1800칸 위에서 센다 */
/** 방 id → 거기서 깨어난 조(0 = 아니다): 지도에 그 조의 색을 칠한다. 자유롭게 하는 수업은 방마다 학교가 따로라 우리 반 하나뿐이다(T5-143) */
type Home = (id: string) => number;
const homeOf = (group: Group | undefined): Home => (id) => {
  const mine = klass.free ? group?.players().find(p => p.id === group.welcome.you)?.team ?? 0 : 0;
  return klass.free ? (mine && id === startRoomOf(mine) ? mine : 0) : teamOf(id, group?.welcome.teams ?? 0);
};
function drawPlan(canvas: HTMLCanvasElement, f: FloorLayout, home: Home, mark: Mark, big = false, k = 1) {
  const width = floorExtent(f);
  const north = Math.min(...f.stairs.map(s => s.z0), ...f.rooms.map(r => r.rect.z0));
  const south = Math.max(...f.rooms.map(r => r.rect.z1));
  const height = south - north;
  const W = big ? 1800 : 1200, H = big ? (f.rooms.some(r => r.dy) ? 660 : 350) : f.rooms.some(r => r.dy) ? 384 : 240, pad = big ? 38 : 48;
  canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
  // Leave space for the arrow at outer walls. Keep the partial sixth floor compact.
  const sz = (H - pad * 2) / height;
  const sx = Math.min((W - pad * 2) / width, sz * 1.5);
  const x = (v: number) => W / 2 + (v - width / 2) * sx;
  const z = (v: number) => pad + (v - north) * sz;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  function fill(r: Rect, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x(r.x0), z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sz);
  }
  fill({ x0: 0, x1: width, z0: -WORLD.CORRIDOR_HALF, z1: WORLD.CORRIDOR_HALF }, '#e2dbc8');
  for (const { id, rect: r } of f.rooms) {
    const team = home(id);
    fill(r, team ? colorOf(team) + '3a' : '#fbf8ef');
    if (team) {
      ctx.fillStyle = colorOf(team);
      ctx.fillRect(x(r.x0) + 2, z(r.z1) - 8, (r.x1 - r.x0) * sx - 4, 6);
    }
  }
  const goal = f.rooms.find(r => r.id === mark.goal);
  if (goal) fill(goal.rect, GOAL);
  for (const r of f.stairs) {
    fill(r, mark.stair !== null && mark.stair >= r.x0 && mark.stair <= r.x1 ? GOAL : '#cbc1aa');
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
  if (big) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink;
    for (const { id, name, rect: r } of f.rooms) {
      const text = mapName(name), w = (r.x1 - r.x0) * sx - 8;
      if (!text) continue;
      const cut = text.includes(' ') ? text.split(' ') : text.length > 3 && !/\d-/.test(text) && text.length * 27 > w ? [text.slice(0, Math.ceil(text.length / 2)), text.slice(Math.ceil(text.length / 2))] : [text];
      const size = Math.min(id === mark.goal ? 40 : 34, w / Math.max(...cut.map(l => [...l].reduce((s, c) => s + (/[0-9-]/.test(c) ? .58 : 1), 0))));
      if (size < 21) {      // 문만 한 방(중앙현관·교감실): 방 아래에 세로로 넘치지 않게 밖에 적는다
        ctx.font = `${id === mark.goal ? 900 : 700} ${id === mark.goal ? 34 : 24}px 'Sehwa Sans', 'Malgun Gothic', sans-serif`;
        ctx.fillText(text, x((r.x0 + r.x1) / 2), r.z0 > 0 ? z(r.z1) + (id === mark.goal ? 22 : 16) : z(r.z0) - 16); continue;
      }
      ctx.font = `${id === mark.goal ? 900 : 700} ${size}px 'Sehwa Sans', 'Malgun Gothic', sans-serif`;
      cut.forEach((l, i) => ctx.fillText(l, x((r.x0 + r.x1) / 2), z((r.z0 + r.z1) / 2) + (i - (cut.length - 1) / 2) * size * 1.08));
    }
  }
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

  let floor: FloorLayout | undefined, drawn = '';
  let project: ReturnType<typeof drawPlan>;
  let mates: Message<'team'>['mates'] = [];
  let next = 0;
  group?.net.on('team', m => { mates = m.mates; });
  /** 지금 밤에 같이 있는 우리 조원(나는 빼고) */
  function friends(): PlayerInfo[] {
    if (!group) return [];
    const all = group.players(), team = all.find(p => p.id === group.welcome.you)?.team;
    return team ? all.filter(p => p.id !== group.welcome.you && p.team === team && p.state !== 'asleep' && p.state !== 'escaped') : [];
  }
  /** 그 층에 있으면 선 자리. 내 층은 10 Hz 로 보간한 자리가 먼저다(team 소식은 다른 층까지 온다) */
  function spotOn(p: PlayerInfo, f: FloorId): Vec2 | null {
    const snap = group?.remote.snapshot, pose = snap?.f === f ? snap.p.find(t => t[0] === p.id) : undefined, mate = mates.find(t => t[0] === p.id);
    return pose ? { x: pose[1], z: pose[2] } : mate?.[1] === f ? { x: mate[2], z: mate[3] } : null;
  }
  const big = createSchoolMap(root, { signal: group?.signal, home: homeOf(group), friends, spotOn }, button);

  function resize() {
    dots.width = plan.width / 3;
    dots.height = plan.height / 3;
    ctx.scale(1 / 3, 1 / 3);
    next = 0;
  }
  button.setAttribute('aria-label', ui.expandMap);
  button.dataset.tab = M.tab;
  const toggle = () => { big.toggle(); next = 0; };
  onTapThrough(button, toggle);      // 오른 엄지가 여기서 밀기 시작해도 시점이 돈다(T5-111)
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && button.offsetWidth && !(e.target instanceof HTMLInputElement)) toggle(); }, { signal: group?.signal });

  function drawGroup(f: FloorLayout, radius: number) {
    if (!group) return;
    const list = friends(), color = colorOf(list[0]?.team ?? 0);
    const elsewhere = new Map<string, number>();
    for (const p of list) {
      const at = spotOn(p, f.id);
      if (at) {
        ctx.beginPath();
        ctx.arc(project.x(at.x), project.z(at.z), radius, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = paper;
        ctx.lineWidth = radius * .32;
        ctx.stroke();
        continue;
      }
      const mate = mates.find(t => t[0] === p.id);
      if (!mate) continue;
      const [, id, x, z] = mate;
      const direction = FLOOR_INDEX[id] > FLOOR_INDEX[f.id] ? ui.floorAbove : ui.floorBelow;
      const text = direction.replace('{floor}', floorName(getFloor(layout, id), x, z));
      elsewhere.set(text, (elsewhere.get(text) ?? 0) + 1);
    }
    const text = Array.from(elsewhere, ([s, n]) => n > 1 ? s + ' ×' + n : s).join('  ');
    if (edge.textContent !== text) {
      edge.textContent = text;
      edge.style.setProperty('--color', color);
    }
  }

  function update(now: number, player: MapPlayer, pos = player.pos) {
    if (now < next && floor?.id === player.floorId) return;
    next = now + 1000 / NET.POSE_HZ;
    const f = getFloor(layout, player.floorId), mark: Mark = { goal: group?.goal() ?? null, stair: null }, room = mark.goal ? getRoom(layout, mark.goal) : undefined;
    const say = room ? wayText(getFloor(layout, room.floor), room, f, pos, group!.path()) : null;
    mark.stair = say?.stair ?? null;
    const shown: Mark = group?.led() ? mark : { goal: null, stair: null }, sig = `${f.id}|${shown.goal}|${shown.stair === null ? '' : stairName(shown.stair)}`;
    if (sig !== drawn) { drawn = sig; floor = f; project = drawPlan(plan, f, homeOf(group), shown); resize(); next = now + 1000 / NET.POSE_HZ; }
    if (!floor) return;
    big.update(player, pos, mark, say);
    const name = floorName(floor, pos.x, pos.z, true);
    if (sign.textContent !== name) {
      if (sign.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sign.animate([{ transform: 'perspective(120px) rotateX(-65deg)' }, { transform: 'none' }], 220);
      }
      sign.textContent = name;
    }
    ctx.clearRect(0, 0, plan.width, plan.height);
    // Keep the arrow legible on the smaller landscape phone plan.
    const radius = 24;
    drawGroup(floor, radius);
    arrow(ctx, project.x(pos.x), project.z(pos.z), player.yaw, radius);
  }
  return { update, /** 큰 지도를 펴 두었나 */ get isOpen() { return big.isOpen; }, close: () => big.close() };
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-yaw);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -1.9);
  ctx.lineTo(1.25, 1.2);
  ctx.lineTo(0, .7);
  ctx.lineTo(-1.25, 1.2);
  ctx.closePath();
  ctx.fillStyle = '#ff8a3d';
  ctx.fill();
  ctx.lineWidth = .4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}

// ---------- 학교 지도(T5-110) ----------
const FLOORS: readonly FloorId[] = ['6F', '5F', '4F', '3F', '2F', '1F', 'B1'];
/** 크게 보기: 몇 배, 그때 그림을 몇 배로 촘촘히 */
const ZOOM = 2.2, SHARP = 1.7;
/** 작은 지도를 누르면 펴지는 큰 지도: 방 이름이 모두 적혀 있고, 층 단추로 다른 층도 본다. 갈 방은 노란색, 다른 층이면 타야 할 계단이 노란색.
 *  폰에서는 방 이름이 작아서 지도를 톡 누르면 그 자리가 크게 보인다. 손을 대고 밀면 걷는다(지도는 덮인다): 지도가 조이스틱 자리까지 덮어서, 쫓기는 학생이 서 있기만 했다 */
function createSchoolMap(root: HTMLElement, o: { signal: AbortSignal | undefined; home: Home; friends(): PlayerInfo[]; spotOn(p: PlayerInfo, f: FloorId): Vec2 | null }, button: HTMLElement) {
  const sheet = createPaperSheet(root, { className: 'map-sheet', label: M.title, ...(o.signal ? { signal: o.signal } : {}), keep: () => [button], onChange: open => { button.setAttribute('aria-expanded', String(open)); if (open) { floor = null; zoomAt(null); } } });
  const head = document.createElement('p'), tabs = document.createElement('nav'), box = document.createElement('div'), lens = document.createElement('div'), plan = document.createElement('canvas'), dots = document.createElement('canvas');
  const shut = document.createElement('button'); shut.type = 'button'; shut.className = 'map-shut'; shut.textContent = '✕'; shut.dataset.sfx = 'paper'; shut.setAttribute('aria-label', ui.foldMap);
  const loupe = document.createElement('button'); loupe.type = 'button'; loupe.className = 'map-loupe'; loupe.dataset.sfx = 'paper';
  head.className = 'map-head'; tabs.className = 'map-floors'; box.className = 'map-plan'; lens.className = 'map-lens'; lens.append(plan, dots); box.append(lens); sheet.el.append(head, loupe, shut, tabs, box);
  const walk = () => sheet.close(), sx = (v: number) => lens.getBoundingClientRect().left + v / 1800 * lens.offsetWidth;
  onTapThrough(sheet.el, () => undefined, walk); onTapThrough(shut, walk, walk);
  onTapThrough(box, (x, y) => zoomAt(zoomed ? null : { x, y }), walk);
  /** 단추로 크게: 갈 방, 없으면 내 자리 둘레 */
  onTapThrough(loupe, () => zoomAt(zoomed || !focus ? null : { x: sx(focus.x), y: lens.getBoundingClientRect().top + focus.z / (plan.height / plan.width * 1800) * lens.offsetHeight }), walk);
  /** 고른 층. null = 내가 있는 층을 따라간다 */
  let floor: FloorId | null = null, drawn = '', project: ReturnType<typeof drawPlan> | null = null, here: FloorId = '5F', next = 0, zoomed = false, focus: { x: number; z: number } | null = null;
  function zoomAt(p: { x: number; y: number } | null) {
    if (p) {      // 누른 자리를 가운데로. 위아래로는 방 줄이 잘리지 않게: 다 들어가면 가운데, 넘치면(강당이 있는 층) 끝에서 멈춘다
      const r = lens.getBoundingClientRect(), h = r.height, H = box.clientHeight, pad = 38 / (plan.height / plan.width * 1800), top = (H - h) / 2, k = ZOOM - 1;
      const x = Math.max(0, Math.min(1, (ZOOM * (p.x - r.left) / r.width - .5) / k)), least = (top + ZOOM * pad * h) / (h * k), most = (top + ZOOM * (1 - pad) * h - H) / (h * k);
      lens.style.transformOrigin = `${x * 100}% ${(least >= most ? .5 : Math.max(least, Math.min(most, (ZOOM * (p.y - r.top) / h - .5) / k))) * 100}%`;
    }
    zoomed = !!p; lens.style.transform = p ? `scale(${ZOOM})` : ''; loupe.textContent = p ? M.whole : M.zoom; drawn = ''; next = 0;
  }
  const keys = FLOORS.map(id => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.sfx = 'paper'; b.textContent = id === 'B1' ? ui.basement : label(ui.floorNumber, FLOOR_INDEX[id] + 1);
    onTapThrough(b, () => { floor = id === here ? null : id; zoomAt(null); }, walk); tabs.append(b); return { id, b };
  });
  const ctx = dots.getContext('2d')!;
  return {
    get isOpen() { return sheet.isOpen; },
    toggle() { sheet.toggle(); },
    close() { sheet.close(); },
    update(player: MapPlayer, pos: Vec2, mark: Mark, say: WayText | null) {
      here = player.floorId;
      const now = performance.now();
      if (!sheet.isOpen || now < next) return;
      next = now + 200;
      const id = floor ?? here, f = getFloor(layout, id), goal = mark.goal ? getRoom(layout, mark.goal) : undefined;
      const sig = `${id}|${here}|${mark.goal}|${mark.stair}|${say?.title}|${say?.how}`;
      if (sig !== drawn || !project) {
        drawn = sig; project = drawPlan(plan, f, o.home, { goal: mark.goal, stair: id === here ? mark.stair : null }, true, zoomed ? SHARP : 1); dots.width = plan.width; dots.height = plan.height; if (zoomed) ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
        const b = document.createElement('b'); b.textContent = say?.title ?? M.title; head.replaceChildren(b, ` ${say?.how ?? ''}`);
        for (const k of keys) { k.b.classList.toggle('on', k.id === id); k.b.classList.toggle('goal', k.id === goal?.floor); k.b.classList.toggle('here', k.id === here); }
      }
      const g = goal && goal.floor === id ? goal.rect : null;
      const mid = g ? (g.z0 + g.z1) / 2 : id === here ? pos.z : 0;
      focus = { x: g ? project.x((g.x0 + g.x1) / 2) : id === here ? project.x(mark.stair ?? pos.x) : 900, z: project.z(mid < -8 ? mid : 2.5) };      // 강당과 식당이 아니면 교실 줄까지 보이게
      ctx.clearRect(0, 0, dots.width, dots.height);
      for (const p of o.friends()) {
        const at = o.spotOn(p, id); if (!at) continue;
        const x = project.x(at.x), z = project.z(at.z);
        ctx.beginPath(); ctx.arc(x, z, 15, 0, 2 * Math.PI); ctx.fillStyle = colorOf(p.team ?? 0); ctx.fill(); ctx.strokeStyle = paper; ctx.lineWidth = 5; ctx.stroke();
        ctx.font = "800 28px 'Sehwa Sans', 'Malgun Gothic', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.strokeStyle = paper; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeText(p.name, x, z - 18); ctx.fillStyle = ink; ctx.fillText(p.name, x, z - 18);
      }
      if (id === here) arrow(ctx, project.x(pos.x), project.z(pos.z), player.yaw, 19);
    },
  };
}
