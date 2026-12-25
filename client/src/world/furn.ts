// 방 꾸미기 공통 도구: 방 좌표 묶음(Rm), 칠한 상자, 충돌 상자, 반복 가구 InstancedMesh, 천장 조명 줄, 켜진 화면.
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { box, rbox, paint, at } from '../art/geo';
import type { Batch } from '../art/geo';
import * as P from '../art/props';
import { clueAspect, createClueBoard, type ClueKind } from '../art/clueArt';
import type { Chunk, FloorCtx } from './ctx';
import { T } from './dims';
import { rng, hashStr, mergeAll } from './util';

/** 한 방을 꾸미는 동안의 좌표 묶음. 바닥 높이 = base(반층 방은 FY + dy), x0..x1·z0..z1 = 벽 안쪽 면 */
export interface Rm {
  ctx: FloorCtx; ch: Chunk; r: RoomLayout; b: Batch;
  base: number; x0: number; x1: number; z0: number; z1: number; w: number; d: number; cx: number; cz: number;
  rnd: () => number;
  /** 문이 있는 벽 z 와, 거기서 방 안쪽으로 가는 방향(+1 = 남쪽 줄 방, -1 = 북쪽 줄 방) */
  doorZ: number; sgn: 1 | -1;
}

export function makeRm(ctx: FloorCtx, ch: Chunk, r: RoomLayout, b: Batch = ch.inner): Rm {
  const x0 = r.rect.x0 + T / 2, x1 = r.rect.x1 - T / 2, z0 = r.rect.z0 + T / 2, z1 = r.rect.z1 - T / 2;
  const south = r.rect.z0 > 0;
  return {
    ctx, ch, r, b, base: ctx.FY + (r.dy ?? 0), x0, x1, z0, z1, w: x1 - x0, d: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2,
    rnd: rng(hashStr(r.id) + 5), doorZ: south ? z0 : z1, sgn: south ? 1 : -1,
  };
}

/** 칠한 둥근 상자 한 개를 놓는다(가운데 x,z · 바닥 y 는 방 바닥 기준 높이 h0) */
export function blk(rm: Rm, w: number, h: number, d: number, x: number, h0: number, z: number, color: number, bottom?: number, ry = 0, key = 'props'): void {
  rm.b.add(key, at(paint(rbox(w, h, d, 0.012), color, bottom), x, rm.base + h0 + h / 2, z, ry));
}
/** 각진(베벨 없는) 상자 — 작은 책·상자·패널용 */
export function sq(rm: Rm, w: number, h: number, d: number, x: number, h0: number, z: number, color: number, bottom?: number, key = 'props'): void {
  rm.b.add(key, at(paint(box(w, h, d), color, bottom), x, rm.base + h0 + h / 2, z));
}
/** 이동 충돌 상자(가운데 x,z · 크기 w×d · 높이 h). see = 몸은 막지만 사이로 보인다(난간): 교무부장님의 시선을 가리지 않는다(tools/footprints.ts) */
export function solid(rm: Rm, x: number, z: number, w: number, d: number, h = 1.0, see = false): void {
  const b: THREE.Box3 & { see?: true } = new THREE.Box3(new THREE.Vector3(x - w / 2, rm.base, z - d / 2), new THREE.Vector3(x + w / 2, rm.base + h, z + d / 2));
  if (see) b.see = true;
  rm.ctx.boxes.push(b);
}
/** 접지 그림자 */
export function blob(rm: Rm, x: number, z: number, sx: number, sz: number): void { rm.ctx.blobs.push({ x, z, sx, sz }); }

export interface Xf { x: number; y: number; z: number; ry?: number }
/** 반복 가구: 한 형상(버텍스 색)을 InstancedMesh 로. 방 안쪽 묶음(inner)과 함께 가까울 때만 보인다 */
export function inst(rm: Rm, parts: P.Part[], xfs: Xf[], cast = false): void {
  if (!xfs.length) return;
  const im = new THREE.InstancedMesh(P.mergeColored(parts), rm.ctx.M.props, xfs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  xfs.forEach((t, i) => { q.setFromEuler(e.set(0, t.ry ?? 0, 0)); m.compose(v.set(t.x, t.y, t.z), q, s); im.setMatrixAt(i, m); });
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
  im.castShadow = cast; im.receiveShadow = true;
  rm.ch.innerGroup.add(im);
}

/** (fx,fz) 쪽을 보게 하는 Y 회전. 우리 가구의 '앞'은 부품 좌표의 -x 쪽 */
export const face = (fx: number, fz: number): number => Math.atan2(fz, -fx);

/** 남쪽 바깥 창 자리(floor.ts '교실 바깥 창'과 같은 식): 가운데 x 들과 폭 */
export function southWindows(r: RoomLayout): { xs: number[]; ww: number } {
  const w = r.rect.x1 - r.rect.x0;
  if (w >= 8) return { xs: [0.17, 0.5, 0.83].map((f) => r.rect.x0 + w * f), ww: 2.5 };
  const n = Math.max(1, Math.floor(w / 3.2));
  return { xs: Array.from({ length: n }, (_, i) => r.rect.x0 + (w * (i + 0.5)) / n), ww: Math.min(2.5, w / n - 0.9) };
}

/** 천장 조명 줄(꺼짐) + 스위치를 켜면 보이는 발광 막대 + 실내등 점광 후보. ceilH = 방 바닥에서 천장까지 */
export function lights(rm: Rm, nx: number, nz: number, ceilH: number, spots = 1): void {
  const { ctx } = rm;
  ctx.lampGrid.set(rm.r.id, [nx, nz]);   // roomLife 가 형광등 사이에 에어컨을 놓는다
  const tubes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = rm.x0 + (rm.w * (i + 0.5)) / nx, z = rm.z0 + (rm.d * (j + 0.5)) / nz;
    P.place(rm.b, P.fluorescent(1.25), x, rm.base + ceilH, z);
    tubes.push(box(1.19, 0.012, 0.16).translate(x, rm.base + ceilH - 0.066, z));
  }
  const g = mergeAll(tubes);
  if (g) {
    const m = new THREE.Mesh(g, ctx.M.wcGlow);
    m.visible = false; m.name = `${rm.r.id}-lightglow`; m.frustumCulled = false;
    rm.ch.innerGroup.add(m);
    ctx.lightMeshes.set(rm.r.id, m);
  }
  const lampY = rm.base + Math.min(ceilH - 0.35, 2.6);
  for (let k = 0; k < spots; k++) {
    const t = (k + 0.5) / spots;
    ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(rm.x0 + rm.w * (spots > 1 ? t : 0.5), lampY, rm.cz), always: false });
  }
}

