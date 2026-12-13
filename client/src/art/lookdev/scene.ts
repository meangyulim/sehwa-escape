// 기준 장면(T1-0): 3층 2-3 교실 + 앞 복도 + 화장실 문 + 계단실 입구. 실제 좌표는 shared/layout(3F)을 따른다.
// 이 파일은 '보여 주기 위한 조립'이다. 실제 층 생성은 world-builder가 STYLE.md를 보고 복제한다.
import * as THREE from 'three';
import { buildLayout } from '@sehwa/shared/layout';
import type { BuildingDef, RoomLayout, Segment } from '@sehwa/shared/types';
import buildingJson from '../../../../data/building.json';
import type { Art } from '../index';
import { PAL } from '../palette';
import { Batch, holedWall, rbox, box, paint, at, textTexture } from '../geo';
import * as P from '../props';
import { slidingWindow, protrudingSign, signFace, elevatorFront, wcRoom, SIGN } from '../prefabs';
import { contactShadowMaterial, lightPatchMaterial, shaftMaterial } from '../materials';
import { exterior } from './exterior';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const T = 0.18;          // 벽 두께
/** 교실 책상 배치 값(T1-0g): 책상 폭 DW·깊이 DD, 의자 중심이 책상 중심 뒤로 CH, 의자 중심→등받이 끝 CB, 통로 최소 AISLE */
export const DESK = { DW: 0.6, DD: 0.46, CH: 0.17, CB: 0.205, AISLE: 0.92 } as const;
/** 교탁 중심의 앞벽(칠판)으로부터 거리 */
const PODIUM_X = 0.98;
export const CEIL_CLASS = 2.8;
export const CEIL_CORR = 2.65;
const DOOR_H = 2.1;
const WIN_S = [0.85, 2.45] as const;      // 교실 바깥 창 높이 (창턱, 위)
const IWIN = [1.0, 2.25] as const;        // 교실 쪽 복도 미닫이 창 (허리 높이부터, SPACES 복도 v0.2)
const X_MIN = 8, X_MAX = 62;              // 만드는 복도 구간

export interface Lookdev {
  group: THREE.Group;
  floorY: number;
  walls: Segment[];
  boxes: THREE.Box3[];                   // 충돌 상자(책상·교탁 등)
  shadowBox: THREE.Box3;
  roomAt(x: number, z: number): { id: string; type: string };
  room23: RoomLayout;
  update(dt: number, t: number): void;
  /** 품질 단계별 미세 조정: 저품질은 후처리·그림자 맵이 없으니 분필 발광·접지 그림자를 조금 세게 */
  setQuality(high: boolean): void;
  clueLight: THREE.PointLight;
  /** 화장실 거울 간접조명(그림자 없음). 저품질에서는 끈다 */
  wcLight: THREE.PointLight;
  /** 단서 소품의 은은한 호박색 카드(가산). 저품질에서는 점광 대신 이것을 키운다 */
  clueGlow: THREE.MeshBasicMaterial;
  hideStudentAt: THREE.Vector3;
  /** 계단실(모퉁이) 좌표: 교무부장님이 올라오는 길 */
  stair: { x0: number; x1: number; z0: number; z1: number; cx: number; rise: number; tread: number };
  /** 2-3 앞문 x */
  door23: number;
}

interface Blob { p: THREE.Vector3; sx: number; sz: number }

