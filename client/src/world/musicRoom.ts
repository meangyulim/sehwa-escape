// 4층 음악실(T5-84, 다시 지음). 선생님 제보: 드럼과 보면대 때문에 피아노로 가기 힘들고 물건 모양이 어색했다.
//  문(동쪽 z 0)에서 들어와 북쪽 통로(z −1.3~1.3)는 비우고, 그랜드피아노 건반이 그 통로를 본다. 학생 의자는 서쪽 칠판을 보는 두 줄,
//  드럼·업라이트·국악기·악기장은 뒤(남쪽) 벽으로 모았다. 악기 형상은 instruments.ts.
import * as THREE from 'three';
import { box, rbox, cyl, paint, at } from '../art/geo';
import * as P from '../art/props';
import { CEIL_CLASS } from './dims';
import { blob, blk, clueLamp, face, inst, lights, solid, spot, sq, type Rm, type Xf } from './furn';
import { buk, drumKit, grandPiano, guitar, guitarAmp, janggu, jing, musicStand, pianoBench, speaker, tabletChair, tambourine, uprightPiano, violinCase, xylophone } from './instruments';
import { pianoKeyTag } from './kit';
import { Pics, SANS, bx, bxr, leafyPlant, pp } from './roomKit';

const put = (rm: Rm, parts: P.Part[], x: number, z: number, ry = 0, h = 0): void => P.place(rm.b, parts, x, rm.base + h, z, ry);
type G2 = CanvasRenderingContext2D;

