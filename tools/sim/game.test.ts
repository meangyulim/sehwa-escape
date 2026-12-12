import { expect, test } from 'vitest';
import { CHASER, NET, RULES } from '@sehwa/shared/constants';
import { createChaser } from '../../server/src/chaser';
import { advance, caught, floor, layout, spawn, type World } from './bots';
import { BOT_COUNT, escapeRate, play, Pursuits, Stalls } from './game';

test('same-tick catches, switches and reacquisition do not inflate escapes', () => {
  const p = new Pursuits();
  p.tick(0, null, 1);
  p.tick(1, 2);
  p.tick(2, 3);
  p.tick(3, 2);
  p.tick(4, null, 2);
  expect([p.starts, p.captures, p.escaped, p.pending.size]).toEqual([3, 2, 0, 1]);
  p.tick(2 + Math.ceil(CHASER.SEARCH_S * NET.TICK_HZ), null);
  expect([p.escaped, p.pending.size]).toEqual([1, 0]);
  expect(escapeRate(0, 0)).toBeNull();
});

test('door work is a pause, but a sustained blocked movement counts in full', () => {
  const s = createChaser(floor.id, floor.walls[0]!.a);
  s.tasks = [{ k: 'go', to: { floor: floor.id, pos: floor.walls[0]!.b }, fast: false, path: null }];
  const stalls = new Stalls();
  const ticks = Math.ceil(CHASER.STUCK_S * NET.TICK_HZ);
  s.door = { id: 'door', left: CHASER.DOOR_OPEN_S };
  for (let i = 0; i < ticks; i++) stalls.observe(s, s);
  expect(stalls.ticks).toBe(0);
  s.door = null;
  for (let i = 0; i < ticks; i++) stalls.observe(s, s);
  expect(stalls.ticks).toBe(ticks);
});

test('a visible target cannot hide, and a rescue clears the old destination', () => {
  const spot = floor.hideSpots[0]!;
  const w: World = { random: () => 0.4, objs: new Map(), noises: [],
    chaser: createChaser(floor.id, { x: spot.pos.x - 0.5, z: spot.pos.z }) };
  const bot = spawn(1, w.random);
  bot.pos = spot.pos;
  const untracked = spawn(2, w.random);
  untracked.pos = spot.pos;
  advance(untracked, w);
  expect(untracked.state).toBe('free');
  w.chaser.t = 0.6;
  advance(untracked, w);
  expect(untracked.state).toBe('hidden');
  w.chaser.mode = 'CHASE';
  w.chaser.target = bot.id;
  advance(bot, w);
  w.chaser.t += 0.6;
  advance(bot, w);
  expect(bot.state).toBe('free');
  expect(bot.rejected).toBe(spot.id);
  caught(bot, w.chaser.t);
  advance(bot, w);
  expect(bot.state).toBe('caught');
  w.chaser.t += RULES.RESCUE_HOLD_S;
  advance(bot, w);
  expect(bot.immune).toBe(true);
  expect(bot.rejected).toBeUndefined();
  expect(bot.catches).toBe(1);
});

test('the 3F simulation replays deterministically and balances its counters', () => {
  expect(layout.nav.every(n => n.floor === '3F' && n.links.every(i => layout.nav[i]?.id === i))).toBe(true);
  const result = play(1);
  expect(play(1)).toEqual(result);
  expect(result.starts).toBeGreaterThan(0);
  expect(result.botCaptures).toHaveLength(BOT_COUNT);
  expect(result.botCaptures.reduce((a, b) => a + b)).toBe(result.captures);
  expect(result.captures + result.escaped + result.unresolved).toBe(result.starts);
});
