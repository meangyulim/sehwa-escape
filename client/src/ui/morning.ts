// The morning cut (STORY 4-1, ART_SIGNATURE 2-1, T4-3): 5 seconds after the epilogue. Same classroom as the day cut, but
// the east light of the next morning. If the team found 3+ notes there is a sobo-ro bun on every desk (note n6). The chaser walks down
// the corridor, steps just inside the front door with her folder, faces us, and we put our hands together first (the camera dips -
// the player's own bow). No lines.
// Camera rule (T4-3 art check, 12/13): NOT the student's own seat - most seats are in the front rows next to the door, where the view is
// a corner of wall and floor and her face fills the right edge. Every student gets the same 'stood up and stepped back' view of their
// classroom: standing in the free lane along the corridor wall at 62% of the room length, looking down the lane toward the front door
// (turned a little toward the board). She stops in the same lane just inside the front door, ~4 m away, nothing in between, whole body.
import * as THREE from 'three';
import { SEAT, WORLD } from '@sehwa/shared/constants';
import { CHASER_STATE, type PlayerInfo } from '@sehwa/shared/protocol';
import { classroomSeats } from '@sehwa/shared/layout';
import type { FloorId } from '@sehwa/shared/types';
import type { Art } from '../art';
import { sunPatchMesh, type SunPlane } from '../art/sunPatch';
import type { GameAudio } from '../audio/gameAudio';
import type { World } from '../world';
import type { RemoteView } from './remote';
import { layout } from './session';
import { startRoom } from './transition';

/** seconds from the cut start */
const M = { fadeIn: 0.9, arriveAt: 2.2, stepIn: 0.8, bowAt: 2.7, bowUp: 3.7, goneAt: 4.6, end: 5, speed: 1.6 } as const;
/** camera: standing eye (clears the bags on the desks), how far back along the room (0 = board wall), vertical FOV of the cut,
 *  share of the turn from her toward the board, pitch (down, so the desks fill the lower half) */
const CAM = { eye: 1.42, back: 0.62, fov: 56, toBoard: 0.42, pitch: -0.08 } as const;
const DESK_TOP = 0.74;
/** T5-2a (P-27 ②): the cut reads by its light - a low winter sun (preset 'morning', ~9° up) lays the window frames on the desk tops and
 *  the floor (art/sunPatch, surface x (1 + k)) and reaches her feet and one side in the lane. High tier: on top of the real shadowed sun.
 *  Low tier: the patch is the only sun (no sun light), so it is stronger */
