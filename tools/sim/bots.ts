import { CHASER, LAYOUT, NET, PLAYER, RULES, WORLD } from '@sehwa/shared/constants';
import { actionNoise, nextState, panelSegment } from '@sehwa/shared/interactables';
import { buildLayout, findPath, getFloor, roomCenter, segmentsBlock } from '@sehwa/shared/layout';
import type { BuildingDef, Layout, ObjState, Rect, Vec2 } from '@sehwa/shared/types';
import building from '../../data/building.json' with { type: 'json' };
import { chaserSees, type ChaserNoise, type ChaserPlayer, type ChaserState } from '../../server/src/chaser';

export const DT = 1 / NET.TICK_HZ;
export const HIDE_RANGE = 6;
export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

// Resolve stair positions using the entire building, then remove inter-floor edges.
const buildingLayout = buildLayout(building as BuildingDef);
export const floor = getFloor(buildingLayout, '3F');
const nodes = buildingLayout.nav.filter(n => n.floor === floor.id);
const ids = new Map(nodes.map((n, i) => [n.id, i]));
export const layout: Layout = {
  floors: [floor],
  nav: nodes.map((n, id) => ({ ...n, id, links: n.links.filter(k => ids.has(k)).map(k => ids.get(k)!) })),
};
const rooms = floor.rooms.filter(r => r.doors.length && r.type !== 'locked' && r.type !== 'elevator');
const centers = rooms.map(roomCenter);
const doors = floor.objects.filter(o => o.kind === 'door').map(o => ({ ...o, panel: panelSegment(o)! }));
export const barriers = [...floor.walls, ...doors.map(d => d.panel)];
const inside = (p: Vec2, r: Rect) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

export interface Bot extends ChaserPlayer {
  route: Vec2[];
  fleeing: boolean;
  hideAt?: string;
  rejected?: string;
  lastDoor?: string;
  until: number;
  grace: number;
  stamina: number;
  catches: number;
}
export interface World {
  random: () => number;
  objs: Map<string, ObjState>;
  noises: ChaserNoise[];
  chaser: ChaserState;
}

function randomRoom(random: () => number, from?: Vec2) {
  const options = from ? centers.filter(p => distance(from, p) > PLAYER.REACH) : centers;
  return options[Math.floor(random() * options.length)]!;
}

export function spawn(id: number, random: () => number): Bot {
  return { id, floor: floor.id, pos: randomRoom(random), state: 'free', run: false, route: [],
    fleeing: false, until: 0, grace: 0, stamina: PLAYER.STAMINA_S, catches: 0 };
}

export function caught(bot: Bot, time: number) {
  bot.catches++;
  bot.state = 'caught';
  bot.hideAt = bot.rejected = bot.lastDoor = undefined;
  bot.run = false;
  bot.until = time + RULES.RESCUE_HOLD_S;
}

function route(from: Vec2, to: Vec2) {
  const point = (pos: Vec2) => ({ floor: floor.id, pos });
  const path = findPath(layout, point(from), point(to));
  if (!path) throw new Error('No route on 3F');
  return path.slice(1).map(p => p.pos);
}

// Choose by travel distance. Only compare nearby spots, never hide through a wall.
function seekHide(b: Bot) {
  let best = HIDE_RANGE;
  for (const h of floor.hideSpots) {
    if (h.id === b.rejected || distance(b.pos, h.pos) > best) continue;
    const path = route(b.pos, h.pos);
    const length = path.reduce((sum, p, i) => sum + distance(path[i - 1] ?? b.pos, p), 0);
    if (length > best) continue;
    best = length;
    b.hideAt = h.id;
    b.route = path;
  }
}

