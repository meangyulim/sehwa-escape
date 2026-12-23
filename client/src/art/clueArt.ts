// 단서 그림(T5-74). 그림 한 장을 두 곳에 쓴다: 방 안의 3D 소품(달력·메모·노트·칠판)과 그 소품을 조사했을 때 펴지는 종이.
// 그래서 멀리서 본 것과 가까이서 본 것이 같다. 넣는 법이나 답은 글로 적지 않는다 — 읽어 내는 것이 퍼즐이다.
// card 가 null 이면 단서 없는 기본 그림(동그라미 없는 달력, 빈 오선 …): 서버가 알려 주기 전의 소품 모습.
import * as THREE from 'three';
import type { ClueCard } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import { FOODS, MARKS, STAGE_COLOR, TRAY, drawShapes, wellScale } from './storyArt';

/** 단서 그림 다섯 + 벽에 걸린 참고표(dyes = 화학실 지시약 색 표: 누구에게나 같다) */
export type ClueKind = ClueCard['kind'] | 'dyes';
type G = CanvasRenderingContext2D;
const T = lines.ui.clue;
const INK = '#2a2418', PENCIL = '#8a8172', RED = '#c4302b', BLUE = '#3466b0', CHALK = '#f1eee2', PAPER = '#f3e2a0';
/** 그림 크기(px). 3D 판의 가로세로 비율도 여기서 정한다 */
export const CLUE_SIZE: Record<ClueKind, readonly [number, number]> = { calendar: [768, 1024], staff: [1024, 720], books: [1024, 720], beakers: [1024, 720], circuit: [1024, 640], dyes: [1024, 700], program: [1024, 800], tray: [1024, 640] };
export const clueAspect = (k: ClueKind): number => CLUE_SIZE[k][0] / CLUE_SIZE[k][1];

const hand = (px: number): string => `700 ${px}px ${document.documentElement?.dataset?.hand === 'pen' ? "'Sehwa Pen'" : "'Gaegu'"}, 'Sehwa Sans', 'Malgun Gothic', cursive`;
const sans = (px: number): string => `800 ${px}px 'Sehwa Sans', 'Malgun Gothic', sans-serif`;

function text(g: G, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center', maxW = Infinity): void {
  g.font = font; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
  if (Number.isFinite(maxW)) g.fillText(s, x, y, maxW); else g.fillText(s, x, y);
}
/** 손으로 그은 선: 가운데가 아주 조금 휜다(같은 자리에는 늘 같은 모양) */
function stroke(g: G, x0: number, y0: number, x1: number, y1: number, w: number, color: string): void {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, k = Math.sin(x0 * 0.73 + y1 * 1.31) * Math.min(5, L * 0.014);
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2 - ((y1 - y0) / L) * k, (y0 + y1) / 2 + ((x1 - x0) / L) * k, x1, y1); g.stroke();
}
function arrow(g: G, x0: number, y0: number, x1: number, y1: number, w: number, color: string): void {
  stroke(g, x0, y0, x1, y1, w, color);
  const a = Math.atan2(y1 - y0, x1 - x0), h = w * 3.4;
  for (const d of [-0.55, 0.55]) stroke(g, x1, y1, x1 - Math.cos(a + d) * h, y1 - Math.sin(a + d) * h, w, color);
}
/** 열쇠 낙서(열쇠함·달력 위 황동 열쇠와 같은 모양) */
function key(g: G, x: number, y: number, s: number, color: string): void {
  g.save(); g.translate(x, y); g.rotate(-0.5); g.strokeStyle = color; g.lineWidth = s * 0.16; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(-s * 0.55, 0, s * 0.32, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-s * 0.22, 0); g.lineTo(s * 0.8, 0); g.moveTo(s * 0.5, 0); g.lineTo(s * 0.5, s * 0.3); g.moveTo(s * 0.76, 0); g.lineTo(s * 0.76, s * 0.34); g.stroke();
  g.restore();
}
/** 노란 메모지 바탕 + 붉은 핀 */
function memoPaper(g: G, w: number, h: number): void {
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,255,255,.22)'); sh.addColorStop(1, 'rgba(120,90,30,.16)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(60,40,10,.25)'; g.beginPath(); g.ellipse(w / 2 + 5, 41, 17, 15, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = RED; g.beginPath(); g.arc(w / 2, 34, 17, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(w / 2 - 5, 28, 5, 0, Math.PI * 2); g.fill();
}

