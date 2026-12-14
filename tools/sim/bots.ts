import { CHASER, LAYOUT, NET, PLAYER, RULES, WORLD } from '@sehwa/shared/constants';
import { actionNoise, nextState, NOISE_RADIUS, panelSegment } from '@sehwa/shared/interactables';
import { buildLayout, findPath, getFloor, roomCenter, segmentsBlock } from '@sehwa/shared/layout';
import type { BuildingDef, Layout, ObjState, Rect, Vec2 } from '@sehwa/shared/types';
import building from '../../data/building.json' with { type: 'json' };
import footprints from '../../data/footprints.json' with { type: 'json' };
import { chaserSees, type ChaserNoise, type ChaserPlayer, type ChaserState } from '../../server/src/chaser';
import { detour, loadFootprints } from '../../server/src/furniture';

export const DT = 1 / NET.TICK_HZ;
export const HIDE_RANGE = 6;
export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

// Resolve stair positions using the entire building, then remove inter-floor edges.
const buildingLayout = buildLayout(building as BuildingDef);
export const floor = getFloor(buildingLayout, '3F');
const nodes = buildingLayout.nav.filter(n => n.floor === floor.id);
const ids = new Map(nodes.map((n, i) => [n.id, i]));
// Furniture footprints (T3-52): the chaser walks around them; bots route around them too, like players.
// SIM_FURNITURE=0 drops them (the pre-T3-52 behaviour) for before/after comparisons.
export const layout: Layout = {
  floors: [floor],
  nav: nodes.map((n, id) => ({ ...n, id, links: n.links.filter(k => ids.has(k)).map(k => ids.get(k)!) })),
  ...(process.env.SIM_FURNITURE === '0' ? {} : { furniture: { [floor.id]: loadFootprints(footprints)[floor.id] ?? [] } }),
};
const rooms = floor.rooms.filter(r => r.doors.length && r.type !== 'locked' && r.type !== 'elevator');
const centers = rooms.map(roomCenter);
const doors = floor.objects.filter(o => o.kind === 'door').map(o => ({ ...o, panel: panelSegment(o)! }));
export const barriers = [...floor.walls, ...doors.map(d => d.panel)];
const inside = (p: Vec2, r: Rect) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

