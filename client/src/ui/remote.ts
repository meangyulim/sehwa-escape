// Remote students and the chaser, drawn from server snapshots (net.getInterpolated, or raw snap messages with the fake net).
// Day and night share this. Everything shown comes from the server; nothing here decides a position or a state.
import type * as THREE from 'three';
import { CHASER } from '@sehwa/shared/constants';
import { CHASER_STATE, STATE_CODE, type ChaserTuple, type PlayerInfo, type PoseTuple } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';
import type { Art, Character } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import { ChaserView } from '../chaser/view';
import { surfaceAt } from '../audio/surface';
import { holdCenter, holdSeatsIn, isHoldRoom, seatFacing } from '../world/hold';
import { layout } from './session';

/** Same shape as the snap message and as net.getInterpolated(). */
export interface Snapshot { f: FloorId; p: PoseTuple[]; c: ChaserTuple | null; cf?: number }
/** chaserFloor = server chaserHint.floor: where the chaser really is (differs from `floor` when seen on the stairs from the next floor) */
export interface Viewer { floor: FloorId; x: number; z: number; self: number; floorY: number; chaserFloor?: FloorId;
  spectator?: { student?: number; groundAt: (x: number, z: number, nearY: number) => number } }
export interface ChaserInfo { x: number; z: number; mode: number; target: number }

interface Remote { ch: Character; team: number; style: number; x: number; z: number; seen: boolean; sat: boolean; acc: number }

const SHOW_DIST = 26;       // students farther than this are not drawn
const MOVING = 0.3;         // m/s above which a standing pose becomes 'walk'
const JUMP_M = 2;
const RUN_STRIDE = 1.1;      // metres between two audible running steps of another student
const SEAT_SNAP = 1.2;      // a caught student this close to a waiting-room seat is drawn sitting on it, facing the table
const holdRoom = layout.floors.flatMap(f => f.rooms).find(r => isHoldRoom(r.id));
const seats = holdRoom ? holdSeatsIn(holdRoom) : [];
const table = holdCenter(seats);           // a bigger step between frames is a teleport, not walking

/** Looks that are not in the contract (hair style 0~2, hood colour 0~2), derived from the player id so every client
 *  draws the same student the same way (T3-58). Hashed, not id % 3: teams are often filled round-robin, which would give a whole team one hair style. */
export function looksOf(id: number): { hair: 0 | 1 | 2; hoodie: number } {
  let x = Math.imul(id ^ 2950, 0x9e3779b1);
  x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x >>>= 0;
  return { hair: (x % 3) as 0 | 1 | 2, hoodie: (x >>> 8) % 3 };
}

export class RemoteView {
  readonly chaser: ChaserView;
  private readonly others = new Map<number, Remote>();
  private carry: 'folder' | 'lantern' | null = null;
  private bowLeft = 0;
  private info: ChaserInfo | null = null;
  private last: Snapshot | null = null;

  constructor(private readonly art: Art, private readonly scene: THREE.Scene, private readonly audio: GameAudio, private readonly floorY: (f: FloorId) => number,
    groundAt?: (x: number, z: number, nearY?: number) => number) {
    this.chaser = new ChaserView(art, scene, audio, floorY, groundAt);
  }

  /** The chaser on the viewer's floor, from the latest snapshot (null = not here). */
  get chaserInfo(): ChaserInfo | null { return this.info; }
  /** Latest snapshot (the viewer's floor): who is where, with state codes. */
  get snapshot(): Snapshot | null { return this.last; }
  /** Follow the actual seated pose or stair height, including the chaser's animation. */
  body(id: number): THREE.Object3D | undefined {
    return id === 0 ? this.chaser.character.root : this.others.get(id)?.ch.root;
  }

  /** Remote students drawn right now (debug and tests). */
  get visibleCount(): number { let n = 0; for (const r of this.others.values()) if (r.ch.root.visible) n++; return n; }

  /** The day chaser is within `dist` of (x, z), so 'greet' can be sent. */
  dayChaserNear(x: number, z: number, dist: number): boolean {
    const c = this.info;
    return !!c && c.mode === CHASER_STATE.DAY && Math.hypot(c.x - x, c.z - z) <= dist;
  }

  /** Server said the chaser bows (chaserSay dayBow): fold hands for a while. */
  bow(seconds: number): void { this.bowLeft = seconds; }

