// 중앙교무실 = 잡힌 학생 대기 방(T3-5 · T5-17 ⑨ · T5-81). 실제 모습은 SPACES office '중앙교무실 안'(선생님 사진을 글로 옮긴 것)을 따른다:
// 유리문 안쪽 나무 살 벽 둘과 정면 가림벽(파란 네온 표지·출입통제 종이·제출함), 입구·통로 위 짙은 회녹색 막대 천장,
// 콘크리트 무늬 벽과 낮은 장·키 큰 장·탕비 칸, 청회색 칸막이 책상 섬 다섯(앞뒤 두 줄씩: 입구 오른쪽 셋, 왼쪽은 교감실 유리벽까지 둘), 창 전체를 덮는 크림 콤비 블라인드와 긴 선반,
// 가림벽 바로 뒤의 원목 큰 작업대(대기석 8자리가 둘러앉는다, T5-131)와 그 뒤 창 쪽 벽의 TV·빨간 숫자 시계, 가림벽 뒷면의 큰 달력. 교명은 게임 이름(세하), 교표 대신 책 모양 표지.
// 방 가구는 따로 묶어 달빛 그림자를 드리우지 않는다(대기석 8명 + 방이 삼각형 한도 안, STYLE 7절). 충돌은 solid() 만 — 바꾸면 tools/footprints.ts 를 다시 돌린다.
import * as THREE from 'three';
import { Batch, box, rbox, cyl, sphere, paint, at, holedWall } from '../art/geo';
import * as P from '../art/props';
import { PAL } from '../art/palette';
import { CEIL_CLASS, DOOR_H, IWIN, T, WIN_S } from './dims';
import { blk, sq, solid, blob, inst, face, clueLamp, clueBoard, spot, type Rm, type Xf } from './furn';
import { copier, wallTV } from './kit';
import { holdCenter, holdSeatsIn, seatFacing, type HoldSeat } from './hold';
import { partitionGeom } from './partition';
import { mergeAll } from './util';
import { entryDoor, entryEastWindow, entryPanes } from './floor2f';
import {
  blackMicrowave, bookRow, chairBlanket, chairCoat, deskKit, deskUnit, endPanel, flatCart, laminator, monitorOn, officeChair, openCarton, plush, shellChair, shift, shredder, workTable,
} from './officeKit';

const WALNUT = 0x5e4e45, WALNUT_D = 0x42362f, BAFFLE = 0x56635d, BAFFLE_D = 0x343e39;
const CONC = 0xd9d8d3, CONC_D = 0xa8a59d, STONE = 0xe9e5da, DARK = 0x4b4f54;
/** 창 아래 긴 선반의 깊이 */
const SHELF_D = 0.34;
/** 입구 둘레 치수(문 가운데 기준): 살 벽 x = ±SIDE, z 1.32~2.34m 안쪽, 가림벽 = 3.0m 안쪽 */
const SIDE = 1.5, SIDE_Z: [number, number] = [1.32, 2.34], SCREEN_Z = 3.0, SCREEN_HW = 0.82;

// ───────────── 방 안 종이·글자 아틀라스(1024×512, 재질 하나) ─────────────
const AW = 1024, AH = 512;
type Px = readonly [number, number, number, number];   // x, y, w, h (px)
const A = {
  poster: [0, 0, 480, 300], red: [488, 0, 120, 150], blue: [616, 0, 120, 150], time: [744, 0, 272, 388],
  name: [0, 320, 640, 84], lost: [488, 160, 180, 80], notice: [0, 412, 150, 100], label: [160, 412, 150, 60],
} as const satisfies Record<string, Px>;
let signMat: THREE.MeshStandardMaterial | null = null;

function drawSigns(cv: HTMLCanvasElement): void {
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const sans = "'Sehwa Sans', 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif", serif = "'Sehwa Serif', 'Noto Serif KR', 'Batang', serif";
  g.clearRect(0, 0, AW, AH); g.textAlign = 'center'; g.textBaseline = 'middle';
  const paper = ([x, y, w, h]: Px, c = '#f8f7f2') => { g.fillStyle = c; g.fillRect(x + 1, y + 1, w - 2, h - 2); };
  {   // 학생 출입통제(시험 기간): 흰 사람이 빨간 X 뒤에 서 있다
    const [x, y] = A.poster; paper(A.poster);
    const gr = g.createRadialGradient(x + 106, y + 78, 4, x + 116, y + 90, 40); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9bdc2');
    g.fillStyle = gr; g.beginPath(); g.arc(x + 116, y + 84, 28, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + 116, y + 138, 30, 34, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d6dade'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 92, y + 126); g.lineTo(x + 66, y + 158); g.moveTo(x + 140, y + 126); g.lineTo(x + 168, y + 158); g.stroke();
    g.strokeStyle = '#a81f1c'; g.lineWidth = 36; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x + 74, y + 158); g.lineTo(x + 170, y + 278); g.moveTo(x + 170, y + 150); g.lineTo(x + 74, y + 284); g.stroke();
    g.strokeStyle = '#df332c'; g.lineWidth = 28; g.beginPath(); g.moveTo(x + 72, y + 152); g.lineTo(x + 166, y + 272); g.moveTo(x + 168, y + 146); g.lineTo(x + 72, y + 278); g.stroke();
    g.fillStyle = '#d2302a'; g.font = `800 56px ${sans}`; g.fillText('학생', x + 328, y + 58); g.fillText('출입통제', x + 328, y + 120);
    g.fillStyle = '#f6e23a'; g.fillRect(x + 206, y + 166, 252, 104);
    g.fillStyle = '#1d1e21'; g.font = `800 42px ${sans}`; g.fillText('11.17(화)', x + 326, y + 194); g.fillText('~ 12.15(화)', x + 336, y + 243);
  }
  for (const [r, c] of [[A.red, '#c4302a'], [A.blue, '#24509c']] as const) {
    paper(r); g.fillStyle = c; g.font = `900 46px ${serif}`;
    ['출', '입', '통', '제'].forEach((ch, k) => g.fillText(ch, r[0] + 34 + (k % 2) * 52, r[1] + 46 + Math.floor(k / 2) * 62));
  }
  {   // 시험 감독 시간표: 글자 없이 칸·띠·X 만
    const [x, y, w, h] = A.time; paper(A.time);
    g.strokeStyle = '#5a5e64'; g.fillStyle = '#5a5e64'; g.lineWidth = 1.5;
    g.font = `700 13px ${sans}`; g.fillText('시험 시간표', x + 92, y + 32);
    const x0 = x + 18, w0 = w - 36, sec = [48, 154, 254], col = ['#ffffff', '#5da23e', '#e8794e'], fill = ['#fbfbf8', '#e4f0ec', '#fbe6dc'];
    sec.forEach((s, k) => {
      g.fillStyle = fill[k]!; g.fillRect(x0, y + s, w0, 96); g.fillStyle = col[k]!; g.fillRect(x0, y + s, w0, 13); g.strokeRect(x0, y + s, w0, 96);
      g.lineWidth = 0.7;
      for (let c = 1; c < 7; c++) { g.beginPath(); g.moveTo(x0 + (w0 * c) / 7, y + s + 13); g.lineTo(x0 + (w0 * c) / 7, y + s + 96); g.stroke(); }
      g.fillStyle = '#80858c';
      for (let r = 0; r < 8; r++) for (let c = 1; c < 7; c++) if (!(k > 0 && c > 3 && r > 4)) g.fillRect(x0 + (w0 * (c + 0.18)) / 7, y + s + 19 + r * 9.4, (w0 * (0.42 + ((r * 7 + c * 5 + k) % 4) * 0.07)) / 7, 3);
      if (k > 0) { g.beginPath(); g.moveTo(x0 + (w0 * 4) / 7, y + s + 58); g.lineTo(x0 + w0, y + s + 96); g.moveTo(x0 + w0, y + s + 58); g.lineTo(x0 + (w0 * 4) / 7, y + s + 96); g.stroke(); }
      g.lineWidth = 1.5;
    });
    g.fillStyle = '#80858c'; for (let r = 0; r < 2; r++) g.fillRect(x0, y + h - 26 + r * 9, w0 * (0.7 - r * 0.2), 3);
  }
  {   // 가림벽 글자(교명은 게임 이름)
    const [x, y, w, h] = A.name; g.font = `700 60px ${sans}`;
    g.fillStyle = '#6f7378'; g.fillText('세하여자고등학교', x + w / 2 + 3, y + h / 2 + 3); g.fillStyle = '#d9dcde'; g.fillText('세하여자고등학교', x + w / 2, y + h / 2);
  }
  paper(A.lost, '#f2e7b8'); g.fillStyle = '#23252a'; g.font = `800 46px ${sans}`; g.fillText('분실물', A.lost[0] + 90, A.lost[1] + 42);
  {   // 안내 종이(줄글 느낌)
    const [x, y, w] = A.notice; paper(A.notice); g.fillStyle = '#6a6f76';
    for (let r = 0; r < 7; r++) g.fillRect(x + 16, y + 16 + r * 11, (w - 32) * [0.62, 0.95, 0.9, 0.5, 0.66, 0.93, 0.72][r]!, 3);
  }
  paper(A.label, '#2f5fae'); g.fillStyle = '#f4f6fa'; g.font = `700 26px ${sans}`; g.fillText('제출함', A.label[0] + 75, A.label[1] + 31);
}
function signMaterial(): THREE.MeshStandardMaterial {
  if (signMat) return signMat;
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    drawSigns(cv);
    map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts) void Promise.all([fonts.load("900 64px 'Sehwa Serif'", '출입통제'), fonts.load("700 64px 'Sehwa Sans'", '학생 출입통제 세하여자고등학교 분실물 제출함 시험 시간표')]).then(() => { drawSigns(cv); map!.needsUpdate = true; }, () => undefined);
  }
  signMat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: 0xf2f0ea, alphaTest: 0.4 });
  return signMat;
}
/** 아틀라스 한 칸(앞 = ry 0 일 때 +z). w = 폭(m), 높이는 칸 비율 */
function sign([px, py, pw, ph]: Px, w: number, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, (w * ph) / pw), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + pw * uv.getX(i)) / AW, 1 - (py + ph * (1 - uv.getY(i))) / AH);
  return g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
}

// ───────────── 방 ─────────────
interface Plan { dx: number; ep: { x0: number; x1: number }; isl: number[]; /** 테이블 동쪽, 교감실 유리벽까지의 섬들 */ east: number[]; zs: number[]; za: number; zf: number; cols: number[]; shelfX1: number }