// ---- 교무실 달력 ----
/** 11월(게임 날짜 11/26 목, Q-19)은 1일이 일요일 */
const DAYS = 30, COLS = 7;
function calendar(g: G, w: number, h: number, days: readonly number[]): void {
  g.fillStyle = '#f6f2e6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#b9402f'; g.fillRect(0, 0, w, 150);
  text(g, T.month, w / 2, 80, sans(96), '#fbf6ea');
  const mx = 34, top = 236, cw = (w - mx * 2) / COLS, ch = (h - top - 26) / 5;
  [...T.week].forEach((d, i) => text(g, d, mx + cw * (i + 0.5), 196, sans(38), i === 0 ? '#b9402f' : i === 6 ? BLUE : '#4a453a'));
  g.strokeStyle = 'rgba(70,64,50,.32)'; g.lineWidth = 2;
  for (let r = 0; r <= 5; r++) { g.beginPath(); g.moveTo(mx, top + r * ch); g.lineTo(w - mx, top + r * ch); g.stroke(); }
  for (let c = 0; c <= COLS; c++) { g.beginPath(); g.moveTo(mx + c * cw, top); g.lineTo(mx + c * cw, top + ch * 5); g.stroke(); }
  const at = (d: number) => ({ x: mx + ((d - 1) % COLS + 0.5) * cw, y: top + (Math.floor((d - 1) / COLS) + 0.4) * ch });
  for (let d = 1; d <= DAYS; d++) { const p = at(d), c = (d - 1) % COLS; text(g, String(d), p.x, p.y, sans(50), c === 0 ? '#b9402f' : c === 6 ? BLUE : '#322e26'); }
  // 다른 표시도 있다(파란 밑줄·초록 별): 열쇠 그림이 붙은 붉은 동그라미만 열쇠함 번호다
  const free = [19, 4, 24, 13].filter((d) => !days.includes(d));
  const exam = at(free[0]!), meal = at(free[1]!);
  stroke(g, exam.x - 40, exam.y + 32, exam.x + 40, exam.y + 30, 6, BLUE);
  text(g, T.marks[0]!, exam.x, exam.y + 58, hand(27), BLUE, 'center', cw - 6);
  text(g, `☆${T.marks[1]!}`, meal.x, meal.y + 56, hand(28), '#3f8a4c', 'center', cw - 6);
  for (const d of days) {
    if (d < 1 || d > DAYS) continue;
    const p = at(d);
    g.strokeStyle = RED; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.ellipse(p.x, p.y, 45, 39, -0.15, 0.3, Math.PI * 2 + 0.55); g.stroke();
    key(g, p.x + 16, p.y + 60, 27, RED);
  }
  // 30일 뒤 빈칸에 붉은 손글씨(T5-101): 무엇의 번호이고 어떻게 잇는지. 날짜(답)는 적지 않는다
  const nx = mx + cw * 2 + 14, ny = top + ch * 4;
  key(g, nx + 16, ny + ch * 0.32, 24, RED);
  text(g, T.calNote[0]!, nx + 60, ny + ch * 0.32, hand(40), RED, 'left', cw * 5 - 80);
  text(g, T.calNote[1]!, nx + 60, ny + ch * 0.72, hand(40), RED, 'left', cw * 5 - 80);
}

