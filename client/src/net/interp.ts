// Snapshot interpolation and server-clock estimation. Pure functions, no DOM, no sockets.
// The client renders remote players NET.INTERP_MS behind the estimated server time (CONTRACTS 3-3).
import type { ChaserTuple, PoseTuple } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';

export interface Snap { f: FloorId; ts: number; p: PoseTuple[]; c: ChaserTuple | null }
/** Interpolated view of one floor at a moment: same shapes as the snap message. */
export interface Interpolated { f: FloorId; ts: number; p: PoseTuple[]; c: ChaserTuple | null }

/** Farther than this between two snaps = teleport (spawn, caught, release): jump instead of sliding. */
export const TELEPORT_M = 3;
/** Snaps kept in the buffer. 10 Hz × 2 s is far more than the 100 ms delay needs. */
export const BUFFER_MAX = 20;
/** How fast the clock offset follows a later (slower) sample. Earlier samples are taken at once. */
export const CLOCK_EASE = 0.05;

export function lerpAngle(a: number, b: number, k: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
}

function lerpXZ(ax: number, az: number, bx: number, bz: number, k: number): [number, number] {
  if (Math.hypot(bx - ax, bz - az) > TELEPORT_M) return k < 1 ? [ax, az] : [bx, bz];
  return [ax + (bx - ax) * k, az + (bz - az) * k];
}

/** Insert a snap keeping ts order; drop duplicates and the oldest beyond BUFFER_MAX. Returns the same array.
 *  Only the floor of the newest snap is kept: when the local player changes floor (stairs, caught, release) the old floor's
 *  snaps are dropped at once, so the next frame shows the new floor instead of the old floor's people for NET.INTERP_MS,
 *  and a late snap of another floor older than the newest is ignored (T3-2, H-13). */
export function pushSnap(buf: Snap[], s: Snap): Snap[] {
  const last = buf[buf.length - 1];
  if (last && last.f !== s.f) {
    if (s.ts <= last.ts) return buf;
    buf.length = 0;
  }
  let i = buf.length;
  while (i > 0 && buf[i - 1]!.ts > s.ts) i--;
  if (i > 0 && buf[i - 1]!.ts === s.ts && buf[i - 1]!.f === s.f) buf[i - 1] = s;
  else buf.splice(i, 0, s);
  if (buf.length > BUFFER_MAX) buf.splice(0, buf.length - BUFFER_MAX);
  return buf;
}

/**
 * State at server time t. Between two snaps of the same floor, positions and yaw are blended;
 * codes (state, posture, chaser state, target) come from the newer snap. A player missing from the
 * older snap appears at the newer position. Before the first snap → the first; after the last → the last (no extrapolation).
 * If the two snaps are on different floors (the local player changed floor), the newer one wins.
 */
export function interpolate(buf: readonly Snap[], t: number): Interpolated | null {
  if (buf.length === 0) return null;
  const j = buf.findIndex((s) => s.ts >= t);
  if (j === -1) return copy(buf[buf.length - 1]!, t);
  if (j === 0) return copy(buf[0]!, t);
  const a = buf[j - 1]!, b = buf[j]!;
  if (a.f !== b.f) return copy(b, t);
  const k = b.ts === a.ts ? 1 : (t - a.ts) / (b.ts - a.ts);
  const old = new Map(a.p.map((p) => [p[0], p]));
  const p = b.p.map((pb): PoseTuple => {
    const pa = old.get(pb[0]);
    if (!pa) return [...pb];
    const [x, z] = lerpXZ(pa[1], pa[2], pb[1], pb[2], k);
    return [pb[0], x, z, lerpAngle(pa[3], pb[3], k), pb[4], pb[5]];
  });
  let c: ChaserTuple | null = b.c ? [...b.c] : null;
  if (a.c && b.c) {
    const [x, z] = lerpXZ(a.c[0], a.c[1], b.c[0], b.c[1], k);
    c = [x, z, lerpAngle(a.c[2], b.c[2], k), b.c[3], b.c[4]];
  }
  return { f: b.f, ts: t, p, c };
}

function copy(s: Snap, t: number): Interpolated {
  return { f: s.f, ts: t, p: s.p.map((p): PoseTuple => [...p]), c: s.c ? [...s.c] : null };
}

/**
 * Estimated (server time − local time). A sample = snap.ts − local receive time = offset − network delay,
 * so the largest sample is the best estimate (least delay). Larger samples are taken at once,
 * smaller ones (late packets, or a server clock step back) pull it down slowly.
 */
export function nextOffset(prev: number | null, sample: number): number {
  if (prev === null || sample > prev) return sample;
  return prev + (sample - prev) * CLOCK_EASE;
}