export function buildLookdev(art: Art, scene: THREE.Scene): Lookdev {
  const layout = buildLayout(buildingJson as unknown as BuildingDef);
  const floor = layout.floors.find((f) => f.id === '3F');
  if (!floor) throw new Error('3F missing');
  const FY = floor.y;
  const M = art.materials;
  const group = new THREE.Group(); group.name = 'lookdev';
  const arch = new Batch();          // 건축(벽·바닥·천장)
  const fur = new Batch();           // 가구·소품
  const classes = floor.rooms.filter((r) => r.type === 'classroom' && r.rect.x1 > X_MIN && r.rect.x0 < X_MAX);
  const room23 = classes.find((r) => r.id === '2-3') as RoomLayout;
  const furnished = new Set(['2-2', '2-3', '2-4']);
  const wc = floor.rooms.find((r) => r.type === 'wc' && r.rect.x0 > 20 && r.rect.x0 < 30) as RoomLayout;
  const stair = floor.stairs.find((s) => s.x0 < 20) as { x0: number; x1: number; z0: number; z1: number };
  const extraWalls: Segment[] = [];
  const boxes: THREE.Box3[] = [];
  const blobs: Blob[] = [];
  const shafts: THREE.ShaderMaterial[] = [];
  const Y = (y: number) => FY + y;
  let clueGlow!: THREE.MeshBasicMaterial;
  const chalkMats: THREE.MeshStandardMaterial[] = [];
  const shadowMats: THREE.ShaderMaterial[] = [];

  // ---------- 바닥·천장 ----------
  const xEnd = Math.min(X_MAX + 4, classes[classes.length - 1]!.rect.x1);
  arch.add('floorCorr', at(box(xEnd - X_MIN, 0.1, 3 + T), (X_MIN + xEnd) / 2, FY - 0.05, 0));
  arch.add('ceiling', at(box(xEnd - X_MIN, 0.12, 3), (X_MIN + xEnd) / 2, Y(CEIL_CORR) + 0.06, 0));
  for (const r of classes) {
    const w = r.rect.x1 - r.rect.x0, d = r.rect.z1 - r.rect.z0, cx = (r.rect.x0 + r.rect.x1) / 2, cz = (r.rect.z0 + r.rect.z1) / 2;
    arch.add('floorWood', at(box(w, 0.1, d), cx, FY - 0.05, cz));
    arch.add('ceiling', at(box(w, 0.12, d + T), cx, Y(CEIL_CLASS) + 0.06, cz));
  }

  // ---------- 복도 남쪽 벽 (교실 문·안창) ----------
  const southHoles: [number, number, number, number][] = [];
  const doorXs: { x: number; room: RoomLayout; idx: number }[] = [];
  const iwins: { x0: number; x1: number; room: RoomLayout }[] = [];
  for (const r of classes) {
    r.doors.forEach((d, idx) => { doorXs.push({ x: d.pos.x, room: r, idx }); southHoles.push([d.pos.x - 0.5 - X_MIN, d.pos.x + 0.5 - X_MIN, 0, DOOR_H]); });
    const d1 = r.doors[0]!.pos.x, d2 = r.doors[1]!.pos.x;
    const w0 = d1 + 0.75, w1 = d2 - 0.75;
    iwins.push({ x0: w0, x1: w1, room: r });
    southHoles.push([w0 - X_MIN, w1 - X_MIN, IWIN[0], IWIN[1]]);
  }
  for (const g of holedWall('x', X_MIN, xEnd, 1.5, 0, CEIL_CLASS, T, southHoles)) arch.add('wall', g.translate(0, FY, 0));
  wainscot(arch, 'x', X_MIN, xEnd, 1.5, [-1, 1], southHoles.filter((h) => h[2] < 1.0).map((h) => [h[0] + X_MIN, h[1] + X_MIN]), FY);
  // 교실 쪽 미닫이 창: 아래 2/3은 시트지(반투명), 위는 투명. 반마다 종이 장식 몇 개 (prefabs.slidingWindow)
  iwins.forEach((w, i) => {
    const ww = w.x1 - w.x0, cx = (w.x0 + w.x1) / 2;
    P.place(fur, slidingWindow(ww, IWIN[1] - IWIN[0], 0.62, w.room.id === '2-3' ? 7 : 3 + (i % 3), 11 + i * 7), cx, Y(IWIN[0]), 1.5, Math.PI);
  });

  // 문 (2-3 앞문 열림, 뒷문 반쯤, 나머지 닫힘)
  for (const d of doorXs) {
    const is23 = d.room.id === '2-3';
    const slide = is23 ? (d.idx === 0 ? 0.92 : -0.45) : 0;
    P.place(fur, P.slidingDoor(), d.x + slide, FY, 1.5 + T / 2 + 0.03);
    fur.add('props', at(paint(rbox(1.08, 0.08, T + 0.04, 0.01), PAL.frame), d.x, Y(DOOR_H) + 0.04, 1.5));
    if (!is23) extraWalls.push({ a: { x: d.x - 0.5, z: 1.5 }, b: { x: d.x + 0.5, z: 1.5 } });
    else if (d.idx === 1) extraWalls.push({ a: { x: d.x - 0.5, z: 1.5 }, b: { x: d.x + 0.05, z: 1.5 } });
  }

  // ---------- 복도 북쪽 벽 (바깥 벽: 미닫이 창 줄, 계단 개구부, 화장실 입구, 엘리베이터) ----------
  // SPACES 복도 v0.2: 복도에는 사물함 줄이 없다(사물함은 교실 뒷벽). 본관이 편복도라 북쪽 벽은 대부분 창(PLANNING P-10)
  const stCx = (stair.x0 + stair.x1) / 2;
  const stOpen: [number, number] = [stCx - 1.0, stCx + 1.0];
  const wcDoorX = wc.doors[0]!.pos.x;
  const ELEV = { cx: 11.9, w: 2.6 };
  const NW = { y0: 1.0, y1: 2.3 };
  // 창 줄 구간(벽 기둥 0.25m를 사이에 두고 3.6m 이하로 나눈다). 게시판·잡지 선반 자리(35~38.5, 50.4~52.8)는 벽으로 남긴다
  const runs: [number, number][] = [[X_MIN + 0.4, ELEV.cx - ELEV.w / 2 - 0.35], [stOpen[1] + 0.6, wc.rect.x0 - 0.35], [wc.rect.x1 + 0.35, 34.9], [38.4, 50.3], [52.9, X_MAX - 0.6]];
  const nwins: [number, number][] = [];
  for (const [a0, a1] of runs) {
    const n = Math.max(1, Math.ceil((a1 - a0) / 3.6)), seg = (a1 - a0 - 0.25 * (n - 1)) / n;
    for (let i = 0; i < n; i++) { const w0 = a0 + i * (seg + 0.25); if (seg > 0.8) nwins.push([w0, w0 + seg]); }
  }
  const northHoles: [number, number, number, number][] = [
    [stOpen[0] - X_MIN, stOpen[1] - X_MIN, 0, 2.3],
    [wcDoorX - 0.5 - X_MIN, wcDoorX + 0.5 - X_MIN, 0, DOOR_H],
    ...nwins.map(([a0, a1]) => [a0 - X_MIN, a1 - X_MIN, NW.y0, NW.y1] as [number, number, number, number]),
  ];
  for (const g of holedWall('x', X_MIN, xEnd, -1.5, 0, CEIL_CORR, T, northHoles)) arch.add('wall', g.translate(0, FY, 0));
  wainscot(arch, 'x', X_MIN, xEnd, -1.5, [1], [stOpen, [wcDoorX - 0.5, wcDoorX + 0.5], [ELEV.cx - ELEV.w / 2, ELEV.cx + ELEV.w / 2]], FY);
  // 바깥 창: 투명 유리 미닫이(창밖 = 도로 건너 중학교·고층 아파트, T1-0d) + 창턱
  for (const [a0, a1] of nwins) {
    const ww = a1 - a0, cx = (a0 + a1) / 2;
    P.place(fur, slidingWindow(ww, NW.y1 - NW.y0, 0), cx, Y(NW.y0), -1.5);
    fur.add('props', at(paint(rbox(ww + 0.08, 0.035, T + 0.14, 0.01), 0xd6d0c2), cx, Y(NW.y0) - 0.07, -1.5 + 0.04));
  }
  // 엘리베이터: 스테인리스 문 + 주황색 벽·틀 (prefabs.elevatorFront)
  P.place(fur, elevatorFront(CEIL_CORR), ELEV.cx, FY, -1.5 + T / 2);
  // 화장실 (신식 리모델링, 문짝 없이 꺾여 들어가는 입구, prefabs.wcRoom)
  const wcR = wcRoom(wc.rect, wcDoorX, CEIL_CORR, T);
  P.place(fur, wcR.parts, 0, FY, 0);
  for (const w of wcR.walls) extraWalls.push(w);
  for (const bx of wcR.boxes) boxes.push(new THREE.Box3(bx.min.clone().setY(FY), bx.max.clone().add(new THREE.Vector3(0, FY, 0))));
  {
    const { x0, x1, z0 } = wc.rect, hw = wcR.highWindow;
    for (const x of [x0, x1]) arch.add('wall', at(box(T, CEIL_CORR, -1.5 - z0), x, Y(CEIL_CORR / 2), (z0 - 1.5) / 2));
    for (const g of holedWall('x', x0, x1, z0, 0, CEIL_CORR, T, [[hw[0] - x0, hw[1] - x0, hw[2], hw[3]]])) arch.add('wall', g.translate(0, FY, 0));
    arch.add('floorCorr', at(box(x1 - x0, 0.1, -1.5 - z0), (x0 + x1) / 2, FY - 0.06, (z0 - 1.5) / 2));
    arch.add('ceiling', at(box(x1 - x0, 0.12, -1.5 - z0), (x0 + x1) / 2, Y(CEIL_CORR) + 0.06, (z0 - 1.5) / 2));
    P.place(fur, slidingWindow(hw[1] - hw[0], hw[3] - hw[2], 0), (hw[0] + hw[1]) / 2, Y(hw[2]), z0);
  }
  const wcLight = new THREE.PointLight(0xffe2c0, 1.5, 6.5, 1.2);
  wcLight.position.set(wcR.light.x, Y(wcR.light.y), wcR.light.z);
  group.add(wcLight);
  // 이야기 소품: 화장실 앞에 벗어 둔 실내화 한 켤레(조금 흐트러짐) + 입구 옆 대걸레·물통(청소 당번 흔적)
  P.place(fur, P.slipper(), wcDoorX + 0.62, FY, -1.08, 1.75);
  P.place(fur, P.slipper(), wcDoorX + 0.86, FY, -1.02, 1.35);
  P.place(fur, P.mopBucket(), wcDoorX - 0.95, FY, -1.18, -0.4);
  blobs.push({ p: new THREE.Vector3(wcDoorX - 0.95, FY, -1.18), sx: 0.5, sz: 0.5 });

  // 게시판 + 잡지 선반 (창 줄 사이 벽)
  P.place(fur, P.bulletin(3.2, 1.0, 7), 36.65, Y(1.55), -1.5 + T / 2, -Math.PI / 2);
  P.place(fur, P.bulletin(2.0, 0.9, 3), 51.6, Y(1.5), -1.5 + T / 2, -Math.PI / 2);
  magazineShelf(fur, 36.65, Y(0.45), -1.5 + T / 2);

  // ---------- 교실 칸막이·바깥 벽 ----------
  const xs = [...new Set(classes.flatMap((r) => [r.rect.x0, r.rect.x1]))].sort((a, b) => a - b);
  for (const x of xs) {
    arch.add('wall', at(box(T, CEIL_CLASS, 7.5), x, Y(CEIL_CLASS / 2), 5.25));
    wainscot(arch, 'z', 1.5 + T / 2, 9 - T / 2, x, [-1, 1], [], FY);
  }
  for (const r of classes) {
    const x0 = r.rect.x0, w = r.rect.x1 - r.rect.x0;
    const wins = [0.17, 0.5, 0.83].map((f) => x0 + w * f);
    const holes = wins.map((cx) => [cx - 1.25 - x0, cx + 1.25 - x0, WIN_S[0], WIN_S[1]] as [number, number, number, number]);
    for (const g of holedWall('x', x0, r.rect.x1, 9, 0, CEIL_CLASS, T + 0.1, holes)) arch.add('wall', g.translate(0, FY, 0));
    wainscot(arch, 'x', x0, r.rect.x1, 9, [-1], [], FY, 0.85);
    wins.forEach((cx, i) => {
      P.place(fur, P.windowFrame(2.5, WIN_S[1] - WIN_S[0], 2, [0.62], 0.08), cx, Y(WIN_S[0]), 9);
      fur.add('props', at(paint(rbox(2.6, 0.04, 0.34, 0.012), 0xd6d0c2), cx, Y(WIN_S[0]) - 0.02, 9 - 0.08));   // 창턱
      if (furnished.has(r.id)) {
        // 블라인드: 한 장은 다 올림, 한 장은 반, 한 장은 살을 기울여 내림 (줄무늬 그림자)
        const drop = [0.3, 0.75, 1.3][(i + classes.indexOf(r)) % 3]!;
        const tilt = drop > 1.2 ? 0.5 : 0.12;
        P.place(fur, P.blinds(2.45, drop, tilt), cx, Y(WIN_S[1]) - 0.04, 9 - T / 2 - 0.12);
      }
    });
    if (furnished.has(r.id)) classroomInterior(r);
  }
  // 복도 양 끝 막음 (안개 속)
  arch.add('wall', at(box(T, CEIL_CLASS, 3), X_MIN, Y(CEIL_CLASS / 2), 0));
  arch.add('wall', at(box(T, CEIL_CLASS, 3.2), xEnd, Y(CEIL_CLASS / 2), 0));   // 동쪽 끝: 열려 있으면 하늘(안개 없음)이 밝은 사각형으로 보였다(r2)
  extraWalls.push({ a: { x: X_MIN + 0.2, z: -1.5 }, b: { x: X_MIN + 0.2, z: 1.5 } }, { a: { x: X_MAX - 1, z: -1.5 }, b: { x: X_MAX - 1, z: 1.5 } });

  // ---------- 계단실 ----------
  stairwell();

  // ---------- 북쪽 돌출부(계단실·화장실)의 바깥면: 붉은 벽돌 (SPACES 외부). 복도 창 너머로 보이는 가까운 층 ----------
  {
    const H0 = -0.2, H1 = FY + 12;
    for (const b of [{ x0: stair.x0, x1: stair.x1 }, { x0: wc.rect.x0, x1: wc.rect.x1 }]) {
      const zN = -7.5 - T / 2 - 0.02, zS = -1.5 - T / 2;
      for (const x of [b.x0 - T / 2 - 0.02, b.x1 + T / 2 + 0.02]) fur.add('brick', at(box(0.03, H1 - H0, zS - zN), x, (H0 + H1) / 2, (zN + zS) / 2));
      const hw = b.x0 === wc.rect.x0 ? [b.x0 + 0.8, b.x1 - 1.8] : null;
      if (hw) {
        fur.add('brick', at(box(b.x1 - b.x0 + 0.4, Y(2.0) - H0, 0.03), (b.x0 + b.x1) / 2, (H0 + Y(2.0)) / 2, zN));
        fur.add('brick', at(box(b.x1 - b.x0 + 0.4, H1 - Y(2.45), 0.03), (b.x0 + b.x1) / 2, (Y(2.45) + H1) / 2, zN));
        fur.add('brick', at(box(hw[0]! - b.x0 + 0.2, 0.45, 0.03), (b.x0 - 0.2 + hw[0]!) / 2, Y(2.225), zN));
        fur.add('brick', at(box(b.x1 + 0.2 - hw[1]!, 0.45, 0.03), (hw[1]! + b.x1 + 0.2) / 2, Y(2.225), zN));
      } else fur.add('brick', at(box(b.x1 - b.x0 + 0.4, H1 - H0, 0.03), (b.x0 + b.x1) / 2, (H0 + H1) / 2, zN));
    }
  }

  // ---------- 복도 천장 소품: 꺼진 형광등, 유도등 ----------
  for (let x = X_MIN + 2; x < xEnd - 1; x += 3.2) P.place(fur, P.fluorescent(1.25), x, Y(CEIL_CORR), 0);
  const exits: THREE.Vector3[] = [];
  for (const x of [stCx, stCx + 15, stCx + 30, stCx + 45]) {
    if (x === stCx) {
      P.place(fur, P.exitSign(-1), x, Y(2.42), -1.5 + T / 2 + 0.03, -Math.PI / 2);
      exits.push(new THREE.Vector3(x, Y(2.42), -1.3));
    } else {
      fur.add('props', at(paint(box(0.01, 0.12, 0.01), 0x8a8f96), x, Y(CEIL_CORR) - 0.06, 0.12));
      fur.add('props', at(paint(box(0.01, 0.12, 0.01), 0x8a8f96), x, Y(CEIL_CORR) - 0.06, -0.12));
      P.place(fur, P.exitSign(1), x, Y(CEIL_CORR) - 0.2, 0);
      exits.push(new THREE.Vector3(x, Y(CEIL_CORR) - 0.2, 0));
    }
  }

  // ---------- 반 팻말·화장실 팻말 (한 장의 글자 아틀라스) ----------
  plates();

  // ---------- 달빛 가림막: 지붕(그림자 전용 레이어 1, 카메라에는 안 보임). 벽·천장 이음매로 빛이 새는 것을 막는다 ----------
  const roof = new THREE.Mesh(new THREE.BoxGeometry(xEnd - X_MIN + 4, 0.3, 17), new THREE.MeshBasicMaterial());
  roof.position.set((X_MIN + xEnd) / 2, Y(CEIL_CLASS) + 0.27, 0.5);
  roof.castShadow = true; roof.layers.set(1);
  group.add(roof);
  const northBlock = new THREE.Mesh(new THREE.BoxGeometry(xEnd - X_MIN + 4, 3.2, 0.3), new THREE.MeshBasicMaterial());
  northBlock.position.set((X_MIN + xEnd) / 2, Y(1.6), -1.75);
  northBlock.castShadow = true; northBlock.layers.set(1);
  group.add(northBlock);

  // ---------- 병합 ----------
  const mats = M as unknown as Record<string, THREE.Material>;
  const archGroup = arch.build(mats, { cast: ['wall', 'ceiling', 'wainscot'] });
  group.add(archGroup);
  group.add(fur.build(mats, { cast: ['props', 'board', 'screen', 'metal'] }));

  // ---------- 접지 그림자 (가구 아래, 벽 밑동) ----------
  contactShadows();

  // ---------- 달빛: 바닥 창틀 데칼(저품질 + 그림자 범위 밖 방), 빛줄기 ----------
  const shadowBox = new THREE.Box3(new THREE.Vector3(18.6, FY - 0.3, -2.2), new THREE.Vector3(47.2, Y(3.0), 9.6));
  moonPatches();
  corridorSpill();
  exitGlows(exits);

  // ---------- 바깥 (하늘·달 / 남: 인조잔디 운동장 / 북: 도로·건너편 중·고층 아파트) ----------
  group.add(exterior(FY));

  // ---------- 이야기 소품 단서 발광 ----------
  // 범위 1.7m: 책상 둘레만 데우고 천장(1.75m 위)에는 닿지 않는다
  const clueLight = new THREE.PointLight(PAL.warm, 0.4, 1.7, 1.4);
  clueLight.position.set(room23.rect.x0 + 2.5 + 2 * 1.05, Y(1.05), 4.0);
  group.add(clueLight);

  scene.add(group);

  const walls = floor.walls.filter((w) => Math.max(w.a.x, w.b.x) > X_MIN - 1 && Math.min(w.a.x, w.b.x) < X_MAX + 1).concat(extraWalls);
  const hideStudentAt = new THREE.Vector3(room23.rect.x1 - 0.95, FY, 8.3);   // r2: 책상 줄 뒤에 가려 손이 안 읽혔다 → 창가 통로 쪽으로

  return {
    group, floorY: FY, walls, boxes, shadowBox, room23, clueLight, clueGlow, hideStudentAt, wcLight,
    stair: { ...stair, cx: stCx, rise: 0.16, tread: 0.28 }, door23: room23.doors[0]!.pos.x,
    roomAt(x, z) {
      if (z > 1.5) { const r = classes.find((c) => x >= c.rect.x0 && x <= c.rect.x1); if (r) return { id: r.id, type: r.type }; }
      if (z < -1.5 && x > stair.x0 && x < stair.x1) return { id: 'stair', type: 'corridor' };
      if (z < -1.5 && x > wc.rect.x0 && x < wc.rect.x1) return { id: wc.id, type: 'wc' };
      return { id: 'corridor', type: 'corridor' };
    },
    update(_dt, t) { for (const s of shafts) s.uniforms.uTime!.value = t; },
    setQuality(high) {
      for (const m of chalkMats) m.emissiveIntensity = high ? 0.22 : 0.42;
      for (const m of shadowMats) m.uniforms.uStr!.value = (m.userData.base as number) * (high ? 1 : 1.45);
    },
  };

  // =====================================================================
  function classroomInterior(r: RoomLayout): void {
    const x0 = r.rect.x0 + T / 2, x1 = r.rect.x1 - T / 2, cz = 5.25;
    const main = r.id === '2-3';
    // 앞벽(서쪽): 칠판, 전자칠판, 교탁, 시계
    P.place(fur, P.blackboard(), x0, FY, cz - 0.25);   // 전자칠판 틀과 겹치지 않게(T5-12, world/rooms.ts BOARD_DZ 와 같다)
    P.place(fur, P.smartTV(), x0, FY, cz + 2.75);
    P.place(fur, P.clock(9, 42), x0, Y(2.45), cz - 0.25);
    P.place(fur, P.podium(), x0 + PODIUM_X, FY, cz, Math.PI);
    boxes.push(new THREE.Box3(new THREE.Vector3(x0 + PODIUM_X - 0.33, FY, cz - 0.58), new THREE.Vector3(x0 + PODIUM_X + 0.33, Y(1.05), cz + 0.58)));
    blobs.push({ p: new THREE.Vector3(x0 + PODIUM_X, FY, cz), sx: 1.0, sz: 1.5 });
    // 뒷벽(동쪽): 사물함 2단×15칸, 청소도구함, 게시판
    P.place(fur, P.classLockers(15, 0.43), x1, FY, 4.85, Math.PI);
    P.place(fur, P.cleaningCabinet(), x1, FY, 8.4, Math.PI);
    P.place(fur, P.bulletin(5.2, 0.85, r.id.charCodeAt(2)), x1, Y(1.72), 4.85, Math.PI);
    boxes.push(new THREE.Box3(new THREE.Vector3(x1 - 0.47, FY, 1.6), new THREE.Vector3(x1, Y(1.8), 8.9)));
    // 천장 형광등 (꺼짐)
    for (const fx of [0.3, 0.55, 0.8]) for (const fz of [3.2, 5.25, 7.3]) P.place(fur, P.fluorescent(1.25), r.rect.x0 + (r.rect.x1 - r.rect.x0) * fx, Y(CEIL_CLASS), fz);
    // 책상: 2인 짝 3줄 × 4행 = 24석 (인스턴싱). 통로는 모두 0.9m 이상(T1-0g)
    deskInstances(r, main);
    if (main) {
      // 칠판 낙서 (글자만 캔버스로)
      const pen = "'Nanum Pen Script', 'Gaegu', 'Malgun Gothic', cursive";
      const tex = textTexture([
        { text: '12/12 (금)', x: 160, y: 70, size: 44, color: 'rgba(240,240,230,0.9)', font: pen },
        { text: '수행평가 D-3 !!', x: 640, y: 150, size: 78, color: 'rgba(242,240,232,0.92)', font: pen, rot: -0.04 },
        { text: '야자 끝나고 교무실 들르기', x: 600, y: 250, size: 46, color: 'rgba(255,214,120,0.85)', font: pen, rot: -0.02 },
        { text: '☆', x: 1060, y: 120, size: 70, color: 'rgba(240,240,230,0.7)' },
        { text: '주번: 칠판 지우기', x: 1040, y: 320, size: 34, color: 'rgba(240,240,230,0.6)', font: pen },
      ], 1200, 360);
      // 분필은 어둠 속에서도 읽히게 아주 약하게 스스로 밝힌다(저품질 포함)
      const chalk = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, emissive: 0x9aa4b4, emissiveMap: tex, emissiveIntensity: 0.22 });
      chalkMats.push(chalk);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.0 * 0.95, 1.2 * 0.95), chalk);
      plane.position.set(x0 + 0.025, Y(1.5), cz - 0.25); plane.rotation.y = Math.PI / 2;
      group.add(plane);
    }
  }

  function deskInstances(r: RoomLayout, main: boolean): void {
    // 선생님 피드백 3차(T1-0g): 플레이어(반지름 0.3)가 모든 세로 통로와 앞뒤 줄 사이를 걸어 지나갈 수 있게 실제 빈 폭 0.9m 이상.
    //   책상 0.60×0.46(학생용 표준), 두 개씩 붙인 짝 3줄 × 4행 = 24석. 의자는 야자 뒤 정돈된 상태로 책상 밑에 밀어 넣는다
    //   (의자를 다 빼 두면 9m 교실에 0.9m 줄 간격으로 3행 18석이 최대다).
    //   세로 통로 = 창가·짝 사이·복도 벽 쪽 4개, 가로 통로 = 교탁 앞·줄 사이 3개·사물함 앞. 값은 아래 DESK에서 계산된다.
    const { DW, DD, CH, CB, AISLE } = DESK;
    const x0 = r.rect.x0 + T / 2, x1 = r.rect.x1 - T / 2;
    const zA = 1.5 + T / 2, zB = 9 - T / 2;
    const pairW = DW * 2 + 0.02;
    const za = (zB - zA - pairW * 3) / 4;                      // 세로 통로 폭(4개)
    const front = x0 + PODIUM_X + 0.33 + AISLE;                 // 첫 줄 책상 앞 모서리
    const back = x1 - 0.47 - AISLE;                             // 마지막 줄 의자 등받이 끝 한계
    const unit = DD / 2 + CH + CB;                              // 책상 앞 모서리 → 의자 등받이 끝
    const pitch = (back - front - unit) / 3;                    // 줄 간격
    const n = 24;
    const dm = new THREE.InstancedMesh(P.mergeColored(P.desk()), M.props, n), cm = new THREE.InstancedMesh(P.mergeColored(P.chair()), M.props, n);
    dm.castShadow = cm.castShadow = true; dm.receiveShadow = cm.receiveShadow = true;
    let seed = Math.floor(r.rect.x0 * 137) % 233280;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sD = new THREE.Vector3(DD / 0.5, 1, DW / 0.66), s1 = new THREE.Vector3(1, 1, 1);
    let i = 0;
    const deskPos: THREE.Vector3[] = [];
    for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
      const pair = Math.floor(col / 2), side = col % 2 === 0 ? -1 : 1;
      const pz = zA + za * (pair + 1) + pairW * (pair + 0.5);
      const x = front + DD / 2 + row * pitch + (rnd() - 0.5) * 0.03, z = pz + side * (DW / 2 + 0.01);
      e.set(0, (rnd() - 0.5) * 0.03, 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, FY, z), q, sD); dm.setMatrixAt(i, m);
      deskPos.push(new THREE.Vector3(x, FY, z));
      e.set(0, (rnd() - 0.5) * 0.16, 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x + CH, FY, z + (rnd() - 0.5) * 0.04), q, s1); cm.setMatrixAt(i, m);
      // 충돌: 책상 + 밀어 넣은 의자 한 덩어리 (보이는 만큼 막는다)
      boxes.push(new THREE.Box3(new THREE.Vector3(x - DD / 2 - 0.01, FY, z - DW / 2), new THREE.Vector3(x + CH + CB, Y(0.75), z + DW / 2)));
      blobs.push({ p: new THREE.Vector3(x + 0.12, FY, z), sx: 1.0, sz: 0.9 });
      i++;
    }
    dm.computeBoundingSphere(); cm.computeBoundingSphere();
    group.add(dm, cm);
    if (!main) return;
    // 이야기 소품: 펼친 문제집(단서, 은은한 호박색), 체육복, 물병, 가방
    const d = (row: number, col: number) => deskPos[row * 6 + col]!;
    const wb = d(2, 1);
    P.place(fur, P.workbook(), wb.x, wb.y + 0.73, wb.z, 0.25);
    const gm = M.warmGlow.clone();
    gm.blending = THREE.AdditiveBlending; gm.transparent = true; gm.depthWrite = false; gm.vertexColors = true;
    gm.userData.base = gm.color.clone();
    gm.color.multiplyScalar(0.012);
    clueGlow = gm;
    // 단서 카드: 책상 위 둥근 호박색 번짐(정점색으로 원형 감쇠, 사각 경계 없음)
    const glowCard = new THREE.Mesh(radialPlane(0.9), gm);
    glowCard.position.set(wb.x, wb.y + 0.745, wb.z);
    group.add(glowCard);
    // 쪽지 한 장 (notes.json n3 '퇴근 전 체크리스트 (3/7)'): 문제집 옆에 접힌 채 놓여 있다
    const noteTex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}img/note-paper.webp`);
    noteTex.colorSpace = THREE.SRGBColorSpace;
    const noteG = new THREE.PlaneGeometry(0.15, 0.19).rotateX(-Math.PI / 2);
    const nuv = noteG.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < nuv.count; k++) nuv.setXY(k, 0.03 + nuv.getX(k) * 0.94, 0.03 + nuv.getY(k) * 0.94);
    const note = new THREE.Mesh(noteG, new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.9, emissive: 0x3a2a10, emissiveMap: noteTex, emissiveIntensity: 0.5 }));
    note.position.set(wb.x - 0.08, wb.y + 0.735, wb.z + 0.24); note.rotation.y = -0.5;
    group.add(note);
    const gj = d(3, 3); P.place(fur, P.gymJacket(), gj.x + DESK.CH, FY, gj.z);
    const bt = d(1, 2); P.place(fur, P.bottle(), bt.x - 0.1, bt.y + 0.73, bt.z + 0.18);
    // 가방은 통로로 튀어나오지 않게 책상 위에 세워 둔다(T1-0g: 통로 0.9m)
    for (const [row, col, c, ry] of [[0, 4, 0x2a3550, 0.2], [2, 5, 0x6a4a3a, -0.3], [3, 2, 0x3a3a40, 0.1], [1, 3, 0x7a2a3a, -0.15]] as const) {
      const p = d(row, col); P.place(fur, P.bag(c), p.x + 0.04, Y(0.895), p.z + 0.08, ry);
    }
    const wb2 = d(3, 4); P.place(fur, P.workbook(), wb2.x, wb2.y + 0.73, wb2.z, -0.4);
    // 엎드려 자던 자리: 의자 등받이에 흘러내린 무릎 담요 (STORY B0, 누가 덮어 줬는지는 말하지 않는다)
    const bk = d(1, 0); P.place(fur, P.blanket(0x8a5a6a), bk.x + DESK.CH, FY, bk.z);   // r2: 단서 책상 앞을 가렸다 → 복도 쪽 앞줄로
  }

  function stairwell(): void {
    const x0 = stair.x0, x1 = stair.x1, zN = stair.z0, zS = -1.5;
    // 옆벽·뒷벽
    for (const x of [x0, x1]) arch.add('wall', at(box(T, 3.6, zS - zN), x, Y(1.8), (zN + zS) / 2));
    arch.add('wall', at(box(x1 - x0 + T, 3.6, T), (x0 + x1) / 2, Y(1.8), zN));
    arch.add('ceiling', at(box(x1 - x0, 0.12, zS - zN), (x0 + x1) / 2, Y(3.6), (zN + zS) / 2));
    arch.add('floorCorr', at(box(x1 - x0, 0.1, 1.0), (x0 + x1) / 2, FY - 0.05, zS - 0.5));
    // 올라가는 계단(서쪽 절반) / 내려가는 계단(동쪽 절반)
    const half = (x1 - x0) / 2, rise = 0.16, tread = 0.28;
    for (let i = 0; i < 11; i++) {
      const z = zS - 1.0 - tread * (i + 0.5);
      arch.add('floorCorr', at(box(half - 0.05, rise * (i + 1), tread), x0 + half / 2, FY + rise * (i + 1) / 2, z));
      fur.add('props', at(paint(box(half - 0.05, 0.02, 0.04), 0x4a5058), x0 + half / 2, FY + rise * (i + 1) + 0.005, z + tread / 2 - 0.02));
      arch.add('floorCorr', at(box(half - 0.05, 0.12, tread), x1 - half / 2, FY - rise * (i + 1) - 0.06, z));
    }
    arch.add('floorCorr', at(box(half - 0.05, rise * 11, 1.6), x0 + half / 2, FY + rise * 11 / 2, zS - 1.0 - tread * 11 - 0.8));
    // 가운데 난간벽 + 손잡이
    fur.add('props', at(paint(rbox(0.12, 1.0, 4.6, 0.02), PAL.wall, 0xd8d0c0), (x0 + x1) / 2, Y(0.5), zS - 3.3));
    fur.add('metal', at(rbox(0.06, 0.05, 4.6, 0.02), (x0 + x1) / 2, Y(1.03), zS - 3.3));
    // 층참 창 (하늘빛)
    fur.add('moonGlow', at(box(1.6, 1.0, 0.02), x0 + half / 2 + 0.2, Y(2.9), zN + T / 2 + 0.01));
    P.place(fur, P.windowFrame(1.6, 1.0, 2, [], 0.06), x0 + half / 2 + 0.2, Y(2.4), zN + T / 2 + 0.03);
    extraWalls.push({ a: { x: x0, z: zS - 1.0 }, b: { x: x1, z: zS - 1.0 } });
    // 계단실의 옅은 하늘빛 (위층 창에서 내려오는 빛을 흉내): 복도 끝 '빛의 문' 구도
    const glowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uColor: { value: new THREE.Color(PAL.moon) }, uInt: { value: 0.16 } },
      userData: { base: 0.16 },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0,0.35,vUv.x)*smoothstep(1.0,0.65,vUv.x); float v = pow(clamp(vUv.y,0.0,1.0),1.3); gl_FragColor = vec4(uColor*uInt*sx*v, 1.0); }',
    });
    art.rig.registerSkyGlow(glowMat);
    for (const dz of [1.4, 2.6, 3.8]) {
      const gq = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.2, 3.4), glowMat);
      gq.position.set((x0 + x1) / 2, Y(1.7), zS - dz);
      gq.renderOrder = 3;
      group.add(gq);
    }
    // 계단 옆 층 표시판
    const t = textTexture([{ text: '3F', x: 128, y: 70, size: 96, color: '#2a2e35' }, { text: '↑ 4F   ↓ 2F', x: 128, y: 170, size: 38, color: '#4a5058' }], 256, 220, '#ecebe6');
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, color: 0x74726c }));   // r2: 흰 판이 어두운 벽에서 떠 보였다 → 알베도를 벽 수준으로
    plate.position.set(stOpen[1] + 0.35, Y(1.6), -1.5 + T / 2 + 0.01);
    group.add(plate);
  }

  // 반 팻말·화장실 표지: 문 위에서 복도로 직각으로 튀어나온 양면 판 (P-7 1, prefabs.protrudingSign). 글자는 한 장의 아틀라스
  function plates(): void {
    const labels = classes.map((c) => c.name);
    const rows = labels.length + 1;
    const lines = labels.map((l, i) => ({ text: l, x: 128, y: 64 * i + 32, size: 42, color: '#1a1c20' }));
    lines.push({ text: '화장실', x: 128, y: 64 * labels.length + 32, size: 36, color: '#1a1c20' });
    const tex = textTexture(lines, 256, 64 * rows, '#f4f2ee');
    // 손전등에 하얗게 떠 보이지 않게: 알베도를 낮추고 무광
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, color: 0xbdb9b0 });
    const geos: THREE.BufferGeometry[] = [];
    const sign = (i: number, x: number, y: number, z: number, ry: number) => {
      P.place(fur, protrudingSign(), x, y, z, ry);
      const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
      for (const side of [1, -1] as const) geos.push(signFace(i, rows, side).applyMatrix4(m));
    };
    const y = Y(DOOR_H) + 0.06 + SIGN.h / 2 + 0.05;
    classes.forEach((c, i) => sign(i, c.doors[0]!.pos.x, y, 1.5 - T / 2, Math.PI));
    sign(labels.length, wcDoorX, y, -1.5 + T / 2, 0);
    group.add(new THREE.Mesh(mergeAll(geos), mat));
  }

  // 접지 그림자: 원형(가구 아래) 인스턴스 1회 + 벽 밑동 띠 1회
  function contactShadows(): void {
    const roundMat = contactShadowMaterial(true, 0.5); roundMat.userData.base = 0.5; shadowMats.push(roundMat);
    const round = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), roundMat, blobs.length);
    const m = new THREE.Matrix4();
    blobs.forEach((b, i) => { m.makeScale(b.sx, 1, b.sz).setPosition(b.p.x, FY + 0.004, b.p.z); round.setMatrixAt(i, m); });
    round.renderOrder = 1;
    round.computeBoundingSphere();
    group.add(round);
    // 벽 밑동 띠 (0.45m 폭, 벽 쪽이 진함)
    const strips: THREE.BufferGeometry[] = [];
    const strip = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
      const wdt = 0.45;
      const g = new THREE.BufferGeometry();
      const p = [x0, FY + 0.003, z0, x1, FY + 0.003, z1, x1 + nx * wdt, FY + 0.003, z1 + nz * wdt, x0 + nx * wdt, FY + 0.003, z0 + nz * wdt];
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 2, 1, 0, 3, 2]);
      strips.push(g);
    };
    const e = T / 2;
    strip(X_MIN, 1.5 - e, xEnd, 1.5 - e, 0, -1);
    strip(X_MIN, -1.5 + e, xEnd, -1.5 + e, 0, 1);
    for (const r of classes) {
      strip(r.rect.x0, 1.5 + e, r.rect.x1, 1.5 + e, 0, 1);
      strip(r.rect.x0, 9 - e - 0.05, r.rect.x1, 9 - e - 0.05, 0, -1);
      strip(r.rect.x0 + e, 1.5, r.rect.x0 + e, 9, 1, 0);
      strip(r.rect.x1 - e, 1.5, r.rect.x1 - e, 9, -1, 0);
    }
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2) * 0.55; gl_FragColor = vec4(0.012,0.02,0.04,a); }',
    });
    const sMesh = new THREE.Mesh(mergeAll(strips), sm);
    sMesh.renderOrder = 1;
    group.add(sMesh);
  }

  // 창틀 바닥 빛 + 빛줄기: 정점은 창 모서리, 셰이더가 지금 빛 방향(해·달)으로 바닥에 내린다(시간대마다 길이가 바뀐다)
  function moonPatches(): void {
    const plane = FY + 0.006;
    const patchGeos: { g: THREE.BufferGeometry; inShadow: boolean }[] = [];
    const shaftGeos: THREE.BufferGeometry[] = [];
    const quad = (pts: THREE.Vector3[], reach: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x, v.y, v.z]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setAttribute('aReach', new THREE.Float32BufferAttribute(reach, 1));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    };
    for (const r of classes) {
      const x0 = r.rect.x0, w = r.rect.x1 - r.rect.x0;
      const depth = r.rect.z1 - r.rect.z0 - T - 0.1;            // 창에서 맞은편 벽까지
      const inShadow = r.rect.x0 >= shadowBox.min.x - 0.5 && r.rect.x1 <= shadowBox.max.x + 0.5;
      for (const f of [0.17, 0.5, 0.83]) {
        const cx = x0 + w * f;
        const wx0 = cx - 1.2, wx1 = cx + 1.2, wy0 = Y(WIN_S[0] + 0.04), wy1 = Y(WIN_S[1] - 0.04), wz = 9 - T / 2 - 0.05;
        const top = [new THREE.Vector3(wx0, wy0, wz), new THREE.Vector3(wx1, wy0, wz), new THREE.Vector3(wx1, wy1, wz), new THREE.Vector3(wx0, wy1, wz)];
        patchGeos.push({ g: quad(top, [depth, depth, depth, depth]), inShadow });
        // 빛줄기: 창 → 바닥으로 뻗는 평행육면체의 네 옆면 (창 쪽 정점은 그대로, 바닥 쪽만 투영)
        if (inShadow) for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) shaftGeos.push(quad([top[a]!, top[b]!, top[b]!, top[a]!], [0, 0, depth, depth]));
      }
    }
    for (const inShadow of [true, false]) {
      const list = patchGeos.filter((p) => p.inShadow === inShadow).map((p) => p.g);
      if (!list.length) continue;
      const mat = lightPatchMaterial(PAL.moon, 0.55, 2, 2, 0.03, plane);
      mat.userData.base = 0.55; mat.userData.highScale = inShadow ? 0 : 0.8; mat.userData.kind = 'sun';
      art.rig.registerPatch(mat);
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, mat);
      mesh.renderOrder = 2; mesh.frustumCulled = false;
      group.add(mesh);
    }
    const sm = shaftMaterial(PAL.moon, 0.05, plane);
    sm.userData.base = 0.05;
    art.rig.registerShaft(sm);
    shafts.push(sm);
    const shaftMesh = new THREE.Mesh(mergeGeometries(shaftGeos, false)!, sm);
    shaftMesh.renderOrder = 3; shaftMesh.frustumCulled = false;
    group.add(shaftMesh);
  }

  // 복도 바닥에 비친 교실 달빛 (양식화된 반사광): 안창·열린 문 앞에 옅은 푸른 웅덩이
  function corridorSpill(): void {
    const geos: THREE.BufferGeometry[] = [];
    const quad = (x0: number, x1: number, z0: number, z1: number) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, FY + 0.005, (z0 + z1) / 2); geos.push(g);
    };
    for (const w of iwins) quad(w.x0 + 0.1, w.x1 - 0.1, 0.15, 1.42);
    const d0 = room23.doors[0]!.pos.x; quad(d0 - 0.6, d0 + 0.6, -0.4, 1.45);
    quad(stOpen[0] - 0.1, stOpen[1] + 0.1, -1.45, 0.3);          // 계단실에서 새어 나온 하늘빛
    const mat = lightPatchMaterial(PAL.moon, 0.055, 3, 1, 0.24);
    mat.userData.base = 0.055; mat.userData.highScale = 1;
    art.rig.registerPatch(mat);
    const mesh = new THREE.Mesh(mergeAll(geos), mat); mesh.renderOrder = 2;
    group.add(mesh);
  }

  // 유도등 아래 초록 번짐 (바닥, 점광 없이)
  function exitGlows(ps: THREE.Vector3[]): void {
    const geos: THREE.BufferGeometry[] = [];
    for (const p of ps) {
      const g = new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2); g.translate(p.x, FY + 0.007, Math.max(-1.2, Math.min(1.2, p.z))); geos.push(g);
    }
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(PAL.exitGlow) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*0.07*pow(max(0.0,1.0-d),2.2), 1.0); }',
    });
    const mesh = new THREE.Mesh(mergeAll(geos), mat); mesh.renderOrder = 2;
    group.add(mesh);
  }
}

/** 가운데가 진하고 가장자리로 사라지는 원형 평면(정점색 알파 없이 동심원 링 메시로 감쇠). 가산 재질용 */
function radialPlane(r: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 24, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  // 중심 정점만 1, 둘레 0 → 정점색으로 곱해 원형 감쇠
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const v = i === 0 ? 1 : 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const b = new Batch();
  for (const g of gs) b.add('x', g);
  const grp = b.build({ x: new THREE.MeshBasicMaterial() });
  return (grp.children[0] as THREE.Mesh).geometry;
}

/** 벽 하단 나무 패널(1.0m) + 위 몰딩. sides: 벽 중심선에서 어느 쪽(-1/+1)에 붙일지. gaps: 패널을 끊을 구간 */
function wainscot(b: Batch, axis: 'x' | 'z', start: number, end: number, fixed: number, sides: number[], gaps: [number, number][], FY: number, h = 1.0): void {
  const cuts: [number, number][] = [];
  let cur = start;
  for (const [g0, g1] of [...gaps].sort((a, c) => a[0] - c[0])) { if (g0 > cur) cuts.push([cur, g0]); cur = Math.max(cur, g1); }
  if (cur < end) cuts.push([cur, end]);
  for (const s of sides) for (const [a, c] of cuts) {
    const L = c - a, mid = (a + c) / 2, off = fixed + s * (T / 2 + 0.012);
    const panel = axis === 'x' ? box(L, h, 0.024) : box(0.024, h, L);
    const rail = axis === 'x' ? rbox(L, 0.04, 0.05, 0.01) : rbox(0.05, 0.04, L, 0.01);
    if (axis === 'x') { panel.translate(mid, FY + h / 2, off); rail.translate(mid, FY + h + 0.01, off + s * 0.01); }
    else { panel.translate(off, FY + h / 2, mid); rail.translate(off + s * 0.01, FY + h + 0.01, mid); }
    b.add('wainscot', panel); b.add('wainscot', rail);
  }
}

/** 잡지 전시 선반 (벽 부착, 표지가 보이게 비스듬히). 표지는 바랜 단색 (posters-atlas 대기) */
function magazineShelf(b: Batch, x: number, y: number, z: number): void {
  // 위 줄은 로컬(x=벽에서 나오는 방향) 기준으로 만들고 -90도 돌려 북쪽 벽에 붙인다
  const parts: P.Part[] = [{ key: 'props', g: at(paint(rbox(0.04, 0.9, 2.2, 0.01), 0x9a7a58), 0.02, 0.2, 0) }];
  const cols = [0xd8c8a8, 0x8aa4c8, 0xc87a6a, 0xa8c08a, 0xe8dcc8, 0x6a7a9a];
  for (let r = 0; r < 2; r++) {
    parts.push({ key: 'props', g: at(paint(rbox(0.16, 0.03, 2.1, 0.008), 0x8a6a4a), 0.1, r * 0.42 - 0.04, 0) });
    for (let i = 0; i < 5; i++) {
      const g = paint(box(0.012, 0.4, 0.32), cols[(i + r * 3) % cols.length]!);
      g.rotateZ(0.22); g.translate(0.12, r * 0.42 + 0.17, -0.84 + i * 0.42);
      parts.push({ key: 'props', g });
    }
  }
  P.place(b, parts, x, y, z, -Math.PI / 2);
}
