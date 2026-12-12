// 방 종류별 안쪽 꾸미기: 교실(24석·칠판·사물함), 화장실(prefabs.wcRoom), 일반 방, 계단실.
// 모든 모양은 art 모듈의 props·prefabs 부품을 부른다(새 화풍 없음). 책상·의자는 방마다 InstancedMesh.
import * as THREE from 'three';
import { LAYOUT, SEAT } from '@sehwa/shared/constants';
import { classroomSeats } from '@sehwa/shared/layout';
import type { RoomLayout } from '@sehwa/shared/types';
import { PAL } from '../art/palette';
import { box, rbox, paint, at, textTexture } from '../art/geo';
import * as P from '../art/props';
import { wcRoom, slidingWindow } from '../art/prefabs';
import type { Chunk, FloorCtx } from './ctx';
import { T, CEIL_CLASS, CEIL_CORR, CEIL_STAIR } from './dims';
import { rng, hashStr, mergeAll } from './util';

const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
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
      { text: '12/12 (금)', x: 160, y: 70, size: 44, color: 'rgba(240,240,230,0.9)', font: pen },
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

  // 앞벽(서쪽): 칠판·전자칠판·시계
  P.place(b, P.blackboard(), x0, FY, cz);
  P.place(b, P.smartTV(), x0, FY, cz + LAYOUT.SMARTBOARD_DZ);
  P.place(b, P.clock(8 + Math.floor(rnd() * 5), Math.floor(rnd() * 60)), x0, Y(2.45), cz);
  // 교탁: 첫 은신처 '교탁 밑'(레이아웃 hideSpots[0]) 바로 앞, 은신처는 창가 쪽 교탁 뒤 구석
  const podZ = hs[0] ? hs[0].pos.z - 0.95 : cz;
  P.place(b, P.podium(), x0 + 0.98, FY, podZ, Math.PI);
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x0 + 0.98 - 0.33, FY, podZ - 0.58), new THREE.Vector3(x0 + 0.98 + 0.33, Y(1.05), podZ + 0.58)));
  ctx.blobs.push({ x: x0 + 0.98, z: podZ, sx: 1.0, sz: 1.5 });
  // 뒷벽(동쪽): 사물함 2단×15칸, 게시판, 청소도구함(둘째 은신처)
  const lz = cz - 0.4;
  P.place(b, P.classLockers(15, 0.43), x1, FY, lz, Math.PI);
  P.place(b, P.bulletin(5.2, 0.85, hashStr(r.id) % 7 + 1), x1, Y(1.72), lz, Math.PI);
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x1 - 0.47, FY, lz - 3.225), new THREE.Vector3(x1, Y(1.8), lz + 3.225)));
  if (hs[1]) {
    const cabZ = hs[1].pos.z + 0.1;
    P.place(b, P.cleaningCabinet(), x1, FY, cabZ, Math.PI);
    ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x1 - 0.47, FY, cabZ - 0.4), new THREE.Vector3(x1, Y(1.8), cabZ + 0.4)));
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
    else if (kind === 2) P.place(b, P.bag(bagCols[pick(bagCols.length)]!), s.desk.x + 0.04, Y(0.895), s.desk.z + 0.08, (rnd() - 0.5) * 0.6);
    else if (kind === 3) P.place(b, P.gymJacket(), s.chair.x, FY, s.chair.z);
    else P.place(b, P.workbook(), s.desk.x, FY + 0.73, s.desk.z, rnd() * 6);
  }

  // 칠판 글씨(가까이서만 보이는 평면 한 장)
  const bm = getBoardMats()[hashStr(r.id) % 3]!;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.0 * 0.95, 1.2 * 0.95), bm);
  plane.position.set(x0 + 0.025, Y(1.5), cz); plane.rotation.y = Math.PI / 2;
  ch.hi.add(plane);
  // 분필(칠판 받침, 줍기 전)
  const chalk = ctx.floor.objects.find((o) => o.id === `${r.id}-chalk`);
  if (chalk) {
    const cm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, 0.014), new THREE.MeshBasicMaterial({ color: 0xf2f0e8 }));
    cm.position.set(chalk.pos.x, Y(0.9), chalk.pos.z);
    cm.rotation.y = 0.5;
    ch.hi.add(cm);
    ctx.setters.set(chalk.id, (s) => { cm.visible = s === 'present'; });
  }
}