/** 교무실 전체. keyBox·brassKey = 퍼즐 소품(special.ts). 물건이 많은 방이라 한 걸음에 몇 ms 씩 나눠 짓는다(층 미리 짓기 중 화면이 멈추지 않게, T5-76) */
export function* buildHoldOffice(room: Rm, puzzle: { keyBox: () => P.Part[]; brassKey: () => P.Part[]; keySign: (rm: Rm, x: number, y: number, z: number) => void }): Generator<void, void, void> {
  const rm: Rm = { ...room, b: new Batch() };
  const seats = holdSeatsIn(rm.r);
  const dx = entryDoor(rm.r)?.x ?? rm.x1 - 5.7;
  // 책상 섬: 마주 보는 2×2 자리씩(12/26 선생님: "책상은 두개씩만 둬도 될듯 사진처럼"). 섬 사이 통로 약 1m, 문 앞(통로 1.3m)과 창 쪽 통로는 비운다. 서쪽 섬들은 테이블 서쪽 의자 앞까지, 동쪽 섬들은 테이블 동쪽 의자부터 교감실 유리벽 앞까지(사진: 테이블 양옆으로 책상)
  const deskX1 = dx - 3.0, e0 = dx + 3.0, e1 = rm.x1 - 0.95, nE = Math.max(1, Math.floor((e1 - e0) / 3.55)), nIsl = Math.max(1, Math.floor((deskX1 - rm.x0 - 0.9) / 3.55)), pitch = (deskX1 - rm.x0 - 0.9) / nIsl;
  const W = rm.r.rect.x1 - rm.r.rect.x0;
  const zf = rm.r.rect.z1 - (T + 0.1) / 2, row = zf - SHELF_D - 0.74;      // 책상은 창 쪽 벽의 선반에 붙고, 다니는 길은 복도 쪽 하나다(사진, 12/26 선생님: "교무실 자리 및 컴터들이 벽쪽으로 붙어야해")
  const p: Plan = {
    dx, ep: entryPanes(dx), za: rm.z0 + 1.3, zf,
    isl: Array.from({ length: nIsl }, (_, i) => rm.x0 + 0.9 + pitch * (i + 0.5)), east: Array.from({ length: nE }, (_, i) => e0 + ((e1 - e0) / nE) * (i + 0.5)), zs: [row - 1.4, row],
    cols: [0.335, 0.665].map((f) => rm.r.rect.x0 + W * f), shelfX1: dx - 2.5,
  };
  const paper: THREE.BufferGeometry[] = [], tubes: THREE.BufferGeometry[] = [], shades: THREE.BufferGeometry[] = [];

  walls(rm, p, paper); yield;
  ceiling(rm, p, seats.length ? { x: dx, z: rm.z0 + 5.0 } : null, tubes); yield;
  entrance(rm, p, paper); yield;
  passage(rm, p, paper); yield;
  yield* desks(rm, p, paper, shades); yield;
  windowWall(rm, p); yield;
  if (seats.length >= 8) { table(rm, p, seats, paper, shades); yield; }

  // ---- 퍼즐: 열쇠함(서쪽 벽) · 달력(가림벽 뒷면: 대기석에서 바로 보인다) ----
  const kz0 = rm.cz - 1.5;
  P.place(rm.b, puzzle.keyBox(), rm.x0 + 0.04, rm.base, kz0);
  P.place(rm.b, puzzle.brassKey(), rm.x0 + 0.02, rm.base + 2.24, kz0 + 0.82); puzzle.keySign(rm, rm.x0 + 0.03, 2.24, kz0);
  spot(rm, `p-2f-keybox|${rm.r.id}`, rm.x0 + 0.8, kz0, 2.2, [rm.x0 + 0.16, 2.42, kz0]);
  clueLamp(rm, 'p-2f-keybox', rm.x0 + 0.7, 1.6, kz0);
  teaCorner(rm); calendar(rm, p, puzzle.brassKey);
  yield;

  const signs = new Batch(); for (const g of paper) signs.add('s', g);
  const sg = signs.build({ s: signMaterial() }, { cast: [] }); sg.name = `${rm.r.id}-signs`;
  rm.ch.innerGroup.add(sg);
  const glow = mergeAll([...tubes, ...shades]);
  if (glow) { const m = new THREE.Mesh(glow, rm.ctx.M.officeGlow); m.name = `${rm.r.id}-warmglow`; rm.ch.innerGroup.add(m); }
  yield;
  rm.ch.innerGroup.add(yield* rm.b.buildSteps(rm.ctx.M as unknown as Record<string, THREE.Material>, { cast: [] }));
  // 점광 자리: 문 안쪽 위(복도에서 다가가면 문 유리·문틈·복도 벽을 물들인다 — 새는 빛) + 서쪽 책상 구역
  for (const d of rm.r.doors) if (Math.abs(d.pos.z - rm.r.rect.z0) < 0.01) rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(d.pos.x + 0.3, rm.base + 1.5, rm.doorZ + rm.sgn * 1.8), always: true, k: 1.4, kOut: 2.6, range: 7, warm: true });
  rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(rm.x0 + rm.w * 0.25, rm.base + 2.45, rm.cz), always: true, k: 1.4, range: 9, warm: true });
}

/** 벽: 복도 쪽·서쪽 끝·막힌 기둥 = 밝은 콘크리트 무늬 판(이음 줄), 걸레받이. 판은 면에서 4mm */
function walls(rm: Rm, p: Plan, paper: THREE.BufferGeometry[]): void {
  const skin = (axis: 'x' | 'z', a: number, b: number, f: number, holes: [number, number, number, number][] = []) => {
    for (const g of holedWall(axis, a, b, f, 0, CEIL_CLASS, 0.004, holes, 0)) rm.b.add('concrete', paint(g.translate(0, rm.base, 0), CONC, 0xc4c2bc));
  };
  const corr = rm.r.doors.filter((q) => Math.abs(q.pos.z - rm.r.rect.z0) < 0.01).map((q) => q.pos.x).sort((a, b) => a - b), d1 = corr[0]!;
  const rel = (x: number) => x - rm.x0, we = entryEastWindow(rm.r, p.dx);
  const holes: [number, number, number, number][] = [
    [rel(p.ep.x0 - 0.06), rel(p.ep.x1 + 0.06), -0.01, DOOR_H + 0.4],
    ...(d1 < p.dx - 1 ? [[rel(d1 - 0.52), rel(d1 + 0.52), -0.01, DOOR_H + 0.02], [rel(d1 + 0.75 - 0.08), rel(p.ep.x0 - 0.25 + 0.08), IWIN[0] - 0.08, IWIN[1] + 0.08]] as [number, number, number, number][] : []),
    ...(we ? [[rel(we[0] - 0.08), rel(we[1] + 0.08), IWIN[0] - 0.08, IWIN[1] + 0.08] as [number, number, number, number]] : []),
  ];
  skin('x', rm.x0, rm.x1, rm.z0 + 0.004, holes);
  skin('z', rm.z0, p.zf, rm.x0 + 0.004);
  const pg = partitionGeom(rm.r);
  if (pg) { skin('z', pg.door[1], pg.pier[1], rm.x1 - 0.004); if (pg.door[0] - pg.zA > 0.05) skin('z', pg.zA, pg.door[0], rm.x1 - 0.004); }
  const base = (x: number, z: number, w: number, d: number) => sq(rm, w, 0.08, d, x, 0, z, 0x83827d);
  let cur = rm.x0;
  for (const [a, b] of [[d1 - 0.5, d1 + 0.5], [p.ep.x0, p.ep.x1], [rm.x1, rm.x1]] as [number, number][]) { if (a - cur > 0.05) base((a + cur) / 2, rm.z0 + 0.008, a - cur, 0.008); cur = b; }
  base(rm.x0 + 0.008, (rm.z0 + p.zf) / 2, 0.008, p.zf - rm.z0);
  // 문 옆 냉난방 조절기 셋 + 스위치판 + 안내 종이(입구 동쪽 벽)
  const ex = p.ep.x1 + 0.95, z = rm.z0 + 0.014;
  for (let k = 0; k < 3; k++) {
    sq(rm, 0.13, 0.11, 0.016, ex - 0.17 + k * 0.17, 1.38, z, 0xf4f4f2); sq(rm, 0.1, 0.05, 0.004, ex - 0.17 + k * 0.17, 1.42, z + 0.009, 0x24443a);
    sq(rm, 0.13, 0.11, 0.012, ex - 0.17 + k * 0.17, 1.24, z, 0xf4f4f2); sq(rm, 0.045, 0.08, 0.004, ex - 0.2 + k * 0.17, 1.255, z + 0.007, 0xdfe0de); sq(rm, 0.045, 0.08, 0.004, ex - 0.14 + k * 0.17, 1.255, z + 0.007, 0xdfe0de);
  }
  paper.push(sign(A.notice, 0.3, ex, rm.base + 1.68, rm.z0 + 0.012));
  // 빨간 소화기
  const fx = p.ep.x1 + 0.26;
  rm.b.add('props', at(paint(cyl(0.075, 0.08, 0.42, 12), 0xc4281f, 0x8f1f18), fx, rm.base + 0.23, rm.z0 + 0.14));
  rm.b.add('props', at(paint(sphere(0.074, 10, 6), 0xc4281f), fx, rm.base + 0.44, rm.z0 + 0.14));
  sq(rm, 0.05, 0.07, 0.1, fx, 0.5, rm.z0 + 0.14, 0x24262b); sq(rm, 0.155, 0.012, 0.155, fx, 0.33, rm.z0 + 0.14, 0xe8c83a);
}

/** 천장: 입구·통로 위 짙은 회녹색 막대 + 긴 일자 LED, 책상 구역은 흰 평천장(들보·줄조명·다운라이트 셋 묶음·원형 에어컨). 보이는 모양만(점광 없음).
 *  밤 = officeGlow(늘 켜짐, 스위치와 무관), 낮 = 그 바로 위 lampTube(형광등과 같은 낮 발광) */
