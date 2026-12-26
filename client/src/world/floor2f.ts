// 2층 복도·교무실 입구의 실제 모습(T5-17, SPACES '2층 복도·계단참·교무실 입구' — 선생님 사진 5장을 글로 옮긴 것).
// 방 배치는 그대로, 생김새만: 회갈색 윤 타일(floor.ts 재질 키) · 민트 걸레받이 · 문 사이 기둥의 청록 사선 칠 · 화강석 창턱과 창 밑 살림 ·
// 교무 구역의 잎 무늬 벽지 · 밤색 나무 실내 창 · 낮은 천장 띠의 다운라이트 줄 · 파란 돌출 팻말 · 방송 스피커 · 벤치 · 남교사용 팻말 ·
// 소화전함 · 복도 끝 회색 양문과 흰 정수기 · 교무실 앞 로비 돌기 고무 타일 · 중앙교무실 유리벽 입구(Q-19 '게임에 넣는 것').
// 밤 조명은 바꾸지 않는다(ART_SIGNATURE): 다운라이트는 꺼진 모양만, 종이는 발광 없음, 새 점광 없음.
// 성능(2층은 무거운 층): 모두 각진 상자 + 이미 있는 재질 키로 청크 묶음에 합친다. 새 그리기 = 벽지·고무 타일 재질 묶음, 팻말·입구 글자 아틀라스 각 1.
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { box, paint, at, type Batch } from '../art/geo';
import * as P from '../art/props';
import type { Chunk, FloorCtx } from './ctx';
import { T, CEIL_CORR, DOOR_H, IWIN, NW } from './dims';
import { waterPurifier } from './kit';
import { rng, hashStr } from './util';

export const is2F = (ctx: FloorCtx): boolean => ctx.floor.id === '2F';
/** 2~4층: 흰 복도 벽 + 그 층 색 걸레받이 + 회색 점박이 윤 타일(T5-17 → T5-36) */
export const isDressedFloor = (ctx: FloorCtx): boolean => ctx.floor.id === '2F' || ctx.floor.id === '3F' || ctx.floor.id === '4F';

// ---- 색(사진에서, 밤 채도 감소는 셰이더가 한다) ----
export const C2 = {
  mint: 0x5fbfae,        // 걸레받이 민트·청록 띠
  aqua: 0xbfe3dc,        // 기둥 아래 연한 아쿠아
  teal: 0x1f7f7c,        // 짙은 청록 사선 면
  granite: 0x4c4f55,     // 화강석 창턱
  oak: 0xb08458,         // 원목 수납장
  walnut: 0x3b2a20,      // 밤색 나무 틀(교무 구역 실내 창·입구 유리벽)
  navy: 0x22305a,        // 계단 모서리·고무 타일 띠
  blueBand: 0x2a4f9e,    // 고무 타일 가장자리 파랑 띠
  beige: 0xd9ccb0,       // 계단 디딤판
  speaker: 0xd8ccb4,     // 방송 스피커
  doorGrey: 0x585e66,    // 복도 끝 회색 양문
} as const;

const FACE_S = 1.5 - T / 2;     // 남쪽 줄(방) 벽의 복도 쪽 면
const FACE_N = -1.5 + T / 2;    // 북쪽 벽의 복도 쪽 면

/** 교무실 입구(유리벽) 치수: 문 가운데(dx)를 중심으로 같은 폭 네 칸(Q-19), 가운데 두 칸 = 좌우로 갈라지는 자동 미닫이 두 짝(T5-21).
 *  복도에서 남쪽(+z)을 보면 동쪽이 왼쪽이라, 왼쪽부터 '출 입 통 제' = 동쪽 고정 칸·동쪽 문짝·서쪽 문짝·서쪽 고정 칸 */
const PANE = 0.97;
export function entryPanes(dx: number): { panes: [number, number][]; x0: number; x1: number } {
  const panes: [number, number][] = [[dx - 2 * PANE, dx - PANE], [dx - PANE, dx], [dx, dx + PANE], [dx + PANE, dx + 2 * PANE]];
  return { panes, x0: dx - 2 * PANE, x1: dx + 2 * PANE };
}
/** 유리문 동쪽(들어가서 왼쪽 통로)의 복도 창(사진: 낮은 장 위 창). 건의함(dx+3.25) 옆부터 교감실 문 앞까지. floor.ts 가 벽을 뚫고 holdOffice2f 가 안쪽 판을 비운다 */
export function entryEastWindow(r: { rect: { x1: number } }, dx: number): [number, number] | null {
  const a = entryPanes(dx).x1 + 1.75, b = r.rect.x1 - 1.95;
  return b - a > 1.5 ? [a, b] : null;
}
/** 자동문 두 짝(문짝 원점 = 짝 가운데). 다 열리면 각 짝이 ENTRY_OPEN/2 씩 바깥 고정 칸 뒤로 겹쳐 들어가 가운데 약 1.6m 가 빈다.
 *  variant 0 = 서쪽 짝('통'), 1 = 동쪽 짝('입' + 위 작은 종이) */
export const ENTRY_LEAF_W = PANE + 0.02, ENTRY_OPEN = 1.6;
export function entryLeaves(dx: number): { x: number; slide: number; variant: number }[] {
  return [{ x: dx - ENTRY_LEAF_W / 2, slide: -ENTRY_OPEN / 2, variant: 0 }, { x: dx + ENTRY_LEAF_W / 2, slide: ENTRY_OPEN / 2, variant: 1 }];
}
/** 칸(서→동 순서)마다 붙는 큰 종이(아틀라스 0 출 1 입 2 통 3 제) */
const PANE_SHEET = [3, 2, 1, 0] as const;
/** 교무실(대기 방)에서 유리벽 입구가 되는 문: 복도 쪽 문 중 계단·로비 쪽(동쪽) 문 */
export function entryDoor(r: RoomLayout): { x: number; idx: number } | null {
  const ds = r.doors.map((d, i) => ({ d, i })).filter(({ d }) => Math.abs(d.pos.z - r.rect.z0) < 1e-6 && !d.isExit).sort((a, b) => b.d.pos.x - a.d.pos.x);
  return ds[0] ? { x: ds[0].d.pos.x, idx: ds[0].i } : null;
}

