// 방 종류별 안쪽 꾸미기: 교실(24석·칠판·사물함), 화장실(prefabs.wcRoom), 일반 방. 계단실은 stairs.ts, 특별실은 special.ts.
// 모든 모양은 art 모듈의 props·prefabs 부품을 부른다(새 화풍 없음). 책상·의자는 방마다 InstancedMesh.
import * as THREE from 'three';
import { LAYOUT, RULES, SEAT } from '@sehwa/shared/constants';
import { startRoomOf } from '@sehwa/shared/memo';
import { classroomSeats } from '@sehwa/shared/layout';
import type { RoomLayout } from '@sehwa/shared/types';
import { PAL } from '../art/palette';
import { box, rbox, paint, at, textTexture, Batch } from '../art/geo';
import * as P from '../art/props';
import { wcRoom, slidingWindow } from '../art/prefabs';
import { registerDoorHide, registerDoorRig, registerStallDoor } from '../art/stallDoor';
import type { Chunk, FloorCtx } from './ctx';
import { T, CEIL_CLASS, CEIL_CORR } from './dims';
import { rng, hashStr, mergeAll } from './util';
import { BOOK_COLORS, BookBuf } from '../art/books';
import { backpack, drawerBooks, notebooks, pencilCase, seatCushion, tumbler } from './roomKit';

const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
/** 교실 칠판 중심의 z 오프셋(앞벽 가운데 기준). 전자칠판(LAYOUT.SMARTBOARD_DZ)과 틀이 겹치지 않게 */
export const BOARD_DZ = LAYOUT.BOARD_DZ;
/** 첫 퍼즐 '@start' = 조마다 5층 3-N반(shared/memo startRoomOf) */
const START_ROOMS = new Set(Array.from({ length: RULES.MAX_TEAMS }, (_, i) => startRoomOf(i + 1)));
const DESK_LO = new THREE.Color(PAL.desk).multiplyScalar(0.74).getHex();

/** 저폴리 책상(먼 방용, 약 80삼각형): 상판·앞판·다리 4 */
function deskLo(): P.Part[] {
  const p: P.Part[] = [
    part('props', at(paint(box(0.5, 0.04, 0.66), PAL.deskTop), 0, 0.71, 0)),
    part('props', at(paint(box(0.025, 0.34, 0.62), PAL.desk, DESK_LO), -0.235, 0.52, 0)),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(part('props', at(paint(box(0.026, 0.69, 0.026), PAL.metal), sx * 0.21, 0.345, sz * 0.29)));
  return p;
}
/** 저폴리 의자(약 80삼각형): 좌판·등받이·다리 4 */
function chairLo(): P.Part[] {
  const p: P.Part[] = [
    part('props', at(paint(box(0.4, 0.03, 0.4), PAL.desk), 0, 0.43, 0)),
    part('props', at(paint(box(0.025, 0.28, 0.38), PAL.desk, DESK_LO), 0.19, 0.7, 0)),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(part('props', at(paint(box(0.022, 0.42, 0.022), PAL.metal), sx * 0.17, 0.21, sz * 0.17)));
  return p;
}

// 모든 교실이 같은 형상을 공유한다(층마다 한 번만 만든다)
interface SeatGeos { deskHi: THREE.BufferGeometry; chairHi: THREE.BufferGeometry; deskLo: THREE.BufferGeometry; chairLo: THREE.BufferGeometry }
let seatGeos: SeatGeos | null = null;
function getSeatGeos(): SeatGeos {
  seatGeos ??= {
    deskHi: P.mergeColored(P.desk()), chairHi: P.mergeColored(P.chair()),
    deskLo: P.mergeColored(deskLo()), chairLo: P.mergeColored(chairLo()),
  };
  return seatGeos;
}

/** 칠판 낙서 3종(글자만 캔버스로, 분필이 어둠 속에서도 읽히게 아주 약하게 스스로 밝힌다) */
let boardMats: THREE.MeshStandardMaterial[] | null = null;
function getBoardMats(): THREE.MeshStandardMaterial[] {
  if (boardMats) return boardMats;
  const pen = "'Nanum Pen Script', 'Gaegu', 'Malgun Gothic', cursive";
  const mk = (lines: { text: string; x: number; y: number; size: number; color: string; font?: string; rot?: number }[]) => {
    const tex = textTexture(lines, 1200, 360);
    return new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, emissive: 0x9aa4b4, emissiveMap: tex, emissiveIntensity: 0.22 });
  };
  boardMats = [
    mk([
      { text: '11/26 (목)', x: 160, y: 70, size: 44, color: 'rgba(240,240,230,0.9)', font: pen },
      { text: '수행평가 D-3 !!', x: 640, y: 150, size: 78, color: 'rgba(242,240,232,0.92)', font: pen, rot: -0.04 },
      { text: '야자 끝나고 교무실 들르기', x: 600, y: 250, size: 46, color: 'rgba(255,214,120,0.85)', font: pen, rot: -0.02 },
      { text: '주번: 칠판 지우기', x: 1040, y: 320, size: 34, color: 'rgba(240,240,230,0.6)', font: pen },
    ]),
    mk([
      { text: '내일 체육복 지참', x: 500, y: 110, size: 70, color: 'rgba(242,240,232,0.9)', font: pen, rot: 0.03 },
      { text: '청소 당번  3모둠', x: 560, y: 230, size: 52, color: 'rgba(160,210,255,0.8)', font: pen },
      { text: '☆ 급식 맛있었다 ☆', x: 980, y: 320, size: 34, color: 'rgba(240,240,230,0.55)', font: pen },
    ]),
    mk([
      { text: '기말고사 D-14', x: 600, y: 120, size: 84, color: 'rgba(242,240,232,0.92)', font: pen, rot: -0.03 },
      { text: '자리 정리하고 가기!', x: 520, y: 250, size: 48, color: 'rgba(255,214,120,0.8)', font: pen },
      { text: '조회 8:40', x: 1060, y: 60, size: 36, color: 'rgba(240,240,230,0.6)', font: pen },
    ]),
  ];
  return boardMats;
}