function ceiling(rm: Rm, p: Plan, c: { x: number; z: number } | null, tubes: THREE.BufferGeometry[]): void {
  const CY = rm.base + CEIL_CLASS, add = (g: THREE.BufferGeometry, col: number, bottom?: number) => rm.b.add('props', paint(g, col, bottom));
  const seed = (k: number) => { const v = ((k * 0.618034) % 1) * 0.96 + 0.02; return new THREE.Color(v, v, v); };
  let li = 0;
  // 막대 천장: 통로 전체 + 입구 앞(가림벽까지)
  const bars = (xa: number, xb: number, z0: number, z1: number) => {
    const L = xb - xa, cx = (xa + xb) / 2;
    add(at(box(L, 0.012, z1 - z0), cx, CY - 0.008, (z0 + z1) / 2), BAFFLE_D);
    for (let z = z0 + 0.05; z < z1 - 0.01; z += 0.1) add(at(box(L, 0.12, 0.045), cx, CY - 0.075, z), BAFFLE, BAFFLE_D);
  };
  bars(rm.x0, rm.x1, rm.z0, p.za);
  bars(p.dx - SIDE - 0.2, p.dx + SIDE + 0.2, p.za, rm.z0 + SCREEN_Z + 0.05);
  const led = (x0: number, x1: number, z: number) => {
    const L = x1 - x0, cx = (x0 + x1) / 2;
    add(at(box(L + 0.02, 0.03, 0.06), cx, CY - 0.145, z), 0xdfe0dc);
    rm.b.add('lampTube', at(paint(box(L, 0.004, 0.044), seed(li++)), cx, CY - 0.161, z)); tubes.push(box(L - 0.01, 0.004, 0.04).translate(cx, CY - 0.165, z));
  };
  for (let x = rm.x0 + 0.5, k = 0; x + 2.4 < rm.x1; x += 3.1, k++) led(x, x + 2.4, rm.z0 + (k % 2 ? 0.45 : 0.85));
  led(p.dx - 1.2, p.dx + 0.9, p.za + 0.55); led(p.dx - 0.6, p.dx + 1.3, p.za + 1.15);
  // 막대 천장 끝 마감 띠(흰 평천장과 만나는 단)
  add(at(box(rm.w, 0.16, 0.02), rm.cx, CY - 0.08, p.za + 0.005), 0x39423e);
  // 들보 둘(창 쪽 기둥 자리) + 창 위 단
  for (const x of p.cols) add(at(box(0.55, 0.24, p.zf - p.za - 0.02), x, CY - 0.12, (p.za + p.zf) / 2 + 0.01), 0xf0efeb, 0xdedcd6);
  add(at(box(rm.w, 0.2, 0.3), rm.cx, CY - 0.1, p.zf - 0.15), 0xf0efeb, 0xdedcd6);
  const strip = (x: number, z0: number, z1: number) => {
    const L = z1 - z0, zc = (z0 + z1) / 2;
    add(at(box(0.09, 0.02, L + 0.04), x, CY - 0.01, zc), 0xe8e6e0);
    rm.b.add('lampTube', at(paint(box(0.06, 0.006, L), seed(li++)), x, CY - 0.023, zc)); tubes.push(box(0.055, 0.006, L - 0.01).translate(x, CY - 0.027, zc));
  };
  const three = (x: number, z: number) => {
    for (const k of [-1, 0, 1]) {
      add(at(cyl(0.075, 0.075, 0.012, 12), x + k * 0.19, CY - 0.006, z), 0xf2f1ec);
      rm.b.add('lampTube', at(paint(cyl(0.055, 0.055, 0.006, 12), seed(li++)), x + k * 0.19, CY - 0.014, z)); tubes.push(cyl(0.052, 0.052, 0.004, 12).translate(x + k * 0.19, CY - 0.018, z));
    }
  };
  /** 천장형 원형 에어컨: 네모 판 + 둥근 검은 토출구 + 가운데 흰 뚜껑 */
  const aircon = (x: number, z: number) => {
    add(at(box(0.94, 0.02, 0.94), x, CY - 0.01, z), 0xf4f3ef); add(at(cyl(0.42, 0.44, 0.05, 28), x, CY - 0.04, z), 0xf0efea);
    add(at(cyl(0.385, 0.385, 0.012, 28), x, CY - 0.066, z), 0x24272b); add(at(cyl(0.29, 0.31, 0.05, 24), x, CY - 0.075, z), 0xeceae4, 0xf6f5f0);
  };
  const zMid = (p.za + p.zf) / 2;
  [...p.isl, ...p.east].forEach((x) => strip(x, p.za + 0.45, p.zf - 0.6));
  p.east.slice(1).forEach((x, i) => { const m = (x + p.east[i]!) / 2; three(m, zMid - 1.5); three(m, zMid + 1.3); aircon(m, zMid - 0.1); });
  p.isl.slice(1).forEach((x, i) => { const m = (x + p.isl[i]!) / 2; if (p.cols.every((q) => Math.abs(q - m) > 0.7)) { three(m, zMid - 1.5); three(m, zMid + 1.3); if (i % 2 === 0) aircon(m, zMid - 0.1); } });
  if (c) { strip(c.x - 1.5, c.z - 1.9, c.z + 1.9); strip(c.x + 1.5, c.z - 1.9, c.z + 1.9); three(c.x, c.z - 1.5); three(c.x, c.z + 1.5); aircon(c.x, c.z); }
}

/** 유리문 안쪽: 나무 세로 살 벽 둘(안쪽으로 뻗음) + 정면 가림벽(네온 표지·글자·출입통제 종이·붕어 인형·제출함 책상 둘) */
function entrance(rm: Rm, p: Plan, paper: THREE.BufferGeometry[]): void {
  const CY = rm.base + CEIL_CLASS, H = CEIL_CLASS - 0.14, dx = p.dx;
  const add = (g: THREE.BufferGeometry, c: number, bottom?: number, key = 'props') => rm.b.add(key, paint(g, c, bottom));
  // 양옆 살 벽(문에서 안쪽으로): 살 = 폭 5cm, 깊이 14cm, 간격 10cm
  for (const s of [-1, 1]) {
    const x = dx + s * SIDE, a = rm.z0 + SIDE_Z[0], b = rm.z0 + SIDE_Z[1], m = (a + b) / 2;
    for (let z = a + 0.03; z < b; z += 0.1) add(at(box(0.14, H, 0.05), x, rm.base + H / 2, z), WALNUT, WALNUT_D);
    add(at(box(0.15, 0.04, b - a), x, CY - 0.15, m), WALNUT_D); add(at(box(0.15, 0.03, b - a), x, rm.base + 0.015, m), WALNUT_D);
    solid(rm, x, m, 0.16, b - a, 2.5); blob(rm, x, m, 0.6, b - a + 0.4);
    // 시간표 종이(살 바깥 면에 파란 자석 넷). 들어서는 길에서 보이는 안쪽 면 + 통로에서 보이는 바깥 면
    for (const q of [-1, 1]) {
      const px = x + q * 0.075;
      paper.push(sign(A.time, 0.62, px + q * 0.004, rm.base + 1.5, m - 0.02, q > 0 ? Math.PI / 2 : -Math.PI / 2));
      for (const u of [-1, 1]) for (const v of [-1, 1]) add(at(cyl(0.016, 0.02, 0.02, 8).rotateZ(Math.PI / 2), px + q * 0.014, rm.base + 1.5 + v * 0.42, m - 0.02 + u * 0.29), 0x3246b8);
    }
    // 살 틈에 매단 작은 인형 고리
    add(at(box(0.004, 0.14, 0.004), x - s * 0.085, rm.base + 2.24, m + 0.3), 0xd8c8a0); add(at(sphere(0.045, 7, 5).scale(0.7, 1.1, 1), x - s * 0.09, rm.base + 2.12, m + 0.3), 0xb8773c, 0x8f5626);
  }
  // 정면 가림벽: 살 사이로 안쪽이 비친다(뒤판 없음)
  const sz = rm.z0 + SCREEN_Z, x0 = dx - SCREEN_HW, x1 = dx + SCREEN_HW;
  for (let x = x0 + 0.03; x < x1; x += 0.1) add(at(box(0.05, H, 0.1), x, rm.base + H / 2, sz), WALNUT, WALNUT_D);
  add(at(box(x1 - x0, 0.04, 0.11), dx, CY - 0.15, sz), WALNUT_D); add(at(box(x1 - x0, 0.03, 0.11), dx, rm.base + 0.015, sz), WALNUT_D);
  solid(rm, dx, sz, x1 - x0, 0.14, 2.5); blob(rm, dx, sz, 1.9, 0.6);
  // 둥근 파란 네온 표지(테 + 사람 · 펼친 책). 실제 교표가 아니라 책 모양만
  {
    const y = rm.base + 1.76, z = sz - 0.075, g = (q: THREE.BufferGeometry, c: number) => add(q, c, undefined, 'uiGlow');
    add(at(cyl(0.325, 0.325, 0.04, 32).rotateX(Math.PI / 2), dx, y, z + 0.004), 0x16224a);
    g(at(cyl(0.312, 0.312, 0.004, 32).rotateX(Math.PI / 2), dx, y, z - 0.018), 0x2348d8);
    g(at(new THREE.TorusGeometry(0.312, 0.009, 6, 40), dx, y, z - 0.022), 0x9fc6ff); g(at(new THREE.TorusGeometry(0.268, 0.004, 5, 36), dx, y, z - 0.022), 0x6f9cff);
    g(at(cyl(0.05, 0.05, 0.004, 18).rotateX(Math.PI / 2), dx, y + 0.155, z - 0.022), 0x8fb8ff);
    for (const s of [-1, 1]) {   // 펼친 책: 가운데가 낮은 두 쪽
      const q = new THREE.BufferGeometry();
      const P4 = [[0, 0.045], [s * 0.19, 0.085], [s * 0.19, -0.075], [0, -0.115]] as [number, number][];
      q.setAttribute('position', new THREE.Float32BufferAttribute(P4.flatMap(([a, b]) => [dx + a, y + b, z - 0.0225]), 3));
      q.setAttribute('normal', new THREE.Float32BufferAttribute(P4.flatMap(() => [0, 0, -1]), 3));
      q.setAttribute('uv', new THREE.Float32BufferAttribute(new Array<number>(8).fill(0), 2));
      q.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
      g(q, s > 0 ? 0x7facff : 0x8fb8ff);
    }
  }
  paper.push(sign(A.name, 1.18, dx, rm.base + 1.32, sz - 0.056, Math.PI));
  const PP: [number, number, 0 | 1][] = [[-0.56, 2.16, 0], [0.56, 2.16, 0], [-0.5, 1.86, 1], [0.5, 1.86, 1], [-0.42, 1.56, 0], [0.43, 1.56, 0], [-0.44, 1.12, 1], [0, 1.1, 0], [0.44, 1.12, 1]];
  PP.forEach(([u, y, c], k) => paper.push(sign(c ? A.blue : A.red, 0.21, dx + u, rm.base + y, sz - 0.058, Math.PI, (k % 3 - 1) * 0.03)));
  // 밧줄에 매단 붕어 모양 봉제 인형
  {
    const y = rm.base + 2.2, z = sz - 0.15, F = 0xb9763a, FD = 0x8e5524, R = 0xe9e1cc;
    add(at(cyl(0.012, 0.012, 0.4, 6), dx + 0.02, y + 0.24, z), R); add(at(new THREE.TorusGeometry(0.075, 0.011, 5, 14).scale(0.6, 1, 1), dx + 0.02, y, z), R);
    add(at(sphere(0.1, 12, 8).scale(2.1, 0.72, 0.62), dx - 0.02, y, z), F, FD);
    for (const s of [-1, 1]) add(at(box(0.13, 0.055, 0.035), dx + 0.225, y + s * 0.03, z, 0, 0, s * 0.42), F, FD);
    for (const s of [-1, 1]) for (const k of [0, 1, 2]) add(at(box(0.1, 0.006, 0.004), dx + 0.04 + k * 0.055, y, z - 0.062 + k * 0.004, 0, 0, s * 0.8), R);
    add(at(sphere(0.012, 6, 5), dx - 0.17, y + 0.018, z - 0.04), 0x1c1e22);
  }
  // 학생 책상 둘(흰 상판·연두 테·회색 다리) + 노란 상자 뚜껑 셋 = 학년별 제출함
  const dz = sz - 0.36;
  for (const s of [-1, 1]) {
    const x = dx + s * 0.335;
    sq(rm, 0.65, 0.025, 0.45, x, 0.96, dz, 0xf4f4f0); sq(rm, 0.6, 0.075, 0.4, x, 0.885, dz, 0x9cc43c, 0x86ac2e);
    for (const u of [-1, 1]) { sq(rm, 0.03, 0.9, 0.045, x + u * 0.28, 0.02, dz + 0.1, 0xd4d5d0, 0xa9aba6); sq(rm, 0.035, 0.035, 0.44, x + u * 0.28, 0, dz, 0xb9bbb6); }
    sq(rm, 0.54, 0.03, 0.03, x, 0.3, dz + 0.1, 0xc4c6c1);
  }
  for (const k of [-1, 0, 1]) {
    const x = dx + k * 0.42, Y = 0xd8dc34, YD = 0xb4b81e;
    sq(rm, 0.36, 0.01, 0.28, x, 0.986, dz, 0x9a7a4a);
    for (const u of [-1, 1]) { sq(rm, 0.36, 0.07, 0.008, x, 0.986, dz + u * 0.14, Y, YD); sq(rm, 0.008, 0.07, 0.28, x + u * 0.18, 0.986, dz, Y, YD); }
    sq(rm, 0.29, 0.02 + (k + 1) * 0.012, 0.21, x + 0.01, 0.996, dz, 0xf4f1e8);
    sq(rm, 0.1, 0.07, 0.004, x, 1.05, dz + 0.13, 0xf2e884);
  }
  solid(rm, dx, dz, 1.36, 0.46, 1.0);
}

