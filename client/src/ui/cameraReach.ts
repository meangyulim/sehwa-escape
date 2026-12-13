import type { Segment, Vec2 } from '@sehwa/shared/types';

const clearance = .19;

// Layout walls and door panels are axis-aligned. Sweep a padded camera along
// the boom, including at grazing angles and just beyond a door jamb.
export function cameraReach(walls: Segment[], origin: Vec2, dx: number, dz: number, reach: number) {
  for (const {a,b} of walls) {
    const left = Math.min(a.x,b.x)-clearance-origin.x, right = Math.max(a.x,b.x)+clearance-origin.x;
    const near = Math.min(a.z,b.z)-clearance-origin.z, far = Math.max(a.z,b.z)+clearance-origin.z;
    if (!dx && (left > 0 || right < 0)) continue;
    if (!dz && (near > 0 || far < 0)) continue;
    const entry = Math.max(dx ? (dx > 0 ? left : right)/dx : -Infinity,
      dz ? (dz > 0 ? near : far)/dz : -Infinity);
    const exit = Math.min(dx ? (dx > 0 ? right : left)/dx : Infinity,
      dz ? (dz > 0 ? far : near)/dz : Infinity);
    if (entry <= exit && exit >= 0) reach = Math.min(reach,Math.max(0,entry));
  }
  return reach;
}
