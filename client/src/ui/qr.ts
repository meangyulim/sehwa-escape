// T5-47: 아주 작은 QR 인코더(바이트 모드, 오류정정 M, 버전 1~10 = 최대 213바이트). 외부 패키지 없음.
// 입장 주소(짧은 URL)만 만들면 되므로 마스크는 8개를 모두 시험해 벌점이 가장 낮은 것을 쓴다.

/** 학생 입장 주소: 지금 열린 주소에서 교사·앞 화면 표시만 빼고 대기실로(서버 지정 등 다른 값은 그대로). 코드에 박지 않는다 */
export function joinUrl(): string {
  const q = new URLSearchParams(location.search);
  for (const k of ['teacher', 'pin', 'mode', 'screen']) q.delete(k);
  return `${location.origin}${location.pathname}${q.size ? `?${q}` : ''}`;      // 주소 하나(T5-105)
}
/** 보고 치는 주소(T5-145, 카메라를 못 쓰는 디벗): https:// 와 맨 끝 / 는 없어도 열리니 뺀다. http 주소(교실 노트북 서버)는 앞부분까지 쳐야 열려서 그대로 둔다 */
export const typedUrl = (url: string): string => url.replace(/^https:\/\//, '').replace(/\/$/, '');

const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];       // 버전별 전체 코드워드
const ECC_PER = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];           // 블록당 오류정정 코드워드(M)
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];                       // 블록 수(M)
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

/** 인덱스는 항상 범위 안이라 빈 값(undefined)은 오지 않는다(타입 검사용 기본값) */
const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;
const cell = (g: boolean[][], x: number, y: number): boolean => g[y]?.[x] ?? false;

// GF(256) 위의 리드-솔로몬
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = at(EXP, i - 255); }
const mul = (a: number, b: number): number => (a && b ? at(EXP, at(LOG, a) + at(LOG, b)) : 0);

function rsRemainder(data: number[], degree: number): number[] {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    gen.forEach((c, j) => { next[j] = at(next, j) ^ mul(c, at(EXP, i)); next[j + 1] = at(next, j + 1) ^ c; });
    gen = next;
  }                                                                      // gen[0] 이 낮은 차수 계수
  const rem = new Array<number>(degree).fill(0);
  for (const b of data) {
    const f = b ^ at(rem, 0);
    rem.shift(); rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] = at(rem, i) ^ mul(at(gen, degree - 1 - i), f);
  }
  return rem;
}