/** 통로 살림(사진). 들어가서 오른쪽 = 창 아래 낮은 긴 장, 그 끝에 얇은 칸 사물함. 왼쪽 = 방 쪽에 복합기·파쇄기, 검은 벽 뒤로 냉장고·탕비 칸(싱크대)·얇은 칸 사물함이 한 줄, 맞은편 복도 창 아래 낮은 장에 작은 정수기와 찻잔 */
function passage(rm: Rm, p: Plan, paper: THREE.BufferGeometry[]): void {
  const z0 = rm.z0, d1 = rm.r.doors.filter((q) => Math.abs(q.pos.z - rm.r.rect.z0) < 0.01).map((q) => q.pos.x).sort((a, b) => a - b)[0]!;
  const conc = (w: number, h: number, d: number, x: number, y: number, z: number, c = CONC_D, b?: number) => rm.b.add('concrete', at(paint(box(w, h, d), c, b), x, rm.base + y + h / 2, z));
  const D = 0.42, SEAM = 0x5f5d57;
  /** 얇은 칸 사물함: 폭 약 0.32m 세로 줄마다 긴 아래 문 하나와 짧은 위 문 셋, 문마다 흰 이름 칸과 작은 자물쇠. zc·d = 몸통, s = 문이 보는 쪽(+1 창, -1 복도) */
  const lockers = (x0: number, x1: number, zc: number, d: number, s: 1 | -1) => {
    const L = x1 - x0, n = Math.max(2, Math.round(L / 0.32)), w = L / n, F = zc + s * (d / 2 + 0.001), rows = [0.07, 0.95, 1.39, 1.83, 2.27];
    for (let k = 0; k < n; k++) conc(w, 2.3, d, x0 + w * (k + 0.5), 0, zc, [0xb3b0a8, 0xa9a69d, 0xb8b5ad, 0xaeaba3][(k * 3) % 4]!, 0x8b8880);
    for (let k = 0; k <= n; k++) sq(rm, 0.009, 2.2, 0.006, x0 + w * k, 0.07, F, SEAM);
    for (const y of rows) sq(rm, L, 0.009, 0.006, (x0 + x1) / 2, y - 0.0045, F, SEAM);
    sq(rm, L, 0.06, 0.012, (x0 + x1) / 2, 0, F, DARK);
    for (let k = 0; k < n; k++) for (let r = 0; r < 4; r++) {
      const x = x0 + w * k, top = rows[r + 1]!;
      sq(rm, 0.062, 0.1, 0.004, x + 0.055, top - 0.15, F + s * 0.002, 0xf3f2ec); sq(rm, 0.026, 0.026, 0.016, x + w - 0.045, r ? top - 0.24 : 0.62, F + s * 0.006, 0x3a3d42);
    }
  };
  // 문 서쪽 끝(열쇠함 벽 옆)의 장
  const a = rm.x0 + 0.02, b = d1 - 0.72;
  lockers(a, b, z0 + D / 2, D, 1); solid(rm, (a + b) / 2, z0 + D / 2, b - a, D, 2.2);
  // 창 아래 낮은 긴 장: 콘크리트 무늬 문 + 밝은 돌 상판, 위에 흰 종이 가방·서류 봉투·복사지
  {
    const x0 = d1 + 0.8, x1 = p.ep.x0 - 0.3, L = x1 - x0, m = (x0 + x1) / 2, dd = 0.36, n = Math.round(L / 0.9);
    conc(L, 0.8, dd, m, 0, z0 + dd / 2, 0xa39f95, 0x7f7b72); sq(rm, L + 0.02, 0.03, dd + 0.02, m, 0.8, z0 + dd / 2, STONE);
    for (let k = 1; k < n; k++) sq(rm, 0.007, 0.74, 0.004, x0 + (L * k) / n, 0.05, z0 + dd + 0.001, 0x5c5952);
    solid(rm, m, z0 + dd / 2, L, dd, 0.83);
    const zc = z0 + dd / 2;
    for (let k = 0; k < 6; k++) {   // 흰 종이 가방(손잡이 끈)
      const x = x0 + 0.5 + k * 0.36, h = 0.3 + (k % 3) * 0.03;
      rm.b.add('props', at(paint(box(0.27, h, 0.12), 0xf6f5f1, 0xdedcd4), x, rm.base + 0.83 + h / 2, zc - 0.04, (k % 3 - 1) * 0.12)); sq(rm, 0.1, 0.05, 0.006, x, 0.83 + h, zc - 0.04, 0xe4e0d4);
    }
    for (let k = 0; k < 5; k++) for (let q = 0; q <= k % 3; q++) rm.b.add('props', at(paint(box(0.34, 0.022, 0.24), q % 2 ? 0xd8b27c : 0xc89c62), x0 + 3.1 + k * 0.42, rm.base + 0.842 + q * 0.024, zc + 0.02, (k * 7 % 5 - 2) * 0.06));
    for (let k = 0; k < 7; k++) { const col = k % 4, q = Math.floor(k / 4); sq(rm, 0.22, 0.065, 0.3, x0 + 6.0 + col * 0.26 + q * 0.1, 0.83 + q * 0.067, zc, 0xe9e24a, 0xc4bd2c); sq(rm, 0.12, 0.066, 0.302, x0 + 6.0 + col * 0.26 + q * 0.1, 0.83 + q * 0.067, zc, 0xf6f5ee); }
    P.place(rm.b, plush(3), x0 + 5.45, rm.base + 0.83, zc, face(0, 1));
    P.place(rm.b, shift(bookRow(0.7, 211, 0.3), 0, 0, 0), x0 + 7.9, rm.base + 0.83, zc - 0.02, face(0, 1) + Math.PI);
    // 벽걸이 전화(낮은 장 서쪽 끝 위)
    sq(rm, 0.1, 0.2, 0.05, x0 + 0.02 - 0.24, 1.2, z0 + 0.03, 0xece8dc); sq(rm, 0.045, 0.21, 0.05, x0 - 0.26, 1.2, z0 + 0.075, 0xe2ddcf);
  }
  // 들어가서 왼쪽, 방 쪽 한 줄(사진): 검은 대형 복합기 · 베이지 파쇄기 | 검은 벽 | 흰 냉장고 · 탕비 칸 · 얇은 칸 사물함. 앞 = 통로, 뒤 = 책상 쪽 콘크리트 무늬 판
  {
    const zc = p.za + 0.42, fN = face(0, -1);
    let x = p.dx + SIDE + 0.62;
    P.place(rm.b, copier(0.95), x, rm.base, zc, fN);
    sq(rm, 0.99, 0.62, 0.74, x, 0, zc, 0x24272c, 0x17191d); sq(rm, 1.0, 0.14, 0.76, x, 0.9, zc, 0x1f2226); sq(rm, 0.5, 0.05, 0.3, x + 0.1, 1.04, zc + 0.12, 0x2c3036);   // 검은 몸·원고 급지대
    for (const y of [0.16, 0.36]) sq(rm, 0.9, 0.01, 0.004, x, y, zc - 0.372, 0x50565e);
    solid(rm, x, zc, 1.0, 0.76, 1.05); blob(rm, x, zc, 1.3, 1.1);
    paper.push(sign(A.notice, 0.22, x - 0.3, rm.base + 1.043, zc - 0.2, Math.PI, 0, -Math.PI / 2 + 0.01));
    x += 0.76;
    P.place(rm.b, shredder(), x, rm.base, zc - 0.1, 0); solid(rm, x, zc - 0.1, 0.46, 0.4, 0.78);
    // 한 줄의 치수: 앞면 F, 뒷면 B. 천장까지 닿는 붙박이라 위는 콘크리트 무늬로 막는다
    const F = p.za + 0.14, B = F + 0.62, zm = (F + B) / 2, x0 = x + 0.29, xEnd = rm.x1 - 2.0, top = CEIL_CLASS - 0.004;
    if (xEnd - x0 < 4) return;
    const xF = x0 + 0.12, xS = xF + 0.74, xL = xS + 1.7;   // 냉장고 · 탕비 칸 · 사물함이 시작하는 곳
    sq(rm, 0.12, top, B - F + 0.12, x0 + 0.06, 0, zm - 0.06, 0x454950, 0x34373d);   // 검은 벽(복합기 옆, 시간표 종이 한 장)
    paper.push(sign(A.notice, 0.34, x0 - 0.004, rm.base + 1.62, zm - 0.06, -Math.PI / 2));
    conc(xEnd - xF, top - 2.3, B - F + 0.1, (xF + xEnd) / 2, 2.3, zm - 0.05, 0xa29f97, 0x7d7a73);
    conc(xL - xF, 2.3, 0.03, (xF + xL) / 2, 0, B - 0.015, 0xb3b0a8, 0x8f8c84);
    rm.b.add('officeTile', at(paint(box(xEnd - x0, 0.004, 0.17), 0x6e7072), (x0 + xEnd) / 2, rm.base + 0.001, p.za + 0.075));   // 통로 바닥 타일이 장 앞면까지 이어진다
    // 흰 냉장고(쪽지 몇 장)
    const fx = xF + 0.37, fz = F + 0.26;
    sq(rm, 0.66, 1.72, 0.62, fx, 0, fz, 0xf0f1f0, 0xd8dad9); sq(rm, 0.662, 0.012, 0.01, fx, 1.16, fz - 0.31, 0x8f9498); sq(rm, 0.028, 0.34, 0.03, fx + 0.27, 0.78, fz - 0.325, 0xb9bdc0); sq(rm, 0.028, 0.24, 0.03, fx + 0.27, 1.22, fz - 0.325, 0xb9bdc0);
    for (const [u, y, c] of [[-0.1, 1.4, 0xf2d86a], [0.04, 1.36, 0xf0a8bc], [-0.14, 0.98, 0x8fc4e8]] as const) sq(rm, 0.08, 0.08, 0.004, fx + u, y, fz - 0.313, c);
    // 탕비 칸: 상판과 싱크, 흰 뒷벽, 위 장, 종이 수건. 상판 아래 냉장고 쪽은 비워 휴지통 둘을 넣는다
    {
      const L = xL - xS, m = (xS + xL) / 2, dd = 0.54, zq = B - 0.03 - dd / 2, bin = 0.62, sx = xS + 1.1;
      sq(rm, L, 0.04, dd + 0.02, m, 0.82, zq, STONE); conc(L - bin, 0.82, dd, xS + bin + (L - bin) / 2, 0, zq, 0xb3b0a8, 0x8f8c84);
      for (const u of [0, 0.5, 1]) sq(rm, 0.008, 0.76, 0.006, xS + bin + (L - bin) * u, 0.05, zq - dd / 2 - 0.001, SEAM);
      sq(rm, L, 1.44, 0.008, m, 0.86, B - 0.035, 0xf1f0ec);
      conc(L, 0.72, 0.34, m, 1.58, B - 0.2, 0xc2bfb7, 0x9d9a92); for (const u of [1 / 3, 2 / 3]) sq(rm, 0.008, 0.7, 0.004, xS + L * u, 1.59, B - 0.372, SEAM);
      sq(rm, L - 0.2, 0.012, 0.03, m, 1.565, B - 0.3, 0xf6f2e4);
      sq(rm, 0.56, 0.006, 0.36, sx, 0.86, zq, 0x9aa0a5); sq(rm, 0.48, 0.004, 0.28, sx, 0.864, zq, 0x3a4046);
      rm.b.add('metal', at(cyl(0.012, 0.014, 0.26, 7), sx, rm.base + 0.99, B - 0.09)); rm.b.add('metal', at(box(0.02, 0.02, 0.17), sx, rm.base + 1.12, B - 0.165));
      sq(rm, 0.27, 0.36, 0.11, sx + 0.3, 1.12, B - 0.095, 0xf6f6f4, 0xe2e3e1); sq(rm, 0.272, 0.05, 0.004, sx + 0.3, 1.3, B - 0.152, 0x3f9aa6); sq(rm, 0.2, 0.06, 0.01, sx + 0.3, 1.07, B - 0.1, 0xfafaf8);   // 종이 수건
      rm.b.add('props', at(paint(cyl(0.028, 0.032, 0.14, 10), 0x8a78c0), sx - 0.34, rm.base + 0.93, B - 0.14)); sq(rm, 0.05, 0.02, 0.02, sx - 0.35, 1.0, B - 0.14, 0xf0f0ee);   // 손 비누
      P.place(rm.b, blackMicrowave(), xS + 0.36, rm.base + 0.86, B - 0.26, face(0, -1));
      // 파란 큰 휴지통(비닐을 씌운) + 연두 휴지통
      const bz = zq - 0.06, bx0 = xS + 0.2, gx = xS + 0.48;
      rm.b.add('props', at(paint(cyl(0.17, 0.14, 0.5, 14), 0x2a6fc0, 0x1f5494), bx0, rm.base + 0.25, bz)); rm.b.add('props', at(paint(cyl(0.178, 0.178, 0.03, 14), 0xb8d4ec), bx0, rm.base + 0.5, bz)); rm.b.add('props', at(paint(cyl(0.155, 0.155, 0.006, 14), 0x1a2c40), bx0, rm.base + 0.51, bz));
      rm.b.add('props', at(paint(cyl(0.12, 0.1, 0.3, 12), 0x8fc43c, 0x6c9a28), gx, rm.base + 0.15, bz - 0.04)); rm.b.add('props', at(paint(cyl(0.106, 0.106, 0.004, 12), 0x2c3a18), gx, rm.base + 0.299, bz - 0.04));
    }
    lockers(xL, xEnd, zm, B - F, -1);
    // 책상 쪽에서 보이는 뒷면: 큰 판의 이음 줄
    for (let k = 0, n = Math.round((xEnd - xF) / 0.9); k <= n; k++) sq(rm, 0.008, 2.3, 0.004, xF + ((xEnd - xF) * k) / n, 0, B + 0.001, 0x77756e);
    sq(rm, xEnd - x0, 0.08, 0.01, (x0 + xEnd) / 2, 0, B + 0.004, 0x83827d);
    solid(rm, (x0 + xEnd) / 2, (F - 0.05 + B) / 2, xEnd - x0, B - F + 0.05, 2.3); blob(rm, (x0 + xEnd) / 2, zm, xEnd - x0 + 0.4, 1.1);
  }
  // 왼쪽 통로의 복도 창 아래(사진): 콘크리트 무늬 낮은 장 + 돌 상판. 입구 쪽부터 작은 정수기·종이컵·찻잔 쟁반·차 상자, 서류 봉투, 쌓아 둔 복사지 상자
  const we = entryEastWindow(rm.r, p.dx);
  if (we) {
    const x0 = we[0] - 0.12, x1 = we[1] + 0.05, L = x1 - x0, m = (x0 + x1) / 2, dd = 0.32, n = Math.round(L / 0.55), zc = z0 + dd / 2, y = 0.83;
    conc(L, 0.8, dd, m, 0, zc, 0xa39f95, 0x7f7b72); sq(rm, L + 0.02, 0.03, dd + 0.02, m, 0.8, zc, STONE);
    for (let k = 1; k < n; k++) { sq(rm, 0.007, 0.74, 0.004, x0 + (L * k) / n, 0.05, z0 + dd + 0.001, SEAM); sq(rm, 0.02, 0.02, 0.01, x0 + (L * k) / n - 0.05, 0.7, z0 + dd + 0.004, 0x3a3d42); }
    solid(rm, m, zc, L, dd, 0.83);
    const add = (g: THREE.BufferGeometry, c: number, b?: number) => rm.b.add('props', paint(g, c, b)), Y = rm.base + y;
    // 작은 정수기(상판에 올려 두는 것): 흰 몸, 검은 조작판, 물 나오는 곳, 물받이, 파란 불
    const px = x0 + 0.3;
    add(at(box(0.24, 0.44, 0.24), px, Y + 0.22, zc - 0.02), 0xf4f5f5, 0xdadcdd); add(at(box(0.2, 0.1, 0.006), px, Y + 0.37, zc + 0.103), 0x23272c); add(at(box(0.18, 0.2, 0.006), px, Y + 0.19, zc + 0.102), 0xc4c8cb);
    add(at(cyl(0.014, 0.01, 0.05, 8), px, Y + 0.29, zc + 0.125), 0x3a3f45); add(at(box(0.18, 0.025, 0.08), px, Y + 0.0125, zc + 0.12), 0x4b5056);
    rm.b.add('moonGlow', at(box(0.05, 0.012, 0.004), px - 0.04, Y + 0.38, zc + 0.108));
    add(at(cyl(0.032, 0.026, 0.075, 10), px, Y + 0.0625, zc + 0.12), 0xf7f6f0);   // 받쳐 둔 종이컵
    for (let k = 0; k < 7; k++) add(at(cyl(0.036, 0.034, 0.018, 10), px + 0.23, Y + 0.06 + k * 0.022, zc), k % 2 ? 0xf4f2ea : 0xe6e2d6);   // 포개 둔 종이컵
    add(at(cyl(0.026, 0.026, 0.06, 10), px + 0.23, Y + 0.03, zc), 0xf4f2ea);
    add(at(box(0.4, 0.014, 0.24), px + 0.62, Y + 0.007, zc), 0x8a5f3c, 0x6d4a2e);
    for (let k = 0; k < 4; k++) { const mx = px + 0.5 + (k % 2) * 0.13, mz = zc - 0.05 + Math.floor(k / 2) * 0.11; add(at(cyl(0.037, 0.033, 0.08, 12), mx, Y + 0.054, mz), [0xf1e6d2, 0x7f9fd0, 0xe8c66a, 0xc9705a][k]!); add(at(cyl(0.031, 0.031, 0.003, 12), mx, Y + 0.0935, mz), 0x3b2417); }
    add(at(box(0.09, 0.13, 0.16), px + 0.77, Y + 0.079, zc), 0xe9b83a, 0xc8962a); add(at(box(0.2, 0.11, 0.13), px + 1.0, Y + 0.055, zc - 0.05), 0x4f7f52, 0x3c6340); add(at(box(0.16, 0.08, 0.12), px + 1.02, Y + 0.15, zc - 0.05), 0xb5533f, 0x8f3f30);   // 커피 믹스·차 상자
    for (let k = 0; k < 5; k++) for (let q = 0; q <= k % 3; q++) add(at(box(0.33, 0.02, 0.23), x0 + 1.95 + k * 0.4, Y + 0.012 + q * 0.022, zc + 0.01, (k * 7 % 5 - 2) * 0.05), q % 2 ? 0xd8b27c : 0xc89c62);
    // 복사지 상자(흰 상자 + 연두 띠)
    for (const [u, h] of [[0.26, 4], [0.68, 2]] as const) for (let q = 0; q < h; q++) { const bx = x1 - u + (q % 2) * 0.02; sq(rm, 0.36, 0.2, 0.25, bx, y + q * 0.205, zc - 0.01, 0xf2f1ea, 0xdedcd2); sq(rm, 0.362, 0.06, 0.252, bx, y + 0.14 + q * 0.205, zc - 0.01, 0xd5db3c, 0xb2b82c); }
  }
}
/** 책상 섬: 자리 24, 섬 끝 칸막이, 책상마다 다른 살림, 겉옷 걸린 의자, 켜 둔 모니터 몇 대, 손수레·상자 */
function* desks(rm: Rm, p: Plan, paper: THREE.BufferGeometry[], shades: THREE.BufferGeometry[]): Generator<void, void, void> {
  const { isl, zs } = p, xfs: Required<Xf>[] = [];
  const all = [...isl, ...p.east], za = zs[0]! - 0.725, zb = zs[zs.length - 1]! + 0.725, zm = (za + zb) / 2;
  for (const xp of all) {
    for (const z of zs) for (const s of [0, 1]) xfs.push({ x: xp + (s ? -0.35 : 0.35), y: rm.base, z, ry: s ? Math.PI : 0 });
    solid(rm, xp, zm, 1.5, zb - za + 0.05, 1.3); blob(rm, xp, zm, 2.4, zb - za + 0.65);
  }
  inst(rm, deskUnit(false, 0, true), xfs.filter((_, k) => k % 3 !== 1)); inst(rm, deskUnit(false, 1, true), xfs.filter((_, k) => k % 3 === 1));
  yield;
  // 의자: 자리마다 조금씩 돌아가 있다(회색 방석 / 파란 방석)
  const local = (t: Required<Xf>, lx: number, lz: number): [number, number] => { const s = Math.cos(t.ry) > 0 ? 1 : -1; return [t.x + s * lx, t.z + s * lz]; };
  const chairs = xfs.map((t, k) => { const [x, z] = local(t, 0.6 + (k % 4) * 0.02, 0.1 + rm.rnd() * 0.1); return { x, y: rm.base, z, ry: t.ry + (rm.rnd() - 0.5) * 0.9 }; });
  inst(rm, officeChair(), chairs.filter((_, k) => k % 5 !== 2 && k % 5 !== 4)); inst(rm, officeChair(0x2f6d9c), chairs.filter((_, k) => k % 5 === 2 || k % 5 === 4));
  // 바퀴 달린 책상 의자는 막지 않는다(T5-94): 책상과 5~15cm 틈으로 서른 개가 늘어서 몸이 계속 걸렸다(12/23 선생님). 대기석 여덟 자리와 책상은 그대로 막는다
  yield;
  // 겉옷 몇 벌, 책상마다 다른 살림(방 묶음 한 메시에 합친다 — 그리기 횟수를 늘리지 않는다)
  chairs.forEach((t, k) => { if (k % 9 === 3 || k % 11 === 6) P.place(rm.b, k % 9 === 3 ? chairCoat(0x24262b, 0x17181c) : chairCoat(0xe9dcc0, 0xc9b994), t.x, t.y, t.z, t.ry); });
  const skip = (isl.length - 1) * zs.length * 2;   // 전자레인지·라미네이터가 있는 자리(입구에서 가장 가까운 섬, 통로 쪽)
  const kits = Array.from({ length: 12 }, (_, n) => deskKit(n));
  yield;
  xfs.forEach((t, k) => { if (k !== skip) P.place(rm.b, kits[(k * 5 + Math.floor(k / 6)) % 12]!, t.x, t.y, t.z, t.ry); });
  yield;
  // 켜 둔 화면: 늦게까지 남은 자리 셋(책상 배치 v = k%3===1)
  for (const [k, m, kind] of [[1, 0, 'dash'], [1, 1, 'doc'], [6, 0, 'desk'], [10, 1, 'doc'], [13, 0, 'desk'], [16, 0, 'desk'], [16, 1, 'doc'], [19, 0, 'desk']] as const) {
    const t = xfs[k]; if (t) P.place(rm.b, monitorOn(k % 3 === 1 ? 1 : 0, m, kind), t.x, t.y, t.z, t.ry);
  }
  // 섬 끝 칸막이(통로 쪽 · 창 쪽, 두 짝씩)
  const ends: Xf[] = [];
  for (const xp of all) for (const z of [za, zb]) for (const s of [-1, 1]) ends.push({ x: xp + s * 0.37, y: rm.base, z });
  inst(rm, endPanel(), ends);
  const zEnd = za - 0.017, last = isl[isl.length - 1]!;
  // 통로 쪽에 붙은 종이: 입구에 가장 가까운 섬 = 학생 출입통제(시험 기간), 나머지 = 시간표·파란 이름표
  const zPost = za - 0.028;      // 큰 종이는 칸막이 두 짝에 걸치므로 가운데 기둥(반 두께 0.025) 앞에 붙인다: 뒤에 있으면 기둥이 글자를 가른다
  paper.push(sign(A.poster, 0.88, last, rm.base + 1.0, zPost, Math.PI));
  for (const u of [-1, 1]) for (const v of [-1, 1]) rm.b.add('props', at(paint(cyl(0.012, 0.012, 0.012, 7).rotateX(Math.PI / 2), 0x30343a), last + u * 0.42, rm.base + 1.0 + v * 0.255, zPost - 0.006));
  isl.forEach((xp, i) => { sq(rm, 0.15, 0.055, 0.004, xp + 0.6 - (i % 2) * 0.2, 1.21, zEnd, 0x2f5fae); if (i < isl.length - 1) paper.push(sign(i % 2 ? A.time : A.notice, i % 2 ? 0.26 : 0.24, xp - 0.3 + i * 0.12, rm.base + 1.04, zEnd, Math.PI, 0.02)); });
  // 탁상 스탠드 둘(늦게까지 켜 둔 자리)
  for (const [k, lx, lz] of [[5, 0.18, 0.62], [14, 0.18, 0.62]] as const) {
    const t = xfs[k]; if (!t) continue;
    const [x, z] = local(t, lx, -lz + 1.02);
    sq(rm, 0.14, 0.02, 0.14, x, 0.74, z, 0x3a3f47); rm.b.add('metal', at(cyl(0.012, 0.012, 0.34, 5), x, rm.base + 0.94, z));
    shades.push(cyl(0.052, 0.113, 0.12, 12).translate(x, rm.base + 1.12, z)); rm.b.add('props', at(paint(cyl(0.049, 0.108, 0.115, 12), 0xd8c8a8), x, rm.base + 1.12, z));
  }
  // 입구 가까운 섬의 통로 쪽 자리 = 공용 책상: 전자레인지·라미네이터·복사지 상자
  {
    const t = xfs[skip];
    if (t) {
      const [mx, mz] = local(t, -0.02, 0.42), [lx, lz] = local(t, 0.16, -0.3), [cx, cz] = local(t, 0.2, 0.12);
      void cx; void cz;
      P.place(rm.b, blackMicrowave(), mx, rm.base + 0.74, mz, t.ry + Math.PI); P.place(rm.b, laminator(), lx, rm.base + 0.74, lz, t.ry + Math.PI);
    }
    const i = isl.length - 1, x = isl[i]! + 1.25;
    // 초록 평판 손수레 둘 + 골판지 상자(섬 옆 통로 창 쪽, 지나갈 폭은 남긴다)
    P.place(rm.b, flatCart(), x + 0.1, rm.base, zb - 0.62, 0.12); solid(rm, x + 0.1, zb - 0.62, 0.6, 0.9, 0.95); blob(rm, x + 0.1, zb - 0.62, 0.9, 1.2);
    for (let k = 0; k < 3; k++) rm.b.add('props', at(paint(box(0.4, 0.2, 0.52), k % 2 ? 0xc79a66 : 0xba8c58, 0x9c7444), x + 0.1, rm.base + 0.31 + k * 0.205, zb - 0.56, 0.12 + (k - 1) * 0.07));
    const m = (isl[1]! + isl[2 % isl.length]!) / 2;
    if (isl.length >= 3) { P.place(rm.b, flatCart(), m, rm.base, p.zf - 0.95, -0.08); solid(rm, m, p.zf - 0.95, 0.56, 0.9, 0.95); }
  }
}