/** 교실 한 칸: 칠판·전자칠판·시계·교탁(교탁 밑 은신처)·사물함·청소도구함(은신처)·게시판·형광등·책상 24·소품 */
export function buildClassroom(ctx: FloorCtx, ch: Chunk, r: RoomLayout): void {
  const { FY, Y } = ctx;
  const b = ch.inner;
  const x0 = r.rect.x0 + T / 2, x1 = r.rect.x1 - T / 2;
  const cz = (r.rect.z0 + r.rect.z1) / 2;
  const rnd = rng(hashStr(r.id));
  const hs = ctx.floor.hideSpots.filter((h) => h.roomId === r.id);

  // 앞벽(서쪽): 칠판·전자칠판·시계. 칠판은 BOARD_DZ 만큼 북쪽으로 — 가운데에 두면 +z 틀(2.06)이 전자칠판 틀(2.75−0.83)과 겹쳤다(T5-12)
  const bz = cz + BOARD_DZ;
  P.place(b, P.blackboard(), x0, FY, bz);
  P.place(b, P.smartTV(), x0, FY, cz + LAYOUT.SMARTBOARD_DZ);
  // 전자칠판 받침 장(0.3×0.5, 높이 0.7) — T3-30
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x0, FY, cz + LAYOUT.SMARTBOARD_DZ - 0.25), new THREE.Vector3(x0 + 0.34, Y(0.7), cz + LAYOUT.SMARTBOARD_DZ + 0.25)));
  P.place(b, P.clock(8 + Math.floor(rnd() * 5), Math.floor(rnd() * 60)), x0, Y(2.45), bz);
  // 교탁: 첫 은신처 '교탁 밑'(레이아웃 hideSpots[0]) 바로 앞, 은신처는 창가 쪽 교탁 뒤 구석
  const podZ = hs[0] ? hs[0].pos.z - 0.95 : cz;
  P.place(b, P.podium(), x0 + 0.98, FY, podZ, Math.PI);
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x0 + 0.98 - 0.33, FY, podZ - 0.58), new THREE.Vector3(x0 + 0.98 + 0.33, Y(1.05), podZ + 0.58)));
  ctx.blobs.push({ x: x0 + 0.98, z: podZ, sx: 1.0, sz: 1.5 });
  if (hs[0]) ctx.puzzleSpots.set(`tag|${hs[0].id}`, { x: x0 + 0.98, z: podZ, r: 0, at: { x: x0 + 0.98, h: 1.05, z: podZ } });   // 은신처 꼬리표는 교탁 위에(T5-11)
  // 뒷벽(동쪽): 사물함 2단×15칸, 게시판, 청소도구함(둘째 은신처)
  const lz = cz - 0.4;
  ctx.puzzleSpots.set(`p-5f-locker|${r.id}`, { x: x1 - 0.9, z: lz, r: 2.4, at: { x: x1 - 0.47, h: 0.9, z: lz } });          // 뒷벽 사물함 앞
  P.place(b, P.classLockers(15, 0.43), x1, FY, lz, Math.PI);
  // 시작 교실(3-1~3-6반): 첫 퍼즐 '사물함 자물쇠'의 칸에 번호 자물쇠 + 단서 빛(T5-12). 윗단, 가운데 다섯 칸 중 하나(방마다 다르게)
  if (START_ROOMS.has(r.id)) {
    const col = 5 + (hashStr(r.id) % 5), cw = 0.43, D = 0.45;
    const zl = -15 * cw / 2 + cw * (col + 0.5) + cw / 2 - 0.115;            // 그 칸 손잡이 바로 안쪽(classLockers 로컬, 손잡이 = 끝에서 0.06)
    const yl = 0.1 + 0.03 + 0.45 + (0.45 - 0.05) / 2 + 0.06;               // 윗단 문 가운데 + 손잡이 위
    const pb = new Batch();                      // 따로 만든다: 푼 조에게는 이 메시만 숨긴다(T5-15)
    P.place(pb, P.comboPadlock(), x1 - (D + 0.016), Y(yl), lz - zl, Math.PI);
    const mesh = pb.build(ctx.M);
    ch.innerGroup.add(mesh);
    ctx.puzzleSpots.set(`p-5f-locker|${r.id}`, { x: x1 - 0.95, z: lz - zl, r: 2.2, at: { x: x1 - 0.48, h: yl, z: lz - zl } });   // T5-45: 손 버튼·이름표는 자물쇠 달린 사물함 바로 앞(책상 위 아님)
    const lamp = { roomId: r.id, pos: new THREE.Vector3(x1 - 0.55, Y(0.98), lz - zl), always: true, warm: true, k: 0.45, range: 1.6 };   // 단서 빛(#FFC878)
    ctx.lampSpots.push(lamp);
    ctx.padlocks.set(r.id, { mesh, lamp });
  }
  P.place(b, P.bulletin(5.2, 0.85, hashStr(r.id) % 7 + 1), x1, Y(1.72), lz, Math.PI);
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x1 - 0.47, FY, lz - 3.225), new THREE.Vector3(x1, Y(1.8), lz + 3.225)));
  if (hs[1]) {
    const cabZ = hs[1].pos.z + 0.1;
    P.place(b, P.cleaningCabinet(false), x1, FY, cabZ, Math.PI);
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x1 - 0.47, FY, cabZ - 0.4), new THREE.Vector3(x1, Y(1.8), cabZ + 0.4)));
    // 양문(T3-71): 교무부장님이 여는 장면·드나들 때 돈다. 조작은 art/stallDoor.ts(registerDoorRig), 평소 닫힘(ajar 0)
    const cab = new THREE.Group();
    cab.position.set(x1, FY, cabZ); cab.rotation.y = Math.PI;
    const leaves = ([1, -1] as const).map((side) => {
      const lb = new Batch();
      for (const q of P.cabinetLeaf(side)) lb.add(q.key, q.g);
      const g = new THREE.Group();
      g.add(lb.build(ctx.M));
      g.position.set(0.45, 0, side * P.CAB_LEAF.HINGE);
      g.userData.moves = true;
      cab.add(g);
      return { g, side };
    });
    ch.innerGroup.add(cab);
    registerDoorRig(hs[1].id, (a) => { for (const l of leaves) l.g.rotation.y = -l.side * a; }, 0, P.CAB_LEAF.WIDE);
    registerDoorHide(hs[1].id, (on) => { for (const l of leaves) l.g.visible = !on; });
  }

  // 천장 형광등(꺼짐) + 켜졌을 때 보이는 발광 막대
  const tubeGeos: THREE.BufferGeometry[] = [];
  const w = r.rect.x1 - r.rect.x0, d = r.rect.z1 - r.rect.z0;
  for (const fx of [0.3, 0.55, 0.8]) for (const fz of [0.23, 0.5, 0.77]) {
    const x = r.rect.x0 + w * fx, z = r.rect.z0 + d * fz;
    P.place(b, P.fluorescent(1.25), x, Y(CEIL_CLASS), z);
    tubeGeos.push(box(1.19, 0.012, 0.16).translate(x, Y(CEIL_CLASS) - 0.066, z));
  }
  const tg = mergeAll(tubeGeos);
  if (tg) {
    const m = new THREE.Mesh(tg, ctx.M.wcGlow);
    m.visible = false; m.name = `${r.id}-lightglow`; m.frustumCulled = false;
    ch.innerGroup.add(m);
    ctx.lightMeshes.set(r.id, m);
  }
  ctx.lampSpots.push({ roomId: r.id, pos: new THREE.Vector3((r.rect.x0 + r.rect.x1) / 2 - 0.5, Y(2.35), cz), always: false });

  // 책상·의자 24 (classroomSeats 결과 그대로. 통로 1.05m)
  const seats = classroomSeats(r.rect);
  seatInstances(ctx, ch, r, seats);

  // 책상 위·의자 위 소품(방마다 다르게): 문제집·물병·가방·체육복
  const pick = (n: number) => Math.floor(rnd() * n);
  const bagCols = [0x2a3550, 0x6a4a3a, 0x3a3a40, 0x7a2a3a, 0x3a5a4a];
  for (let k = 0; k < 7 && seats.length; k++) {
    const s = seats[pick(seats.length)]!;
    const kind = pick(5);
    if (kind === 0) P.place(b, P.workbook(), s.desk.x, FY + 0.73, s.desk.z, rnd() * 6);
    else if (kind === 1) P.place(b, P.bottle(), s.desk.x - 0.1, FY + 0.73, s.desk.z + 0.18);
    else if (kind === 2) P.place(b, backpack(bagCols[pick(bagCols.length)]!), s.desk.x + 0.04, FY + 0.731, s.desk.z + 0.08, (rnd() - 0.5) * 0.6);
    else if (kind === 3) P.place(b, P.gymJacket(), s.chair.x, FY, s.chair.z);
    else P.place(b, P.workbook(), s.desk.x, FY + 0.73, s.desk.z, rnd() * 6);
  }
  deskLife(b, FY, seats, hashStr(r.id));

  // 칠판 글씨(가까이서만 보이는 평면 한 장)
  const bm = getBoardMats()[hashStr(r.id) % 3]!;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.0 * 0.95, 1.2 * 0.95), bm);
  plane.position.set(x0 + 0.025, Y(1.5), bz); plane.rotation.y = Math.PI / 2;
  ch.hi.add(plane);
  // 분필(칠판 받침, 줍기 전)
  const chalk = ctx.floor.objects.find((o) => o.id === `${r.id}-chalk`);
  if (chalk) {
    const cm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, 0.014), new THREE.MeshBasicMaterial({ color: 0xf2f0e8 }));
    cm.position.set(chalk.pos.x, Y(0.867), chalk.pos.z);   // T5-24: 받이 윗면(0.86) 위
    cm.rotation.y = 0.5;
    ch.hi.add(cm);
    ctx.setters.set(chalk.id, (s) => { cm.visible = s === 'present'; });
  }
}

