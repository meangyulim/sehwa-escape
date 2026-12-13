// The morning cut (STORY 4-1, ART_SIGNATURE 2-1, T4-3): 5 seconds after the epilogue. Same seat, same classroom as the day cut, but
// the east light of the next morning. If the team found 3+ notes there is a sobo-ro bun on every desk (note n6). The chaser walks past
// the front door with her folder, stops, and we put our hands together first (the camera dips - the player's own bow). No lines.
import * as THREE from 'three';
import { WORLD } from '@sehwa/shared/constants';
import { CHASER_STATE, type PlayerInfo } from '@sehwa/shared/protocol';
import { classroomSeats } from '@sehwa/shared/layout';
import type { FloorId } from '@sehwa/shared/types';
import type { Art } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import type { World } from '../world';
import type { RemoteView } from './remote';
import { layout } from './session';
import { startRoom } from './transition';

/** seconds from the cut start */
const M = { fadeIn: 0.9, arriveAt: 2.2, bowAt: 2.7, bowUp: 3.7, goneAt: 4.6, end: 5, speed: 1.6, stopDx: 0.45 } as const;
const EYE_STANDING = 1.42, DESK_TOP = 0.74;   // we stand up beside the desk to greet her: the eye clears the bags on the desks
const START_FLOOR: FloorId = '5F';
const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface MorningCtx {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; art: Art; world: World; remote: RemoteView; audio: GameAudio;
  /** where I sat in the day cut (null: the first classroom of the floor) */
  seat(): { x: number; z: number } | null;
  self: number;
  players(): readonly PlayerInfo[];
  /** show / hide the black the 2D layer draws (the cut starts from black and ends on black) */
  fade(black: boolean, seconds: number): void;
}