/** 창 쪽 벽: 기둥 둘, 벽 전체를 덮는 크림 콤비 블라인드(창 자리는 반쯤 올려 달빛이 든다), 긴 낮은 선반과 그 위 살림, TV·빨간 숫자 시계 */
function windowWall(rm: Rm, p: Plan): void {
  const zf = p.zf, base = rm.base;
  const wins = [0.17, 0.5, 0.83].map((f) => rm.r.rect.x0 + (rm.r.rect.x1 - rm.r.rect.x0) * f);   // floor.ts (2)와 같은 창 자리(방 폭 8m 이상이면 3개 2.5m)
  // 기둥(밝은 콘크리트)
  for (const x of p.cols) { rm.b.add('concrete', paint(at(box(0.6, CEIL_CLASS - 0.2, 0.3), x, base + (CEIL_CLASS - 0.2) / 2, zf - 0.15), CONC, 0xc4c2bc)); solid(rm, x, zf - 0.15, 0.6, 0.3, 2.5); }
  // 콤비 블라인드: 불투명 띠 7cm + 비치는 띠 3cm. 창 앞은 아래가 열려 있다
  const top = WIN_S[1] + 0.1;
  const blind = (a: number, b: number, bottom: number, open: boolean) => {
    const w = b - a - 0.03, x = (a + b) / 2, z = zf - 0.06, n = Math.floor((top - 0.08 - bottom) / 0.1);
    sq(rm, w + 0.02, 0.09, 0.09, x, top - 0.08, z, 0xf0ebdf);
    if (!open) sq(rm, w, n * 0.1, 0.004, x, top - 0.08 - n * 0.1, z + 0.012, 0xb9ae96);
    else rm.b.add('frost', at(box(w, n * 0.1, 0.002), x, base + top - 0.08 - n * 0.05, z + 0.012));
    for (let i = 0; i < n; i++) sq(rm, w, 0.068, 0.006, x, top - 0.08 - (i + 1) * 0.1 + 0.032, z, PAL.combiBlind, 0xd8ccb2);
    sq(rm, w + 0.01, 0.03, 0.03, x, top - 0.08 - n * 0.1 - 0.03, z, 0xd3c9b4);
    sq(rm, 0.006, 0.9 + (n % 3) * 0.1, 0.006, b - 0.05, 1.05, z - 0.03, 0xe8e4d8);   // 줄
  };
  const run = (a: number, b: number) => {   // a..b 를 창과 그 사이로 나눠 채운다
    const ws = wins.filter((w) => w + 1.3 > a && w - 1.3 < b);
    let cur = a;
    const fill = (u: number, v: number) => { const n = Math.max(1, Math.round((v - u) / 2.2)); if (v - u > 0.3) for (let k = 0; k < n; k++) blind(u + ((v - u) * k) / n, u + ((v - u) * (k + 1)) / n, 0.96 + (k % 2) * 0.04, false); };
    for (const w of ws) { const l = Math.max(a, w - 1.3), r = Math.min(b, w + 1.3); fill(cur, l); const m = Math.min(r, Math.max(l, w)); blind(l, m, 1.5, true); blind(m, r, 1.34, true); cur = r; }
    fill(cur, b);
  };
  // 대기석 쪽 창 아래: 콘크리트 무늬 판 + 짙은 회색 창턱(선반은 의자 자리라 두지 않는다)
  {
    const a = p.dx - 0.6, L = rm.x1 - a, m = (a + rm.x1) / 2;
    rm.b.add('concrete', paint(at(box(L, WIN_S[0], 0.02), m, base + WIN_S[0] / 2, zf - 0.012), CONC, 0xc4c2bc));
  }
  for (const x of wins) sq(rm, 2.74, 0.045, 0.18, x, WIN_S[0] - 0.008, zf - 0.085, 0x565a5f);
  const tvX = p.dx, tv0 = tvX - 0.95, tv1 = tvX + 0.95;
  run(rm.x0, p.cols[0]! - 0.3); run(p.cols[0]! + 0.3, tv0); run(tv1, p.cols[1]! - 0.3); run(p.cols[1]! + 0.3, rm.x1);
  // TV 벽: 밝은 콘크리트 판 + 큰 검은 TV + 아래 냉난방기 + 빨간 숫자 시계
  rm.b.add('concrete', paint(at(box(tv1 - tv0, CEIL_CLASS - 0.2, 0.06), tvX, base + (CEIL_CLASS - 0.2) / 2, zf - 0.03), CONC, 0xc4c2bc));
  P.place(rm.b, wallTV(1.5, false), tvX, base, zf - 0.062, face(0, -1));
  sq(rm, 1.5, 0.72, 0.22, tvX, 0, zf - 0.17, 0xb9b7b0, 0x98968f);
  for (let k = 0; k < 16; k++) sq(rm, 0.05, 0.56, 0.008, tvX - 0.675 + k * 0.09, 0.08, zf - 0.284, 0xa6a49c);
  sq(rm, 1.0, 0.05, 0.09, tvX + 0.05, 0.72, zf - 0.17, 0x1d2024);
  solid(rm, tvX, zf - 0.17, 1.5, 0.24, 0.75);
  ledClock(rm, tvX, 2.32, zf - 0.09);
  ledClock(rm, p.cols[0]!, 2.12, zf - 0.33);
  // 긴 낮은 선반(짙은 회색 상판)
  const s0 = rm.x0 + 0.02, s1 = tv0 - 0.05, s2 = p.dx + 3.25, s3 = rm.x1 - 0.06, H = 0.8, D = SHELF_D;      // 테이블 둘레(TV 양옆)에는 선반이 없다
  for (const [a, b] of [[s0, p.cols[0]! - 0.31], [p.cols[0]! + 0.31, s1], [s2, s3]] as [number, number][]) {
    const L = b - a, m = (a + b) / 2, n = Math.max(1, Math.round(L / 1.0));
    rm.b.add('concrete', at(paint(box(L, H, D - 0.04), 0xb7b4ac, 0x8d8a82), m, base + H / 2, zf - (D - 0.04) / 2)); sq(rm, L + 0.01, 0.045, D, m, H, zf - D / 2, 0x565a5f);
    for (let k = 1; k < n; k++) sq(rm, 0.007, 0.72, 0.004, a + (L * k) / n, 0.04, zf - D + 0.038, 0x5e5c56);
    solid(rm, m, zf - D / 2, L, D, 0.84);
  }
  // 선반 위: 화분·책 묶음·상자·봉제 인형·탁상 달력(기둥·창 앞을 섞어서)
  const y = base + H + 0.045, z = zf - 0.17, fN = face(0, -1);
  const plant = (x: number, k: number) => {
    rm.b.add('props', at(paint(cyl(0.085, 0.065, 0.13, 10), k % 2 ? 0xf0ede4 : 0xb8704a, k % 2 ? 0xd4d0c4 : 0x8f5234), x, y + 0.065, z));
    for (let q = 0; q < 11; q++) { const a = q * 2.4, h = 0.16 + (q % 4) * 0.05; rm.b.add('props', at(paint(box(0.012, h, 0.05), q % 3 ? 0x5f9a58 : 0x86b86a, 0x3f7040), x + Math.cos(a) * 0.05, y + 0.12 + h / 2, z + Math.sin(a) * 0.035, -a, 0, -0.3 - (q % 3) * 0.14)); }
  };
  const things: ((x: number, k: number) => void)[] = [
    (x, k) => P.place(rm.b, bookRow(0.62, 17 + k * 13, 0.29), x, y, z, fN + Math.PI + Math.PI),
    plant,
    (x, k) => { P.place(rm.b, plush(k), x - 0.12, y, z, fN); P.place(rm.b, plush(k + 1), x + 0.14, y, z + 0.02, fN + 0.4); },
    (x) => { sq(rm, 0.3, 0.12, 0.22, x, H + 0.045, z, 0xe8dcb0, 0xc9bb8a); sq(rm, 0.3, 0.12, 0.22, x + 0.04, H + 0.165, z, 0xf2ead0, 0xd4c8a0); sq(rm, 0.1, 0.05, 0.004, x, H + 0.08, z - 0.112, 0x2f5fae); },
    (x, k) => P.place(rm.b, bookRow(0.34, 91 + k * 7, 0.24), x, y, z, fN + Math.PI + Math.PI),
    (x) => { rm.b.add('props', at(paint(box(0.24, 0.17, 0.006), 0xfaf8f2), x, y + 0.085, z - 0.03, 0, -0.3)); rm.b.add('props', at(paint(box(0.24, 0.035, 0.008), 0xd9843a), x, y + 0.155, z - 0.012, 0, -0.3)); },
    (x) => { sq(rm, 0.34, 0.16, 0.24, x, H + 0.045, z, 0x9cc4e4, 0x78a4c8); sq(rm, 0.36, 0.03, 0.26, x, H + 0.2, z, 0xeef4f8); },
  ];
  let k = 0;
  for (const [a, b] of [[s0, s1], [s2, s3]] as const) for (let x = a + 0.5; x < b - 0.4; x += 0.78 + (k % 3) * 0.14, k++) if (p.cols.every((q) => Math.abs(q - x) > 0.72)) things[(k * 3 + (k >> 2)) % things.length]!(x, k);
}