const pp = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, bottom?: number): P.Part => pp('props', paint(at(box(w, h, d), x, y, z), c, bottom));

// ───────────── 벽 마감 ─────────────
/** 민트 걸레받이(0.12m): 벽 면 faceZ 의 s0..s1, 바닥에서 시작하는 구멍(문·유리 칸) 구간은 뺀다. side = 복도 쪽 방향(-1 = −z 로 튀어나옴) */
export function baseboard(b: Batch, FY: number, s0: number, s1: number, faceZ: number, side: 1 | -1, gaps: [number, number][] = [], col: number = C2.mint): void {
  let cur = s0;
  const pieces: [number, number][] = [];
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g1 <= cur || g0 >= s1) continue; if (g0 > cur) pieces.push([cur, g0]); cur = Math.max(cur, g1); }
  if (cur < s1) pieces.push([cur, s1]);
  for (const [a, c] of pieces) if (c - a > 0.05) b.add('props', paint(at(box(c - a, 0.12, 0.014), (a + c) / 2, FY + 0.06, faceZ + side * 0.007), col));
}

/** 잎 무늬 벽지 한 겹(복도 쪽 면 위에 1cm, 걸레받이 위부터 천장까지). 구멍 = 그 벽의 창·유리 칸 */
export function leafOverlay(b: Batch, FY: number, s0: number, s1: number, faceZ: number, side: 1 | -1, holes: [number, number, number, number][]): void {
  const L = s1 - s0;
  if (L < 0.05) return;
  const H = CEIL_CORR - 0.12;
  const cuts = new Set([0, L]);
  for (const h of holes) { cuts.add(Math.max(0, h[0])); cuts.add(Math.min(L, h[1])); }
  const us = [...cuts].sort((a, c) => a - c);
  for (let i = 0; i + 1 < us.length; i++) {
    const a = us[i]!, c = us[i + 1]!, mid = (a + c) / 2;
    if (c - a < 1e-3) continue;
    const bl = holes.filter((h) => h[0] <= mid && mid <= h[1]).map((h) => [h[2] - 0.12, h[3] - 0.12] as [number, number]).sort((p, q) => p[0] - q[0]);
    let y = 0;
    const solid: [number, number][] = [];
    for (const [h0, h1] of bl) { if (h0 > y) solid.push([y, h0]); y = Math.max(y, h1); }
    if (y < H) solid.push([y, H]);
    for (const [y0, y1] of solid) if (y1 - y0 > 0.01) b.add('wallLeaf', at(box(c - a, y1 - y0, 0.01), s0 + mid, FY + 0.12 + (y0 + y1) / 2, faceZ + side * 0.006));
  }
}

/** 교무 구역 실내 창: 짙은 밤색 나무 틀 + 굵은 세로 살, 아래 젖빛(교무실 호박빛이 비치는 warmFrost) · 위 투명. 원점 = 창 아래 가운데, 벽 면 z=0 */
export function woodInteriorWindow(w: number, h: number, frostKey: string, frostK = 0.62): P.Part[] {
  const p: P.Part[] = [];
  const f = 0.075, d = 0.12, W = C2.walnut;
  p.push(bx(w + 2 * f, f, d, W, 0, -f / 2, 0), bx(w + 2 * f, f, d, W, 0, h + f / 2, 0));
  for (const s of [-1, 1]) p.push(bx(f, h + 2 * f, d, W, s * (w / 2 + f / 2), h / 2, 0));
  const n = Math.max(2, Math.round(w / 0.55));
  for (let i = 1; i < n; i++) p.push(bx(0.06, h, d * 0.8, W, -w / 2 + (w * i) / n, h / 2, 0));
  const fh = h * frostK;
  p.push(bx(w, 0.04, d * 0.8, W, 0, fh, 0));                                       // 젖빛·투명 경계 가로대
  p.push(pp(frostKey, at(box(w, fh - 0.02, 0.012), 0, (fh - 0.02) / 2, 0)));
  p.push(pp('glass', at(box(w, h - fh - 0.02, 0.01), 0, fh + 0.02 + (h - fh - 0.02) / 2, 0)));
  return p;
}

// ───────────── 문짝(objects.ts 인스턴스 모양) ─────────────
/** 교직원 휴게실 문: 같은 흰 문인데 세로 유리 안쪽에 천을 덧대 안이 보이지 않는다(12/23 선생님) */
export function loungeDoorParts(): P.Part[] {
  const cloth = [0, 1, 2].map((k) => pp('props', paint(at(box(0.038, 0.95, 0.012), 0.19 + k * 0.04, 1.425, 0), k % 2 ? 0xe9dfcc : 0xddd1ba, 0xc9bca2)));
  return [...officeDoorParts().filter((p) => p.key !== 'glass'), pp('props', paint(at(box(0.12, 0.95, 0.004), 0.23, 1.425, 0), 0xd3c6ae)), ...cloth];
}
/** 2층 교무 구역 방 문: 흰 문 + 좁은 세로 유리 한 줄(손잡이 쪽) */
export function officeDoorParts(): P.Part[] {
  const w = 0.98, h = 2.05, t = 0.04, Wc = 0xeceae4, Wd = 0xd4d1c8, g0 = 0.95, g1 = 1.9, ga = 0.17, gb = 0.29;
  return [
    pp('props', paint(at(box(ga + w / 2, h, t), (-w / 2 + ga) / 2, h / 2, 0), Wc, Wd)),
    pp('props', paint(at(box(w / 2 - gb, h, t), (gb + w / 2) / 2, h / 2, 0), Wc, Wd)),
    pp('props', paint(at(box(gb - ga, g0, t), (ga + gb) / 2, g0 / 2, 0), Wc, Wd)),
    pp('props', paint(at(box(gb - ga, h - g1, t), (ga + gb) / 2, (g1 + h) / 2, 0), Wc)),
    pp('props', paint(at(box(0.022, 0.2, 0.06), -w / 2 + 0.08, 1.0, 0), 0xb4b9c0)),
    pp('glass', at(box(gb - ga, g1 - g0, 0.008), (ga + gb) / 2, (g0 + g1) / 2, 0)),
  ];
}

