// 화장실 칸 문(T3-62): 숨는 칸 두 곳의 문은 정적 부품에 굽지 않고 따로 돌린다.
// 월드가 문을 만들어 register 하고(world/rooms.ts buildWc), 숨기 연출(player/hideView.ts)이 set·step 한다.
// 문 각도 = 열린 정도(rad). 0 = 닫힘, ajar = 조금 열림(평소), wide = 활짝(드나들 때). 회전은 경첩(그룹 원점) 기준 −y.
import type * as THREE from 'three';
import { STALL_DOOR } from './prefabs';

export type StallPose = 'ajar' | 'wide' | 'closed';
interface Rig { group: THREE.Object3D; ajar: number; cur: number; tgt: number; speed: number }
const rigs = new Map<string, Rig>();

/** 닫는 시간(s)·활짝 여는 시간(s)·조금 열림으로 돌아가는 시간(s) */
export const STALL_T = { CLOSE: 0.3, OPEN: 0.15, SETTLE: 0.4 } as const;

export function registerStallDoor(spotId: string, group: THREE.Object3D, ajar: number): void {
  group.rotation.y = -ajar;
  rigs.set(spotId, { group, ajar, cur: ajar, tgt: ajar, speed: 0 });
}

export function setStallDoor(spotId: string, pose: StallPose): void {
  const r = rigs.get(spotId);
  if (!r) return;
  r.tgt = pose === 'closed' ? 0 : pose === 'wide' ? STALL_DOOR.WIDE : r.ajar;
  const t = pose === 'closed' ? STALL_T.CLOSE : pose === 'wide' ? STALL_T.OPEN : STALL_T.SETTLE;
  r.speed = Math.abs(r.tgt - r.cur) / t;
}

export function stepStallDoors(dt: number): void {
  for (const r of rigs.values()) {
    const d = r.tgt - r.cur;
    if (Math.abs(d) < 1e-4) continue;
    r.cur += Math.sign(d) * Math.min(Math.abs(d), r.speed * dt);
    r.group.rotation.y = -r.cur;
  }
}

export function clearStallDoors(): void { rigs.clear(); }