/** 책상마다 남은 생활(T5-80): 서랍 속 교과서, 위에 필통·텀블러·공책·책 더미, 의자 방석. 가방은 여기서 늘리지 않는다('가방이 그대로 있는 반' 단서와 헷갈리지 않게) */
function deskLife(b: Batch, FY: number, seats: ReturnType<typeof classroomSeats>, seed: number): void {
  const rnd = rng(seed + 71), one = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!, books = new BookBuf(seed);
  const SOFT = [0xe8a8b4, 0x9ab8d8, 0xb4c89a, 0xe8d08c, 0xc4b0dc, 0x4a5668, 0xf0ece0] as const;
  for (const s of seats) {
    const { x, z } = s.desk;
    if (rnd() < 0.8) drawerBooks(books, x + 0.09, FY + 0.577, z + (rnd() - 0.5) * 0.2, 2 + Math.floor(rnd() * 3));
    if (rnd() < 0.2) P.place(b, seatCushion(one(SOFT)), s.chair.x - 0.01, FY + 0.442, s.chair.z);
    const k = rnd();
    if (k > 0.5) continue;
    const dx = (rnd() - 0.5) * 0.12, dz = (rnd() < 0.5 ? -1 : 1) * (0.12 + rnd() * 0.1), a = (rnd() - 0.5) * 0.7;
    if (k < 0.14) P.place(b, pencilCase(one(SOFT)), x + dx, FY + 0.731, z + dz, a + Math.PI / 2 * Math.floor(rnd() * 2));
    else if (k < 0.24) P.place(b, tumbler(one(SOFT)), x - 0.12, FY + 0.731, z + Math.sign(dz) * 0.24, a);
    else if (k < 0.37) P.place(b, notebooks(one(SOFT), one(SOFT)), x + dx, FY + 0.731, z + dz * 0.7, a);
    else books.pile(x + dx, FY + 0.731, z + dz, 1 + Math.floor(rnd() * 4), BOOK_COLORS, 0.19, 0.26);
  }
  b.add('props', books.geo());
}