/** 책상·의자 InstancedMesh(상세 hi / 저폴리 lo). 의자 id `${room}-chair${i+1}` 가 쓰러지면 행렬을 바꾼다 */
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
  const setChair = (i: number, fallen: boolean) => {
    const c = chairBase[i]!;
    if (fallen) {
      // 등받이 쪽(+x)으로 쓰러져 바닥에 누운 의자
      q.setFromEuler(e.set(0, c.yaw + 0.5 * (i % 2 ? 1 : -1), -Math.PI / 2, 'YZX'));
      m.compose(new THREE.Vector3(c.x + 0.32, ctx.FY + 0.215, c.z), q, s1);
    } else {
      q.setFromEuler(e.set(0, c.yaw, 0, 'XYZ'));
      m.compose(new THREE.Vector3(c.x, ctx.FY, c.z), q, s1);
    }
    cHi.setMatrixAt(i, m); cLo.setMatrixAt(i, m);
    cHi.instanceMatrix.needsUpdate = true; cLo.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < n; i++) setChair(i, false);
  for (const im of [dHi, cHi, dLo, cLo]) { im.computeBoundingSphere(); im.instanceMatrix.needsUpdate = true; }
  ch.hi.add(dHi, cHi);
  ch.lo.add(dLo, cLo);
  seats.forEach((_, i) => {
    ctx.setters.set(`${r.id}-chair${i + 1}`, (s) => {
      setChair(i, s === 'fallen');
      cHi.computeBoundingSphere(); cLo.computeBoundingSphere();
    });
  });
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
  for (const w of wc.walls) ctx.extraWalls.push(w);
  for (const bx of wc.boxes) ctx.boxes.push(new THREE.Box3(bx.min.clone().setY(FY), bx.max.clone().add(new THREE.Vector3(0, FY, 0))));
  // 바닥·천장 판, 북쪽 벽 높은 가로 창
  const dz = -1.5 - z0;
  ch.batch.add('floorCorr', at(box(x1 - x0, 0.1, dz), (x0 + x1) / 2, FY - 0.06, (z0 - 1.5) / 2));
  ch.batch.add('ceiling', at(box(x1 - x0, 0.12, dz), (x0 + x1) / 2, Y(CEIL_CORR) + 0.06, (z0 - 1.5) / 2));
  const hw = wc.highWindow;
  ctx.addHole(z0, hw[0], hw[1], hw[2], hw[3]);
  P.place(ch.batch, slidingWindow(hw[1] - hw[0], hw[3] - hw[2], 0), (hw[0] + hw[1]) / 2, Y(hw[2]), z0);
  // 거울 간접조명: 이 방이 가까우면 점광 하나(월드 update 가 옮겨 붙인다)
  ctx.lampSpots.push({ roomId: r.id, pos: new THREE.Vector3(wc.light.x, Y(wc.light.y), wc.light.z), always: true });
  // 수전(가운데 세면기) 물줄기 자리: 주둥이 끝 바로 아래
  const ix0 = x0 + T / 2, bz = (-1.5 - 1.35 - 0.4) - 3.1 * 0.5;
  ctx.blobs.push({ x: ix0 + 0.3, z: bz, sx: 1.2, sz: 3.4 });
  ctx.faucetSpots.set(r.id, new THREE.Vector3(ix0 + 0.225, Y(1.03 - 0.09), bz));
}

