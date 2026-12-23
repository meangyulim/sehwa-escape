// 사물(shared/interactables)의 화면 표현: 문짝 인스턴스·전등 스위치·수도꼭지 물줄기. 블라인드·전자칠판·의자는 T5-54부터 장식(사물 아님).
// 분필은 방 만들 때(rooms.ts) 이미 setter 를 등록했다. 상태가 바뀌면 setObjectState → 여기 setter 가 화면을 바꾼다.
import * as THREE from 'three';
import { LAYOUT } from '@sehwa/shared/constants';
import type { InteractableDef, ObjState } from '@sehwa/shared/types';
import { Batch, box, paint } from '../art/geo';
import * as P from '../art/props';
import type { FloorCtx } from './ctx';
import { T } from './dims';
import type { Interactable } from './types';
import { frostDoorParts, glassDoorParts } from './partition';
import { portholeDoorParts, staffDoorParts } from './prepRoom';
import { entryAtlasMaterial, entryDoorParts, entryLeafPaperMaterial, loungeDoorParts, officeDoorParts } from './floor2f';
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
const ENTRY_SPEED = 2.0;   // m/s: 중앙교무실 자동문 두 짝(0.8m 씩, 0.4초 — 손으로 미는 문보다 조금 느긋하게)
const SWITCH_PUZZLE_ROOMS = new Set(['2-3', '1-5']);   // data/puzzles.json p-3f-switch syncRoomIds (T5-46)