/** 책상·의자 InstancedMesh(상세 hi / 저폴리 lo). 의자는 장식(T5-54, 사물 아님) */
function seatInstances(ctx: FloorCtx, ch: Chunk, r: RoomLayout, seats: ReturnType<typeof classroomSeats>): void {
  const g = getSeatGeos();
  const M = ctx.art.materials;
  const n = seats.length;
  if (!n) return;
  const mk = (geo: THREE.BufferGeometry, cast: boolean) => {
    const im = new THREE.InstancedMesh(geo, M.props, n);
    im.castShadow = cast; im.receiveShadow = true;
    return im;
  };
  const dHi = mk(g.deskHi, true), cHi = mk(g.chairHi, false), dLo = mk(g.deskLo, false), cLo = mk(g.chairLo, false);
  const rnd = rng(hashStr(r.id) + 17);
  const sD = new THREE.Vector3(SEAT.DESK_D / 0.5, 1, SEAT.DESK_W / 0.66), s1 = new THREE.Vector3(1, 1, 1);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4();
  const chairBase: { x: number; z: number; yaw: number }[] = [];
  seats.forEach((s, i) => {
    e.set(0, (rnd() - 0.5) * 0.03, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(s.desk.x, ctx.FY, s.desk.z), q, sD);
    dHi.setMatrixAt(i, m); dLo.setMatrixAt(i, m);
    chairBase.push({ x: s.chair.x, z: s.chair.z + (rnd() - 0.5) * 0.04, yaw: (rnd() - 0.5) * 0.16 });
    // 책상+밀어 넣은 의자 한 덩어리 충돌 상자, 접지 그림자
    ctx.boxes.push(new THREE.Box3(
      new THREE.Vector3(s.desk.x - SEAT.DESK_D / 2 - 0.01, ctx.FY, s.desk.z - SEAT.DESK_W / 2),
      new THREE.Vector3(s.chair.x + SEAT.CHAIR_BACK, ctx.Y(0.75), s.desk.z + SEAT.DESK_W / 2)));
    ctx.blobs.push({ x: s.desk.x + 0.12, z: s.desk.z, sx: 1.0, sz: 0.9 });
  });
  // 의자는 장식(T5-54): 넘어뜨리기를 뺐다. 충돌은 위 책상+의자 상자 그대로
  chairBase.forEach((c, i) => {
    q.setFromEuler(e.set(0, c.yaw, 0, 'XYZ'));
    m.compose(new THREE.Vector3(c.x, ctx.FY, c.z), q, s1);
    cHi.setMatrixAt(i, m); cLo.setMatrixAt(i, m);
  });
  for (const im of [dHi, cHi, dLo, cLo]) { im.computeBoundingSphere(); im.instanceMatrix.needsUpdate = true; }
  ch.hi.add(dHi, cHi);
  ch.lo.add(dLo, cLo);
}