/** 켜진 화면(밤에도 약하게 보이는 모니터·스크린). 평면 한 장, 방 안쪽 묶음에 붙는다 */
export function glowPlane(rm: Rm, w: number, h: number, pos: THREE.Vector3, ry: number, color: number, k = 0.7): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
  m.position.copy(pos); m.rotation.y = ry;
  rm.ch.innerGroup.add(m);
  return m;
}

/** 퍼즐·단서 소품의 손 버튼 자리(ctx.puzzleSpots): (x, z) r m 안에 서서 at(물건 자체, h = 방 바닥에서 높이)을 보면 뜨고, 꼬리표는 at 에 붙는다 */
export function spot(rm: Rm, key: string, x: number, z: number, r: number, at3: readonly [x: number, h: number, z: number]): void {
  rm.ctx.puzzleSpots.set(key, { x, z, r, at: { x: at3[0], h: at3[1], z: at3[2] } });
}
/** 단서 그림이 붙은 판 하나(T5-74). w = 폭(m), 높이는 그림 비율. 원점 = 판 가운데, 앞 = ry 0 일 때 +z. tilt = 뒤로 눕힘(rad, π/2 = 바닥에 눕힘) */
export function clueBoard(rm: Rm, puzzle: string, kind: ClueKind, w: number, x: number, h: number, z: number, ry: number, tilt = 0): void {
  const b = createClueBoard(kind);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / clueAspect(kind)), b.mat);
  m.position.set(x, rm.base + h, z); m.rotation.set(-tilt, ry, 0, 'YXZ');
  m.receiveShadow = true;
  rm.ch.innerGroup.add(m);
  if (kind !== 'dyes') rm.ctx.clueBoards.set(puzzle, b);   // 벽 참고표는 늘 같은 그림
}

/** 퍼즐 물건·단서 소품의 단서 빛(T5-46): 시작 교실 사물함 자물쇠와 같은 따뜻한 빛(#FFC878 k0.45~0.55). 새 점광 부품이 아니라 lampSpots 한 자리 —
 *  update 가 가까운 하나만 고르므로 비용 늘지 않는다. 푼 조에게는 FloorWorld.setPuzzlesSolved 가 끈다.
 *  lie = 물건 위에 눕혀 켜 둔 손전등({x, y(바닥 기준 높이), z, ry}): 점광이 다른 빛에 밀려도 물건 자체가 읽히게(공유 재질 둘, 점광 아님) */
export function clueLamp(rm: Rm, puzzle: string, x: number, h: number, z: number, k = 0.5, range = 2.4, lie?: { x: number; y: number; z: number; ry: number }): void {
  let glow: THREE.Object3D | undefined;
  if (lie) {
    flashBody ??= new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).rotateZ(Math.PI / 2);
    flashHead ??= new THREE.CylinderGeometry(0.028, 0.02, 0.035, 8).rotateZ(Math.PI / 2).translate(0.095, 0, 0);
    flashMats ??= [new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.6 }), new THREE.MeshBasicMaterial({ color: 0xffd896, fog: false })];
    const g = new THREE.Group();
    g.add(new THREE.Mesh(flashBody, flashMats[0]), new THREE.Mesh(flashHead, flashMats[1]));
    g.position.set(lie.x, rm.base + lie.y + 0.02, lie.z); g.rotation.y = lie.ry;
    rm.ch.innerGroup.add(g);
    glow = g;
  }
  rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(x, rm.base + h, z), always: true, warm: true, k, range, puzzle, glow });
}
let flashBody: THREE.BufferGeometry | undefined, flashHead: THREE.BufferGeometry | undefined, flashMats: THREE.Material[] | undefined;

/** 상시 켜진 점광(냉장고·스탠드 등): 월드 update 가 가까우면 실내등 점광을 이쪽으로 옮겨 붙인다 */
export function glowSpot(rm: Rm, x: number, h: number, z: number, id = rm.r.id): void {
  rm.ctx.lampSpots.push({ roomId: id, pos: new THREE.Vector3(x, rm.base + h, z), always: true });
}