export function createMorning(c: MorningCtx) {
  let active = false, t0 = 0, onDone: (() => void) | null = null, buns: THREE.Group | null = null;
  let seatAt: { x: number; z: number } | null = null;
  let geo: ReturnType<typeof prepare> | null = null, doorId = '', shownFade = false, fadedOut = false;

  function prepare(s: { x: number; z: number }) {
    const room = startRoom(s.x, s.z);
    if (!room) return null;
    const r = room.rect, cz = (r.z0 + r.z1) / 2;
    const door = [...room.doors].sort((a, b) => a.pos.x - b.pos.x)[0]!;
    const dir = Math.sign(door.pos.z - cz) || 1;
    const eyeY = c.world.floorY + EYE_STANDING;
    const tx = door.pos.x, tz = door.pos.z + dir * 0.9;
    const yaw = Math.atan2(-(tx - s.x), -(tz - s.z));
    const pitch = Math.atan2(c.world.floorY + 1.45 - eyeY, Math.hypot(tx - s.x, tz - s.z));
    // look between the door and the board, so the sunlit desks (and the buns) fill the left and the chaser passes at the right edge
    const boardYaw = Math.atan2(-(r.x0 - s.x), -(cz - s.z));
    const mixYaw = yaw + wrap(boardYaw - yaw) * 0.55;
    return { room, dir, doorX: door.pos.x, doorZ: door.pos.z, eyeY, yaw: mixYaw, pitch: pitch * 0.4 - 0.2,
      zc: door.pos.z + dir * WORLD.CORRIDOR_HALF, zStop: door.pos.z + dir * 0.6 };
  }

  function makeBuns(room: NonNullable<ReturnType<typeof prepare>>['room']) {
    const g = new THREE.Group();
    const geom = new THREE.SphereGeometry(0.075, 12, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc88a4a, roughness: 0.85 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf3eee2, roughness: 0.9 });
    for (const s of classroomSeats(room.rect)) {
      const b = new THREE.Mesh(geom, mat);
      b.scale.set(1.25, 0.62, 1);
      b.position.set(s.desk.x, c.world.floorY + DESK_TOP + 0.05, s.desk.z);
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.13), wrapMat);
      bag.position.set(s.desk.x, c.world.floorY + DESK_TOP + 0.007, s.desk.z);
      g.add(bag, b);
    }
    return g;
  }

  function openDoor() {
    if (!geo) return;
    let best = 1.2;
    for (const o of layout.floors.find(f => f.id === START_FLOOR)!.objects) {
      if (o.kind !== 'door') continue;
      const d = Math.hypot(o.pos.x - geo.doorX, o.pos.z - geo.doorZ);
      if (d < best) { best = d; doorId = o.id; }
    }
    if (doorId) c.world.setObjectState(doorId, 'open');
  }

  return {
    get active() { return active; },
    start(withBuns: boolean, done: () => void) {
      c.world.setFloor(START_FLOOR);
      c.art.setFloorY(c.world.floorY);
      c.art.setAct(1, true);
      c.art.setTimeOfDay('morning', true);
      c.art.applyRoomPreset('classroom');
      const fl = layout.floors.find(f => f.id === START_FLOOR)!;
      const first = fl.rooms.find(r => r.type === 'classroom')!;
      let s = c.seat() ?? { x: (first.rect.x0 + first.rect.x1) / 2, z: (first.rect.z0 + first.rect.z1) / 2 };
      geo = prepare(s);
      if (!geo) { done(); return; }
      // a student with no desk (solo, late join) was put at the door: sit them in a middle-row chair instead, so the cut looks at the door from a desk
      const chairs = classroomSeats(geo.room.rect);
      const forceMid = new URLSearchParams(location.search).get('morningSeat') === 'mid';   // ?debug=1 captures only
      if (chairs.length && (forceMid || !chairs.some(q => Math.hypot(q.chair.x - s.x, q.chair.z - s.z) < 0.8))) {
        const q = chairs.find(k => k.row === Math.floor(chairs[chairs.length - 1]!.row / 2) && k.col === 1) ?? chairs[0]!;
        s = { x: q.chair.x, z: q.chair.z };
        seatAt = s; geo = prepare(s) ?? geo;
      } else seatAt = null;
      if (withBuns) { buns = makeBuns(geo.room); c.scene.add(buns); }
      c.remote.update(0, null, { floor: START_FLOOR, x: s.x, z: s.z, self: c.self, floorY: c.world.floorY, chaserFloor: undefined }, c.players());
      openDoor();
      c.camera.position.set(s.x, geo.eyeY, s.z);
      c.camera.rotation.set(geo.pitch, geo.yaw, 0, 'YXZ');
      onDone = done; active = true; t0 = performance.now(); shownFade = false; fadedOut = false;
      c.fade(true, 0);
    },
    tick(dt: number, now: number) {
      if (!active || !geo) return;
      const t = (now - t0) / 1000;
      const s = seatAt ?? c.seat() ?? { x: c.camera.position.x, z: c.camera.position.z };
      if (!shownFade) { shownFade = true; c.fade(false, M.fadeIn); }
      if (!fadedOut && t >= M.goneAt) { fadedOut = true; c.fade(true, M.end - M.goneAt); }
      // we bow first: the view dips and comes back
      const dip = ease((t - M.bowAt) / 0.5) * (1 - ease((t - M.bowUp) / 0.6)) * 0.2;
      c.camera.position.set(s.x, geo.eyeY - dip * 0.12 + Math.sin(t * 1.1) * 0.004, s.z);
      c.camera.rotation.set(geo.pitch - dip, geo.yaw, 0, 'YXZ');
      // the chaser passes, stops at the front door, folds her hands
      const into = -geo.dir * Math.PI / 2, stopX = geo.doorX - M.stopDx;
      if (t < M.goneAt) {
        let x = stopX, z = geo.zStop, yaw = into, pose: 'pray' | null = null;
        if (t < M.arriveAt) {
          x = stopX + M.speed * (M.arriveAt - t);
          z = geo.zc + (geo.zStop - geo.zc) * ease((t - (M.arriveAt - 1)) / 1);
          yaw = t < M.arriveAt - 0.7 ? Math.PI : into;
        } else pose = t >= M.bowAt ? 'pray' : null;
        c.remote.chaser.set({ floor: START_FLOOR, x, z, yaw: wrap(yaw), mode: CHASER_STATE.DAY, pose, y: c.world.floorY });
      } else c.remote.chaser.set(null);
      c.remote.chaser.update(dt, START_FLOOR);
      if (t >= M.end) {
        active = false;
        c.remote.chaser.set(null);
        if (buns) { c.scene.remove(buns); buns = null; }
        const d = onDone; onDone = null; d?.();
      }
    },
  };
}