/** 빨간 숫자 LED 디지털 시계(가로 0.5m, 12:47 — 벽시계와 같은 시각). h = 아래쪽 높이, zb = 뒤 면 */
function ledClock(rm: Rm, x: number, h: number, zb: number): void {
  const y = rm.base + h + 0.1;
  sq(rm, 0.54, 0.2, 0.05, x, h, zb - 0.025, 0x121316);
  const seg = (sx: number, sy: number, w: number, hh: number) => rm.b.add('ledRed', at(box(w, hh, 0.006), sx, y + sy, zb - 0.053));
  // 7획 숫자: 0 위 1 오른위 2 오른아래 3 아래 4 왼아래 5 왼위 6 가운데
  const D: Record<string, number[]> = { 1: [1, 2], 2: [0, 1, 6, 4, 3], 4: [5, 6, 1, 2], 7: [0, 1, 2] }, W = 0.06, Hh = 0.055, t = 0.011;
  const digit = (ch: string, cx: number) => {
    for (const s of D[ch] ?? []) {
      if (s === 0) seg(cx, Hh, W, t); else if (s === 3) seg(cx, -Hh, W, t); else if (s === 6) seg(cx, 0, W, t);
      else seg(cx + (s === 1 || s === 2 ? -1 : 1) * W / 2, (s === 1 || s === 5 ? 1 : -1) * Hh / 2, t, Hh);
    }
  };
  // 시계는 방 안쪽(북쪽, −z)을 본다: 보는 사람 기준 왼쪽부터 = +x 쪽부터
  [['1', 0.17], ['2', 0.08], ['4', -0.08], ['7', -0.17]].forEach(([c, ox]) => digit(c as string, x + (ox as number)));
  seg(x, 0.022, t, t); seg(x, -0.022, t, t);
}