// ---- 학생회 메모(오선) ----
/** 맨 아랫줄 = 미(0). 한 칸 = 줄·칸 하나 */
const STEP: Record<string, number> = { 도: -2, 레: -1, 미: 0, 파: 1, 솔: 2, 라: 3, 시: 4 };
function clef(g: G, x: number, y: number, s: number, color: string): void {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = color; g.lineWidth = 0.19; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0.05, 0.42);
  g.bezierCurveTo(-0.62, 0.38, -0.6, -0.6, 0.1, -0.62); g.bezierCurveTo(0.95, -0.62, 0.95, 0.82, 0.05, 0.95);
  g.bezierCurveTo(-1.15, 1.02, -1.45, -0.4, -0.7, -1.3); g.bezierCurveTo(-0.1, -1.98, 0.5, -2.35, 0.42, -3.2);
  g.bezierCurveTo(0.34, -3.95, -0.12, -3.75, -0.12, -2.9); g.lineTo(0.3, 1.75); g.bezierCurveTo(0.36, 2.5, -0.42, 2.6, -0.52, 2.05); g.stroke();
  g.fillStyle = color; g.beginPath(); g.arc(-0.42, 2.0, 0.2, 0, Math.PI * 2); g.fill();
  g.restore();
}
function note(g: G, x: number, y0: number, gap: number, step: number, color: string, stem = true): void {
  const y = y0 - step * gap / 2;
  if (step <= -2) stroke(g, x - gap * 1.05, y0 + gap, x + gap * 1.05, y0 + gap, 5, color);
  g.fillStyle = color; g.beginPath(); g.ellipse(x, y, gap * 0.62, gap * 0.45, -0.35, 0, Math.PI * 2); g.fill();
  if (stem) stroke(g, x + gap * 0.56, y - gap * 0.1, x + gap * 0.56, y - gap * 3, 6, color);
}
function staff(g: G, w: number, h: number, title: string, notes: readonly string[]): void {
  memoPaper(g, w, h);
  if (title) { text(g, title, w / 2, 112, hand(84), INK); stroke(g, w / 2 - 120, 160, w / 2 + 120, 157, 6, RED); }
  const x0 = 70, x1 = w - 70, gap = 46, y0 = 470;   // y0 = 맨 아랫줄
  for (let k = 0; k < 5; k++) stroke(g, x0, y0 - k * gap, x1, y0 - k * gap, 4, '#4a4234');
  clef(g, x0 + 62, y0 - gap, gap, INK);
  // 연필로 적어 둔 첫 자리 '도' 하나: 여기서부터 한 칸씩 세면 된다
  const px = x0 + 190;
  note(g, px, y0, gap, STEP.도!, PENCIL, false); text(g, T.base, px, y0 + gap * 2.1, hand(46), PENCIL);
  g.setLineDash([10, 12]); stroke(g, px + 82, y0 - gap * 4.3, px + 82, y0 + gap * 1.2, 4, PENCIL); g.setLineDash([]);
  const from = px + 170, step = (x1 - 60 - from) / 3;
  notes.forEach((n, i) => note(g, from + i * step, y0, gap, STEP[n] ?? 0, INK));
  // 음악실 피아노로: 작은 건반(피아노 앞판 꼬리표와 같은 그림)
  const kw = 34, ky = 604, kx = w / 2 - kw * 3.5;
  g.fillStyle = '#fbf8ee'; g.fillRect(kx, ky, kw * 7, 84); g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(kx, ky, kw * 7, 84);
  for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(kx + k * kw, ky); g.lineTo(kx + k * kw, ky + 84); g.stroke(); }
  g.fillStyle = INK; for (const k of [1, 2, 4, 5, 6]) g.fillRect(kx + k * kw - 10, ky, 20, 50);
}

