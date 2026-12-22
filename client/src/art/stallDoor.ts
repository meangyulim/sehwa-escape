// 은신처 문(T3-62 화장실 칸, T3-71 청소도구함): 정적 부품에 굽지 않고 따로 돌린다.
// 월드가 문을 만들어 register 하고(world/rooms.ts buildWc·buildClassroom), 숨기 연출(player/hideView.ts)이 set·step 하고,
// 교무부장님이 여는 장면(chaser/hideOpen.ts SpotDoors)이 진행도로 직접 돌린다.
// 문 각도 = 열린 정도(rad). 0 = 닫힘, ajar = 평소(칸 = 조금 열림, 도구함 = 0 닫힘), wide = 활짝(드나들 때). 회전은 경첩(그룹 원점) 기준 −y.
import type * as THREE from 'three';
import { STALL_DOOR } from './prefabs';

export type StallPose = 'ajar' | 'wide' | 'closed';
interface Rig { apply: (a: number) => void; ajar: number; wide: number; openWide: number; cur: number; tgt: number; speed: number }
const rigs = new Map<string, Rig>();

/** 닫는 시간(s)·활짝 여는 시간(s)·조금 열림으로 돌아가는 시간(s) */
export const STALL_T = { CLOSE: 0.3, OPEN: 0.15, SETTLE: 0.4 } as const;

export function registerStallDoor(spotId: string, group: THREE.Object3D, ajar: number): void {
  // 교무부장님이 여는 장면은 2.1rad(약 120°)까지: 안에서 경첩 틈을 보는 시선에서 문짝이 비켜나 그 뒤에 선 사람이 보이게(T3-71)
  group.userData.moves = true;   // world/floorWorld.ts freeze: 이 묶음만 위치를 다시 계산한다
  registerDoorRig(spotId, (a) => { group.rotation.y = -a; }, ajar, STALL_DOOR.WIDE, 2.1);
}

/** 문짝이 여럿이거나(양문) 도는 방향이 다른 문: apply(a) 가 a(0 = 닫힘 … wide)를 받아 문짝들을 돌린다 */
export function registerDoorRig(spotId: string, apply: (a: number) => void, ajar: number, wide: number, openWide = wide): void {
  apply(ajar);
  rigs.set(spotId, { apply, ajar, wide, openWide, cur: ajar, tgt: ajar, speed: 0 });
}

/** T5-55: while I hide inside the cabinet the DOM door leaves (with real see-through vents) stand in for the 3D leaves, which are solid plates seen from 0.1 m */
const hiders = new Map<string, (on: boolean) => void>();
export function registerDoorHide(spotId: string, fn: (on: boolean) => void): void { hiders.set(spotId, fn); }
export function setDoorHidden(spotId: string, on: boolean): void { hiders.get(spotId)?.(on); }

export function setStallDoor(spotId: string, pose: StallPose): void {
  const r = rigs.get(spotId);
  if (!r) return;
  r.tgt = pose === 'closed' ? 0 : pose === 'wide' ? r.wide : r.ajar;
  const t = pose === 'closed' ? STALL_T.CLOSE : pose === 'wide' ? STALL_T.OPEN : STALL_T.SETTLE;
  r.speed = Math.abs(r.tgt - r.cur) / t;
}

/** 교무부장님이 여는 1.5초(STORY B1a): from(시작 각도)에서 활짝까지 k(0..1) 진행도로 바로 놓는다.
 *  곡선 = 처음 25%는 틈만(약 4°, '달칵' 뒤 빛이 새는 틈), 나머지는 천천히 열린다(쾅 열지 않는다) */
export function setDoorProgress(spotId: string, from: number, k: number): void {
  const r = rigs.get(spotId);
  if (!r) return;
  const a = doorCurve(from, r.openWide, k);
  r.cur = r.tgt = a; r.speed = 0;
  r.apply(a);
}

export function doorCurve(from: number, wide: number, k: number): number {
  const c = Math.max(0, Math.min(1, k));
  const CRACK = 0.07, K0 = 0.25;
  const s = (t: number) => t * t * (3 - 2 * t);
  const crack = Math.max(from, CRACK);
  if (c < K0) return from + (crack - from) * s(c / K0);
  return crack + (wide - crack) * s((c - K0) / (1 - K0));
}

/** 지금 각도(없으면 null). 은신처 안 가리개(CSS 문짝)가 3D 문과 같이 열리게 */
export function doorAngle(spotId: string): number | null { return rigs.get(spotId)?.cur ?? null; }
export function doorWide(spotId: string): number | null { return rigs.get(spotId)?.wide ?? null; }

export function stepStallDoors(dt: number): void {
  for (const r of rigs.values()) {
    const d = r.tgt - r.cur;
    if (Math.abs(d) < 1e-4) continue;
    r.cur += Math.sign(d) * Math.min(Math.abs(d), r.speed * dt);
    r.apply(r.cur);
  }
}

export function clearStallDoors(): void { rigs.clear(); }
