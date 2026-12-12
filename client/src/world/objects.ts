// 사물(shared/interactables)의 화면 표현: 문짝 인스턴스·전등 스위치·블라인드·전자칠판 화면·수도꼭지 물줄기.
// 의자·분필은 방 만들 때(rooms.ts) 이미 setter 를 등록했다. 상태가 바뀌면 setObjectState → 여기 setter 가 화면을 바꾼다.
import * as THREE from 'three';
import { LAYOUT } from '@sehwa/shared/constants';
import type { InteractableDef, ObjState } from '@sehwa/shared/types';
import { PAL } from '../art/palette';
import { box, paint } from '../art/geo';
import * as P from '../art/props';
import type { FloorCtx } from './ctx';
import { T } from './dims';
import type { Interactable } from './types';
import { mergeAll } from './util';

class Obj implements Interactable {
  constructor(readonly def: InteractableDef, readonly position: THREE.Vector3, public state: ObjState) {}
}

export interface Objects {
  list: Obj[];
  byId: Map<string, Obj>;
  setState(id: string, s: ObjState): void;
  /** 전등이 켜진 방 id */
  lit: Set<string>;
  update(dt: number): void;
  /** 카메라 x 기준 R m 안의 문짝만 그린다 */
  pack(camX: number, R: number): void;
}

const SLIDE_SPEED = 2.6;   // m/s: 미닫이문이 밀리는 속도(약 0.35초)