// ---- 사서 메모(책등 셋) ----
function books(g: G, w: number, h: number, order: readonly string[]): void {
  memoPaper(g, w, h);
  // 귀퉁이 붉은 책갈피(서가 안내판·대출대 서랍과 같은 표시, T5-63)
  g.fillStyle = RED; g.beginPath(); g.moveTo(w - 96, 0); g.lineTo(w - 52, 0); g.lineTo(w - 52, 128); g.lineTo(w - 74, 104); g.lineTo(w - 96, 128); g.fill();
  const COL = ['#3d6f9e', '#a8583c', '#4b7f56'], bw = 128, bh = 420, y = 116;
  for (let i = 0; i < 3; i++) {
    const x = 92 + i * 216;
    g.fillStyle = COL[i]!; g.fillRect(x, y, bw, bh);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, 16, bh); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + bw - 14, y, 14, bh);
    g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(x, y, bw, bh);
    const name = [...(order[i] ?? '')], s = Math.min(80, 280 / Math.max(1, name.length));
    name.forEach((c, k) => text(g, c, x + bw / 2, y + 160 - (name.length - 1) * s / 2 + k * s, hand(s * 0.92), '#fbf6ea'));
    // 분류표: 맨 앞 칸만 비어 있고 붉게 둘렀다(그 숫자를 찾아라)
    g.fillStyle = '#fbf8ee'; g.fillRect(x + 8, y + bh - 104, bw - 16, 72);
    text(g, '00', x + 86, y + bh - 66, hand(54), '#8a8172');
    g.strokeStyle = RED; g.lineWidth = 6; g.strokeRect(x + 18, y + bh - 95, 36, 54);
    if (i < 2) arrow(g, x + bw + 16, y + bh / 2, x + bw + 72, y + bh / 2, 8, INK);
  }
  // → 서랍의 세 칸
  arrow(g, 672, y + bh / 2, 736, y + bh / 2, 8, INK);
  g.strokeStyle = INK; g.lineWidth = 7; g.strokeRect(762, 236, 214, 176);
  for (let i = 0; i < 3; i++) { g.strokeStyle = RED; g.lineWidth = 6; g.strokeRect(784 + i * 60, 268, 48, 66); }
  g.fillStyle = INK; g.beginPath(); g.ellipse(869, 374, 30, 11, 0, 0, Math.PI * 2); g.fill();
  text(g, T.drawer, 869, 466, hand(48), INK, 'center', 240);
  stroke(g, 80, 610, w - 80, 604, 4, 'rgba(74,58,40,.35)');
}

// ---- 실험 노트(색을 비운 비커 셋) ----
function beakers(g: G, w: number, h: number, steps: readonly { ind: string; ph: string }[]): void {
  g.fillStyle = '#f7f4ea'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,130,190,.28)'; g.lineWidth = 2;
  for (let y = 60; y < h; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = 'rgba(196,48,43,.4)'; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, h); g.stroke();
  for (let i = 0; i < 3; i++) {
    const s = steps[i], x = 220 + i * 292, y = 300, bw = 150, bh = 176;
    // 스포이트(시약장 유리문 표지와 같은 그림)
    g.fillStyle = RED; g.beginPath(); g.ellipse(x, y - 196, 21, 32, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9aa0a6'; g.fillRect(x - 16, y - 168, 32, 12);
    g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 10, y - 154); g.lineTo(x - 8, y - 92); g.lineTo(x, y - 70); g.lineTo(x + 8, y - 92); g.lineTo(x + 10, y - 154); g.stroke();
    if (s) text(g, s.ind, x, y - 40, hand(s.ind.length > 4 ? 42 : 50), BLUE, 'center', 270);
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - bw / 2 - 12, y); g.lineTo(x - bw / 2, y + 8); g.lineTo(x - bw / 2, y + bh - 14); g.quadraticCurveTo(x - bw / 2, y + bh, x - bw / 2 + 14, y + bh); g.lineTo(x + bw / 2 - 14, y + bh); g.quadraticCurveTo(x + bw / 2, y + bh, x + bw / 2, y + bh - 14); g.lineTo(x + bw / 2, y); g.stroke();
    stroke(g, x - bw / 2 + 4, y + 66, x + bw / 2 - 4, y + 64, 5, PENCIL);
    text(g, '?', x, y + 122, hand(86), PENCIL);
    if (s) text(g, s.ph, x, y + bh + 48, hand(62), INK);
    if (i < 2) arrow(g, x + 108, y + 100, x + 180, y + 100, 9, INK);
  }
  // 시약장: 빈 색 단추 셋
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(w / 2 - 190, 592, 380, 96);
  text(g, T.cabinet, w / 2 - 96, 640, hand(46), INK, 'center', 170);
  for (let i = 0; i < 3; i++) { g.lineWidth = 6; g.beginPath(); g.arc(w / 2 + 40 + i * 58, 640, 20, 0, Math.PI * 2); g.stroke(); }
}