/** 오선 칠판: 빈 오선 세 줄 + 연습 안내. 음표는 그리지 않는다(피아노 단서로 오해하지 않게) */
const drawStaffBoard = (g: G2, w: number, h: number): void => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#356a54'); gr.addColorStop(1, '#2b5845'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.04)'; for (let k = 0; k < 9; k++) { g.save(); g.translate((k * 97) % w, (k * 53) % h); g.rotate(-0.12); g.fillRect(-120, -12, 260, 26); g.restore(); }
  g.strokeStyle = 'rgba(244,240,226,0.8)'; g.lineWidth = 2;
  for (let s = 0; s < 3; s++) for (let l = 0; l < 5; l++) { const y = h * (0.17 + s * 0.26) + l * h * 0.031; g.beginPath(); g.moveTo(w * 0.035, y); g.lineTo(w * 0.69, y); g.stroke(); }
  g.fillStyle = '#f4f0e2'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.12}px ${SANS}`; g.fillText('합창 연습', w * 0.74, h * 0.2);
  g.font = `400 ${h * 0.075}px ${SANS}`; ['소프라노 앞줄', '메조 가운데', '알토 뒷줄', '악보 챙기기!'].forEach((t, k) => { g.fillStyle = k === 3 ? '#f2c9a0' : '#e6e2d2'; g.fillText(t, w * 0.74, h * (0.38 + k * 0.13)); });
};
/** 작곡가 액자: 머리 모양으로 갈리는 단순한 그림 + 이름 */
const COMPOSERS = [['바흐', '#8a5a3a', '#3a2f2a', '#e8e2d2'], ['모차르트', '#4a6a8a', '#8a2f34', '#eee9dc'], ['베토벤', '#7a3f3a', '#2a2a30', '#5a4a40'], ['쇼팽', '#4f6f4a', '#2f3a34', '#6a4a30']] as const;
const drawComposer = (k: number) => (g: G2, w: number, h: number): void => {
  const [name, bg, coat, hair] = COMPOSERS[k]!; g.fillStyle = '#5a3c26'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a868'; g.fillRect(w * 0.045, h * 0.035, w * 0.91, h * 0.93); g.fillStyle = '#efe6d2'; g.fillRect(w * 0.075, h * 0.058, w * 0.85, h * 0.884);
  const gr = g.createRadialGradient(w * 0.5, h * 0.36, 4, w * 0.5, h * 0.4, w * 0.6); gr.addColorStop(0, '#d8c8a4'); gr.addColorStop(1, bg); g.fillStyle = gr; g.fillRect(w * 0.12, h * 0.09, w * 0.76, h * 0.7);
  g.save(); g.beginPath(); g.rect(w * 0.12, h * 0.09, w * 0.76, h * 0.7); g.clip();
  const cx = w * 0.5, cy = h * 0.4, E = (x: number, y: number, rx: number, ry: number, c: string): void => { g.fillStyle = c; g.beginPath(); g.ellipse(cx + x * w, cy + y * h, rx * w, ry * h, 0, 0, Math.PI * 2); g.fill(); };
  if (k < 2) { E(0, -0.05, 0.2, 0.15, hair); for (const s of [-1, 1]) for (let r = 0; r < (k ? 2 : 4); r++) E(s * 0.17, -0.01 + r * 0.06, 0.065, 0.04, hair); }          // 가발
  else if (k === 2) { E(0, -0.07, 0.21, 0.15, hair); for (let r = 0; r < 9; r++) { const a = Math.PI * (0.95 + r * 0.137); E(Math.cos(a) * 0.19, -0.05 + Math.sin(a) * 0.12, 0.05, 0.04, hair); } }   // 헝클어진 머리
  else E(0.02, -0.06, 0.17, 0.14, hair);
  E(0, 0.42, 0.34, 0.2, coat); g.fillStyle = '#f4f0e4'; g.beginPath(); g.moveTo(cx - w * 0.09, cy + h * 0.2); g.lineTo(cx + w * 0.09, cy + h * 0.2); g.lineTo(cx, cy + h * 0.36); g.fill();
  E(0, 0.03, 0.125, 0.125, '#edc8a6'); if (k >= 2) { g.fillStyle = hair; g.beginPath(); g.ellipse(cx, cy - h * 0.05, w * 0.13, h * 0.06, k === 3 ? 0.2 : 0, Math.PI, Math.PI * 2); g.fill(); }
  g.fillStyle = '#3a2a22'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * w * 0.045, cy + h * 0.03, w * 0.011, 0, Math.PI * 2); g.fill(); g.fillRect(cx + s * w * 0.045 - w * 0.022, cy + h * 0.006, w * 0.044, h * 0.006); }
  g.strokeStyle = '#a8644c'; g.lineWidth = w * 0.012; g.beginPath(); g.arc(cx, cy + h * 0.065, w * 0.03, 0.3, Math.PI - 0.3); g.stroke(); g.restore();
  g.fillStyle = '#4a3626'; g.font = `700 ${h * 0.075}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w * 0.5, h * 0.865);
};
const drawConcert = (g: G2, w: number, h: number): void => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#27355e'); gr.addColorStop(1, '#8a4a66'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(255,240,200,${0.25 + (k % 4) * 0.15})`; g.beginPath(); g.arc((k * 71) % w, (k * 37) % (h * 0.5), 1.5 + (k % 3), 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#f6e7c4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.115}px ${SANS}`; g.fillText('가을 음악회', w / 2, h * 0.3); g.font = `400 ${h * 0.055}px ${SANS}`; g.fillText('강당 · 저녁 여섯 시', w / 2, h * 0.42);
  g.fillStyle = '#1a1c2c'; g.fillRect(0, h * 0.8, w, h * 0.2); for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(w * (0.08 + k * 0.105), h * (0.79 - (k % 2) * 0.02), w * 0.04, 0, Math.PI * 2); g.fill(); }
};