/** 어두운 칸 = true 인 정사각 행렬(조용한 영역 제외). 너무 길면 null */
export function qrMatrix(text: string): boolean[][] | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  let ver = 0;
  for (let v = 1; v <= 10; v++) {
    const cap = (at(TOTAL, v) - at(BLOCKS, v) * at(ECC_PER, v)) * 8 - 4 - (v < 10 ? 8 : 16);
    if (bytes.length * 8 <= cap) { ver = v; break; }
  }
  if (!ver) return null;
  const dataCw = at(TOTAL, ver) - at(BLOCKS, ver) * at(ECC_PER, ver);

  // 비트열: 모드(0100) + 길이 + 데이터 + 종료 + 패딩
  const bits: number[] = [];
  const put = (val: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, dataCw * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < dataCw * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // 블록으로 나누고 오류정정을 붙여 끼워 넣기
  const nb = at(BLOCKS, ver), ecc = at(ECC_PER, ver);
  const shortLen = Math.floor(dataCw / nb), longCount = dataCw % nb;
  const blocks: number[][] = [], eccs: number[][] = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const len = shortLen + (i >= nb - longCount ? 1 : 0);
    const d = data.slice(k, k + len); k += len;
    blocks.push(d); eccs.push(rsRemainder(d, ecc));
  }
  const all: number[] = [];
  for (let i = 0; i <= shortLen; i++) blocks.forEach(b => { if (i < b.length) all.push(at(b, i)); });
  for (let i = 0; i < ecc; i++) eccs.forEach(e => all.push(at(e, i)));

  // 모듈 배치
  const n = ver * 4 + 17;
  const mod = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const fn = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const setF = (x: number, y: number, dark: boolean) => { if (x >= 0 && y >= 0 && x < n && y < n) { const mr = mod[y], fr = fn[y]; if (mr && fr) { mr[x] = dark; fr[x] = true; } } };
  for (let i = 0; i < n; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      setF(cx + dx, cy + dy, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  const al = ALIGN[ver] ?? [];
  for (const cy of al) for (const cx of al) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === n - 7) || (cx === n - 7 && cy === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = (mask: number) => {
    const code = ((mask << 10) | bchRem(mask, 0x537, 10)) ^ 0x5412;   // 오류정정 M = 00
    const g = (i: number) => ((code >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) setF(8, i, g(i));
    setF(8, 7, g(6)); setF(8, 8, g(7)); setF(7, 8, g(8));
    for (let i = 9; i < 15; i++) setF(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) setF(n - 1 - i, 8, g(i));
    for (let i = 8; i < 15; i++) setF(8, n - 15 + i, g(i));
    setF(8, n - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    const code = (ver << 12) | bchRem(ver, 0x1f25, 12);
    for (let i = 0; i < 18; i++) {
      const bit = ((code >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
      setF(a, b, bit); setF(b, a, bit);
    }
  }
  // 데이터 지그재그
  const cw = all.flatMap(b => Array.from({ length: 8 }, (_, i) => ((b >>> (7 - i)) & 1) === 1));
  let bi = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v;
      const mr = mod[y];
      if (mr && !cell(fn, x, y) && bi < cw.length) mr[x] = cw[bi++] ?? false;
    }
  }
  // 마스크 8개 중 벌점 최소
  const maskFn = [
    (x: number, y: number) => (x + y) % 2 === 0, (_x: number, y: number) => y % 2 === 0, (x: number) => x % 3 === 0, (x: number, y: number) => (x + y) % 3 === 0,
    (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  let best: boolean[][] | null = null, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const g = mod.map(r => r.slice());
    const mf = maskFn[m] ?? maskFn[0]!;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const gr = g[y]; if (gr && !cell(fn, x, y) && mf(x, y)) gr[x] = !gr[x]; }
    const saved = mod.map(r => r.slice());
    for (let y = 0; y < n; y++) mod[y] = g[y] ?? [];
    drawFormat(m);
    const s = penalty(mod);
    if (s < bestScore) { bestScore = s; best = mod.map(r => r.slice()); }
    for (let y = 0; y < n; y++) mod[y] = saved[y] ?? [];
  }
  return best;
}

function bchRem(value: number, poly: number, bitsN: number): number {
  let r = value;
  for (let i = 0; i < bitsN; i++) r = (r << 1) ^ ((r >>> (bitsN - 1)) * poly);
  return r & ((1 << bitsN) - 1);
}

function penalty(g: boolean[][]): number {
  const n = g.length;
  let s = 0;
  const run = (line: boolean[]) => {
    let p = 0, len = 1;
    for (let i = 1; i <= line.length; i++) {
      if (i < line.length && line[i] === line[i - 1]) len++;
      else { if (len >= 5) p += len - 2; len = 1; }
    }
    return p;
  };
  for (let i = 0; i < n; i++) { s += run(g[i] ?? []); s += run(g.map(r => r[i] ?? false)); }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const v = cell(g, x, y); if (v === cell(g, x + 1, y) && v === cell(g, x, y + 1) && v === cell(g, x + 1, y + 1)) s += 3; }
  let dark = 0; for (const r of g) for (const v of r) if (v) dark++;
  s += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  return s;
}

/** SVG 문자열(조용한 영역 4칸 포함, 흰 바탕·검은 칸). 너무 길면 '' */
export function qrSvg(text: string): string {
  const m = qrMatrix(text);
  if (!m) return '';
  const n = m.length, q = 4;
  let d = '';
  m.forEach((row, y) => { let x = 0; while (x < n) { if (!row[x]) { x++; continue; } let e = x; while (e < n && row[e]) e++; d += `M${x + q} ${y + q}h${e - x}v1h${x - e}z`; x = e; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
