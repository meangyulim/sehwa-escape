// Sounds that depend on the standing of objects around the listener, kept true a few times a second (SOUND.md 소리 목록):
//  - a lit room hums (fluor): any switched-on ceiling light in the room the player stands in, or a switched-on smart board
//    (lower). One loop per room, never one per lamp. Off at once when everything in the room is off.
//  - a running tap (tap): its level follows the distance to the faucet as the player walks (8 m), on the faucet's floor only.
// The server owns the object states; this only reads them.
import type { FloorId, ObjState } from '@sehwa/shared/types';
import { engine } from './engine';
import { gainAt } from './gameAudio';

export interface SoundObj { id: string; kind: string; roomId: string; f: FloorId; x: number; z: number }

const HUM_KEY = 'roomhum';
const HUM_LIGHT = .8, HUM_BOARD = .5;

export function createAmbience(objs: Iterable<SoundObj>, stateOf: (id: string) => ObjState | undefined) {
  const lamps = new Map<string, SoundObj[]>(), faucets: SoundObj[] = [];
  for (const o of objs) {
    if (o.kind === 'lightSwitch' || o.kind === 'smartBoard') {
      const k = `${o.f}|${o.roomId}`;
      (lamps.get(k) ?? lamps.set(k, []).get(k)!).push(o);
    } else if (o.kind === 'faucet') faucets.push(o);
  }
  let humOn = false, taps = new Set<string>();
  return {
    /** the listener's floor, room and place; call a few times a second while the round plays */
    update(floor: FloorId, roomId: string, x: number, z: number): void {
      let level = 0;
      for (const o of lamps.get(`${floor}|${roomId}`) ?? []) if (stateOf(o.id) === 'on') level = Math.max(level, o.kind === 'lightSwitch' ? HUM_LIGHT : HUM_BOARD);
      if (level > 0) engine.setLoop(HUM_KEY, { name: 'fluor', level, fade: .6 });
      else if (humOn) engine.clearLoop(HUM_KEY, .3);
      humOn = level > 0;
      const live = new Set<string>();
      for (const o of faucets) {
        if (o.f !== floor || stateOf(o.id) !== 'on') continue;
        const lv = gainAt(Math.hypot(o.x - x, o.z - z), 8);
        if (lv <= .02) continue;
        const key = `tap:${o.id}`;
        live.add(key);
        engine.setLoop(key, { name: 'tap', level: lv, fade: .1 });
      }
      for (const k of taps) if (!live.has(k)) engine.clearLoop(k, .3);
      taps = live;
    },
    /** floor change or round end: drop what this had started (the next update starts what belongs to the new place) */
    reset(): void {
      for (const k of taps) engine.clearLoop(k, .3);
      taps = new Set();
      if (humOn) engine.clearLoop(HUM_KEY, .3);
      humOn = false;
    },
  };
}