/** 일반 방(이름 없는 방·교권보호 상담실 등): 최소한의 가구 */
export function buildGenericRoom(ctx: FloorCtx, ch: Chunk, r: RoomLayout): void {
  const { FY, Y } = ctx;
  const b = ch.inner;
  const { x0, x1, z0, z1 } = r.rect;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const rnd = rng(hashStr(r.id));
  ctx.lampSpots.push({ roomId: r.id, pos: new THREE.Vector3(cx, Y(2.35), cz), always: false });
  const north = z1 <= 0;
  if (north) {
    // 교권보호 상담실: 상담 탁자 + 의자 6 + 책장 + 사물함 한 줄
    const tx = cx, tz = cz;
    b.add('props', at(paint(rbox(2.2, 0.05, 1.0, 0.012), 0xc9a27a, 0xb08a60), tx, Y(0.74), tz));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add('props', at(paint(box(0.05, 0.72, 0.05), PAL.metal), tx + sx * 1.0, Y(0.36), tz + sz * 0.42));
    for (let k = 0; k < 3; k++) for (const side of [-1, 1]) {
      P.place(b, P.chair(), tx - 0.7 + k * 0.7 + (side > 0 ? 0 : 0), FY, tz + side * 0.82, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(tx - 1.15, FY, tz - 0.8), new THREE.Vector3(tx + 1.15, Y(0.8), tz + 0.8)));
    ctx.blobs.push({ x: tx, z: tz, sx: 2.6, sz: 1.8 });
    // 북쪽 벽 책장
    const bz = z0 + T / 2 + 0.2;
    b.add('props', at(paint(rbox(3.4, 2.0, 0.36, 0.015), 0xb08a60, 0x8c6c4a), cx, Y(1.0), bz));
    for (let row = 0; row < 4; row++) for (let i = 0; i < 12; i++) {
      const hgt = 0.26 + rnd() * 0.08;
      b.add('props', at(paint(box(0.06, hgt, 0.22), [0xd8c8a8, 0x8aa4c8, 0xc87a6a, 0xa8c08a, 0x6a7a9a, 0xe8dcc8][Math.floor(rnd() * 6)]!), cx - 1.55 + i * 0.28, Y(0.28 + row * 0.46) + hgt / 2 - 0.1, bz + 0.07));
    }
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(cx - 1.7, FY, bz - 0.2), new THREE.Vector3(cx + 1.7, Y(2.0), bz + 0.2)));
    P.place(b, P.bulletin(2.0, 0.8, 5), x1 - T / 2, Y(1.6), cz, Math.PI);
  } else {
    // 이름 없는 방: 쌓아 둔 책상·의자와 철제 캐비닛(창고 느낌)
    for (let k = 0; k < 3; k++) {
      P.place(b, P.desk(), x0 + T / 2 + 0.6, FY + k * 0.5, z1 - 1.0, Math.PI / 2 + k * 0.05);
      P.place(b, P.chair(), x0 + T / 2 + 0.6 + 0.9, FY + k * 0.3, z1 - 1.0, Math.PI / 2);
    }
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x0 + T / 2 + 0.2, FY, z1 - 1.5), new THREE.Vector3(x0 + T / 2 + 1.5, Y(1.5), z1 - 0.5)));
    ctx.blobs.push({ x: x0 + T / 2 + 0.9, z: z1 - 1.0, sx: 1.8, sz: 1.2 });
    if (x1 - x0 > 5) {
      P.place(b, P.cleaningCabinet(), x1 - T / 2, FY, z1 - 1.0, Math.PI);
      ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x1 - T / 2 - 0.47, FY, z1 - 1.4), new THREE.Vector3(x1 - T / 2, Y(1.8), z1 - 0.6)));
    }
  }
}