// Approach a door head-on, cross it, then turn behind the jamb away from the chaser.
function escapeRoute(b: Bot, threat: Vec2) {
  const p = b.pos;
  const area = [...rooms.map(r => r.rect), ...floor.stairs].find(r => inside(p, r));
  let best = Infinity;
  let path: Vec2[] = [];
  let chosen: string | undefined;
  for (const d of doors) {
    // Do not immediately double back through the same doorway.
    if (d.id === b.lastDoor || d.state === 'locked' || distance(p, d.pos) >= best) continue;
    const sign = (p.z - d.pos.z) * d.dir.z > 0 ? -1 : 1;
    const side = (k: number) => ({ x: d.pos.x, z: d.pos.z + k * d.dir.z * LAYOUT.NAV_IN });
    const near = side(-sign), far = side(sign);
    if (segmentsBlock(floor.walls, p, near)) continue;
    const dx = WORLD.DOOR_W / 2 + PLAYER.RADIUS;
    const turn = { x: far.x + (far.x < threat.x ? -dx : dx), z: far.z };
    path = [near, far];
    chosen = d.id;
    if (!segmentsBlock(floor.walls, far, turn)) path.push(turn);
    best = distance(p, d.pos);
  }
  // Room corners and stairwell turns, inset to keep the bot clear of walls.
  for (const r of area ? [area] : floor.stairs) {
    for (const x of [r.x0 + PLAYER.RADIUS, r.x1 - PLAYER.RADIUS]) {
      for (const z of [r.z0 + PLAYER.RADIUS, r.z1 - PLAYER.RADIUS]) {
        const corner = { x, z };
        const d = distance(p, corner);
        if (d <= PLAYER.RADIUS || d >= best || segmentsBlock(floor.walls, p, corner)) continue;
        path = [corner];
        chosen = undefined;
        best = d;
      }
    }
  }
  if (!path.length) throw new Error('No escape route on 3F');
  b.lastDoor = chosen;
  return path;
}

function move(b: Bot, w: World) {
  let budget = (b.run ? PLAYER.RUN : PLAYER.WALK) * DT;
  while (budget > 1e-8 && b.route.length) {
    const a = b.pos, dest = b.route[0]!;
    const length = distance(a, dest);
    for (const door of doors) {
      if (Math.abs(door.pos.x - a.x) > PLAYER.REACH || distance(a, door.pos) > PLAYER.REACH) continue;
      if (!segmentsBlock([door.panel], a, dest)) continue;
      const state = w.objs.get(door.id) ?? door.state;
      if (state === 'open') continue;
      const next = nextState('door', state, 'open');
      if (!next) throw new Error('Blocked by ' + door.id);
      w.objs.set(door.id, next);
      const kind = actionNoise('door', { run: !!b.run, crouch: false });
      if (kind) w.noises.push({ floor: floor.id, pos: door.pos, kind });
    }
    if (length <= budget) {
      b.pos = dest;
      b.route.shift();
    } else {
      const k = budget / length;
      b.pos = { x: a.x + (dest.x - a.x) * k, z: a.z + (dest.z - a.z) * k };
    }
    budget -= length;
  }
}

export function advance(b: Bot, w: World) {
  const s = w.chaser;
  if (s.t + 1e-8 < b.until) return;
  if (b.state === 'caught') {
    // Model a rescue so a bot can be caught more than once in the same game.
    Object.assign(b, spawn(b.id, w.random), { catches: b.catches, grace: s.t + CHASER.RESCUE_GRACE_S });
  }
  b.state = 'free';
  b.immune = s.t < b.grace;
  const seen = !b.immune && distance(b.pos, s.pos) <= CHASER.SIGHT && chaserSees(layout, s, b, w.objs);
  if (!seen) b.rejected = undefined;
  if (seen && !b.fleeing) {
    b.fleeing = true;
    b.lastDoor = undefined;
    b.route = [];
  }
  if (b.fleeing && !b.hideAt) seekHide(b);
  if (!b.route.length) {
    b.fleeing = seen;
    b.route = seen ? escapeRoute(b, s.pos) : route(b.pos, randomRoom(w.random, b.pos));
  }
  b.run = b.fleeing && b.stamina + 1e-8 >= DT;
  b.stamina = b.run ? b.stamina - DT : Math.min(PLAYER.STAMINA_S, b.stamina + DT * PLAYER.STAMINA_S / PLAYER.STAMINA_REGEN_S);
  move(b, w);
  if (b.hideAt && !b.route.length) {
    if (s.mode === 'CHASE' && s.target === b.id && chaserSees(layout, s, b, w.objs)) {
      b.rejected = b.hideAt;
    } else {
      b.state = 'hidden';
      b.until = s.t + CHASER.SEARCH_S;
      b.run = b.fleeing = false;
    }
    b.hideAt = undefined;
  }
}
