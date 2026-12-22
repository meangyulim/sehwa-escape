// 방 벽 인쇄물(T5-84): 모든 방이 캔버스 한 장(2048×1024)을 나눠 쓴다 — 방마다 텍스처를 만들지 않는다.
// 그림은 색면·선 위주의 평면 인쇄물, 글은 짧은 한국어. 실제 학교·사람 이름과 퍼즐 답이 될 숫자는 쓰지 않는다.
import * as THREE from 'three';
import { mergeAll } from './util';
import type { Rm } from './furn';
import { SANS, drawPainting } from './roomKit';

type G2 = CanvasRenderingContext2D;
type Draw = (g: G2, w: number, h: number) => void;
const INK = '#3a3631', PAPER = '#fbf8ef';
const txt = (g: G2, s: string, x: number, y: number, px: number, c = INK, bold = false, al: CanvasTextAlign = 'center'): void => { g.fillStyle = c; g.font = `${bold ? 700 : 400} ${px}px ${SANS}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const dot = (g: G2, x: number, y: number, r: number, c: string): void => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const ell = (g: G2, x: number, y: number, rx: number, ry: number, c: string, rot = 0): void => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
const line = (g: G2, pts: readonly (readonly [number, number])[], w: number, c: string): void => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const poly = (g: G2, pts: readonly (readonly [number, number])[], c: string): void => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
/** 머리띠 + 제목이 있는 종이 */
const card = (title: string, c: string, body: Draw): Draw => (g, w, h) => {
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h); const t = Math.min(h * 0.2, w * 0.2); g.fillStyle = c; g.fillRect(0, 0, w, t); txt(g, title, w / 2, t * 0.54, Math.min(t * 0.58, (w * 0.86) / (title.length * 0.92)), '#ffffff', true);
  g.save(); g.translate(0, t); body(g, w, h - t); g.restore();
};
/** 점 찍은 안내 줄 */
const list = (rows: readonly string[], cols: readonly string[]): Draw => (g, w, h) => rows.forEach((r, k) => { const y = h * ((k + 0.62) / (rows.length + 0.25)); dot(g, w * 0.11, y, w * 0.032, cols[k % cols.length]!); txt(g, r, w * 0.19, y, Math.min(h * 0.095, (w * 0.74) / (r.length * 0.86)), INK, false, 'left'); });
/** 막대 사람: 머리 + 관절 점들 */
const figure = (g: G2, x: number, y: number, s: number, arms: readonly (readonly [number, number])[], legs: readonly (readonly [number, number])[], c: string): void => { dot(g, x, y - s * 0.78, s * 0.17, c); line(g, [[x, y - s * 0.6], [x, y]], s * 0.13, c); for (const a of arms) line(g, [[x, y - s * 0.5], [x + a[0] * s, y + a[1] * s]], s * 0.1, c); for (const l of legs) line(g, [[x, y], [x + l[0] * s, y + l[1] * s]], s * 0.11, c); };

const ELEMENTS = 'H.He.Li.Be.B.C.N.O.F.Ne.Na.Mg.Al.Si.P.S.Cl.Ar.K.Ca'.split('.');
/** 원소 번호 → [열, 행] */
const slotOf = (n: number): [number, number] => n === 0 ? [0, 0] : n === 1 ? [17, 0] : n < 10 ? [n < 4 ? n - 2 : n + 8, 1] : n < 18 ? [n < 12 ? n - 10 : n, 2] : [n - 18, 3];

const SHEETS = {
  periodic: [470, 300, card('주기율표', '#3f6f9a', (g, w, h) => {
    const cw = (w * 0.94) / 18, ch = (h * 0.9) / 9.4, X = (c: number): number => w * 0.03 + c * cw, Y = (r: number): number => h * 0.05 + r * ch;
    const col = (c: number, r: number): string => c === 0 ? '#f0a58a' : c === 1 ? '#f2cf8a' : c < 12 ? '#a9c8e4' : c === 17 ? '#d3b6e6' : c === 16 ? '#f2e08a' : r + 11 < c ? '#b6dcae' : '#c9d3da';
    for (let r = 0; r < 7; r++) for (let c = 0; c < 18; c++) { if (r === 0 && c > 0 && c < 17) continue; if (r > 0 && r < 3 && c > 1 && c < 12) continue; g.fillStyle = col(c, r); g.fillRect(X(c) + 1, Y(r) + 1, cw - 2, ch - 2); }
    for (let r = 0; r < 2; r++) for (let c = 3; c < 17; c++) { g.fillStyle = r ? '#e6b8c8' : '#f0c8b0'; g.fillRect(X(c) + 1, Y(7.35 + r) + 1, cw - 2, ch - 2); }
    ELEMENTS.forEach((e, n) => { const [c, r] = slotOf(n); txt(g, e, X(c) + cw / 2, Y(r) + ch * 0.54, ch * 0.5, '#2c3238', true); });
  })],
  safety: [200, 290, card('실험실 안전', '#c8503f', list(['보안경 쓰기', '실험복 단추 잠그기', '맛보지 않기', '유리는 따로 모으기', '손 씻고 나가기'], ['#d9776c', '#e8b04a', '#6fa86a', '#4f86c0']))],
  cell: [290, 210, card('세포의 구조', '#5a9a6a', (g, w, h) => {
    ell(g, w * 0.4, h * 0.52, w * 0.32, h * 0.41, '#a9d6a0'); ell(g, w * 0.4, h * 0.52, w * 0.29, h * 0.36, '#dff0cf'); ell(g, w * 0.36, h * 0.46, w * 0.1, h * 0.15, '#c9a0d0'); ell(g, w * 0.36, h * 0.46, w * 0.045, h * 0.07, '#8a5a9a');
    for (const [x, y, r] of [[0.52, 0.34, 0.4], [0.5, 0.7, -0.5], [0.24, 0.66, 0.8]] as const) { ell(g, w * x, h * y, w * 0.055, h * 0.05, '#e89a7a', r); line(g, [[w * (x - 0.03), h * y], [w * (x + 0.03), h * y]], 2, '#b85a40'); }
    for (let k = 0; k < 6; k++) ell(g, w * (0.28 + (k % 3) * 0.1), h * (0.28 + (k % 2) * 0.52), w * 0.022, h * 0.022, '#5aa05a');
    ['핵', '막', '소기관'].forEach((t, k) => { const y = h * (0.25 + k * 0.24); line(g, [[w * [0.42, 0.68, 0.55][k]!, h * [0.42, 0.45, 0.7][k]!], [w * 0.76, y]], 1.5, '#7a7a70'); txt(g, t, w * 0.78, y, h * 0.1, INK, true, 'left'); });
  })],
  strata: [290, 210, card('지층과 화석', '#a87a4a', (g, w, h) => {
    const C = ['#e6d3a4', '#c9a878', '#a9845c', '#d6bd8e', '#8a6a4c', '#6f5a4a'];
    C.forEach((c, k) => { const y0 = h * (0.06 + k * 0.155), y1 = y0 + h * 0.16; g.fillStyle = c; g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= 10; x++) g.lineTo((w * x) / 10, y0 + Math.sin(x * 0.7 + k) * h * 0.018); g.lineTo(w, y1 + h * 0.03); g.lineTo(0, y1 + h * 0.03); g.fill(); });
    g.strokeStyle = '#fff3d8'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); for (let a = 0; a < 16; a++) { const r = w * 0.004 * a, t = a * 0.62; g.lineTo(w * (0.22 + k * 0.28) + Math.cos(t) * r, h * (0.45 + (k % 2) * 0.28) + Math.sin(t) * r); } g.stroke(); }
    line(g, [[w * 0.62, h * 0.04], [w * 0.5, h]], 3, '#4a3a30');
  })],
  planets: [470, 170, card('태양계', '#26335a', (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#2a2438'); gr.addColorStop(1, '#141a30'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) dot(g, (k * 83) % w, (k * 47) % h, 0.8 + (k % 3) * 0.4, 'rgba(255,255,255,0.6)');
    dot(g, -w * 0.01, h * 0.5, h * 0.46, '#f6b84a'); const P: [string, number, number, string][] = [['수성', 0.17, 0.05, '#a89a8c'], ['금성', 0.25, 0.08, '#e2c08a'], ['지구', 0.335, 0.085, '#4a86c8'], ['화성', 0.415, 0.06, '#c8603a'], ['목성', 0.535, 0.23, '#d8ac7c'], ['토성', 0.7, 0.18, '#e6cf9a'], ['천왕성', 0.835, 0.12, '#9fd4da'], ['해왕성', 0.94, 0.115, '#4a68c0']];
    for (const [n, x, r, c] of P) { if (n === '토성') { g.strokeStyle = '#cbb58a'; g.lineWidth = 4; g.beginPath(); g.ellipse(w * x, h * 0.45, h * 0.31, h * 0.07, -0.25, 0, Math.PI * 2); g.stroke(); } dot(g, w * x, h * 0.45, h * r, c); txt(g, n, w * x, h * 0.87, h * 0.1, '#e8e6da'); }
  })],
  worldmap: [470, 270, card('판의 경계와 화산', '#4a7a9a', (g, w, h) => {
    g.fillStyle = '#bcdcea'; g.fillRect(0, 0, w, h); const L = '#cdd9a8', B = (p: number[][]): void => poly(g, p.map(([x, y]) => [w * x!, h * y!] as const), L);
    B([[0.05, 0.18], [0.2, 0.1], [0.3, 0.16], [0.27, 0.3], [0.2, 0.4], [0.17, 0.5], [0.12, 0.38], [0.06, 0.3]]); B([[0.2, 0.52], [0.28, 0.56], [0.31, 0.68], [0.25, 0.9], [0.22, 0.86], [0.2, 0.68]]);
    B([[0.44, 0.2], [0.52, 0.12], [0.7, 0.08], [0.9, 0.14], [0.95, 0.24], [0.84, 0.34], [0.8, 0.46], [0.7, 0.52], [0.62, 0.42], [0.54, 0.38], [0.46, 0.34]]); B([[0.45, 0.4], [0.56, 0.42], [0.6, 0.54], [0.54, 0.76], [0.5, 0.78], [0.47, 0.58], [0.43, 0.5]]); B([[0.8, 0.66], [0.91, 0.64], [0.94, 0.76], [0.85, 0.82], [0.79, 0.76]]); B([[0.87, 0.26], [0.885, 0.3], [0.87, 0.36], [0.862, 0.3]]);
    for (const p of [[[0.02, 0.3], [0.09, 0.4], [0.16, 0.52], [0.18, 0.7], [0.2, 0.96]], [[0.37, 0.06], [0.34, 0.3], [0.4, 0.5], [0.38, 0.7], [0.44, 0.96]], [[0.97, 0.18], [0.89, 0.34], [0.86, 0.5], [0.96, 0.62], [0.98, 0.9]], [[0.44, 0.38], [0.6, 0.4], [0.7, 0.55], [0.86, 0.5]]]) line(g, p.map(([x, y]) => [w * x!, h * y!] as const), 3, '#d8604a');
    for (const [x, y] of [[0.1, 0.42], [0.17, 0.6], [0.19, 0.8], [0.885, 0.4], [0.87, 0.52], [0.94, 0.6], [0.35, 0.22]] as const) poly(g, [[w * x, h * y - 7], [w * x - 6, h * y + 4], [w * x + 6, h * y + 4]], '#a83a2a');
  })],
  forces: [290, 210, card('힘과 운동', '#4a6aa8', (g, w, h) => {
    poly(g, [[w * 0.08, h * 0.86], [w * 0.62, h * 0.86], [w * 0.62, h * 0.34]], '#c9d6e8'); g.save(); g.translate(w * 0.38, h * 0.5); g.rotate(-0.61); g.fillStyle = '#e09a5a'; g.fillRect(-w * 0.07, -h * 0.13, w * 0.14, h * 0.15); g.restore();
    const arrow = (x0: number, y0: number, x1: number, y1: number, c: string): void => { line(g, [[w * x0, h * y0], [w * x1, h * y1]], 4, c); const a = Math.atan2(h * (y1 - y0), w * (x1 - x0)); poly(g, [[w * x1 + Math.cos(a) * 9, h * y1 + Math.sin(a) * 9], [w * x1 + Math.cos(a + 2.3) * 9, h * y1 + Math.sin(a + 2.3) * 9], [w * x1 + Math.cos(a - 2.3) * 9, h * y1 + Math.sin(a - 2.3) * 9]], c); };
    arrow(0.38, 0.5, 0.38, 0.8, '#c8413a'); arrow(0.38, 0.5, 0.29, 0.2, '#3a78c8'); arrow(0.43, 0.44, 0.55, 0.22, '#4a9a5a'); ['중력', '수직항력', '마찰력'].forEach((t, k) => txt(g, t, w * 0.68, h * (0.3 + k * 0.2), h * 0.105, ['#c8413a', '#3a78c8', '#4a9a5a'][k]!, true, 'left'));
  })],
  light: [290, 210, card('빛의 분산', '#4a4470', (g, w, h) => {
    g.fillStyle = '#23233a'; g.fillRect(0, 0, w, h); line(g, [[0, h * 0.62], [w * 0.36, h * 0.47]], 5, '#fff8e6'); ['#e0463c', '#f08a2c', '#f2d24a', '#4ac26a', '#3a78d8', '#6a58c8', '#a058c8'].forEach((c, k) => poly(g, [[w * 0.5, h * 0.43 + k * 1.6], [w, h * (0.36 + k * 0.075)], [w, h * (0.36 + (k + 1) * 0.075)], [w * 0.5, h * 0.43 + (k + 1) * 1.6]], c));
    poly(g, [[w * 0.43, h * 0.18], [w * 0.29, h * 0.74], [w * 0.57, h * 0.74]], 'rgba(200,226,244,0.72)'); line(g, [[w * 0.43, h * 0.18], [w * 0.29, h * 0.74], [w * 0.57, h * 0.74], [w * 0.43, h * 0.18]], 2, '#ffffff');
  })],
  recycle: [200, 290, card('이렇게 나눠요', '#4a9a6a', list(['종이 · 펴서 묶기', '플라스틱 · 헹구기', '캔 · 눌러 담기', '비닐 · 접지 않기', '음식물은 급식실로'], ['#3f76c0', '#e3b52a', '#7a828a', '#4aa86a', '#c8603a']))],
  savepaper: [270, 150, card('이면지 먼저!', '#5a8a4a', (g, w, h) => { for (let k = 0; k < 3; k++) { g.fillStyle = ['#e6e2d2', '#f0ece0', '#ffffff'][k]!; g.fillRect(w * (0.12 + k * 0.025), h * (0.2 + k * 0.05), w * 0.24, h * 0.62); } poly(g, [[w * 0.41, h * 0.7], [w * 0.41, h * 0.52], [w * 0.33, h * 0.52]], '#cfc9b4'); txt(g, '두 쪽 인쇄,', w * 0.7, h * 0.36, h * 0.17, INK, true); txt(g, '필요한 만큼만', w * 0.7, h * 0.63, h * 0.15); })],
  copier: [200, 290, card('복사기 쓰는 법', '#4a78a8', list(['종이 칸 확인', '원고 뒤집어 놓기', '매수 누르기', '초록 단추', '원고 챙겨 가기'], ['#4a78a8', '#e8b04a', '#4aa86a']))],
  calm: [200, 290, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6d9b8'); gr.addColorStop(0.55, '#f0c4b4'); gr.addColorStop(1, '#a9c4c8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); dot(g, w * 0.66, h * 0.3, w * 0.13, '#fff4dc'); poly(g, [[0, h * 0.66], [w * 0.3, h * 0.52], [w * 0.6, h * 0.64], [w, h * 0.5], [w, h], [0, h]], '#8fb0b0'); poly(g, [[0, h * 0.78], [w * 0.45, h * 0.66], [w, h * 0.76], [w, h], [0, h]], '#6f9898'); txt(g, '괜찮아요', w / 2, h * 0.14, h * 0.075, '#6a4a3e', true); txt(g, '천천히 이야기해요', w / 2, h * 0.9, h * 0.048, '#f6f2e6'); }],
  path: [200, 290, card('나의 길 찾기', '#d08a3f', (g, w, h) => { g.fillStyle = '#e6efd8'; g.fillRect(0, 0, w, h); const P: [number, number][] = [[0.5, 0.98], [0.42, 0.78], [0.62, 0.6], [0.34, 0.42], [0.56, 0.22]]; line(g, P.map(([x, y]) => [w * x, h * y] as const), 16, '#f6e7c0'); line(g, P.map(([x, y]) => [w * x, h * y] as const), 2, '#c9a868'); ['좋아하는 것', '잘하는 것', '해 보고 싶은 것'].forEach((t, k) => { const [x, y] = P[k + 1]!; dot(g, w * x, h * y, 9, ['#d9776c', '#4f86c0', '#6fa86a'][k]!); txt(g, t, w * (k === 1 ? 0.27 : 0.7), h * y - (k === 1 ? 0 : 0), h * 0.052, INK, true); }); poly(g, [[w * 0.56, h * 0.06], [w * 0.56, h * 0.22], [w * 0.59, h * 0.22], [w * 0.59, h * 0.06]], '#7a5a3a'); poly(g, [[w * 0.59, h * 0.06], [w * 0.8, h * 0.1], [w * 0.59, h * 0.14]], '#d8483a'); })],
  bracket: [330, 230, card('교내 배드민턴 대회', '#3f6a9a', (g, w, h) => { const C = '#5a6a78'; for (let k = 0; k < 8; k++) { const y = h * (0.1 + k * 0.115); g.fillStyle = k % 2 ? '#e6eef4' : '#f4e8d8'; g.fillRect(w * 0.04, y - h * 0.04, w * 0.2, h * 0.08); txt(g, `${'가나다라마바사아'[k]}팀`, w * 0.14, y, h * 0.06); } for (let r = 0; r < 3; r++) for (let k = 0; k < 4 >> r; k++) { const s = 0.115 * (1 << r), y0 = 0.1 + 0.0575 * ((1 << r) - 1) + k * s * 2, x = 0.24 + r * 0.2; line(g, [[w * x, h * y0], [w * (x + 0.1), h * y0], [w * (x + 0.1), h * (y0 + s)], [w * x, h * (y0 + s)]], 2.5, C); line(g, [[w * (x + 0.1), h * (y0 + s / 2)], [w * (x + 0.2), h * (y0 + s / 2)]], 2.5, C); } txt(g, '우승', w * 0.91, h * 0.5, h * 0.09, '#c8413a', true); })],
  stretch: [200, 290, card('준비 운동', '#e08a3a', (g, w, h) => { const F: [number[][], number[][], string][] = [[[[-0.35, -0.95], [0.35, -0.95]], [[-0.22, 0.6], [0.22, 0.6]], '목 · 어깨'], [[[-0.5, -0.5], [0.5, -0.5]], [[-0.4, 0.55], [0.4, 0.55]], '팔 벌리기'], [[[0.4, -0.2], [0.35, -0.1]], [[-0.45, 0.55], [0.25, 0.6]], '허벅지'], [[[-0.3, 0.05], [0.3, 0.05]], [[-0.12, 0.6], [0.12, 0.6]], '발목 돌리기']]; F.forEach(([a, l, t], k) => { const x = w * (0.28 + (k % 2) * 0.44), y = h * (0.26 + Math.floor(k / 2) * 0.46); figure(g, x, y, h * 0.15, a as never, l as never, ['#4f86c0', '#d9776c', '#6fa86a', '#8a6ac0'][k]!); txt(g, t, x, y + h * 0.15, h * 0.048); }); })],
  gymrule: [200, 290, card('기구 쓰고 나서', '#3f8a7a', list(['공은 선반에', '매트는 펴서 쌓기', '콘은 색깔끼리', '다친 곳은 보건실로'], ['#e8b04a', '#4f86c0', '#d9776c', '#6fa86a']))],
  dance: [200, 290, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f4c0c8'); gr.addColorStop(1, '#7a5a9a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(255,255,255,${0.5 - k * 0.1})`; g.lineWidth = 5; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * (0.24 + k * 0.08), h * (0.1 + k * 0.05), 0.5 + k * 0.2, 0.4, 4.4); g.stroke(); } figure(g, w * 0.5, h * 0.5, h * 0.25, [[-0.55, -0.75], [0.6, -0.85]], [[-0.08, 0.72], [0.55, 0.25]], '#3a2448'); poly(g, [[w * 0.5, h * 0.42], [w * 0.28, h * 0.57], [w * 0.72, h * 0.55]], '#fdeef0'); txt(g, '무용 발표회', w / 2, h * 0.12, h * 0.075, '#4a2a56', true); txt(g, '예능실 · 함께 봐요', w / 2, h * 0.92, h * 0.045, '#fff4f4'); }],
  play: [200, 290, (g, w, h) => { g.fillStyle = '#7a2430'; g.fillRect(0, 0, w, h); for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#8e2c3a' : '#6a1c28'; g.fillRect((w * k) / 9, 0, w / 9, h); } dot(g, w * 0.5, h * 0.42, w * 0.32, '#f6e6b4'); poly(g, [[w * 0.36, h * 0.56], [w * 0.38, h * 0.36], [w * 0.46, h * 0.43], [w * 0.56, h * 0.43], [w * 0.64, h * 0.36], [w * 0.66, h * 0.56], [w * 0.51, h * 0.66]], '#d8743a'); poly(g, [[w * 0.42, h * 0.55], [w * 0.6, h * 0.55], [w * 0.51, h * 0.65]], '#fbf4e6'); for (const s of [-1, 1]) dot(g, w * 0.51 + s * w * 0.06, h * 0.51, 4, '#2a1a14'); dot(g, w * 0.51, h * 0.63, 5, '#2a1a14'); txt(g, '연극 여우와 달', w / 2, h * 0.13, h * 0.07, '#fbeecb', true); txt(g, '연극반 · 표 없이 오세요', w / 2, h * 0.88, h * 0.043, '#fbeecb'); }],
  coding: [200, 290, card('코딩 한 걸음', '#4a8ac0', (g, w, h) => { const R: [string, string, number][] = [['시작하면', '#e8b04a', 0], ['앞으로 가기', '#4f86c0', 0.06], ['벽이 있나?', '#d9776c', 0.06], ['오른쪽 돌기', '#4f86c0', 0.14], ['될 때까지 반복', '#6fa86a', 0]]; R.forEach(([t, c, x], k) => { const y = h * (0.08 + k * 0.175); g.fillStyle = c; g.beginPath(); g.roundRect(w * (0.1 + x), y, w * (0.8 - x), h * 0.145, 8); g.fill(); txt(g, t, w * (0.16 + x), y + h * 0.075, h * 0.062, '#ffffff', true, 'left'); }); })],
  future: [200, 290, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16324a'); gr.addColorStop(1, '#2a8a9a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { const x = w * (0.16 + k * 0.23), y = h * (0.28 + r * 0.14); if ((r + k) % 3) line(g, [[x, y], [w * (0.16 + ((k + 1) % 4) * 0.23), h * (0.28 + ((r + 1) % 4) * 0.14)]], 1.2, 'rgba(160,230,230,0.5)'); dot(g, x, y, 5 + ((r * 3 + k) % 3) * 2, ['#8ae6d6', '#f2d27a', '#f0a0b0'][(r + k) % 3]!); } txt(g, '생각하는 기계?', w / 2, h * 0.13, h * 0.07, '#e6fbf6', true); txt(g, '데이터 동아리', w / 2, h * 0.9, h * 0.052, '#e6fbf6'); }],
  movie: [200, 290, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#20335e'); gr.addColorStop(0.6, '#3a7a9a'); gr.addColorStop(1, '#0f2a44'); g.fillStyle = gr; g.fillRect(0, 0, w, h); dot(g, w * 0.7, h * 0.24, w * 0.1, '#fdf2cf'); ell(g, w * 0.46, h * 0.56, w * 0.3, h * 0.095, '#22415c', -0.12); poly(g, [[w * 0.72, h * 0.52], [w * 0.92, h * 0.42], [w * 0.88, h * 0.56], [w * 0.94, h * 0.62]], '#22415c'); ell(g, w * 0.42, h * 0.595, w * 0.22, h * 0.045, '#c6dbe4', -0.12); dot(g, w * 0.26, h * 0.555, 3.5, '#ffffff'); for (let k = 0; k < 7; k++) dot(g, w * (0.2 + k * 0.03), h * (0.42 - k * 0.025), 2 + (k % 3), 'rgba(230,245,250,0.7)'); txt(g, '바다의 노래', w / 2, h * 0.11, h * 0.075, '#fdf2cf', true); txt(g, '이달의 상영작', w / 2, h * 0.9, h * 0.052, '#dcecf0'); }],
  lounge: [270, 180, card('휴게실 함께 쓰기', '#8a6a9a', list(['컵은 씻어서 엎어 두기', '이불은 개어 두기', '조용히, 푹 쉬기'], ['#d9776c', '#e8b04a', '#6fa86a']))],
  archive: [270, 150, card('연도별로 꽂아 주세요', '#5a6472', (g, w, h) => { ['#c8503f', '#4f86c0', '#e8b04a', '#6fa86a', '#8a6ac0'].forEach((c, k) => { g.fillStyle = c; g.fillRect(w * (0.12 + k * 0.155), h * 0.18, w * 0.13, h * 0.5); g.fillStyle = '#ffffff'; g.fillRect(w * (0.14 + k * 0.155), h * 0.26, w * 0.09, h * 0.12); }); txt(g, '꺼낸 자리에 다시!', w / 2, h * 0.84, h * 0.14); })],
  paintA: [250, 180, drawPainting(0)], paintB: [250, 180, drawPainting(2)],
  smart: [480, 278, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e9f4f4'); gr.addColorStop(1, '#cfe2ea'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#2f6a80'; g.fillRect(0, 0, w, h * 0.13); txt(g, '오늘의 미션', w * 0.03, h * 0.07, h * 0.075, '#ffffff', true, 'left'); [['로봇 길 찾기', '#e8b04a'], ['3D 열쇠고리', '#d9776c'], ['VR 세계 여행', '#6fa86a']].forEach(([t, c], k) => { const x = w * (0.04 + k * 0.32); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(x, h * 0.22, w * 0.28, h * 0.62, 12); g.fill(); g.fillStyle = c!; g.beginPath(); g.roundRect(x + 10, h * 0.22 + 10, w * 0.28 - 20, h * 0.34, 8); g.fill(); txt(g, t!, x + w * 0.14, h * 0.71, h * 0.068, INK, true); }); dot(g, w * 0.18, h * 0.42, h * 0.07, '#fff8e6'); g.strokeStyle = '#fff4f0'; g.lineWidth = 9; g.beginPath(); g.arc(w * 0.5, h * 0.4, h * 0.07, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#f0f8ee'; g.beginPath(); g.roundRect(w * 0.76, h * 0.35, w * 0.12, h * 0.12, 8); g.fill(); }],
} as const satisfies Record<string, readonly [number, number, Draw]>;
export type PosterName = keyof typeof SHEETS;

const AW = 2048, AH = 1024;
interface Atlas { mat: THREE.MeshStandardMaterial; lit: THREE.MeshBasicMaterial; at: Map<PosterName, { x: number; y: number; w: number; h: number }>; map: THREE.CanvasTexture; paint: (n: PosterName) => void; done: boolean }
let atlas: Atlas | null = null;
function getAtlas(): Atlas {
  if (atlas) return atlas;
  const at: Atlas['at'] = new Map(); let x = 0, y = 0, row = 0;
  for (const [n, [w, h]] of (Object.entries(SHEETS) as unknown as [PosterName, readonly [number, number, Draw]][]).sort((a, b) => b[1][1] - a[1][1])) { if (x + w + 2 > AW) { x = 0; y += row + 2; row = 0; } if (y + h > AH) throw new Error('poster atlas is full'); at.set(n, { x, y, w, h }); x += w + 2; row = Math.max(row, h); }
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const g = cv.getContext('2d') as G2, paint = (n: PosterName): void => { const q = at.get(n)!; g.save(); g.beginPath(); g.rect(q.x, q.y, q.w, q.h); g.clip(); g.translate(q.x, q.y); (SHEETS[n][2] as Draw)(g, q.w, q.h); g.restore(); };
  return (atlas = { mat: new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: 0xe2ded4 }), lit: new THREE.MeshBasicMaterial({ map, color: 0xb8c4c8 }), at, map, paint, done: false });
}
/** 그림을 몇 장씩 나눠 그린다(한 번에 그리면 약 45ms, 태블릿에서는 화면이 멈칫한다). 서체가 늦게 오면 나중에 같은 방식으로 한 번 더 */
export function* warmPosters(): Generator<void, void, void> {
  if (typeof document === 'undefined') return;
  const a = getAtlas(); if (a.done) return; a.done = true;
  const names = [...a.at.keys()], font = "700 40px 'Sehwa Sans'", late = !!document.fonts?.check && !document.fonts.check(font, '주기율표');
  for (const n of names) { a.paint(n); yield; }
  a.map.needsUpdate = true;
  if (late) void document.fonts.load(font, '주기율표').then(() => { let k = 0; const next = (): void => { for (let i = 0; i < 2 && k < names.length; i++) a.paint(names[k++]!); if (k < names.length) setTimeout(next, 30); else a.map.needsUpdate = true; }; next(); }, () => undefined);
}

/** 한 방의 인쇄물 묶음: put 으로 붙이고 done 에서 메시 하나로 만든다. 앞 = ry 0 일 때 +z */
export class Wall {
  private paper: THREE.BufferGeometry[] = []; private glow: THREE.BufferGeometry[] = [];
  constructor(private readonly rm: Rm) {}
  /** 폭 w(m)로 붙이고 높이(m)를 돌려준다. h0 = 가운데 높이(방 바닥 기준). lit = 켜진 화면 */
  put(n: PosterName, w: number, x: number, h0: number, z: number, ry: number, lit = false): number {
    const q = getAtlas().at.get(n)!, H = (w * q.h) / q.w, g = new THREE.PlaneGeometry(w, H), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (q.x + 1 + (q.w - 2) * uv.getX(k)) / AW, 1 - (q.y + 1 + (q.h - 2) * (1 - uv.getY(k))) / AH);
    (lit ? this.glow : this.paper).push(g.rotateY(ry).translate(x, this.rm.base + h0, z)); return H;
  }
  done(): void {
    for (const [list, m] of [[this.paper, 'mat'], [this.glow, 'lit']] as const) { if (!list.length) continue; const mesh = new THREE.Mesh(mergeAll(list)!, getAtlas()[m]); mesh.receiveShadow = m === 'mat'; mesh.name = `${this.rm.r.id}-posters`; this.rm.ch.innerGroup.add(mesh); }
  }
}