export function buildObjects(ctx: FloorCtx): Objects {
  const { FY, Y, M } = ctx;
  const byId = new Map<string, Obj>();
  const list: Obj[] = [];
  for (const def of ctx.floor.objects) {
    const o = new Obj(def, new THREE.Vector3(def.pos.x, ctx.baseY(def.roomId) + 0.9, def.pos.z), def.state);
    byId.set(def.id, o); list.push(o);
  }
  const lit = new Set<string>();

  // ---- 문짝(미닫이) 인스턴스: 몸체·유리 두 메시, 층의 모든 문 ----
  const leaves = ctx.doorLeaves.filter((l) => byId.has(l.id));
  const cur = leaves.map(() => 0), tgt = leaves.map(() => 0);
  let leafBody: THREE.InstancedMesh | null = null, leafGlass: THREE.InstancedMesh | null = null;
  if (leaves.length) {
    const parts = P.slidingDoor();
    leafBody = new THREE.InstancedMesh(P.mergeColored(parts.filter((p) => p.key === 'props')), M.props, leaves.length);
    leafGlass = new THREE.InstancedMesh(P.mergeColored(parts.filter((p) => p.key === 'glass')), M.glass, leaves.length);
    leafBody.castShadow = false; leafBody.receiveShadow = true; leafGlass.renderOrder = 2;
  }
  const mat = new THREE.Matrix4();
  // 보이는 범위의 문짝만 앞 칸으로 모아 그린다(slotOf[i] = 인스턴스 칸, -1 = 안 그림)
  const slotOf = leaves.map((_, k) => k);
  const writeLeaf = (i: number) => {
    const slot = slotOf[i]!;
    if (slot < 0) return;
    const l = leaves[i]!;
    mat.makeTranslation(l.x + cur[i]!, l.y ?? FY, l.z);
    leafBody!.setMatrixAt(slot, mat); leafGlass!.setMatrixAt(slot, mat);
  };
  const pack = (camX: number, R: number): void => {
    if (!leafBody || !leafGlass) return;
    let n = 0;
    leaves.forEach((l, i) => { slotOf[i] = Math.abs(l.x - camX) < R ? n++ : -1; });
    leaves.forEach((_, i) => writeLeaf(i));
    leafBody.count = leafGlass.count = n;
    leafBody.instanceMatrix.needsUpdate = true; leafGlass.instanceMatrix.needsUpdate = true;
  };
  leaves.forEach((l, i) => {
    const st = byId.get(l.id)!.state;
    tgt[i] = st === 'open' ? l.slide : 0; cur[i] = tgt[i]!;
    writeLeaf(i);
    ctx.setters.set(l.id, (s) => { tgt[i] = s === 'open' ? l.slide : 0; });
  });
  if (leafBody && leafGlass) {
    leafBody.instanceMatrix.needsUpdate = true; leafGlass.instanceMatrix.needsUpdate = true;
    leafBody.computeBoundingSphere(); leafGlass.computeBoundingSphere();
    // 문짝은 층 전체에 퍼져 있어 한 덩어리로 컬링하면 비효율이지만 수가 적다(26개 × 약 550삼각형)
    leafBody.frustumCulled = false; leafGlass.frustumCulled = false;
    ctx.group.add(leafBody, leafGlass);
  }

  // ---- 전등 스위치 판(층 전체 한 메시) + 방 불빛 ----
  const plateGeos: THREE.BufferGeometry[] = [];
  const plateOffset = LAYOUT.OBJ_INSET - T / 2 - 0.012;
  for (const o of list) {
    const d = o.def;
    if (d.kind !== 'lightSwitch') continue;
    const px = d.pos.x - d.dir.x * plateOffset, pz = d.pos.z - d.dir.z * plateOffset;
    const g = d.dir.z !== 0 ? box(0.08, 0.12, 0.02) : box(0.02, 0.12, 0.08);
    plateGeos.push(paint(g, 0xe8e4d8).translate(px, ctx.baseY(d.roomId) + 1.25, pz));
    ctx.setters.set(d.id, (s) => {
      const on = s === 'on';
      if (on) lit.add(d.roomId); else lit.delete(d.roomId);
      const mesh = ctx.lightMeshes.get(d.roomId);
      if (mesh) mesh.visible = on;
    });
  }
  const pg = mergeAll(plateGeos);
  if (pg) { const m = new THREE.Mesh(pg, M.props); m.name = 'switch-plates'; m.frustumCulled = false; ctx.group.add(m); }

  // ---- 블라인드(복도 쪽 창): 내리면 창을 흰 판이 가린다 ----
  for (const o of list) {
    if (o.def.kind !== 'blind') continue;
    const win = ctx.blindWins.get(o.def.roomId);
    if (!win) continue;
    const w = win.x1 - win.x0, h = 1.28;
    const m = new THREE.Mesh(paint(box(w - 0.04, h, 0.02), PAL.blind, 0xdcd8cc), M.props);
    m.position.set((win.x0 + win.x1) / 2, Y(1.625), win.z + win.side * (T / 2 + 0.012));
    m.castShadow = true; m.visible = false;
    ctx.chunkAt(m.position.x).group.add(m);
    ctx.setters.set(o.def.id, (s) => { m.visible = s === 'down'; });
  }

  // ---- 전자칠판(켜면 화면이 푸르게 빛난다) ----
  const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fb4e8).multiplyScalar(0.8) });
  const screenGeo = new THREE.PlaneGeometry(1.58, 0.88).rotateY(Math.PI / 2);
  for (const o of list) {
    if (o.def.kind !== 'smartBoard') continue;
    const room = ctx.floor.rooms.find((r) => r.id === o.def.roomId);
    if (!room) continue;
    const m = new THREE.Mesh(screenGeo, screenMat);
    m.position.set(room.rect.x0 + T / 2 + 0.072, Y(1.55), o.def.pos.z);
    m.visible = false;
    ctx.chunkAt(m.position.x).innerGroup.add(m);
    ctx.setters.set(o.def.id, (s) => { m.visible = s === 'on'; });
  }

  // ---- 수도꼭지(화장실): 틀면 주둥이에서 세면기로 물줄기 ----
  const waterMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xcfe4ff), transparent: true, opacity: 0.55, depthWrite: false });
  const waterGeo = new THREE.CylinderGeometry(0.0055, 0.0045, 0.18, 6);
  for (const o of list) {
    if (o.def.kind !== 'faucet') continue;
    const spot = ctx.faucetSpots.get(o.def.roomId);
    if (!spot) continue;
    const m = new THREE.Mesh(waterGeo, waterMat);
    m.position.copy(spot); m.visible = false;
    ctx.chunkAt(spot.x).innerGroup.add(m);
    ctx.setters.set(o.def.id, (s) => { m.visible = s === 'on'; });
  }

  // 초기 상태 적용(배치 때 상태 그대로 setter 를 한 번 불러 준다)
  const setState = (id: string, s: ObjState): void => {
    const o = byId.get(id);
    if (!o) return;
    o.state = s;
    ctx.setters.get(id)?.(s);
  };
  for (const o of list) ctx.setters.get(o.def.id)?.(o.state);

  return {
    list, byId, setState, lit, pack,
    update(dt) {
      if (!leafBody || !leafGlass) return;
      let dirty = false;
      for (let i = 0; i < leaves.length; i++) {
        const d = tgt[i]! - cur[i]!;
        if (Math.abs(d) < 1e-4) continue;
        cur[i] = cur[i]! + Math.sign(d) * Math.min(Math.abs(d), SLIDE_SPEED * dt);
        writeLeaf(i); dirty = true;
      }
      if (dirty) { leafBody.instanceMatrix.needsUpdate = true; leafGlass.instanceMatrix.needsUpdate = true; }
    },
  };
}