/** stateOf: 층을 (다시) 지을 때 지금 상태를 바로 쓴다(T5-33 — 미리 지은 층·버렸다 다시 지은 층의 문이 열리는 동작 없이 그 상태로) */
export function buildObjects(ctx: FloorCtx, stateOf?: (id: string) => ObjState | undefined): Objects {
  const { FY, M } = ctx;
  const byId = new Map<string, Obj>();
  const list: Obj[] = [];
  for (const def of ctx.floor.objects) {
    const o = new Obj(def, new THREE.Vector3(def.pos.x, ctx.baseY(def.roomId) + 0.9, def.pos.z), stateOf?.(def.id) ?? def.state);
    byId.set(def.id, o); list.push(o);
  }
  const lit = new Set<string>();

  // ---- 문짝(미닫이) 인스턴스: 몸체·유리 두 메시, 층의 모든 문 ----
  const leaves = ctx.doorLeaves.filter((l) => byId.has(l.id));
  const cur = leaves.map(() => 0), tgt = leaves.map(() => 0);
  // 모양: 0 = 교실 미닫이(나무 + 상부 유리), 1 = 유리 칸막이 문(partition.ts), 2 = 화장실 문(불투명, T3-49), 3 = 2층 교무 구역 흰 문(좁은 세로 유리),
  // 4 = 중앙교무실 자동문 짝(밤색 틀 + 젖빛 시트 + '통'/'입' 종이, T5-17·T5-21 — 한 문에 두 짝). 모양마다 재질 키별 인스턴스 메시(문짝 수만큼)
  const STYLES = ['wood', 'glass', 'wc', 'office', 'entry', 'frost', 'lounge', 'porthole', 'staff'] as const;   // 5 = 젖빛 유리문(6층 카페, 12/21)
  const styleOf = leaves.map((l) => Math.max(0, STYLES.indexOf((l.style ?? 'wood') as typeof STYLES[number])));
  interface LeafMesh { body: THREE.InstancedMesh; extra: THREE.InstancedMesh[] }
  const partsOf = (k: number): P.Part[] => k === 1 ? glassDoorParts() : k === 2 ? P.wcDoor() : k === 3 ? officeDoorParts() : k === 4 ? entryDoorParts() : k === 5 ? frostDoorParts() : k === 6 ? loungeDoorParts() : k === 7 ? portholeDoorParts() : k === 8 ? staffDoorParts() : P.slidingDoor();
  const meshes: (LeafMesh | null)[] = STYLES.map((_, k) => {
    const n = styleOf.filter((s) => s === k).length;
    if (!n) return null;
    const parts = partsOf(k);
    const body = new THREE.InstancedMesh(P.mergeColored(parts.filter((p) => p.key === 'props')), M.props, n);
    body.castShadow = false; body.receiveShadow = true;
    const extra: THREE.InstancedMesh[] = [];
    for (const key of [...new Set(parts.map((p) => p.key))].filter((q) => q !== 'props')) {
      const gp = parts.filter((p) => p.key === key);
      const geo = key === 'entryPaper' ? gp[0]!.g : P.mergeColored(gp);
      // 문짝 종이에 aVar(짝마다 다른 종이)가 있으면 인스턴스마다 iVar 를 주고, 맞는 정점만 그리는 재질을 쓴다(T5-21 자동문 두 짝)
      const varied = !!geo.getAttribute('aVar');
      if (varied) geo.setAttribute('iVar', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const mt = key === 'entryPaper' ? (varied ? entryLeafPaperMaterial() : entryAtlasMaterial()) : (M as unknown as Record<string, THREE.Material>)[key]!;
      const im = new THREE.InstancedMesh(geo, mt, n);
      im.castShadow = false; im.renderOrder = key === 'entryPaper' ? 3 : 2;
      extra.push(im);
    }
    return { body, extra };
  });
  const mat = new THREE.Matrix4();
  const speedOf = (i: number) => styleOf[i] === 4 ? ENTRY_SPEED : SLIDE_SPEED;
  // 보이는 범위의 문짝만 앞 칸으로 모아 그린다(slotOf[i] = 그 모양 메시의 인스턴스 칸, -1 = 안 그림)
  const slotOf = leaves.map((_, k) => k);
  const writeLeaf = (i: number) => {
    const slot = slotOf[i]!;
    if (slot < 0) return;
    const l = leaves[i]!, m = meshes[styleOf[i]!]!, ry = l.ry ?? 0;
    mat.makeRotationY(ry);
    mat.setPosition(l.x + cur[i]! * Math.cos(ry), l.y ?? FY, l.z - cur[i]! * Math.sin(ry));
    m.body.setMatrixAt(slot, mat);
    for (const e of m.extra) {
      e.setMatrixAt(slot, mat);
      const iv = e.geometry.getAttribute('iVar') as THREE.InstancedBufferAttribute | undefined;
      if (iv && iv.getX(slot) !== (l.variant ?? 0)) { iv.setX(slot, l.variant ?? 0); iv.needsUpdate = true; }
    }
  };
  const pack = (camX: number, R: number): void => {
    const n = STYLES.map(() => 0);
    leaves.forEach((l, i) => { slotOf[i] = Math.abs(l.x - camX) < R ? n[styleOf[i]!]!++ : -1; });
    leaves.forEach((_, i) => writeLeaf(i));
    meshes.forEach((m, k) => {
      if (!m) return;
      for (const im of [m.body, ...m.extra]) { im.count = n[k]!; im.instanceMatrix.needsUpdate = true; }
    });
  };
  // 처음 칸 배정: 모양별로 차례대로
  { const n = STYLES.map(() => 0); leaves.forEach((_, i) => { slotOf[i] = n[styleOf[i]!]!++; }); }
  // 같은 id 의 문짝(자동문 두 짝)은 한 setter 로 함께 움직인다
  const leavesOf = new Map<string, number[]>();
  leaves.forEach((l, i) => {
    const st = byId.get(l.id)!.state;
    tgt[i] = st === 'open' ? l.slide : 0; cur[i] = tgt[i]!;
    writeLeaf(i);
    const ids = leavesOf.get(l.id);
    if (ids) { ids.push(i); return; }
    const own = [i];
    leavesOf.set(l.id, own);
    ctx.setters.set(l.id, (s) => { for (const k of own) tgt[k] = s === 'open' ? leaves[k]!.slide : 0; });
  });
  for (const m of meshes) {
    if (!m) continue;
    // 문짝은 층 전체에 퍼져 있어 한 덩어리로 컬링하면 비효율이지만 수가 적다(26개 × 약 550삼각형)
    for (const im of [m.body, ...m.extra]) {
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false;
      ctx.group.add(im);
    }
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
    if (SWITCH_PUZZLE_ROOMS.has(d.roomId)) {   // T5-63 (H-47 ⑤): 두 교실 스위치만 노란 테두리 + 옆에 '두 손' 쪽지(prompt: 스위치 옆에 쪽지) — 두 방이 같은 그림
      const y0 = ctx.baseY(d.roomId) + 1.25, alongX = d.dir.z !== 0, n = 0.007, mb = new Batch();
      const put = (w: number, h: number, t: number, off: number, dy: number, c: number): void => {
        const g = alongX ? box(w, h, t) : box(t, h, w);
        mb.add('props', paint(g, c).translate(px - d.dir.x * n + (alongX ? off : 0), y0 + dy, pz - d.dir.z * n + (alongX ? 0 : off)));
      };
      put(0.13, 0.17, 0.01, 0, 0, 0xf2c94c);                                         // 노란 테두리(판 뒤로 비친다)
      // 쪽지는 스위치 바로 위(옆은 문틀·복도 창이 가까워 겹친다)
      const nx = 0.03, ny = 0.165;
      put(0.11, 0.11, 0.004, nx, ny, 0xf2dc8a);
      for (const sd of [-1, 1]) {                                                   // 두 손(손바닥 + 손가락 넷)
        put(0.028, 0.03, 0.008, nx + sd * 0.025, ny - 0.016, 0xc4302b);
        for (let k = 0; k < 4; k++) put(0.005, 0.02, 0.008, nx + sd * 0.025 - 0.0105 + k * 0.007, ny + 0.01, 0xc4302b);
      }
      ctx.chunkAt(px).innerGroup.add(mb.build(M));   // 방 조각 안쪽 묶음에 따로 붙여 그 방 불빛을 받게 한다(층 전체 스위치 판 메시는 어둡게 보인다)
    }
    // T5-46: 동시 스위치 퍼즐(p-3f-switch)의 두 교실(2-3·1-5)은 스위치 옆에 단서 빛(사물함과 같은 부품, 푼 조에게는 꺼짐)
    if (SWITCH_PUZZLE_ROOMS.has(d.roomId)) ctx.lampSpots.push({ roomId: d.roomId, pos: new THREE.Vector3(d.pos.x, ctx.baseY(d.roomId) + 1.5, d.pos.z), always: true, warm: true, k: 0.45, range: 2.2, puzzle: 'p-3f-switch' });
    // 켠 형광등은 차가운 흰빛(T3-63, STYLE 1절). 켜고 끌 때 깜빡임·방 밝기·복도로 새는 빛은 floorWorld 가 lit 을 보고 0.15s에 맞춘다
    const glowMesh = ctx.lightMeshes.get(d.roomId) as THREE.Mesh | undefined;
    if (glowMesh?.isMesh) glowMesh.material = M.tubeGlow;
    ctx.setters.set(d.id, (s) => {
      if (s === 'on') lit.add(d.roomId); else lit.delete(d.roomId);
    });
  }
  const pg = mergeAll(plateGeos);
  if (pg) { const m = new THREE.Mesh(pg, M.props); m.name = 'switch-plates'; m.frustumCulled = false; ctx.group.add(m); }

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
      const dirty = STYLES.map(() => false);
      for (let i = 0; i < leaves.length; i++) {
        const d = tgt[i]! - cur[i]!;
        if (Math.abs(d) < 1e-4) continue;
        cur[i] = cur[i]! + Math.sign(d) * Math.min(Math.abs(d), speedOf(i) * dt);
        writeLeaf(i); dirty[styleOf[i]!] = true;
      }
      meshes.forEach((m, k) => { if (m && dirty[k]) for (const im of [m.body, ...m.extra]) im.instanceMatrix.needsUpdate = true; });
    },
  };
}
