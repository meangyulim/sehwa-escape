import { describe, expect, it } from 'vitest';
import { NOISE_LOOP_S, OBJ } from '@sehwa/shared/interactables';
import type { InteractableKind } from '@sehwa/shared/types';
import type { ObjEntry } from './data';
import { createWorld, diffs, interact, resetWorld, stateOf, stepWorld } from './world';

const mk = (id: string, kind: InteractableKind, floor: '3F' | '4F' = '3F'): ObjEntry => ({
  def: { id, kind, roomId: 'r', pos: { x: 0, z: 0 }, dir: { x: 0, z: 1 }, state: OBJ[kind].initial }, floor,
});
const still = { run: false, crouch: false };

describe('object world', () => {
  it('door: open/close with noise by posture, invalid action rejected', () => {
    const w = createWorld(), d = mk('d', 'door');
    expect(interact(w, d, 'close', 0, still)).toEqual({ ok: false, code: 'notAllowed' });
    expect(interact(w, d, 'open', 0, { run: true, crouch: false })).toMatchObject({ ok: true, state: 'open', changed: true, noise: 'doorSlam' });
    expect(stateOf(w, d)).toBe('open');
    expect(diffs(w)).toEqual([['d', 'open']]);
    expect(interact(w, d, 'close', 100, still)).toEqual({ ok: false, code: 'cooldown' });
    expect(interact(w, d, 'close', 600, { run: false, crouch: true })).toMatchObject({ ok: true, state: 'closed', noise: null });
    expect(diffs(w)).toEqual([]);
  });
  it('locked door has no actions', () => {
    const w = createWorld(), d = mk('d', 'door');
    d.def.state = 'locked';
    expect(interact(w, d, 'open', 0, still)).toEqual({ ok: false, code: 'notAllowed' });
  });
  it('hide spots are not interactable (use C2S hide)', () => {
    expect(interact(createWorld(), mk('h', 'hideSpot'), 'open', 0, still).ok).toBe(false);
  });
  it('elevator call: idle stays idle, floor-wide cooldown', () => {
    const w = createWorld(), a = mk('e1', 'elevatorCall'), b = mk('e2', 'elevatorCall'), c = mk('e3', 'elevatorCall', '4F');
    expect(interact(w, a, 'press', 0, still)).toMatchObject({ ok: true, state: 'idle', changed: false, noise: 'elevator' });
    expect(interact(w, b, 'press', 1000, still)).toEqual({ ok: false, code: 'cooldown' });
    expect(interact(w, c, 'press', 1000, still).ok).toBe(true);           // 다른 층은 따로
    expect(interact(w, b, 'press', OBJ.elevatorCall.cooldownS * 1000, still).ok).toBe(true);
    expect(diffs(w)).toEqual([]);
  });
  it('faucet loops its noise and reverts by itself', () => {
    const w = createWorld(), f = mk('f', 'faucet');
    const objs = new Map([['f', f]]);
    interact(w, f, 'on', 0, still);
    expect(stepWorld(w, objs, NOISE_LOOP_S * 1000 - 1).noises).toHaveLength(0);
    expect(stepWorld(w, objs, NOISE_LOOP_S * 1000).noises).toHaveLength(1);
    const s = stepWorld(w, objs, OBJ.faucet.revertS! * 1000);
    expect(s.changes).toEqual([['f', 'off']]);
    expect(stateOf(w, f)).toBe('off');
  });
  it('loot: chalk taken once', () => {
    const w = createWorld(), c = mk('c', 'chalk');
    expect(interact(w, c, 'pickup', 0, still)).toMatchObject({ ok: true, loot: 'chalk' });
    expect(interact(w, c, 'pickup', 1, still)).toEqual({ ok: false, code: 'notAllowed' });
  });
  it('reset returns changed objects to their initial state', () => {
    const w = createWorld(), d = mk('d', 'door'), l = mk('l', 'lightSwitch');
    const objs = new Map([['d', d], ['l', l]]);
    interact(w, d, 'open', 0, still); interact(w, l, 'on', 0, still);
    expect(resetWorld(w, objs).sort()).toEqual([['d', 'closed'], ['l', 'off']]);
    expect(diffs(w)).toEqual([]);
  });
  it('cooldown map does not grow without bound', () => {
    const w = createWorld();
    for (let i = 0; i < 100; i++) interact(w, mk(`d${i}`, 'door'), 'open', 0, still);
    stepWorld(w, new Map(), 10_000);
    expect(w.cooldown.size).toBe(0);
  });
});