/** 중앙교무실 자동 미닫이 유리문 한 짝(T5-21, 좌우 두 짝이 같은 모양): 가는 밤색 틀(자동문이라 손잡이 없음) + 아래 2/3 젖빛 시트(warmFrost) + 위 투명.
 *  만나는 쪽 틀에 검은 고무 띠. 종이는 두 짝 것을 한 형상에 넣고 aVar(0 = 서쪽 '통', 1 = 동쪽 '입' + 작은 종이)로 나눈다 — 문짝 인스턴스의 variant 와 같은 것만 그려져
 *  그리기 횟수가 한 짝 문과 같다. 앞 = 복도 −z, 뒤 = 흰 뒷면 */
export function entryDoorParts(): P.Part[] {
  const w = ENTRY_LEAF_W, h = 2.05, t = 0.035, f = 0.045, W = C2.walnut, fh = 1.38;
  return [
    bx(w, 0.09, t, W, 0, 0.045, 0), bx(w, 0.055, t, W, 0, h - 0.0275, 0),
    bx(f, h, t, W, -w / 2 + f / 2, h / 2, 0), bx(f, h, t, W, w / 2 - f / 2, h / 2, 0),
    bx(0.012, h - 0.02, t + 0.006, 0x16171a, -w / 2 + 0.004, h / 2, 0), bx(0.012, h - 0.02, t + 0.006, 0x16171a, w / 2 - 0.004, h / 2, 0),   // 고무 띠(양쪽: 두 짝 공용 모양)
    pp('warmFrost', at(box(w - 2 * f, fh - 0.09, 0.008), 0, 0.09 + (fh - 0.09) / 2, 0)),
    pp('glass', at(box(w - 2 * f, h - 0.055 - fh, 0.008), 0, fh + (h - 0.055 - fh) / 2, 0)),
    pp('entryPaper', leafPapers()),
  ];
}

// ───────────── 입구 종이·글자 아틀라스(Q-19) ─────────────
// 캔버스 1024×512: 큰 종이 4장(160×224, 0.30×0.42m) x = k·160 · 작은 종이(240×168, 0.30×0.21m) x 640 · 문 위 글자 띠(1024×128) y 320
const ATL = { w: 1024, h: 512 };
const SHEET = { pw: 160, ph: 224, w: 0.3, h: 0.42 };
const NOTE = { px: 640, pw: 240, ph: 168, w: 0.3, h: 0.21 };
const LETTER = { py: 320, ph: 128, w: 1.2, h: 0.15 };
let entryMat: THREE.MeshStandardMaterial | null = null;