/** 벽 안내 둘: 이용 약속 · 합창 자리표(색 점) */
const drawRules = (g: G2, w: number, h: number): void => {
  g.fillStyle = '#fbf7ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a86a8'; g.fillRect(0, 0, w, h * 0.22); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = `700 ${h * 0.125}px ${SANS}`; g.fillText('음악실 약속', w / 2, h * 0.115);
  g.textAlign = 'left'; g.font = `400 ${h * 0.098}px ${SANS}`; ['악기는 제자리에', '피아노 위에 물 금지', '창문 닫고 연습하기'].forEach((t, k) => { g.fillStyle = ['#d9776c', '#e8b04a', '#6fa86a'][k]!; g.beginPath(); g.arc(w * 0.09, h * (0.38 + k * 0.2), h * 0.03, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3f3a34'; g.fillText(t, w * 0.15, h * (0.385 + k * 0.2)); });
};
const drawSeating = (g: G2, w: number, h: number): void => {
  g.fillStyle = '#f6f1e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#3f3a34'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.11}px ${SANS}`; g.fillText('합창 자리표', w / 2, h * 0.12);
  ['#e08a7a', '#e8c06a', '#7fae8a'].forEach((c, r) => { for (let k = 0; k < 9 + r; k++) { const a = Math.PI * (0.15 + (0.7 * k) / (8 + r)), R = w * (0.2 + r * 0.085); g.fillStyle = c; g.beginPath(); g.arc(w / 2 - Math.cos(a) * R * 1.35, h * 0.98 - Math.sin(a) * R * 1.32, w * 0.018, 0, Math.PI * 2); g.fill(); } });
  g.fillStyle = '#6a5a48'; g.fillRect(w * 0.45, h * 0.88, w * 0.1, h * 0.06);
};

/** 세로 살 나무 흡음판: 벽을 따라 a~b, fixed = 벽 면, out = 방 안쪽 부호. 바닥에서 2.35m 까지 */
function slatWall(rm: Rm, axis: 'x' | 'z', a: number, b: number, fixed: number, out: number): void {
  const L = b - a, n = Math.round(L / 0.085), y0 = 0.12, h = 2.2;
  const one = (w: number, hh: number, d: number, c: number, along: number, off: number, y: number, bot?: number): void => {
    rm.b.add('props', at(paint(axis === 'x' ? box(w, hh, d) : box(d, hh, w), c, bot), axis === 'x' ? along : fixed + out * off, rm.base + y, axis === 'x' ? fixed + out * off : along));
  };
  one(L, h, 0.012, 0x5a3e2a, (a + b) / 2, 0.012, y0 + h / 2);
  for (let k = 0; k < n; k++) one(0.052, h, 0.026, k % 5 === 2 ? 0xcf9f6a : 0xc59460, a + ((k + 0.5) / n) * L, 0.032, y0 + h / 2, 0xa5784a);
  one(L, 0.05, 0.056, 0x7a5636, (a + b) / 2, 0.03, y0 + h + 0.02); one(L, 0.12, 0.05, 0x5e4028, (a + b) / 2, 0.027, 0.06);
}

/** 물건이 많아 여러 걸음에 나눠 짓는다(층 미리 짓기 중 화면이 멈추지 않게) */
export function* buildMusicRoom(rm: Rm): Generator<void, void, void> {
  const { x0: W, x1: Ea, z0: N } = rm, S = rm.z1 - 0.05;   // 남쪽 바깥벽은 10cm 더 두꺼워 안쪽 면이 5cm 들어와 있다
  // ---- 벽: 나무 살 + 하늘색 천 흡음판(나무·하늘색 사각 무늬, SPACES music) ----
  slatWall(rm, 'z', 1.55, S, W, 1); yield; slatWall(rm, 'z', 1.35, S, Ea, -1); yield; slatWall(rm, 'x', W + 0.06, Ea - 0.06, S, -1); yield;
  const SKY = [0x8fc4de, 0x6fa9c8, 0xb7d9e8];
  const pad = (z: number, y: number, k: number, fixed: number, out: number): void => { rm.b.add('props', at(paint(rbox(0.05, 0.56, 0.56, 0.02), SKY[k]!, new THREE.Color(SKY[k]!).multiplyScalar(0.82).getHex()), fixed + out * 0.07, rm.base + y, z)); };
  for (const [z, y, k] of [[7.55, 1.62, 0], [8.15, 1.02, 1], [8.15, 2.1, 2], [1.98, 0.75, 1], [2.2, 2.1, 0]] as const) pad(z, y, k, W, 1);
  for (const [z, y, k] of [[1.75, 1.0, 0], [2.6, 1.66, 1], [1.95, 2.1, 2], [6.5, 2.1, 0], [7.1, 1.4, 2], [7.75, 2.1, 1], [8.4, 1.05, 0]] as const) pad(z, y, k, Ea, -1);
  yield;
  // ---- 서쪽 벽: 오선 칠판 + 작곡가 액자 + 시계 ----
  const pics = new Pics(1024, 1024), bz = 4.85, bw = 4.2, bh = bw / 3;
  const board = pics.cell(1020, 340, drawStaffBoard), heads = [0, 1, 2, 3].map((k) => pics.cell(200, 260, drawComposer(k))), poster = pics.cell(210, 300, drawConcert), rules = pics.cell(300, 220, drawRules), seat = pics.cell(300, 220, drawSeating);
  blk(rm, 0.05, bh + 0.1, bw + 0.1, W + 0.075, 1.6 - bh / 2 - 0.05, bz, 0xb9bec4, 0x969ca4); pics.put(board, bw, W + 0.104, rm.base + 1.6, bz, Math.PI / 2);
  sq(rm, 0.1, 0.03, bw + 0.1, W + 0.145, 1.6 - bh / 2 - 0.09, bz, 0xc9ced4, 0x9aa1aa);
  put(rm, [bxr(0.05, 0.035, 0.12, 0x4a4f58, 0, 0.018, 0, 0.1), bx(0.02, 0.02, 0.09, 0xf6f3ea, 0, 0.011, 0.3), bx(0.02, 0.02, 0.07, 0xf0c04a, 0, 0.011, 0.42), bx(0.02, 0.02, 0.08, 0xe88a9a, 0, 0.011, 0.52)], W + 0.15, bz - 1.2, 0, 1.6 - bh / 2 - 0.06);
  heads.forEach((c, k) => { const z = bz - 1.35 + k * 0.9; blk(rm, 0.03, 0.42, 0.325, W + 0.02, 2.375, z, 0x5a3c26); pics.put(c, 0.315, W + 0.0375, rm.base + 2.585, z, Math.PI / 2); });
  put(rm, P.clock(10, 10), W + 0.02, bz + 2.7, 0, 2.58);
  // 지휘대 + 총보대
  blk(rm, 0.8, 0.1, 1.1, W + 0.95, 0, 6.05, 0xa87a4a, 0x7c5530); blk(rm, 0.74, 0.014, 1.04, W + 0.95, 0.1, 6.05, 0x7a323c); put(rm, musicStand(true), W + 1.55, 6.05); blob(rm, W + 0.95, 6.05, 1.2, 1.5); solid(rm, W + 1.55, 6.05, 0.3, 0.4, 1.2);
  yield;
  // ---- 그랜드피아노: 건반이 북쪽 통로를 본다 ----
  const px = W + 2.45, pz = 3.3, ry = face(0, -1), kz = pz - 0.95;
  for (const [k, c] of [0x5c2430, 0x8a3c48, 0x74303c].entries()) sq(rm, 2.3 - k * 0.14, 0.008 + k * 0.005, 3.0 - k * 0.14, px, 0, pz - 0.15, c);   // 깔개
  put(rm, grandPiano(), px, pz, ry, 0.018); put(rm, pianoBench(), px, kz - 0.36, ry, 0.018);
  put(rm, pianoKeyTag(), px - 0.45, kz + 0.2, ry, 0.88);                                     // T5-63: 학생회 메모와 같은 건반 띠 종이
  solid(rm, px, pz, 1.55, 1.96, 1.0); blob(rm, px, pz, 2.0, 2.5);
  spot(rm, `p-4f-piano|${rm.r.id}`, px, kz - 0.4, 2.7, [px, 0.86, kz + 0.08]);
  clueLamp(rm, 'p-4f-piano', px, 1.95, kz - 0.1, 0.55, 3.2);   // T5-46
  yield;
  // ---- 학생 의자 두 줄 × 네 칸(가운데 통로), 칠판을 본다 ----
  const seats: Xf[] = [], xs = [5.15, 6.2];
  for (const x of xs) for (const z of [3.05, 3.8, 5.6, 6.35]) seats.push({ x, y: rm.base, z, ry: ((z * 7 + x * 3) % 1) * 0.12 - 0.06 });
  inst(rm, tabletChair(), seats, true); for (const x of xs) for (const z of [3.42, 5.97]) { solid(rm, x, z, 0.5, 1.2, 0.9); blob(rm, x, z, 0.9, 1.6); }
  put(rm, [bxr(0.21, 0.004, 0.29, 0xfbf8ee, 0, 0.002, 0, 0.2), bxr(0.2, 0.004, 0.28, 0xf3ecd8, 0.02, 0.007, 0.02, -0.1)], 5.02, 3.97, 0, 0.685); put(rm, [bxr(0.2, 0.02, 0.24, 0x3a6a9a, 0, 0.01, 0, 0.12)], 6.07, 5.77, 0, 0.685);
  yield;
  // ---- 남쪽 벽: 업라이트 · 악기장 · 국악기 · 드럼(구석) ----
  put(rm, uprightPiano(), 1.35, S - 0.42, ry); put(rm, pianoBench(0.6), 1.35, S - 1.05, ry); solid(rm, 1.35, S - 0.4, 1.54, 0.72, 1.25); blob(rm, 1.35, S - 0.5, 1.9, 1.2);
  const sx = 3.45, sw = 2.0, cell = (k: number): number => sx - sw / 2 + (k + 0.5) * (sw / 4);   // 악기장: 네 칸 × 두 단
  sq(rm, sw, 1.5, 0.02, sx, 0, S - 0.08, 0x8a6444); for (const y of [0.06, 0.76, 1.485]) sq(rm, sw + 0.01, 0.03, 0.42, sx, y, S - 0.29, 0xd2ab7a, 0xac855a); for (let k = 0; k <= 4; k++) sq(rm, 0.028, 1.5, 0.4, sx - sw / 2 + (k / 4) * sw, 0, S - 0.28, 0xc29a68, 0x9c7448);
  solid(rm, sx, S - 0.26, sw + 0.04, 0.5, 1.5); blob(rm, sx, S - 0.35, 2.4, 1.0);
  [0x5a3a2c, 0x2f4460, 0x54304a].forEach((c, k) => put(rm, violinCase(c), cell(0) - 0.15 + k * 0.15, S - 0.3, ry, 0.79)); [0x3a5248, 0x6a4030].forEach((c, k) => put(rm, violinCase(c), cell(1) - 0.09 + k * 0.17, S - 0.3, ry, 0.79));
  for (let k = 0; k < 3; k++) put(rm, tambourine(), cell(2), S - 0.29, k * 0.7, 0.79 + k * 0.057);
  put(rm, [pp(at(rbox(0.36, 0.3, 0.3, 0.015), 0, 0.15, 0), 0xe0cfa8, 0xbca67c), bx(0.2, 0.07, 0.004, 0xf6f2e6, 0, 0.17, -0.153)], cell(3), S - 0.3, 0, 0.79);
  put(rm, buk(), cell(0), S - 0.3, 0, 0.09); put(rm, buk(), cell(1), S - 0.3, 0.4, 0.09);
  for (let k = 0; k < 9; k++) sq(rm, 0.026 + (k % 3) * 0.008, 0.29 + (k % 2) * 0.02, 0.24, cell(2) - 0.17 + k * 0.042, 0.09, S - 0.28, [0x9a3f3a, 0x3a5f8a, 0xe0c58a, 0x4a7a5a][k % 4]!);
  for (let k = 0; k < 8; k++) sq(rm, 0.03, 0.3, 0.24, cell(3) - 0.16 + k * 0.044, 0.09, S - 0.28, [0x5a4a7a, 0xe8e0cc, 0xb0563c][k % 3]!);
  put(rm, xylophone(), cell(0) + 0.25, S - 0.29, Math.PI / 2, 1.515); put(rm, leafyPlant(12, 0xe6e2d8).map((q) => ({ key: q.key, g: q.g.clone().scale(0.42, 0.42, 0.42) })), cell(3), S - 0.29, 0, 1.515);
  yield;
  put(rm, janggu(), 5.05, S - 0.42, Math.PI / 2 + 0.1); put(rm, janggu(), 5.02, S - 0.92, Math.PI / 2 - 0.12); solid(rm, 5.04, S - 0.62, 0.72, 1.05, 0.45); blob(rm, 5.04, S - 0.65, 1.0, 1.3);
  put(rm, jing(), 5.06, S - 0.14, ry); pics.put(poster, 0.6, sx, rm.base + 2.12, S - 0.062, Math.PI);
  yield;
  const dx = Ea - 1.15, dz = S - 1.2;   // 드럼은 남동쪽 구석, 둥근 깔개 위
  rm.b.add('props', at(paint(cyl(1.12, 1.12, 0.01, 44), 0x3f4c5c), dx, rm.base + 0.005, dz)); rm.b.add('props', at(paint(cyl(1.04, 1.04, 0.016, 44), 0x5a6a7c), dx, rm.base + 0.008, dz));
  put(rm, drumKit(), dx - 0.1, dz, 0.55, 0.016); solid(rm, dx - 0.05, dz, 1.55, 1.7, 1.0); blob(rm, dx, dz, 2.2, 2.2);
  yield;
  // ---- 동쪽 벽: 통기타 걸이 · 앰프 · 접어 모은 보면대 ----
  sq(rm, 0.03, 0.09, 2.5, Ea - 0.06, 1.99, 4.6, 0x7a5636);
  ([[0xd9a35c, 0x8a5426], [0xb8683a, 0x6a3418], [0xe6c48a, 0x9a6a38], [0x4a3e46, 0x2c2628]] as const).forEach(([a, b], k) => put(rm, guitar(a, b), Ea - 0.045, 3.65 + k * 0.63, 0, 1.36));
  put(rm, guitarAmp(), Ea - 0.24, 2.95, 0.12); solid(rm, Ea - 0.25, 2.95, 0.4, 0.55, 0.5);
  for (let k = 0; k < 4; k++) put(rm, musicStand(false), Ea - 0.36 - (k % 2) * 0.1, 1.74 + k * 0.16, 0.15 + k * 0.05); solid(rm, Ea - 0.4, 1.98, 0.5, 0.75, 1.2);
  yield;
  // 앞쪽 두 모서리 스탠드 스피커
  put(rm, speaker(), W + 0.42, 7.72, face(1, -0.4)); solid(rm, W + 0.42, 7.72, 0.45, 0.45, 1.8); put(rm, speaker(), W + 0.42, 1.95, face(1, 0.5)); solid(rm, W + 0.42, 1.95, 0.45, 0.45, 1.8);
  yield;
  // ---- 북쪽 벽(통로): 천 흡음판 무늬 + 이용 약속 · 자리표 액자 + 낮은 벽걸이(우쿨렐레) ----
  ([[2.5, 1.0, 0], [2.5, 1.62, 1], [3.12, 1.62, 2], [6.3, 1.62, 0], [6.3, 1.0, 2], [5.68, 1.62, 1]] as const).forEach(([x, y, k]) => rm.b.add('props', at(paint(rbox(0.56, 0.56, 0.05, 0.02), SKY[k]!, new THREE.Color(SKY[k]!).multiplyScalar(0.82).getHex()), x, rm.base + y, N + 0.027)));
  for (const [c, x] of [[rules, 4.03], [seat, 4.83]] as const) { blk(rm, 0.72, 0.54, 0.025, x, 1.43, N + 0.014, 0x6a4a30); pics.put(c, 0.66, x, rm.base + 1.7, N + 0.028, 0); }
  sq(rm, 1.5, 0.08, 0.03, 4.43, 1.24, N + 0.016, 0x7a5636);
  ([[0xd9a35c, 0x8a5426], [0x7fb8c8, 0x4a7c8c], [0xe08a7a, 0x9a5246], [0xe6c48a, 0x9a6a38]] as const).forEach(([a, b], k) => put(rm, guitar(a, b).map((q) => ({ key: q.key, g: q.g.clone().scale(0.62, 0.62, 0.62) })), 3.9 + k * 0.36, N + 0.03, face(0, 1), 0.86));
  yield;
  // ---- 천장: 매달린 흡음 구름판 셋 ----
  for (const [x, z, c] of [[2.5, 6.2, 0x9fcbe0], [5.7, 4.6, 0xeee2ca], [5.7, 7.4, 0x9fcbe0]] as const) {
    blk(rm, 1.5, 0.05, 1.1, x, 2.62, z, c, 0xc8d4da);
    for (const a of [-0.6, 0.6]) for (const b of [-0.4, 0.4]) rm.b.add('metal', at(box(0.004, CEIL_CLASS - 2.67, 0.004), x + a, rm.base + (CEIL_CLASS + 2.67) / 2, z + b));
  }
  yield;
  pics.build(rm, '합창연습소프라노앞줄메조가운데알토뒷악보챙기바흐모차르트베벤쇼팽을음회강당저녁여섯시실약속는제자리피위물금지창문닫고하표');
  lights(rm, 2, 3, CEIL_CLASS, 2);
}