/** 대기석(T5-131, 12/26 선생님 "가림벽 뒤에 큰 테이블이 있어야 해"): 가림벽에 붙은 원목 큰 작업대. 창 쪽에 흰 의자 넷, 양 끝에 둘씩(data holdSeats). 살 쪽 가장자리에 골판지 상자들(사진), 코코아 쟁반, 스탠드 */
function table(rm: Rm, p: Plan, seats: HoldSeat[], paper: THREE.BufferGeometry[], shades: THREE.BufferGeometry[]): void {
  // 세로로 길다: 남쪽 끝이 티비 벽(아래 냉난방기)에 붙고, 북쪽 끝과 가림벽 사이 약 0.8m 는 달력 앞이자 양쪽을 오가는 길(12/26 선생님: "티비쪽에 붙어서 세로로")
  const c = holdCenter(seats), xs = seats.map((s) => s.x), zN = Math.min(...seats.map((s) => s.z)) - 0.38, zS = p.zf - 0.29;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (zN + zS) / 2, W = Math.max(...xs) - Math.min(...xs) - 1.36, L = zS - zN;
  P.place(rm.b, workTable(W, L), cx, rm.base, cz); solid(rm, cx, cz, W, L, 0.72); blob(rm, cx, cz, W + 0.6, L + 0.6);
  const cols = [0xc99a96, 0xe8dcc4, 0xa4b08e];
  const xfs = seats.map((s) => { const f = seatFacing(s, c); return { x: s.x - f.x * 0.1, y: rm.base, z: s.z - f.z * 0.1, ry: face(f.x, f.z) }; });
  inst(rm, shellChair(), xfs);
  xfs.forEach((t, i) => { solid(rm, t.x, t.z, 0.46, 0.46, 0.5); blob(rm, t.x, t.z, 0.7, 0.7); if (i % 3 === 0) P.place(rm.b, chairBlanket(cols[(i / 3) % 3]!), t.x, t.y, t.z, t.ry); });
  // 작업대 위: 가림벽 쪽 끝에 골판지 상자(보드마카 · 종이 · 분실물, 사진). 앉은 눈높이에서 달력을 가리지 않게 낮은 것만
  const y = rm.base + 0.72, put = (q: P.Part[], x: number, z: number, ry = 0) => P.place(rm.b, q, x, y, z, ry), q = Math.PI / 2, bz = zN + 0.24, lx = cx + W / 2 - 0.3;
  put(openCarton(0.3, 0.17, 0.4, true), cx - W / 2 + 0.29, bz, q + 0.05); put(openCarton(0.28, 0.15, 0.36), cx - W / 2 + 0.27, bz + 0.36, q - 0.06); put(openCarton(0.32, 0.2, 0.42), lx, bz, q);
  paper.push(sign(A.lost, 0.2, lx, y + 0.1, bz + 0.33 * 0.5 + 0.012));
  // 분실물 상자 안: 머리끈·필통·우산 손잡이
  sq(rm, 0.07, 0.05, 0.18, lx - 0.06, 0.8, bz, 0xd98aa0); sq(rm, 0.22, 0.05, 0.05, lx + 0.02, 0.82, bz - 0.08, 0x4a6fae);
  rm.b.add('props', at(paint(cyl(0.012, 0.012, 0.34, 6), 0x7a4a2a), lx + 0.14, y + 0.2, bz, 0, 0.3, 0.5)); rm.b.add('props', at(paint(new THREE.TorusGeometry(0.03, 0.007, 5, 10).rotateX(1.2), 0xf0d060), lx - 0.12, y + 0.125, bz + 0.04));
  // 쟁반과 코코아, 물티슈, 시험지 몇 장
  const tx = cx + 0.02, tz = cz + 0.02;
  blk(rm, 0.34, 0.02, 0.46, tx, 0.72, tz, 0xefe9da);
  for (const [mx, mz, col] of [[0.02, -0.12, 0xf1e6d2], [-0.07, 0.03, 0xd9776c], [0.05, 0.14, 0x7f9fd0], [-0.4, -0.42, 0xf1e6d2], [0.36, 0.5, 0xe8c66a], [-0.38, 1.0, 0xa4b08e]] as const) {
    const up = Math.abs(mz) < 0.3 ? 0.02 : 0;
    rm.b.add('props', at(paint(cyl(0.042, 0.038, 0.095, 12), col), tx + mx, y + up + 0.0475, tz + mz)); rm.b.add('props', at(paint(cyl(0.035, 0.035, 0.004, 12), 0x5a3422), tx + mx, y + up + 0.0965, tz + mz));
  }
  blk(rm, 0.12, 0.07, 0.2, tx - 0.02, 0.72, tz + 0.46, 0xf4f1e8); sq(rm, 0.06, 0.02, 0.09, tx - 0.02, 0.79, tz + 0.46, 0x8fc4e8);   // 물티슈
  for (const [du, dv, r] of [[-0.36, 0.12, 0.2], [-0.33, 0.24, -0.1], [0.38, -0.36, 1.5], [0.36, 1.0, 1.7], [-0.36, 0.66, 1.45]] as const) rm.b.add('props', at(paint(box(0.21, 0.004, 0.3), 0xf8f6ef), cx + du, y + 0.004 + Math.abs(dv) * 0.002, cz + dv, r));
  // 창가 스탠드: 큰 갓이 빛난다(대기석이 방에서 가장 따뜻한 자리)
  const fx = p.dx + 2.72, fz = rm.z1 - 0.42;
  sq(rm, 0.3, 0.03, 0.3, fx, 0, fz, 0x3a3f47); rm.b.add('metal', at(cyl(0.016, 0.016, 1.38, 6), fx, rm.base + 0.72, fz));
  shades.push(cyl(0.133, 0.213, 0.3, 16).translate(fx, rm.base + 1.5, fz)); rm.b.add('props', at(paint(cyl(0.128, 0.207, 0.295, 16), 0xe6d6b8), fx, rm.base + 1.5, fz));
  solid(rm, fx, fz, 0.35, 0.35, 1.6);
  rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(fx - 0.8, rm.base + 1.7, fz - 0.7), always: true, k: 1.25, range: 6.5, warm: true });
}