export interface Bot extends ChaserPlayer {
  route: Vec2[];
  fleeing: boolean;
  reactAt?: number;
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

export function spawn(id: number, random: () => number, staminaS: number = PLAYER.STAMINA_S): Bot {
  return { id, floor: floor.id, pos: randomRoom(random), state: 'free', run: false, route: [],
    fleeing: false, until: 0, grace: 0, stamina: staminaS, catches: 0 };
}

export function caught(bot: Bot, time: number) {
  bot.catches++;
  bot.state = 'caught';
  bot.hideAt = bot.rejected = bot.lastDoor = undefined;
  bot.reactAt = undefined;
  bot.run = false;
  bot.until = time + RULES.RESCUE_HOLD_S;
}

function route(from: Vec2, to: Vec2) {
  const point = (pos: Vec2) => ({ floor: floor.id, pos });
  const path = findPath(layout, point(from), point(to));
  if (!path) throw new Error('No route on 3F');
  return detour(layout, path).slice(1).map(p => p.pos);
}

function pathLength(from: Vec2, path: Vec2[]) {
  return path.reduce((sum, p, i) => sum + distance(path[i - 1] ?? from, p), 0);
}

function toward(from: Vec2, to: Vec2, threat: Vec2) {
  return (to.x - from.x) * (threat.x - from.x) + (to.z - from.z) * (threat.z - from.z) > 1e-8;
}

// Compare travel times, including detours around walls. A straight line is a
// lower bound on the chaser's path, so only close races need a second route.
function arrivesFirst(b: Bot, threat: Vec2, goal: Vec2, length: number, chase: number) {
  // Count only the sprint time already available when choosing an exit.
  const sprint = Math.min(length, Math.max(0, b.stamina) * PLAYER.RUN);
  const limit = (sprint / PLAYER.RUN + (length - sprint) / PLAYER.WALK) * chase;
  return distance(threat, goal) > limit || pathLength(threat, route(threat, goal)) > limit;
}

interface Escape { path: Vec2[]; length: number; door?: string; hide?: string }

function pick(options: Escape[], random: () => number) {
  options.sort((a, b) => a.length - b.length);
  return options[options.length > 1 && random() < 0.1 ? 1 : 0];
}

function escapeRoute(b: Bot, threat: Vec2, random: () => number, chase: number) {
  const p = b.pos;
  const options: Escape[] = [];
  for (const h of floor.hideSpots) {
    if (h.id === b.rejected || distance(p, h.pos) > HIDE_RANGE || toward(p, h.pos, threat)) continue;
    const path = route(p, h.pos);
    const length = pathLength(p, path);
    const first = path.find(q => distance(p, q) > 1e-8);
    if (length <= HIDE_RANGE && (!first || !toward(p, first, threat)) && arrivesFirst(b, threat, h.pos, length, chase)) {
      options.push({ path, length, hide: h.id });
    }
  }
  if (options.length) return pick(options, random);
  // Keep running to the selected exit unless a safe hiding spot comes within reach.
  if (b.route.length) return;

  const area = [...rooms.map(r => r.rect), ...floor.stairs].find(r => inside(p, r));
  for (const d of doors) {
    if (d.id === b.lastDoor || d.state === 'locked' || toward(p, d.pos, threat)) continue;
    const sign = (p.z - d.pos.z) * d.dir.z > 0 ? -1 : 1;
    const side = (k: number) => ({ x: d.pos.x, z: d.pos.z + k * d.dir.z * LAYOUT.NAV_IN });
    const near = side(-sign), far = side(sign);
    if (toward(p, near, threat) || segmentsBlock(floor.walls, p, near)) continue;
    const toNear = route(p, near);   // around furniture (T3-52)
    const length = pathLength(p, toNear) + distance(near, d.pos);
    if (!arrivesFirst(b, threat, d.pos, length, chase)) continue;
    const dx = (d.span ?? WORLD.DOOR_W) / 2 + PLAYER.RADIUS;
    const turn = { x: far.x + (far.x < threat.x ? -dx : dx), z: far.z };
    const path = [...toNear, far];
    if (!segmentsBlock(floor.walls, far, turn)) path.push(turn);
    options.push({ path, length, door: d.id });
  }
  // Room corners and stairwell turns, inset to keep the bot clear of walls.
  for (const r of area ? [area] : floor.stairs) {
    for (const x of [r.x0 + PLAYER.RADIUS, r.x1 - PLAYER.RADIUS]) {
      for (const z of [r.z0 + PLAYER.RADIUS, r.z1 - PLAYER.RADIUS]) {
        const corner = { x, z };
        if (distance(p, corner) <= PLAYER.RADIUS || toward(p, corner, threat) || segmentsBlock(floor.walls, p, corner)) continue;
        const path = route(p, corner);   // around furniture (T3-52)
        const d = pathLength(p, path);
        if (arrivesFirst(b, threat, corner, d, chase)) options.push({ path, length: d });
      }
    }
  }
  return pick(options, random);
}

function visible(w: World, p: Vec2) {
  return distance(p, w.chaser.pos) <= w.chaser.tune.SIGHT && !segmentsBlock(floor.walls, p, w.chaser.pos) &&
    !doors.some(d => (w.objs.get(d.id) ?? d.state) !== 'open' && segmentsBlock([d.panel], p, w.chaser.pos));
}

function unsafeWalk(b: Bot, w: World, path: Vec2[]) {
  const threat = w.chaser.pos;
  const next = path.find(p => distance(p, b.pos) > 1e-8);
  if (!next) return false;
  if (toward(b.pos, next, threat)) return true;
  // Check the next waypoint too: the room center may be behind a wall.
  return [next, path.at(-1)!].some(pos => distance(pos, threat) <= w.chaser.tune.SIGHT &&
    chaserSees(layout, w.chaser, { ...b, pos, immune: false }, w.objs));
}

function walkRoute(b: Bot, w: World, aware: boolean) {
  if (!aware) return route(b.pos, randomRoom(w.random, b.pos));
  const options = centers.filter(p => distance(b.pos, p) > PLAYER.REACH);
  while (options.length) {
    const [goal] = options.splice(Math.floor(w.random() * options.length), 1);
    const path = route(b.pos, goal!);
    // The nearest nav node can be a step backwards even for a room ahead.
    if (path[1] && toward(b.pos, path[0]!, w.chaser.pos) && !segmentsBlock(floor.walls, b.pos, path[1])) {
      path.shift();
    }
    if (!unsafeWalk(b, w, path)) return path;
  }
  // Wait in cover when all routes lead back toward the threat.
  return [];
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
    Object.assign(b, spawn(b.id, w.random, s.tune.STAMINA_S), { catches: b.catches, grace: s.t + CHASER.RESCUE_GRACE_S });
  }
  b.state = 'free';
  b.immune = s.t < b.grace;
  const range = distance(b.pos, s.pos);
  const seen = !b.immune && range <= s.tune.SIGHT && chaserSees(layout, s, b, w.objs);
  const heard = (s.mode === 'CHASE' && range <= NOISE_RADIUS.run) || (s.door !== null && range <= NOISE_RADIUS.door);
  const aware = seen || heard || visible(w, b.pos);
  if (!seen) b.rejected = undefined;
  if (!aware) b.reactAt = undefined;
  if (!b.fleeing && aware && (seen || b.reactAt !== undefined || unsafeWalk(b, w, b.route))) {
    b.reactAt ??= s.t + 0.3 + w.random() * 0.3;
    b.route = [];
    if (s.t + 1e-8 < b.reactAt) return;
    b.reactAt = undefined;
    b.fleeing = seen;
    b.lastDoor = undefined;
  }
  if (b.fleeing && aware && b.route.length && toward(b.pos, b.route[0]!, s.pos)) {
    b.route = [];
    b.hideAt = undefined;
  }
  if (!b.route.length && !seen) b.fleeing = false;
  if (b.fleeing && aware && !b.hideAt) {
    const choice = escapeRoute(b, s.pos, w.random, s.tune.CHASE);
    if (choice) {
      b.route = choice.path;
      b.lastDoor = choice.door;
      b.hideAt = choice.hide;
    }
  }
  if (!b.fleeing && !b.route.length) b.route = walkRoute(b, w, aware);
  b.run = b.fleeing && b.route.length > 0 && b.stamina + 1e-8 >= DT;
  b.stamina = b.run ? b.stamina - DT : Math.min(s.tune.STAMINA_S, b.stamina + DT * s.tune.STAMINA_S / s.tune.STAMINA_REGEN_S);
  move(b, w);
  if (b.hideAt && !b.route.length) {
    if (s.mode === 'CHASE' && s.target === b.id && chaserSees(layout, s, b, w.objs)) {
      b.rejected = b.hideAt;
    } else {
      b.state = 'hidden';
      b.until = s.t + CHASER.SEARCH_S;
      b.reactAt = undefined;
      b.run = b.fleeing = false;
    }
    b.hideAt = undefined;
  }
}