// ---- 회로 ----
export interface CircuitLook { ink: string; closed?: ReadonlySet<string>; labels?: boolean; live?: string }
/** 전지 하나, 전체 스위치(S1), 위·아래 가지에 스위치(S2·S3)와 전구. (x, y, w, h) 안에 그린다 */
export function drawCircuit(g: G, x: number, y: number, w: number, h: number, look: CircuitLook): { id: string; x: number; y: number }[] {
  const X = (u: number) => x + u * w, Y = (v: number) => y + v * h, lw = Math.max(3, w * 0.009), ink = look.ink, on = (s: string) => !!look.closed?.has(s);
  const top = 0.1, up = 0.36, low = 0.74, bot = 0.95, xb = 0.07, xa = 0.45, xr = 0.94;
  const flow = (s: string) => on('S1') && on(s), any = flow('S2') || flow('S3'), live = look.live ?? ink;
  const wire = (pts: readonly (readonly [number, number])[], hot = false) => { g.strokeStyle = hot ? live : ink; g.lineWidth = hot ? lw * 1.5 : lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v)))); g.stroke(); };
  const gapB = 0.045;
  wire([[xb, 0.5 - gapB], [xb, top], [0.2, top]], any); wire([[0.32, top], [xa, top], [xa, up]], any); wire([[xa, up], [xa, low]], flow('S3'));
  wire([[xr, up], [xr, low]], flow('S2')); wire([[xr, low], [xr, bot], [xb, bot], [xb, 0.5 + gapB]], any);
  // 전지
  g.strokeStyle = ink; g.lineWidth = lw * 1.2;
  g.beginPath(); g.moveTo(X(xb) - w * 0.05, Y(0.5 - gapB)); g.lineTo(X(xb) + w * 0.05, Y(0.5 - gapB)); g.stroke();
  g.lineWidth = lw * 2.4; g.beginPath(); g.moveTo(X(xb) - w * 0.026, Y(0.5 + gapB)); g.lineTo(X(xb) + w * 0.026, Y(0.5 + gapB)); g.stroke();
  const spots: { id: string; x: number; y: number }[] = [];
  const sw = (id: string, u: number, v: number) => {
    const a = X(u), b = X(u + 0.12), yy = Y(v), hot = id === 'S1' ? any : flow(id);
    g.strokeStyle = hot ? live : ink; g.lineWidth = lw * 1.5; g.beginPath(); g.moveTo(a, yy); g.lineTo(on(id) ? b : a + (b - a) * 0.86, on(id) ? yy : yy - (b - a) * 0.55); g.stroke();
    g.fillStyle = ink; for (const q of [a, b]) { g.beginPath(); g.arc(q, yy, lw * 1.7, 0, Math.PI * 2); g.fill(); }
    if (look.labels) text(g, id, (a + b) / 2, yy + h * 0.095, sans(Math.round(h * 0.1)), ink);
    spots.push({ id, x: (a + b) / 2, y: yy });
  };
  const bulb = (v: number, s: string) => {
    const cx = X(0.8), cy = Y(v), r = h * 0.088, lit = flow(s);
    if (lit) { const gl = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.3); gl.addColorStop(0, 'rgba(255,214,90,.95)'); gl.addColorStop(1, 'rgba(255,200,70,0)'); g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r * 2.3, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = lit ? '#ffe488' : 'rgba(255,255,255,.08)'; g.strokeStyle = ink; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
    const d = r * 0.7; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(cx - d, cy - d * k); g.lineTo(cx + d, cy + d * k); g.stroke(); }
    wire([[0.67, v], [0.8 - r / w, v]], lit); wire([[0.8 + r / w, v], [xr, v]], lit); wire([[xa, v], [0.55, v]], lit);
  };
  sw('S1', 0.2, top); sw('S2', 0.55, up); sw('S3', 0.55, low); bulb(up, 'S2'); bulb(low, 'S3');
  g.fillStyle = ink; for (const [u, v] of [[xa, up], [xr, low]] as const) { g.beginPath(); g.arc(X(u), Y(v), lw * 1.3, 0, Math.PI * 2); g.fill(); }
  return spots;
}
function circuit(g: G, w: number, h: number, ls: readonly string[], board: boolean): void {
  if (board) { g.fillStyle = '#2f5d4a'; g.fillRect(0, 0, w, h); }
  for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(244,241,230,${0.012 + k * 0.003})`; g.fillRect(40 + k * 170, 60 + (k % 3) * 120, 260, 70); }   // 덜 지운 자국
  drawCircuit(g, 60, 36, 560, 400, { ink: CHALK });
  ls.forEach((s, i) => text(g, s, w / 2, 500 + i * 80, hand(74), i ? '#ffd98a' : CHALK, 'center', w - 60));
}

// ---- 화학실 벽: 지시약 색 표 ----
const DYE_COLOR: Record<string, string> = { 노랑: '#f2d24a', 초록: '#4ac26a', 파랑: '#3a78d8', 빨강: '#e0463c', 보라: '#8a58c8' };
function dyes(g: G, w: number, h: number): void {
  g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f4a7a'; g.fillRect(0, 0, w, 118);
  text(g, T.dyes.title, w / 2, 62, sans(66), '#f6f3ea');
  const x0 = 300, cw = 232, y0 = 176, rh = 158;
  T.dyes.ph.forEach((p, i) => text(g, p, x0 + cw * (i + 0.5), y0, sans(46), '#2f4a7a'));
  T.dyes.rows.forEach((r, k) => {
    const y = y0 + 40 + rh * (k + 0.5);
    g.strokeStyle = 'rgba(47,74,122,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, y - rh / 2); g.lineTo(w - 24, y - rh / 2); g.stroke();
    text(g, r[0]!, 160, y, sans(r[0]!.length > 4 ? 42 : 50), '#2a2e35', 'center', 260);
    r.slice(1).forEach((c, i) => {
      const x = x0 + cw * (i + 0.5);
      g.fillStyle = DYE_COLOR[c] ?? '#ccc'; g.beginPath(); g.arc(x, y - 18, 42, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(42,46,53,.45)'; g.lineWidth = 4; g.stroke();
      text(g, c, x, y + 50, sans(34), '#2a2e35');
    });
  });
}

// ---- 공연 순서표(T5-102): 나오는 사람 넷 + 조명 켜는 순서 ----
function program(g: G, w: number, h: number, order: readonly string[]): void {
  g.fillStyle = '#fbf6e6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8a2f2c'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 2; g.strokeRect(34, 34, w - 68, h - 68);
  const P = T.program, ids = ['note', 'mic', 'lab', 'moon'] as const;
  text(g, P.cast, 70, 90, hand(52), '#8a2f2c', 'left');
  P.names.forEach((n, i) => { const x = 60 + i * 236; drawShapes(g, MARKS[ids[i]!], x, 130, 2.3); text(g, n, x + 64, 160, hand(60), INK, 'left', 168); });
  stroke(g, 70, 222, w - 70, 218, 4, '#8a2f2c');
  text(g, P.head, 70, 274, hand(56), '#8a2f2c', 'left');
  P.rows.forEach((r, i) => {
    const y = 360 + i * 104, hue = order[i];
    text(g, String(i + 1), 104, y, hand(56), PENCIL);
    g.fillStyle = hue ? STAGE_COLOR[hue] ?? '#ccc' : '#e6dfcc'; g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath(); g.arc(200, y, 36, 0, Math.PI * 2); g.fill(); g.stroke();
    if (hue === '달') drawShapes(g, MARKS.moon, 174, y - 27, 2.2, '#8a7a3a');
    text(g, r, 264, y, hand(74), INK, 'left', 480);
    if (hue) text(g, hue, w - 80, y, hand(66), '#6b6250', 'right');
  });
}

// ---- 식당 식판(T5-102): 위에서 본 다섯 칸 ----
function tray(g: G, w: number, h: number, slots: readonly string[]): void {
  g.fillStyle = '#d9c7a4'; g.fillRect(0, 0, w, h);
  const k = Math.min((w - 60) / TRAY.w, (h - 50) / TRAY.h), ox = (w - TRAY.w * k) / 2, oy = (h - TRAY.h * k) / 2;
  const round = (x: number, y: number, a: number, b: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + a, y, x + a, y + b, r); g.arcTo(x + a, y + b, x, y + b, r); g.arcTo(x, y + b, x, y, r); g.arcTo(x, y, x + a, y, r); g.closePath(); };
  const rim = g.createLinearGradient(0, oy, 0, oy + TRAY.h * k); rim.addColorStop(0, '#eef1f3'); rim.addColorStop(1, '#a4adb5');
  g.fillStyle = 'rgba(60,40,10,.28)'; round(ox + 8, oy + 12, TRAY.w * k, TRAY.h * k, 44); g.fill();
  g.fillStyle = rim; g.strokeStyle = '#7d868e'; g.lineWidth = 5; round(ox, oy, TRAY.w * k, TRAY.h * k, 44); g.fill(); g.stroke();
  TRAY.wells.forEach(([x, y, a, b], i) => {
    const cx = ox + x * k, cy = oy + y * k, well = g.createLinearGradient(0, cy - b * k / 2, 0, cy + b * k / 2); well.addColorStop(0, '#8f989f'); well.addColorStop(.3, '#c3cad0'); well.addColorStop(1, '#dfe4e8');
    g.fillStyle = well; g.strokeStyle = '#8a939b'; g.lineWidth = 4; round(cx - a * k / 2, cy - b * k / 2, a * k, b * k, 34); g.fill(); g.stroke();
    const q = slots[i]; if (q && FOODS[q]) drawShapes(g, FOODS[q]!, cx, cy, k * wellScale(i));
  });
}

/** 화면 읽기용 설명: 그림에 보이는 것만(넣는 법·계이름은 말하지 않는다) */
export function clueAlt(card: ClueCard): string {
  const A = T.alt, list = card.kind === 'calendar' ? card.days : card.kind === 'staff' ? card.notes.map((q) => (A.staffAt as Record<string, string>)[q] ?? '') : card.kind === 'books' ? card.order
    : card.kind === 'beakers' ? card.steps.map((s) => `${s.ind} ${s.ph}`) : card.kind === 'program' ? card.order : card.kind === 'tray' ? card.slots : card.lines;
  return A[card.kind].replace('{list}', list.join(', '));
}

/** 그림 한 장을 cv 에 다시 그린다. board = 칠판 바탕까지(종이에 펼 때). 3D 칠판에서는 실제 칠판 면이 바탕이라 투명하게 */
export function drawClue(cv: HTMLCanvasElement, kind: ClueKind, card: ClueCard | null, board = true): void {
  const [w, h] = CLUE_SIZE[kind];
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, w, h); g.setLineDash([]);
  const c = card?.kind === kind ? card : null;
  switch (kind) {
    case 'calendar': return calendar(g, w, h, c?.kind === 'calendar' ? c.days : []);
    case 'staff': return staff(g, w, h, c?.kind === 'staff' ? c.title : '', c?.kind === 'staff' ? c.notes : []);
    case 'books': return books(g, w, h, c?.kind === 'books' ? c.order : []);
    case 'beakers': return beakers(g, w, h, c?.kind === 'beakers' ? c.steps : []);
    case 'dyes': return dyes(g, w, h);
    case 'circuit': return circuit(g, w, h, c?.kind === 'circuit' ? c.lines : [], board);
    case 'program': return program(g, w, h, c?.kind === 'program' ? c.order : []);
    case 'tray': return tray(g, w, h, c?.kind === 'tray' ? c.slots : []);
  }
}
/** 손글씨 글꼴이 실제로 들어온 뒤 한 번 더 그린다(font-display: swap) */
export function whenHandReady(redraw: () => void): void {
  void document.fonts?.load(hand(40), '가').then(redraw, () => {}); void document.fonts?.load(sans(40), '가1').then(redraw, () => {});
}

/** 3D 소품에 붙는 단서 판: 재질 하나 + 그림 바꾸기. 밤에도 읽히게 아주 약하게 스스로 밝다(칠판 분필과 같은 방식) */
export function createClueBoard(kind: ClueKind): { mat: THREE.MeshStandardMaterial; set(card: ClueCard | null): void } {
  const cv = document.createElement('canvas');
  let card: ClueCard | null = null;
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  let dead = false;                                   // 버린 층(floorWorld.dispose): 늦게 온 글꼴이 푼 텍스처를 되살리지 않게
  map.addEventListener('dispose', () => { dead = true; });
  const paint = () => { if (dead) return; drawClue(cv, kind, card, false); map.needsUpdate = true; };
  const chalk = kind === 'circuit';
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.95, color: chalk ? 0xffffff : 0xd8d2c4, transparent: chalk, depthWrite: !chalk, emissive: chalk ? 0xc8d0dc : 0x8a8478, emissiveMap: map, emissiveIntensity: chalk ? 0.34 : 0.16 });
  paint(); whenHandReady(paint);
  return { mat, set(next) { card = next; paint(); } };
}