function drawEntryAtlas(cv: HTMLCanvasElement): void {
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.clearRect(0, 0, ATL.w, ATL.h);
  const serif = "'Sehwa Serif', 'Noto Serif KR', 'Batang', serif", sans = "'Sehwa Sans', 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
  // 큰 종이: 흰 A3 + 인주색 붓글씨 한 글자(교무실 달력 동그라미와 같은 #C4452F)
  ['출', '입', '통', '제'].forEach((ch, k) => {
    const x = k * SHEET.pw;
    g.fillStyle = '#f6f4ee'; g.fillRect(x + 2, 2, SHEET.pw - 4, SHEET.ph - 4);
    g.save(); g.translate(x + SHEET.pw / 2, SHEET.ph / 2 + 6); g.rotate((k % 2 ? 1 : -1) * 0.03);
    g.fillStyle = '#c4452f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 132px ${serif}`;
    g.fillText(ch, 0, 0);
    g.globalAlpha = 0.35; g.fillText(ch, 2.5, 1.5);   // 붓 번짐(겹친 획)
    g.restore();
  });
  // 작은 종이(A4 가로): '학생 출입통제' + 노란 띠 날짜 + 빨간 X 사람 + '-교무부-'
  {
    const x = NOTE.px;
    g.fillStyle = '#f6f4ee'; g.fillRect(x + 2, 2, NOTE.pw - 4, NOTE.ph - 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#1e1f22'; g.font = `800 34px ${sans}`; g.fillText('학생 출입통제', x + 136, 40);
    g.fillStyle = '#f2c94c'; g.fillRect(x + 56, 74, 172, 36);
    g.fillStyle = '#1e1f22'; g.font = `700 19px ${sans}`; g.fillText('11.17(화) ~ 12.15(화)', x + 142, 93);
    // 사람 + 빨간 X
    g.fillStyle = '#2a2c30'; g.beginPath(); g.arc(x + 30, 72, 9, 0, Math.PI * 2); g.fill(); g.fillRect(x + 22, 84, 16, 30);
    g.strokeStyle = '#d23a2c'; g.lineWidth = 6; g.beginPath(); g.moveTo(x + 12, 60); g.lineTo(x + 48, 118); g.moveTo(x + 48, 60); g.lineTo(x + 12, 118); g.stroke();
    g.fillStyle = '#3a3c40'; g.font = `600 17px ${sans}`; g.fillText('-교무부-', x + 196, 140);
  }
  // 문 위 입체 글자 '중앙교무실': 그림자 쪽 면(옆면) + 무광 흰 앞면. 바탕은 투명
  {
    const cy = LETTER.py + LETTER.ph / 2;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 98px ${sans}`;
    g.fillStyle = '#5d5a55'; for (let k = 1; k <= 4; k++) g.fillText('중앙교무실', ATL.w / 2 + k, cy + k);
    g.fillStyle = '#efeee9'; g.fillText('중앙교무실', ATL.w / 2, cy);
  }
}
/** 입구 종이·글자 재질(층마다 같은 것 하나). 웹 글꼴이 늦게 오면 다시 그린다 */
export function entryAtlasMaterial(): THREE.MeshStandardMaterial {
  if (entryMat) return entryMat;
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = ATL.w; cv.height = ATL.h;
    drawEntryAtlas(cv);
    map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts) void Promise.all([fonts.load("900 64px 'Sehwa Serif'", '출입통제'), fonts.load("700 64px 'Sehwa Sans'", '중앙교무실 학생 출입통제 교무부')]).then(() => { drawEntryAtlas(cv); map!.needsUpdate = true; }, () => undefined);
  }
  entryMat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, color: 0xe4e1d8, alphaTest: 0.4 });
  return entryMat;
}
/** 아틀라스 한 칸을 UV 로 잘라 붙인 평면(앞 = −z). 좌표 = 원점 기준 가운데 */
function atlasQuad(w: number, h: number, u0: number, v0: number, u1: number, v1: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), 1 - (v1 - (v1 - v0) * uv.getY(i)));
  g.rotateY(Math.PI);
  return g.translate(x, y, z);
}
/** 큰 종이 k(0 출 1 입 2 통 3 제)의 앞면, 가운데 (x, y), 면 z */
export function sheetFront(k: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return atlasQuad(SHEET.w, SHEET.h, (k * SHEET.pw) / ATL.w, 0, ((k + 1) * SHEET.pw) / ATL.w, SHEET.ph / ATL.h, x, y, z);
}
function noteFront(x: number, y: number, z: number): THREE.BufferGeometry {
  return atlasQuad(NOTE.w, NOTE.h, NOTE.px / ATL.w, 0, (NOTE.px + NOTE.pw) / ATL.w, NOTE.ph / ATL.h, x, y, z);
}
function letterFront(x: number, y: number, z: number): THREE.BufferGeometry {
  return atlasQuad(LETTER.w, LETTER.h, 0, LETTER.py / ATL.h, 1, (LETTER.py + LETTER.ph) / ATL.h, x, y, z);
}
/** 종이 뒷면(안에서 보는 흰 면, 글자 없음): 앞 = +z */
function sheetBack(w: number, h: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(w, h).translate(x, y, z);
}
/** 아틀라스의 흰 종이 바탕 한 점(첫 큰 종이 왼쪽 위 모서리 안)만 쓰는 뒷면: 문짝 종이 형상 안에서 쓰는 흰 뒷면 */
function atlasBack(w: number, h: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = sheetBack(w, h, x, y, z), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 12 / ATL.w, 1 - 12 / ATL.h);
  return g;
}

/** 자동문 두 짝의 종이(문짝 원점 기준). aVar 0 = 서쪽 짝 '통', 1 = 동쪽 짝 '입' + 그 위 작은 종이. 앞 z −0.012(복도 쪽), 뒤 −0.0105 */
function leafPapers(): THREE.BufferGeometry {
  const zf = -0.012, zb = -0.0105;
  const parts: [THREE.BufferGeometry, number][] = [
    [sheetFront(2, 0, 1.45, zf), 0], [atlasBack(SHEET.w, SHEET.h, 0, 1.45, zb), 0],
    [sheetFront(1, 0, 1.45, zf), 1], [atlasBack(SHEET.w, SHEET.h, 0, 1.45, zb), 1],
    [noteFront(0, 1.85, zf), 1], [atlasBack(NOTE.w, NOTE.h, 0, 1.85, zb), 1],
  ];
  for (const [g, v] of parts) g.setAttribute('aVar', new THREE.Float32BufferAttribute(new Array<number>(g.getAttribute('position').count).fill(v), 1));
  return mergeQuads(parts.map((p) => p[0]), true);
}
let leafPaperMat: THREE.MeshStandardMaterial | null = null;
/** 문짝 종이 재질: 입구 아틀라스 재질과 같은 그림, 인스턴스 iVar 와 정점 aVar 가 다르면 그 정점을 접어 안 그린다 */
export function entryLeafPaperMaterial(): THREE.MeshStandardMaterial {
  if (leafPaperMat) return leafPaperMat;
  const m = entryAtlasMaterial().clone();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aVar;\nattribute float iVar;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (abs(aVar - iVar) > 0.5) transformed = vec3(0.0);');
  };
  m.customProgramCacheKey = () => 'entryLeafPaper';
  leafPaperMat = m;
  return m;
}

/** 중앙교무실 유리벽 입구(복도 남쪽 벽, 문 = dx). 벽 구멍은 floor.ts 가 entryPanes 로 뚫는다. 유리문 짝은 objects.ts(style 'entry') */
export function buildEntrance(ctx: FloorCtx, ch: Chunk, dx: number): void {
  const { FY } = ctx;
  const b = ch.batch, W = C2.walnut, zc = 1.5;
  const { panes, x0, x1 } = entryPanes(dx);
  const H = DOOR_H, fd = T + 0.035, zfr = zc - 0.0125;   // 틀은 복도 쪽 벽 면(잎 무늬 벽지 1cm 포함)보다 3cm 앞으로, 방 쪽은 5mm(문짝이 지나는 자리)
  // 세로 틀(고정 칸 양끝 — 두 짝이 만나는 가운데엔 틀 없음) · 고정 칸 바닥 레일 · 위 가로 틀(한 줄) · 틀 위 짙은 밤색 띠(글자 바탕 = 자동문 기계 상자)
  const isLeafPane = (a: number, c: number) => Math.abs((a + c) / 2 - dx) < PANE * 0.75;
  for (const x of [x0, dx - PANE, dx + PANE, x1]) b.add('props', paint(at(box(0.07, H, fd), x, FY + H / 2, zfr), W));
  for (const [a, c] of panes) if (!isLeafPane(a, c)) b.add('props', paint(at(box(c - a, 0.08, fd), (a + c) / 2, FY + 0.04, zfr), W));
  b.add('props', paint(at(box(x1 - x0 + 0.07, 0.1, fd), (x0 + x1) / 2, FY + H + 0.05, zfr), W));
  b.add('props', paint(at(box(x1 - x0 + 0.07, 0.26, 0.02), (x0 + x1) / 2, FY + H + 0.23, zc - T / 2 - 0.012), W, 0x2e2119));
  // 자동문 바닥: 두 짝 아래 스테인리스 문턱 띠(문 구멍 폭 전체, 바닥에 묻힘) + 위 가로 틀 아래 가운데 작은 감지기(검은 상자, 불빛 없음)
  b.add('props', paint(at(box(2 * PANE + 0.06, 0.009, T + 0.06), dx, FY + 0.0045, zc + 0.02), 0x9ea3aa));
  b.add('props', paint(at(box(0.22, 0.05, 0.07), dx, FY + H - 0.025, zc - T / 2 - 0.035), 0x1c1e22));
  b.add('props', paint(at(box(0.12, 0.012, 0.004), dx, FY + H - 0.032, zc - T / 2 - 0.071), 0x3a3e46));
  // 방 쪽 문짝 레일 상자(두 짝이 매달려 미끄러지는 기계 덮개): 두 짝이 다 열린 자리까지 덮는다. 문짝 위(2.06m~), 벽 면에서 6.5cm(안쪽 살 기둥 앞까지)
  const railL = 2 * ENTRY_LEAF_W + ENTRY_OPEN + 0.06;
  b.add('props', paint(at(box(railL, 0.26, 0.065), dx, FY + 2.06 + 0.13, zc + T / 2 + 0.0325), W, 0x2e2119));
  b.add('props', paint(at(box(railL, 0.012, 0.067), dx, FY + 2.066, zc + T / 2 + 0.0335), 0x8e939a));   // 아래 알루미늄 레일 띠
  // 고정 유리 칸(바깥 두 칸): 아래 2/3 젖빛 시트(교무실 호박빛) + 위 투명. 열린 짝은 이 칸 뒤(방 쪽)로 겹쳐 들어간다
  const fh = 1.38;
  for (const [a, c] of panes) {
    if (isLeafPane(a, c)) continue;
    const w = c - a - 0.07, m = (a + c) / 2;
    b.add('warmFrost', at(box(w, fh - 0.08, 0.01), m, FY + 0.08 + (fh - 0.08) / 2, zc));
    b.add('glass', at(box(w, H - fh, 0.01), m, FY + fh + (H - fh) / 2, zc));
  }
  // 종이(Q-19): 왼쪽부터 출(동쪽 고정 칸)·입(동쪽 짝)·통(서쪽 짝)·제(서쪽 고정 칸). 짝 종이·작은 종이는 문짝과 같이 움직인다(entryDoorParts)
  const paper: THREE.BufferGeometry[] = [];
  const zf = zc - 0.012, zb = zc - 0.0105;
  [0, 3].forEach((pi) => {
    const k = PANE_SHEET[pi as 0 | 3], [a, c] = panes[pi]!, m = (a + c) / 2 + (pi === 0 ? 0.02 : -0.02);
    paper.push(sheetFront(k, m, FY + 1.45, zf));
    b.add('props', paint(sheetBack(SHEET.w, SHEET.h, m, FY + 1.45, zb), 0xf1efe9));
  });
  // 문 위 작은 입체 글자 '중앙교무실'(무광, 발광 없음) — 밤색 띠 위, 두 짝 가운데
  paper.push(letterFront(dx, FY + H + 0.23, zc - T / 2 - 0.024));
  const mesh = new THREE.Mesh(mergeQuads(paper), entryAtlasMaterial());
  mesh.name = '2f-entry-papers'; mesh.renderOrder = 3;
  ch.group.add(mesh);
  // 문 옆 벽: 카드키·번호판(꺼진 채, 잠긴 문으로 읽히는 불빛 없음)
  b.add('props', paint(at(box(0.09, 0.14, 0.025), x0 - 0.16, FY + 1.3, zc - T / 2 - 0.012), 0x2c2f35));
  b.add('props', paint(at(box(0.06, 0.06, 0.006), x0 - 0.16, FY + 1.32, zc - T / 2 - 0.026), 0x4a4e56));
}

function mergeQuads(gs: THREE.BufferGeometry[], withVar = false): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], vr: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const base = pos.length / 3, gi = g.index!;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    uv.push(...(g.getAttribute('uv').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    if (withVar) vr.push(...(g.getAttribute('aVar').array as Float32Array));
    for (let i = 0; i < gi.count; i++) idx.push(base + gi.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (withVar) out.setAttribute('aVar', new THREE.Float32BufferAttribute(vr, 1));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

// ───────────── 파란 돌출 팻말(T5-17 2층 → T5-20 모든 층) ─────────────
/** 2층 팻말 글자: 'N학년부 교무실' → 'N학년부실'(2층에서 '교무실' 글자는 교무실 하나만, Q-19 ②). 데이터 이름·id 는 그대로 */
export function signText2F(name: string): string {
  const m = /^(\d)학년부 교무실$/.exec(name);
  return m ? `${m[1]}학년부실` : name;
}
// ───────────── 복도 살림(2층) ─────────────
export interface Corr2FInfo { southRooms: RoomLayout[]; northRooms: RoomLayout[]; ext: number; entryX: number | null; holdRect: { x0: number; x1: number } | null }

/** 2층 복도의 기둥·스피커·전선 몰딩·낮은 천장 띠·벤치·창 밑 살림·화장실 팻말·소화전·복도 끝 문과 정수기·로비 고무 타일 */
export function dressCorridor2F(ctx: FloorCtx, info: Corr2FInfo): void {
  const { FY, Y } = ctx;
  const rnd = rng(hashStr('2f-corridor'));
  const solid = (x: number, z: number, w: number, d: number, h: number) => ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x - w / 2, FY, z - d / 2), new THREE.Vector3(x + w / 2, FY + h, z + d / 2)));
  const blob = (x: number, z: number, sx: number, sz: number) => ctx.blobs.push({ x, z, sx, sz });
  const doorNear = (x: number, wallZ: number, r = 0.85) => ctx.floor.rooms.some((q) => q.doors.some((d) => Math.abs(d.pos.z - wallZ) < 0.01 && Math.abs(d.pos.x - x) < r));

  // (1) 문 사이 흰 기둥(방 경계) + 아래 1.1m 아쿠아 바탕에 짙은 청록 사선 면(기둥마다 모양이 조금 다름) + 기둥 위 방송 스피커
  const pillarXs = info.southRooms.slice(1).map((r) => r.rect.x0).filter((x) => !doorNear(x, 1.5, 0.85) && !(info.entryX !== null && x > info.entryX - 1.7 && x < info.entryX + 2.6));
  for (const x of pillarXs) {
    const b = ctx.chunkAt(x).batch, zf = FACE_S - 0.1;
    b.add('wall', at(box(0.5, CEIL_CORR - 1.1, 0.1), x, Y(1.1 + (CEIL_CORR - 1.1) / 2), FACE_S - 0.05));
    b.add('props', paint(at(box(0.5, 1.1, 0.1), x, Y(0.55), FACE_S - 0.05), C2.aqua));
    solid(x, FACE_S - 0.05, 0.5, 0.1, CEIL_CORR);   // 벽에서 0.1m 나온 기둥(몸 반경 안이지만 충돌 점검·발자국과 맞춘다)
    for (const s of [-1, 1]) b.add('props', paint(at(box(0.004, 0.12, 0.1), x + s * 0.252, Y(0.06), FACE_S - 0.05), C2.mint));
    b.add('props', paint(at(box(0.5, 0.12, 0.004), x, Y(0.06), zf - 0.003), C2.mint));
    // 사선 면: 아래 한쪽 모서리에서 위 반대쪽까지(높이·방향 제각각)
    const hTop = 0.55 + rnd() * 0.5, left = rnd() < 0.5, sh = new THREE.Shape();
    if (left) { sh.moveTo(-0.25, 0.12); sh.lineTo(0.25, 0.12); sh.lineTo(0.25, 0.12 + hTop * 0.35); sh.lineTo(-0.25, 0.12 + hTop); }
    else { sh.moveTo(-0.25, 0.12); sh.lineTo(0.25, 0.12); sh.lineTo(0.25, 0.12 + hTop); sh.lineTo(-0.25, 0.12 + hTop * 0.3); }
    const tri = new THREE.ShapeGeometry(sh).rotateY(Math.PI);   // 앞 = −z(복도)
    b.add('props', paint(tri.translate(x, FY, zf - 0.004), C2.teal));
    // 방송 스피커(베이지 상자, 기둥 높이)
    b.add('props', paint(at(box(0.26, 0.32, 0.16), x, Y(2.28), zf - 0.08), C2.speaker, 0xbdb196));
    b.add('props', paint(at(box(0.2, 0.22, 0.004), x, Y(2.28), zf - 0.162), 0x9c9280));
  }
  // (2) 벽 위를 따라가는 흰 전선 몰딩(남쪽 벽 전체, 높이 2.52)
  for (const c of ctx.chunks) c.batch.add('props', paint(at(box(c.x1 - c.x0, 0.025, 0.03), (c.x0 + c.x1) / 2, Y(2.52), FACE_S - 0.015), 0xeeece6));
  // 주황 경광등 하나(교무 구역 동쪽 기둥)
  const beaconX = pillarXs.find((x) => x > 88) ?? pillarXs[0];
  if (beaconX !== undefined) ctx.chunkAt(beaconX).batch.add('props', paint(at(box(0.09, 0.12, 0.09), beaconX + 0.32, Y(2.38), FACE_S - 0.06), 0xe8782c, 0xb85818));

  // (3) 교무 구역(교무실·교감실 줄): 벽을 따라 한 단 낮게 내려온 천장 띠(폭 0.6) + 작은 원형 매입 다운라이트 1.5m 간격(밤에는 꺼짐)
  if (info.holdRect) {
    const a = info.holdRect.x0, c = info.holdRect.x1, zb = FACE_S - 0.3;
    for (let x0 = a; x0 < c - 0.01; x0 += 6) {
      const x1 = Math.min(c, x0 + 6), b = ctx.chunkAt((x0 + x1) / 2).batch;
      b.add('ceiling', at(box(x1 - x0, 0.14, 0.6), (x0 + x1) / 2, Y(CEIL_CORR - 0.07), zb));
      b.add('props', paint(at(box(x1 - x0, 0.14, 0.012), (x0 + x1) / 2, Y(CEIL_CORR - 0.07), zb - 0.3), 0xe8e6e0));
    }
    for (let x = a + 0.75; x < c - 0.3; x += 1.5) {
      const b = ctx.chunkAt(x).batch;
      b.add('props', paint(at(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 10), x, Y(CEIL_CORR - 0.145), zb), 0xd9d8d2));
      b.add('props', paint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.004, 10), x, Y(CEIL_CORR - 0.152), zb), 0x9a9890));
    }
  }

  // (4) 벤치(문 사이 벽, 실내 창 아래): 빨강·크림 2인용 하나씩(휴게실 앞), 연두 3인용(1학년부실 앞). 다리 검은 철제
  const bench = (x: number, len: number, col: number) => {
    const b = ctx.chunkAt(x).batch, z = FACE_S - 0.24, dark = new THREE.Color(col).multiplyScalar(0.78).getHex();
    b.add('props', paint(at(box(len, 0.1, 0.44), x, Y(0.43), z), col, dark));
    b.add('props', paint(at(box(len, 0.4, 0.09), x, Y(0.72), FACE_S - 0.05), col, dark));
    for (const s of [-1, 1]) for (const dz of [-0.17, 0.17]) b.add('props', paint(at(box(0.035, 0.38, 0.035), x + s * (len / 2 - 0.08), Y(0.19), z + dz), 0x24272c));
    solid(x, z, len, 0.48, 0.5); blob(x, z, len + 0.2, 0.7);
  };
  const roomById = (id: string) => info.southRooms.find((r) => r.id === id);
  const lm = roomById('2f-lounge-m'), lf = roomById('2f-lounge-f'), g1 = roomById('2f-g1-office');
  if (lm) bench((lm.rect.x0 + lm.rect.x1) / 2 + 0.1, 1.05, 0xb8433a);
  if (lf) bench((lf.rect.x0 + lf.rect.x1) / 2 - 0.1, 1.05, 0xe6dcc4);
  if (g1) bench((g1.rect.x0 + g1.rect.x1) / 2, 1.6, 0x9cc45a);

  // (5) 바깥쪽 창 벽 아래: 낮은 원목 수납장(긴 구간마다 하나) · 접이식 손수레(흰 비닐 봉투) 하나
  ctx.northWin.forEach(([w0, w1], i) => {
    const w = w1 - w0;
    if (w < 1.6) return;
    const b = ctx.chunkAt((w0 + w1) / 2).batch, z = FACE_N + 0.19;
    if (i % 3 === 0) {
      const x = w0 + 0.75, L = Math.min(1.2, w - 0.4);
      b.add('props', paint(at(box(L, 0.66, 0.36), x + L / 2 - 0.55, Y(0.33), z), C2.oak, 0x8c6644));
      b.add('props', paint(at(box(0.004, 0.56, 0.3), x - 0.55 + L / 2, Y(0.34), z - 0.181), 0x6e5034));
      b.add('props', paint(at(box(L * 0.4, 0.2, 0.26), x - 0.55 + L * 0.3, Y(0.76), z), 0xc9b88e));   // 위에 올린 상자
      solid(x + L / 2 - 0.55, z, L, 0.38, 0.66); blob(x + L / 2 - 0.55, z, L + 0.2, 0.55);
    } else if (i % 5 === 1) {
      const x = w0 + w * 0.6;
      b.add('props', paint(at(box(0.42, 0.03, 0.36), x, Y(0.1), z - 0.02), 0x30343a));
      b.add('props', paint(at(box(0.025, 0.95, 0.025), x + 0.2, Y(0.55), z + 0.14), 0x8a9098));
      b.add('props', paint(at(box(0.36, 0.42, 0.3), x - 0.02, Y(0.33), z - 0.02), 0xeef0ee, 0xd8dcdc));   // 흰 비닐 봉투
      solid(x, z - 0.02, 0.44, 0.38, 0.55);
    }
  });

  // (6) 교무 구역 화장실 입구 팻말(검정 사각 + 노란 테두리 + 흰 사람 그림), 소화전함·소화기·건의함
  for (const r of info.northRooms) {
    if (r.type !== 'wc' || !/wc-[mf]$/.test(r.id)) continue;
    const d = r.doors[0]!, b = ctx.chunkAt(d.pos.x).batch, z = FACE_N + 0.012, y = Y(DOOR_H + 0.3);
    b.add('props', paint(at(box(0.3, 0.3, 0.012), d.pos.x, y, z), 0xf2c94c));
    b.add('props', paint(at(box(0.27, 0.27, 0.014), d.pos.x, y, z + 0.002), 0x16171a));
    b.add('props', paint(at(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 10).rotateX(Math.PI / 2), d.pos.x, y + 0.07, z + 0.011), 0xf4f4f0));
    const female = r.id.endsWith('-f');
    b.add('props', paint(at(female ? new THREE.ConeGeometry(0.06, 0.12, 3).rotateX(Math.PI / 2).rotateZ(Math.PI) : box(0.07, 0.12, 0.006), d.pos.x, y - 0.03, z + 0.011), 0xf4f4f0));
    if (r.id.endsWith('-m')) {
      // 소화전함(크림 철제, 위 빨간 비상벨·버튼) · 바닥 빨간 소화기 · '소화기' 스티커 · 공지 종이
      const hx = r.rect.x0 + 1.0, hz = FACE_N + 0.1;
      b.add('props', paint(at(box(0.72, 1.15, 0.2), hx, Y(0.95), hz), 0xe8e0c8, 0xcfc6ae));
      b.add('props', paint(at(box(0.02, 0.5, 0.004), hx - 0.22, Y(1.0), hz + 0.102), 0xc4452f));
      b.add('props', paint(at(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12).rotateX(Math.PI / 2), hx, Y(1.72), FACE_N + 0.03), 0xd0342a));
      b.add('props', paint(at(box(0.1, 0.1, 0.04), hx + 0.2, Y(1.72), FACE_N + 0.02), 0xd0342a));
      b.add('props', paint(at(new THREE.CylinderGeometry(0.07, 0.075, 0.48, 10), hx - 0.55, Y(0.24), FACE_N + 0.1), 0xc8302a, 0x9c2420));
      b.add('props', paint(at(box(0.16, 0.08, 0.004), hx - 0.55, Y(0.85), FACE_N + 0.003), 0xc8302a));
      for (const [px, py] of [[hx + 0.62, 1.5], [hx + 0.86, 1.42]] as const) b.add('props', paint(at(box(0.21, 0.29, 0.003), px, Y(py), FACE_N + 0.003), 0xf2efe6));
      solid(hx, hz, 0.72, 0.22, 1.5); solid(hx - 0.55, FACE_N + 0.1, 0.16, 0.16, 0.5);
    }
  }
  {   // 빨간 지붕 새집 모양 나무 건의함(앞에 번호 '2') — 교무실 입구 서쪽 벽
    const x = info.entryX !== null ? info.entryX + 3.25 : 70, b = ctx.chunkAt(x).batch, z = FACE_S - 0.1;
    b.add('props', paint(at(box(0.26, 0.3, 0.18), x, Y(1.5), z), 0xc9a072, 0xa8804e));
    for (const s of [-1, 1]) b.add('props', paint(at(box(0.18, 0.025, 0.22).rotateZ(s * 0.62), x + s * 0.07, Y(1.7), z), 0xc0392b));
    b.add('props', paint(at(box(0.1, 0.012, 0.004), x, Y(1.56), z - 0.091), 0x2a1d14));
    b.add('props', paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 10).rotateX(Math.PI / 2), x, Y(1.42), z - 0.092), 0xf4efe2));
  }

  // (7) 복도 끝(동쪽): 짙은 회색 양문(유리 없음) + 위 초록 비상구 유도등 + 천장 돔형 CCTV + 흰 정수기(사물 id '2f-water') + 낮은 원목 장
  {
    const xe = info.ext - T / 2, b = ctx.chunkAt(info.ext - 0.5).batch;
    for (const s of [-1, 1]) {
      b.add('props', paint(at(box(0.05, 2.05, 0.78), xe - 0.03, Y(1.025), s * 0.4), C2.doorGrey, 0x484d54));
      b.add('props', paint(at(box(0.05, 0.05, 0.5), xe - 0.07, Y(1.0), s * 0.4), 0xa8adb4));          // 밀대 손잡이
    }
    b.add('props', paint(at(box(0.06, 0.08, 1.7), xe - 0.03, Y(2.1), 0), 0x6a7078));
    b.add('props', paint(at(box(0.004, 2.0, 0.008), xe - 0.056, Y(1.02), 0), 0x2a2e33));                // 두 짝 사이 틈
    P.place(b, P.exitSign(1), xe - 0.04, Y(2.36), 0);
    ctx.exitGlows.push(new THREE.Vector3(xe - 0.2, Y(2.36), 0));
    b.add('props', paint(at(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), xe - 1.2, Y(CEIL_CORR), -0.9), 0x2a2d33));
    b.add('props', paint(at(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12), xe - 1.2, Y(CEIL_CORR - 0.015), -0.9), 0xe6e6e2));
    // 정수기: 남쪽 벽 모서리, 앞(-x 부품 좌표) = 복도(−z)
    const wx = xe - 0.45, wz = FACE_S - 0.2;
    P.place(b, waterPurifier(), wx, FY, wz, -Math.PI / 2);
    b.add('props', paint(at(box(0.16, 0.012, 0.12), wx, Y(0.72), wz - 0.24), 0xe8e2d4));                  // 컵 받침
    solid(wx, wz, 0.36, 0.34, 1.0); blob(wx, wz, 0.6, 0.55);
    const marker = new THREE.Object3D();
    marker.name = 'prop:2f-water'; marker.userData = { id: '2f-water', kind: 'waterPurifier' };   // 마시는 소리(T3-40a 보류분)를 나중에 붙일 자리
    marker.position.set(wx, Y(0.78), wz - 0.2);
    ctx.group.add(marker);
    // 낮은 원목 장(북쪽 창 아래 모서리)
    const cx = xe - 0.6, cz = FACE_N + 0.22;
    b.add('props', paint(at(box(0.9, 0.62, 0.42), cx, Y(0.31), cz), C2.oak, 0x8c6644));
    b.add('props', paint(at(box(0.004, 0.52, 0.36), cx, Y(0.32), cz + 0.212), 0x6e5034));
    solid(cx, cz, 0.9, 0.44, 0.62); blob(cx, cz, 1.1, 0.6);
  }

  // (8) 교무실 앞 로비(중앙계단 앞 복도): 밝은 회색 돌기 고무 타일 + 가장자리 짙은 파랑 띠
  if (info.entryX !== null) {
    const st = ctx.floor.stairs.find((s) => s.x0 < info.entryX! + 2 && s.x1 > info.entryX! - 4);
    const x0 = Math.min(st ? st.x0 : info.entryX - 2.5, info.entryX - 1.7), x1 = info.entryX + 2.6;
    const b = ctx.chunkAt((x0 + x1) / 2).batch, zA = FACE_N, zB = FACE_S;
    b.add('rubber', at(box(x1 - x0, 0.006, zB - zA), (x0 + x1) / 2, FY + 0.003, 0));
    for (const x of [x0 + 0.05, x1 - 0.05]) b.add('props', paint(at(box(0.1, 0.008, zB - zA), x, FY + 0.004, 0), C2.blueBand));
    b.add('props', paint(at(box(x1 - x0, 0.008, 0.1), (x0 + x1) / 2, FY + 0.004, zB - 0.05), C2.blueBand));
  }
  void IWIN; void NW;
}
