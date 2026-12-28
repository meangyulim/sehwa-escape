// What the classroom hears while the teacher follows somebody (T5-145, 12/28 the teacher: friends who only watch should hear it too). The ear is
// where the followed person stands and turns with the camera: shoes, doors, her humming, the heartbeat and the chase tune, the office after a catch.
// Until then the classroom speaker never gave away what one student hears (SOUND.md, R-3); the button on the same screen still switches it off.
import { layout } from './session';
import { CHASER_STATE, STATE_CODE, type WatchTarget } from '@sehwa/shared/protocol';
import type { NoiseKind } from '@sehwa/shared/interactables';
import type { FloorId, ObjState, Vec2 } from '@sehwa/shared/types';
import { createAmbience } from '../audio/ambience';
import type { GameAudio } from '../audio/gameAudio';
import { caughtOffice, danger, dangerOver, leaveOffice } from '../audio/scenes';
import { noiseSound, switchSound } from '../audio/worldSounds';
import { Heart, heartMode } from '../chaser/heart';
import type { Snapshot } from './remote';

/** her four bars again after this long, and only this near (night.ts) */
const HUM_AGAIN_S = 14, HUM_M = 16, AMBIENCE_S = .3;

export function createSpectatorSound(audio: GameAudio) {
  const objs = new Map<string, { id: string; kind: string; roomId: string; f: FloorId; x: number; z: number }>();
  for (const f of layout.floors) for (const o of f.objects) objs.set(o.id, { id: o.id, kind: o.kind, roomId: o.roomId, f: f.id, x: o.pos.x, z: o.pos.z });
  let states: ReadonlyMap<string, ObjState> = new Map();
  const ambience = createAmbience(objs.values(), id => states.get(id));
  const heart = new Heart(vol => { audio.play('heartBeat', undefined, { level: vol }); });
  let who = '', floor: FloorId | null = null, state = -1, office = false, clock = 0, humAt = 3, ambienceAt = 0;
  /** in or out of the main office. fresh = it has just happened to the person on the screen, not a change of person */
  function sit(on: boolean, fresh: boolean): void {
    if (on === office) return;
    office = on;
    if (on) { heart.stop(); dangerOver(); caughtOffice(); } else { leaveOffice(); if (fresh) audio.sample('freed'); }
  }
  return {
    frame(dt: number, target: WatchTarget, snap: Snapshot, ear: Vec2, yaw: number, room: string, now: ReadonlyMap<string, ObjState>): void {
      clock += dt; states = now; floor = snap.f;
      audio.setListener(ear, yaw);
      const id = 'p' in target ? target.p : 0, key = JSON.stringify(target), same = key === who, was = state, pose = id ? snap.p.find(p => p[0] === id) : undefined;
      who = key; state = pose?.[4] ?? -1;
      if (!same) heart.stop();
      sit(state === STATE_CODE.caught, same);
      if (same && state !== was && !office && (state === STATE_CODE.hidden || was === STATE_CODE.hidden)) audio.sample('fabric');
      if (clock >= ambienceAt) { ambienceAt = clock + AMBIENCE_S; ambience.update(snap.f, room, ear.x, ear.z); }
      if (office) return;
      const c = snap.c && { x: snap.c[0], z: snap.c[1], mode: snap.c[3], target: snap.c[4] }, d = c ? Math.hypot(c.x - ear.x, c.z - ear.z) : Infinity;
      if (id) {
        const hidden = state === STATE_CODE.hidden;
        heart.update(dt, heartMode(c, id, hidden), d);
        danger(hidden, !!c && c.mode === CHASER_STATE.CHASE && c.target === id, d);
      } else { heart.update(dt, null, Infinity); danger(false, c?.mode === CHASER_STATE.CHASE, Infinity); }      // following her: the chase tune for whoever she runs after
      if (c && c.mode === CHASER_STATE.PATROL && d < HUM_M && clock >= humAt) { humAt = clock + HUM_AGAIN_S + Math.random() * 8; audio.play('chaserHum', { x: c.x, z: c.z }); }
    },
    noise(f: FloorId, at: Vec2, kind: NoiseKind): void { if (f === floor) noiseSound(audio, kind, at); },
    obj(id: string, to: ObjState): void { const o = objs.get(id); if (o && o.f === floor) switchSound(audio, o.kind, to, o); },
    /** back to the map */
    leave(): void { heart.stop(); dangerOver(); if (office) { office = false; leaveOffice(); } ambience.reset(); who = ''; floor = null; state = -1; },
  };
}