/** 가림벽 뒷면의 큰 달력(열쇠함 단서, T4-2-2): 창 쪽 네 자리에서 정면으로 읽힌다. 동그라미는 단서 그림(art/clueArt.ts)이 조마다 그린다. 문 쪽에서는 가림벽에 막혀 안 눌린다(spot 을 창 쪽으로) */
function calendar(rm: Rm, p: Plan, brassKey: () => P.Part[]): void {
  const x = p.dx, z = rm.z0 + SCREEN_Z + 0.052, W = 0.82;
  sq(rm, W + 0.04, 0.05, 0.03, x, 2.17, z + 0.012, 0x3a3f47);
  clueBoard(rm, 'p-2f-keybox', 'calendar', W, x, 1.66, z + 0.012, 0);
  spot(rm, `p-2f-keybox|${rm.r.id}|clue`, x, rm.z0 + 5.35, 2.6, [x, 2.18, z + 0.02]);
  clueLamp(rm, 'p-2f-keybox', x, 1.9, z + 0.9);
  P.place(rm.b, brassKey(), x + 0.62, rm.base + 2.1, z + 0.004, -Math.PI / 2);      // T5-63: 달력 옆 황동 열쇠(열쇠함 위와 같은 그림)
}

/** 유리 칸막이 옆 막힌 기둥(복도 쪽): 탕비 선반(전기포트·코코아 상자·머그) + 벽시계 12시 47분 */
function teaCorner(rm: Rm): void {
  const pg = partitionGeom(rm.r), kx = rm.x1 - 0.21, kz = pg ? (pg.pier[0] + pg.pier[1]) / 2 - 0.1 : rm.z0 + 0.85;   // 0.1 = 의자 뒤로 돌아 들어갈 틈(collide-check 도달성)
  rm.b.add('concrete', at(paint(box(0.38, 0.86, 1.06), 0xb3b0a8, 0x8f8c84), kx, rm.base + 0.43, kz)); sq(rm, 0.41, 0.035, 1.1, kx, 0.86, kz, STONE);
  for (const s of [-1, 1]) sq(rm, 0.004, 0.78, 0.007, kx - 0.192, 0.04, kz + s * 0.18, 0x6a6862);
  solid(rm, kx, kz, 0.42, 1.1, 0.9);
  const y = rm.base + 0.895, add = (g: THREE.BufferGeometry, c: number, b?: number) => rm.b.add('props', paint(g, c, b));
  // 전기포트(빨간 불)
  add(at(cyl(0.085, 0.1, 0.22, 14), kx, y + 0.125, kz - 0.41), 0xe8e6e0, 0xc8c6c0); add(at(cyl(0.06, 0.07, 0.03, 14), kx, y + 0.25, kz - 0.41), 0x3a3f47);
  add(at(rbox(0.035, 0.16, 0.05, 0.012), kx + 0.1, y + 0.135, kz - 0.41), 0x3a3f47); add(at(cyl(0.012, 0.02, 0.07, 6).rotateZ(0.9), kx - 0.11, y + 0.195, kz - 0.41), 0xe8e6e0);
  add(at(box(0.22, 0.02, 0.22), kx, y + 0.01, kz - 0.41), 0x3a3f47); rm.b.add('ledRed', at(box(0.012, 0.02, 0.03), kx - 0.108, y + 0.03, kz - 0.41));
  // 코코아 상자 · 머그 셋
  add(at(box(0.22, 0.17, 0.3), kx, y + 0.085, kz + 0.02), 0x7a4a2a); add(at(box(0.23, 0.05, 0.31), kx, y + 0.195, kz + 0.02), 0xc4452f); add(at(box(0.004, 0.08, 0.18), kx - 0.112, y + 0.08, kz + 0.02), 0xf0dcc0);
  for (let k = 0; k < 3; k++) add(at(cyl(0.04, 0.036, 0.09, 12), kx + 0.03, y + 0.045, kz + 0.27 + k * 0.1), [0xf1e6d2, 0x7f9fd0, 0xe8c66a][k]!);
  // 벽시계 12시 47분
  const wx = rm.x1 - 0.03, wy = rm.base + 2.5, hand = (w: number, l: number, off: number, ang: number) => box(0.01, l, w).translate(0, off, 0).rotateX(ang * Math.PI * 2);
  add(at(cyl(0.215, 0.215, 0.035, 24).rotateZ(Math.PI / 2), wx + 0.005, wy, kz), 0x3a3f47); add(at(cyl(0.19, 0.19, 0.012, 24).rotateZ(Math.PI / 2), wx - 0.016, wy, kz), 0xf6f3ea);
  add(at(hand(0.018, 0.11, 0.045, 12.78 / 12), wx - 0.025, wy, kz), 0x22252a); add(at(hand(0.012, 0.16, 0.07, 47 / 60), wx - 0.03, wy, kz), 0x22252a);
}
