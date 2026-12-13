import { expect, test } from 'vitest';
import { createChaser } from '../../server/src/chaser';
import { advance, floor, spawn, type World } from './bots';

// In the corridor at x=40 the closest door is just to the west, behind
// the bot when it is running east. The next two doors are both to the east.
function encounter(roll = 0.5, x = 35, z = 0, yaw = 0) {
  const random = () => roll;
  const bot = spawn(1, random);
  bot.pos = { x: 40, z: 0 };
  const chaser = createChaser(floor.id, { x, z }, 1, yaw);
  const world: World = { random, chaser, objs: new Map(), noises: [] };
  const tick = (t: number) => {
    chaser.t = t;
    advance(bot, world);
  };
  return { bot, chaser, tick };
}

test.each<[number, number]>([[0, 0.3], [0.5, 0.5], [0.999, 0.6]])('reaction roll %s first runs at %s seconds', (roll, start) => {
  const { bot, tick } = encounter(roll);
  tick(0);
  tick(start - 0.1);
  expect(bot.run).toBe(false);
  tick(start);
  expect(bot.run).toBe(true);
  expect(bot.pos.x).toBeGreaterThan(40);
});

test('the closest safe door depends on the side of approach, even on a mistake', () => {
  function door(roll: number, east = false) {
    const { bot, tick } = east ? encounter(roll, 45, 0, Math.PI) : encounter(roll);
    tick(0);
    tick(0.6);
    return bot.lastDoor;
  }
  expect(door(0.1)).toBe('2-4-door2');
  expect(door(0.099)).toBe('2-5-door1');
  expect(door(0.1, true)).toBe('2-4-door1');
});

// Classroom 2-1 desk rows sit at z 4.1-4.7 and 5.8-6.4 (T3-52 furniture), so these encounters use the aisle at z 5.25.
// Classroom 2-1 desk rows sit at z 4.1-4.7 and 5.8-6.4 (T3-52 furniture), so these encounters stand in the aisle at z 5.25.
test('a closer hiding spot toward the chaser is skipped', () => {
  const { bot, tick } = encounter(0.5, 12, 5.25);
  bot.pos = { x: 15, z: 5.25 };
  tick(0);
  tick(0.6);
  expect(bot.hideAt).toBe('2-1-h2');
  expect(bot.pos.x).toBeGreaterThan(15);
});

test('a cornered bot does not pick a spot the faster chaser will reach first', () => {
  const { bot, tick } = encounter(0.5, 14, 5.05, Math.PI / 2);
  bot.pos = { x: 14, z: 5.25 };
  tick(0);
  tick(0.6);
  expect(bot.fleeing).toBe(true);
  expect(bot.route).toEqual([]);
  expect(bot.hideAt).toBeUndefined();
});

test('a bot without sprint time rejects a hiding spot it could only reach by running', () => {
  function hideAt(stamina: number) {
    const { bot, tick } = encounter(0.5, 14, 3.5, Math.PI / 2);
    bot.pos = { x: 14, z: 5 };
    bot.stamina = stamina;
    tick(0);
    tick(0.6);
    return bot.hideAt;
  }
  expect(hideAt(2)).toBe('2-1-h1');
  expect(hideAt(0)).toBeUndefined();
});

test('walking avoids a visible chaser looking away and a runner heard behind a wall', () => {
  for (const z of [0, 4]) {
    const { bot, chaser, tick } = encounter(0.5, 35, z, Math.PI);
    if (z) chaser.mode = 'CHASE';
    bot.route = [{ x: 30, z: 0 }];
    tick(0);
    tick(0.6);
    expect(bot.run).toBe(false);
    expect(bot.pos.x).toBeGreaterThan(40);
  }
});

test('a quiet chaser behind a wall does not change a walk', () => {
  const { bot, tick } = encounter(0.5, 35, 4, Math.PI);
  bot.route = [{ x: 30, z: 0 }];
  tick(0);
  expect(bot.pos.x).toBeLessThan(40);
});

test('an exposed destination is replaced even when the next step is safe', () => {
  const { bot, tick } = encounter(0.5, 35, 0, Math.PI);
  const goal = { x: 30, z: 0 };
  bot.route = [{ x: 42, z: 0 }, goal];
  tick(0);
  tick(0.6);
  expect(bot.route.at(-1)).not.toEqual(goal);
  expect(bot.pos.x).toBeGreaterThan(40);
});