const SUN = { high: 0.7, low: 1.2, deskTop: 0.732 } as const;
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
  let active = false, t0 = 0, onDone: (() => void) | null = null, buns: THREE.Group | null = null, sun: THREE.Mesh | null = null;
  let fov0 = 0;
  let geo: ReturnType<typeof prepare> | null = null, doorId = '', shownFade = false, fadedOut = false;

  function prepare(s: { x: number; z: number }) {
    const room = startRoom(s.x, s.z);
    if (!room) return null;
    const r = room.rect, cz = (r.z0 + r.z1) / 2;
    const door = [...room.doors].sort((a, b) => a.pos.x - b.pos.x)[0]!;   // front door (the board is on x0)
    const dir = Math.sign(door.pos.z - cz) || 1;                            // corridor side
    // the free lane along the corridor wall (between the wall and the first desk column): we stand in it near the back, she stops in it
    // just inside the front door - nothing between us, whole body, the desks (buns) fill the left, the board closes the far end
    const cols = [...new Set(classroomSeats(r).map(q => q.desk.z))].sort((a, b) => (b - a) * dir);   // nearest the corridor first
    const edge = cols.length ? cols[0]! + dir * SEAT.DESK_W / 2 : door.pos.z - dir * 1;
    const lane = (door.pos.z + edge) / 2;
    const camZ = lane, camX = r.x0 + (r.x1 - r.x0) * CAM.back;
    const stopX = door.pos.x, zStop = lane;
    const doorYaw = Math.atan2(-(stopX - camX), -(zStop - camZ));
    const boardYaw = Math.atan2(-(r.x0 - camX), -(cz - camZ));
    return { room, dir, doorX: door.pos.x, doorZ: door.pos.z, eyeY: c.world.floorY + CAM.eye, camX, camZ, stopX, zStop,
      yaw: doorYaw + wrap(boardYaw - doorYaw) * CAM.toBoard, pitch: CAM.pitch, zc: door.pos.z + dir * WORLD.CORRIDOR_HALF,
      faceCam: Math.atan2(camZ - zStop, camX - stopX) };   // chaser yaw convention: atan2(dz, dx)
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

  function makeSun(room: NonNullable<ReturnType<typeof prepare>>['room']) {
    const wins = c.world.roomWindows(room.id);
    if (!wins.length) return null;
    const r = room.rect, fy = c.world.floorY, w = 0.09;   // w = half wall thickness
    const planes: SunPlane[] = [{ x0: r.x0 + w, x1: r.x1 - w, z0: r.z0 + w, z1: r.z1 - w, y: fy + 0.008 }];
    for (const s of classroomSeats(r)) planes.push({ x0: s.desk.x - 0.24, x1: s.desk.x + 0.24, z0: s.desk.z - 0.32, z1: s.desk.z + 0.32, y: fy + SUN.deskTop });   // inside the top plate (its green rim lit up)
    return sunPatchMesh(wins, planes, 0xfff4e0, c.art.tier === 'high' ? SUN.high : SUN.low);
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
      const s = c.seat() ?? { x: (first.rect.x0 + first.rect.x1) / 2, z: (first.rect.z0 + first.rect.z1) / 2 };   // only picks the classroom
      geo = prepare(s);
      if (!geo) { done(); return; }
      if (withBuns) { buns = makeBuns(geo.room); c.scene.add(buns); }
      sun = makeSun(geo.room); if (sun) c.scene.add(sun);
      c.world.setMoonPatches(false);
      c.remote.update(0, null, { floor: START_FLOOR, x: geo.camX, z: geo.camZ, self: c.self, floorY: c.world.floorY, chaserFloor: undefined }, c.players());
      openDoor();
      fov0 = c.camera.fov; c.camera.fov = CAM.fov; c.camera.updateProjectionMatrix();
      c.camera.position.set(geo.camX, geo.eyeY, geo.camZ);
      c.camera.rotation.set(geo.pitch, geo.yaw, 0, 'YXZ');
      onDone = done; active = true; t0 = performance.now(); shownFade = false; fadedOut = false;
      c.fade(true, 0);
    },
    tick(dt: number, now: number) {
      if (!active || !geo) return;
      const t = (now - t0) / 1000;
      if (!shownFade) { shownFade = true; c.fade(false, M.fadeIn); }
      if (!fadedOut && t >= M.goneAt) { fadedOut = true; c.fade(true, M.end - M.goneAt); }
      // we bow first: the view dips and comes back
      const dip = ease((t - M.bowAt) / 0.5) * (1 - ease((t - M.bowUp) / 0.6)) * 0.2;
      c.camera.position.set(geo.camX, geo.eyeY - dip * 0.12 + Math.sin(t * 1.1) * 0.004, geo.camZ);
      c.camera.rotation.set(geo.pitch - dip, geo.yaw, 0, 'YXZ');
      // she walks down the corridor (toward the board end), turns in at the front door, steps just inside, faces us, folds her hands
      if (t < M.goneAt) {
        const tTurn = M.arriveAt - M.stepIn;
        let x = geo.stopX, z = geo.zStop, yaw = geo.faceCam, pose: 'pray' | null = null;
        if (t < tTurn) { x = geo.stopX + M.speed * (tTurn - t); z = geo.zc; yaw = Math.PI; }
        else if (t < M.arriveAt) {
          const u = (t - tTurn) / M.stepIn;
          z = geo.zc + (geo.zStop - geo.zc) * ease(u);
          yaw = Math.PI + wrap(geo.faceCam - Math.PI) * ease(u * 1.6);
        } else pose = t >= M.bowAt ? 'pray' : null;
        c.remote.chaser.set({ floor: START_FLOOR, x, z, yaw: wrap(yaw), mode: CHASER_STATE.DAY, pose, y: c.world.floorY });
      } else c.remote.chaser.set(null);
      c.remote.chaser.update(dt, START_FLOOR);
      if (t >= M.end) {
        active = false;
        c.remote.chaser.set(null);
        if (fov0) { c.camera.fov = fov0; c.camera.updateProjectionMatrix(); }
        if (buns) { c.scene.remove(buns); buns = null; }
        if (sun) { c.scene.remove(sun); sun.geometry.dispose(); (sun.material as THREE.Material).dispose(); sun = null; }
        c.world.setMoonPatches(true);
        const d = onDone; onDone = null; d?.();
      }
    },
  };
}