/** 화장실 (prefabs.wcRoom 그대로). 문짝 없이 꺾여 들어가는 입구 */
export function buildWc(ctx: FloorCtx, ch: Chunk, r: RoomLayout): void {
  const { FY, Y } = ctx;
  const door = r.doors[0];
  if (!door) return;
  const { x0, x1, z0 } = r.rect;
  const wc = wcRoom(r.rect, door.pos.x, CEIL_CORR, T);
  P.place(ch.inner, wc.parts, 0, FY, 0);
  // 숨는 칸 문(T3-62): 따로 돌리는 메시(경첩 기준 그룹). 조작은 art/stallDoor.ts, 부르는 쪽은 player/hideView.ts
  for (const sd of wc.stallDoors) {
    const b = new Batch();
    for (const sp of sd.parts) b.add(sp.key, sp.g.clone());
    const g = new THREE.Group();
    g.add(b.build(ctx.M));
    g.position.set(sd.x, FY, sd.z);
    ch.innerGroup.add(g);
    registerStallDoor(`${r.id}-h${sd.spot}`, g, sd.ajar);
  }
  for (const w of wc.walls) ctx.extraWalls.push(w);
  for (const bx of wc.boxes) ctx.boxes.push(new THREE.Box3(bx.min.clone().setY(FY), bx.max.clone().add(new THREE.Vector3(0, FY, 0))));
  // 칸 앞 '청소 중' A자 표지(prefabs.wcRoom 의 ax·az 와 같은 식) — T3-30
  {
    const D = (r.rect.z1 - r.rect.z0) - T, ax = x1 - 1.55 - 0.75, az = z0 + T / 2 + D * 0.62;
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(ax - 0.19, FY, az - 0.17), new THREE.Vector3(ax + 0.19, FY + 0.62, az + 0.17)));
  }
  // 바닥·천장 판, 북쪽 벽 높은 가로 창
  const dz = -1.5 - z0;
  ch.batch.add('floorCorr', at(box(x1 - x0, 0.1, dz), (x0 + x1) / 2, FY - 0.06, (z0 - 1.5) / 2));
  ch.batch.add('ceiling', at(box(x1 - x0, 0.12, dz), (x0 + x1) / 2, Y(CEIL_CORR) + 0.06, (z0 - 1.5) / 2));
  const hw = wc.highWindow;
  if (ctx.floor.id !== 'B1') {   // B1 은 창이 없다(Q-7)
    ctx.addHole(z0, hw[0], hw[1], hw[2], hw[3]);
    P.place(ch.batch, slidingWindow(hw[1] - hw[0], hw[3] - hw[2], 1),   // 화장실 창은 전부 젖빛 유리(T5-84)
      (hw[0] + hw[1]) / 2, Y(hw[2]), z0);
  }
  // 거울 간접조명: 이 방이 가까우면 점광 하나(월드 update 가 옮겨 붙인다)
  ctx.lampSpots.push({ roomId: r.id, pos: new THREE.Vector3(wc.light.x, Y(wc.light.y), wc.light.z), always: true });
  // 수전(가운데 세면기) 물줄기 자리: 주둥이 끝 바로 아래
  const ix0 = x0 + T / 2, bz = (-1.5 - 1.35 - 0.4) - 3.1 * 0.5;
  ctx.blobs.push({ x: ix0 + 0.3, z: bz, sx: 1.2, sz: 3.4 });
  ctx.faucetSpots.set(r.id, new THREE.Vector3(ix0 + 0.225, Y(1.03 - 0.09), bz));
}