/** 계단실: 올라가는 계단(서쪽 반)·내려가는 계단(동쪽 반)·층참·난간·창·하늘빛·층 표시판. 벽·천장은 층 공통 벽 생성기가 만든다 */
export function buildStairwell(ctx: FloorCtx, ch: Chunk, rect: { x0: number; x1: number; z0: number; z1: number }, floorLabel: string, up: string, down: string): void {
  const { FY, Y } = ctx;
  const b = ch.batch;
  const { x0, x1, z0: zN } = rect;
  const zS = -1.5;
  const cx = (x0 + x1) / 2;
  const half = (x1 - x0) / 2, rise = 0.16, tread = 0.28, steps = 11;
  // 바닥·천장
  b.add('ceiling', at(box(x1 - x0, 0.12, zS - zN), cx, Y(CEIL_STAIR) + 0.06, (zN + zS) / 2));
  b.add('floorCorr', at(box(x1 - x0, 0.1, 1.0), cx, FY - 0.05, zS - 0.5));
  for (let i = 0; i < steps; i++) {
    const z = zS - 1.0 - tread * (i + 0.5);
    b.add('floorCorr', at(box(half - 0.05, rise * (i + 1), tread), x0 + half / 2, FY + rise * (i + 1) / 2, z));
    b.add('props', at(paint(box(half - 0.05, 0.02, 0.04), 0x4a5058), x0 + half / 2, FY + rise * (i + 1) + 0.005, z + tread / 2 - 0.02));
    b.add('floorCorr', at(box(half - 0.05, 0.12, tread), x1 - half / 2, FY - rise * (i + 1) - 0.06, z));
  }
  b.add('floorCorr', at(box(half - 0.05, rise * steps, 1.6), x0 + half / 2, FY + rise * steps / 2, zS - 1.0 - tread * steps - 0.8));
  // 내려가는 쪽: 단 앞면(챌판)·옆벽·아래 층참을 채워, 바깥 벽돌이 비쳐 보이거나 경사면처럼 뚫려 보이지 않게 한다
  const depth = rise * steps + 0.5, zEnd = zS - 1.0 - tread * steps;
  for (let i = 0; i < steps; i++) {
    const z = zS - 1.0 - tread * i;
    b.add('floorCorr', at(box(half - 0.05, rise, 0.03), x1 - half / 2, FY - rise * (i + 0.5), z));
  }
  b.add('floorCorr', at(box(half - 0.05, 0.12, zEnd - zN), x1 - half / 2, FY - rise * steps - 0.06, (zEnd + zN) / 2));
  for (const wx of [x1, cx]) b.add('wall', at(box(0.1, depth, zS - 1.0 - zN), wx - (wx === x1 ? 0.05 : 0), FY - depth / 2 + 0.02, (zS - 1.0 + zN) / 2));
  b.add('wall', at(box(half, depth, 0.1), x1 - half / 2, FY - depth / 2 + 0.02, zN + 0.05));
  b.add('wall', at(box(half, depth, 0.1), x1 - half / 2, FY - depth / 2 + 0.02, zS - 1.05));
  // 가운데 난간벽 + 손잡이
  b.add('props', at(paint(rbox(0.12, 1.0, 4.6, 0.02), PAL.wall, 0xd8d0c0), cx, Y(0.5), zS - 3.3));
  b.add('metal', at(rbox(0.06, 0.05, 4.6, 0.02), cx, Y(1.03), zS - 3.3));
  ctx.extraWalls.push({ a: { x: x0, z: zS - 1.0 }, b: { x: x1, z: zS - 1.0 } });
  // 층참 창(하늘빛)
  b.add('moonGlow', at(box(1.6, 1.0, 0.02), x0 + half / 2 + 0.2, Y(2.9), zN + T / 2 + 0.01));
  P.place(b, P.windowFrame(1.6, 1.0, 2, [], 0.06), x0 + half / 2 + 0.2, Y(2.4), zN + T / 2 + 0.03);
  // 옅은 하늘빛(위층 창에서 내려오는 빛 흉내): 복도 끝 '빛의 문' 구도
  for (const dz of [1.4, 2.6, 3.8]) {
    ctx.stairGlow.push(new THREE.PlaneGeometry(x1 - x0 - 0.2, 3.4).translate(cx, Y(1.7), zS - dz));
  }
  ctx.stairs.push({ x0, x1, z0: zN, z1: zS, rise, tread, steps, zS: zS - 1.0 });
  // 층 표시판
  const t = textTexture([{ text: floorLabel, x: 128, y: 70, size: 96, color: '#2a2e35' }, { text: `↑ ${up}   ↓ ${down}`, x: 128, y: 170, size: 38, color: '#4a5058' }], 256, 220, '#ecebe6');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, color: 0x74726c, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
  plate.position.set(cx + 1.0 + 0.35, Y(1.6), zS + T / 2 + 0.01);   // 복도 쪽 벽면(+z)
  ch.group.add(plate);
}