  update(dt: number, snap: Snapshot | null, v: Viewer, players: readonly PlayerInfo[]): void {
    this.bowLeft = Math.max(0, this.bowLeft - dt);
    const cur = snap && snap.f === v.floor ? snap : null;
    this.last = cur;
    for (const r of this.others.values()) r.seen = false;
    if (cur) {
      for (const [id, x, z, yaw, state, posture] of cur.p) {
        if (id === v.self) continue;
        const info = players.find(p => p.id === id);
        if (!info) continue;
        let r = this.others.get(id);
        if (!r || r.team !== info.team) {
          if (r) this.scene.remove(r.ch.root);
          r = { ch: this.art.createCharacter('student', { team: info.team, style: info.style, ...looksOf(id) }), team: info.team, style: info.style, x, z, seen: true, sat: false, acc: 0 };
          this.others.set(id, r);
          this.scene.add(r.ch.root);
        } else if (r.style !== info.style) {
          r.style = info.style;
          r.ch.setStyle(info.style);
        }
        r.seen = true;
        const step = Math.hypot(x - r.x, z - r.z);
        const speed = dt > 0 && step < JUMP_M ? step / dt : 0;
        r.x = x; r.z = z;
        const { ch } = r;
        const nearY = step < JUMP_M && Math.abs(ch.root.position.y-v.floorY) <= 2 ? ch.root.position.y : v.floorY;
        ch.root.position.set(x, v.spectator?.groundAt(x,z,nearY) ?? v.floorY, z);
        // Student poses use camera forward (-Z), while the model faces +Z.
        ch.root.rotation.y = v.spectator ? yaw + Math.PI : yaw;
        let seat: typeof seats[number] | undefined;
        if (state === STATE_CODE.caught && holdRoom && v.floor === holdRoom.floor) {
          // Adjacent seats can both be inside the snap radius.
          let nearest = SEAT_SNAP;
          for (const s of seats) {
            const distance = Math.hypot(s.x-x,s.z-z);
            if (distance < nearest) { nearest = distance; seat = s; }
          }
        }
        if (seat) {
          const f = seatFacing(seat, table);
          ch.root.position.set(seat.x, v.floorY, seat.z);
          ch.root.rotation.y = Math.atan2(f.x, f.z);
          if (!r.sat) { r.sat = true; ch.setCarry('mug'); }
        } else if (r.sat) { r.sat = false; ch.setCarry('none'); }
        ch.root.visible = state !== STATE_CODE.hidden && state !== STATE_CODE.escaped
          && (state !== STATE_CODE.asleep || id === v.spectator?.student)
          && Math.hypot(v.x - x, v.z - z) < SHOW_DIST;
        // someone else's footsteps: only a run is heard (12 m, SOUND.md); a walk or a crouch is not
        if (posture === 1 && !seat && ch.root.visible && step < JUMP_M) {
          r.acc += step;
          if (r.acc >= RUN_STRIDE) { r.acc -= RUN_STRIDE; this.audio.play('step', { x, z }, { surface: surfaceAt(v.floor, x, z), self: false }); }
        } else r.acc = 0;
        ch.setState(seat ? 'sit' : posture === 2 ? 'crouch' : posture === 1 ? 'run' : speed > MOVING ? 'walk' : 'idle');
        ch.update(dt, seat ? 0 : speed);
      }
    }
    for (const r of this.others.values()) if (!r.seen) r.ch.root.visible = false;

    const c = cur?.c ?? null;
    this.info = c ? { x: c[0], z: c[1], mode: c[3], target: c[4] } : null;
    if (!cur || !c) { this.chaser.set(null); this.chaser.update(dt, v.floor); return; }
    const carry = c[3] === CHASER_STATE.DAY ? 'folder' : 'lantern';
    if (carry !== this.carry) { this.carry = carry; this.chaser.character.setCarry(carry); }
    this.chaser.set({ floor: cur.f, x: c[0], z: c[1], yaw: c[2], mode: c[3], pose: this.bowLeft > 0 ? 'pray' : null,
      y: this.floorY(v.chaserFloor ?? cur.f), cross: (cur.cf ?? 0) !== 0 });
    this.chaser.update(dt, v.floor);
  }
}

/** Chaser lines are shown only when the viewer is this close. */
export const LINE_RANGE = CHASER.SIGHT;
