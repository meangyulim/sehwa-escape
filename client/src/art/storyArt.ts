// '한 명 더'(T5-102)의 작은 그림들: 네 친구의 표시와 급식 다섯 가지. 화면(SVG)과 3D 소품·단서 그림(캔버스)이 같은 모양을 쓰도록 길(path)로만 적는다.
/** [길, 칠, 선, 선 굵기]. 'ink' = 쓰는 쪽이 정하는 색 */
export type Shape = readonly [d: string, fill: string, stroke?: string, width?: number];
const ell = (x: number, y: number, rx: number, ry: number): string => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`;
const box = (x: number, y: number, w: number, h: number, r: number): string => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;

/** 서명 표시(24×24 칸, 왼쪽 위가 원점) */
export const MARKS: Readonly<Record<'moon' | 'note' | 'mic' | 'lab', readonly Shape[]>> = {
  moon: [['M15.5 2.5a9.8 9.8 0 1 0 5.7 14.6A8.6 8.6 0 0 1 15.5 2.5z', 'ink']],
  note: [['M9 3.2v12.3a4 4 0 1 0 2 3.4V8l8-1.8v7.3a4 4 0 1 0 2 3.4V1z', 'ink']],
  mic: [[box(8.5, 2, 7, 12, 3.4), 'ink'], ['M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8', 'none', 'ink', 2]],
  lab: [['M9 2.5h6M10 3v6.5L4.4 19a2 2 0 0 0 1.8 3h11.6a2 2 0 0 0 1.8-3L14 9.5V3', 'none', 'ink', 2], ['M7.7 15.5h8.6l2 4.5H5.7z', 'ink']],
};
/** 급식(가운데가 원점, 반지름 42 안쪽) */
export const FOODS: Readonly<Record<string, readonly Shape[]>> = {
  밥: [[ell(0, 6, 40, 26), '#efece1'], ['M-36 2a36 28 0 0 1 72 0a36 14 0 0 1 -72 0z', '#fffdf7'], [ell(-14, -8, 3, 2) + ell(5, -14, 3, 2) + ell(18, -3, 3, 2) + ell(-3, 0, 3, 2), '#dcd7c6']],
  국: [[ell(0, 2, 42, 28), '#b56f2c'], [ell(0, 0, 36, 22), '#dc9a4e'], [box(-19, -11, 14, 12, 2) + box(6, 0, 14, 12, 2), '#fdf4dc'], [ell(8, -10, 4.5, 4) + ell(-14, 10, 4.5, 4), 'none', '#4e8a3a', 3]],
  김치: [['M-34 14q-4 -26 18 -28q14 -12 30 0q20 6 18 26q-30 14 -66 2z', '#c93a22'], ['M-24 8q12 -14 24 -4M-4 -10q12 6 22 2M4 12q12 -8 22 -2', 'none', '#f3b08a', 5]],
  나물: [['M-34 12q0 -24 16 -20q8 -16 22 -6q22 -4 26 16q6 14 -20 14q-34 4 -44 -4z', '#2f6b34'], ['M-26 6q16 -18 28 0M-6 -8q18 0 22 14M-14 12q14 -10 34 -2', 'none', '#74a94e', 4], [ell(-8, -2, 2, 2) + ell(12, 2, 2, 2) + ell(2, 8, 2, 2), '#f3e6bd']],
  감자: [[box(-34, -8, 28, 24, 8), '#f0c45a', '#c98a24', 2], [box(6, -2, 28, 24, 8), '#eab94a', '#c98a24', 2], [box(-12, -22, 28, 24, 8), '#f6d274', '#c98a24', 2]],
};
/** 식판 다섯 칸 [가운데 x, y, 폭, 높이](윗줄 셋, 아랫줄 둘). 전체 420×238 안쪽 — 화면 장치와 단서 그림이 같은 자리를 쓴다 */
export const TRAY: { w: number; h: number; wells: readonly (readonly [number, number, number, number])[] } = { w: 420, h: 238, wells: [[80, 58, 116, 84], [210, 58, 116, 84], [340, 58, 116, 84], [112, 168, 180, 112], [308, 168, 180, 112]] };
/** 칸마다 음식 크기 배율 */
export const wellScale = (i: number): number => (i > 2 ? 1.35 : 1);

const pick = (c: string | undefined, ink: string): string => (c === 'ink' ? ink : c ?? 'none');
/** SVG 안쪽 글(innerHTML 용). 모양은 전부 이 파일의 상수라 안전하다 */
export const shapesSvg = (shapes: readonly Shape[], ink = 'currentColor'): string => shapes.map(([d, f, s, w]) => `<path d="${d}" fill="${pick(f, ink)}"${s ? ` stroke="${pick(s, ink)}" stroke-width="${w ?? 2}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`).join('');
/** 캔버스에: (x, y) = 원점이 놓일 자리, k = 배율 */
export function drawShapes(g: CanvasRenderingContext2D, shapes: readonly Shape[], x: number, y: number, k: number, ink = '#2a2418'): void {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [d, f, s, w] of shapes) {
    const p = new Path2D(d);
    if (f !== 'none') { g.fillStyle = pick(f, ink); g.fill(p); }
    if (s) { g.strokeStyle = pick(s, ink); g.lineWidth = w ?? 2; g.stroke(p); }
  }
  g.restore();
}
/** 강당 조명 색(조작대·순서표·무대가 같은 색) */
export const STAGE_COLOR: Readonly<Record<string, string>> = { 노랑: '#f2c33f', 파랑: '#4a86e0', 분홍: '#e8719a', 달: '#f4f1e2' };
