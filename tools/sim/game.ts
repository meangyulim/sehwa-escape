import { CHASER, DIFFICULTY, NET, PLAYER, type Difficulty } from '@sehwa/shared/constants';
import type { Vec2 } from '@sehwa/shared/types';
import { createChaser, stepChaser, type ChaserState } from '../../server/src/chaser';
import { advance, barriers, caught, distance, DT, floor, layout, spawn, type World } from './bots';

export const BOT_COUNT = 5;
export const GAME_S = 300;

function randomSource(seed: number) {
  // Mix adjacent game seeds before choosing the first corridor position.
  // Use a stream distinct from the chaser's own seeded generator.
  let value = seed ^ 0x9e3779b9;
  return () => {
    value = (value + 0x9e3779b9) | 0;
    let z = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return ((z ^ (z >>> 15)) >>> 0) / 2 ** 32;
  };
}

// Losing sight briefly (including a target switch) need not end a pursuit.
// Keep a separate deadline per bot. A same-tick capture also starts a pursuit.
export class Pursuits {
  readonly pending = new Map<number, number>();
  escaped = 0;
  captures = 0;
  starts = 0;

  tick(tick: number, target: number | null, captured?: number) {
    const active = captured ?? target;
    if (active !== null) {
      if (!this.pending.has(active)) this.starts++;
      if (captured !== undefined) {
        this.captures++;
        this.pending.delete(active);
      } else {
        this.pending.set(active, tick + Math.ceil(CHASER.SEARCH_S * NET.TICK_HZ));
      }
    }
    for (const [id, deadline] of this.pending) {
      if (tick >= deadline) {
        this.pending.delete(id);
        this.escaped++;
      }
    }
  }
}

function nearBarrier(p: Vec2) {
  // All walls and door panels on 3F are axis-aligned.
  return barriers.some(({ a, b }) => {
    const dx = Math.max(0, Math.min(a.x, b.x) - p.x, p.x - Math.max(a.x, b.x));
    const dz = Math.max(0, Math.min(a.z, b.z) - p.z, p.z - Math.max(a.z, b.z));
    return dx * dx + dz * dz <= PLAYER.RADIUS ** 2;
  });
}

// Count the whole stationary interval once it reaches STUCK_S, even if the
// controller discards its route. Opening doors, looking and tidying are pauses.
export class Stalls {
  private still = 0;
  ticks = 0;

  observe(before: ChaserState, after: ChaserState) {
    const task = before.tasks[0];
    const moving = task?.k === 'go' && distance(before.pos, task.to.pos) > 1e-6;
    if (before.door || after.door || (!moving && !after.stuckS) ||
        distance(before.pos, after.pos) > 1e-6 || !nearBarrier(after.pos)) {
      this.still = 0;
      return;
    }
    this.still++;
    const threshold = Math.ceil(CHASER.STUCK_S * NET.TICK_HZ);
    if (this.still === threshold) this.ticks += threshold;
    if (this.still > threshold) this.ticks++;
  }
}

export function escapeRate(escaped: number, captures: number) {
  return escaped + captures ? escaped / (escaped + captures) : null;
}

export function play(seed: number, difficulty: Difficulty = 'normal') {
  const random = randomSource(seed);
  const tune = DIFFICULTY[difficulty];
  const corridor = layout.nav.filter(n => n.pos.z === 0);
  const start = corridor[Math.floor(random() * corridor.length)]!;
  const w: World = { random, objs: new Map(), noises: [],
    chaser: createChaser(floor.id, start.pos, seed, random() < 0.5 ? 0 : Math.PI, 'PATROL', 'main', tune) };
  const bots = Array.from({ length: BOT_COUNT }, (_, i) => spawn(i + 1, random, tune.STAMINA_S));
  const pursuits = new Pursuits(), stalls = new Stalls();
  for (let tick = 0; tick < GAME_S * NET.TICK_HZ; tick++) {
    w.noises.length = 0;
    for (const b of bots) advance(b, w);
    const { state, events } = stepChaser(w.chaser, { layout, players: bots, noises: w.noises, objs: w.objs, dt: DT });
    stalls.observe(w.chaser, state);
    w.chaser = state;
    let captured: number | undefined;
    for (const ev of events) {
      if (ev.t === 'obj') w.objs.set(ev.id, ev.state);
      if (ev.t === 'caught') {
        captured = ev.id;
        caught(bots[ev.id - 1]!, state.t);
      }
    }
    // SEARCH retains the previous target ID, but it is no longer an active chase.
    pursuits.tick(tick, state.mode === 'CHASE' ? state.target : null, captured);
  }
  const { starts, escaped, captures, pending } = pursuits;
  return { seed, startX: start.pos.x, starts, escaped, captures, unresolved: pending.size, escapeRate: escapeRate(escaped, captures),
    botCaptures: bots.map(b => b.catches), capturesPerBot: captures / BOT_COUNT, stuckSeconds: stalls.ticks / NET.TICK_HZ };
}

export function summarize(games: ReturnType<typeof play>[]) {
  const sum = (key: 'starts' | 'escaped' | 'captures' | 'unresolved' | 'stuckSeconds') =>
    games.reduce((total, g) => total + g[key], 0);
  const starts = sum('starts'), escaped = sum('escaped'), captures = sum('captures');
  const stuckSeconds = sum('stuckSeconds');
  const rates = games.flatMap(g => g.escapeRate === null ? [] : [g.escapeRate]);
  return {
    starts, escaped, captures, unresolved: sum('unresolved'), stuckSeconds,
    escapeRate: escapeRate(escaped, captures),
    meanGameEscapeRate: rates.length ? rates.reduce((a, b) => a + b) / rates.length : null,
    startsPerGame: starts / games.length, capturesPerGame: captures / games.length,
    capturesPerBotPerGame: captures / (games.length * BOT_COUNT), stuckSecondsPerGame: stuckSeconds / games.length,
  };
}
