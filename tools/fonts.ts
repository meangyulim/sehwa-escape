// Font subsetter for the UI (T2-6). No dependencies: reads TrueType (also variable, glyf+gvar),
// keeps only the characters the UI uses, writes WOFF2 (null glyf/loca transform, brotli from node:zlib).
// Usage: npx tsx tools/fonts.ts            -> client/src/ui/fonts/*.woff2 + sizes printed
// OFL sources: SEHWA_FONT_DIR (Windows fonts) and SEHWA_HAND_FONT_DIR (~/sehwa-fonts).
// See docs/LICENSES.md. Re-run after adding UI text.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'client/src/ui/fonts');
const WINFONTS = process.env.SEHWA_FONT_DIR ?? 'C:/Windows/Fonts';
const HAND_FONTS = process.env.SEHWA_HAND_FONT_DIR ?? join(homedir(), 'sehwa-fonts');

type Tables = Map<string, Buffer>;

function readSfnt(buf: Buffer): Tables {
  const n = buf.readUInt16BE(4), t: Tables = new Map();
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    t.set(buf.toString('latin1', r, r + 4), buf.subarray(buf.readUInt32BE(r + 8), buf.readUInt32BE(r + 8) + buf.readUInt32BE(r + 12)));
  }
  return t;
}

// Rebuild the format 0 name table in every locale. The original family is reserved
// under the OFL. Preserve all other records (including 0, 13 and 14) byte for byte.
function renamePen(name: Buffer): Buffer {
  if (name.readUInt16BE(0) !== 0) throw new Error('Unsupported pen name table');
  const names = new Map([
    [1, 'Sehwa Pen'], [3, 'SehwaPen-Regular-Subset'], [4, 'Sehwa Pen Regular'],
    [6, 'SehwaPen-Regular'], [16, 'Sehwa Pen'], [17, 'Regular'],
  ]);
  const count = name.readUInt16BE(2), base = name.readUInt16BE(4);
  const header = Buffer.from(name.subarray(0, base));
  const strings: Buffer[] = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const r = 6 + 12 * i;
    const replacement = names.get(name.readUInt16BE(r + 6));
    const start = base + name.readUInt16BE(r + 10);
    let value = name.subarray(start, start + name.readUInt16BE(r + 8));
    if (replacement) {
      value = name.readUInt16BE(r) === 1 ? Buffer.from(replacement, 'ascii') : Buffer.from(replacement, 'utf16le').swap16();
    }
    header.writeUInt16BE(value.length, r + 8);
    header.writeUInt16BE(offset, r + 10);
    strings.push(value);
    offset += value.length;
  }
  return Buffer.concat([header, ...strings]);
}

function readCmap(cmap: Buffer): Map<number, number> {
  const n = cmap.readUInt16BE(2), map = new Map<number, number>();
  let f12 = -1, f4 = -1;
  for (let i = 0; i < n; i++) {
    const p = cmap.readUInt16BE(4 + i * 8), e = cmap.readUInt16BE(6 + i * 8), o = cmap.readUInt32BE(8 + i * 8);
    const fmt = cmap.readUInt16BE(o);
    if (fmt === 12 && (p === 3 && e === 10 || p === 0)) f12 = o;
    if (fmt === 4 && (p === 3 && e === 1 || p === 0)) f4 = o;
  }
  if (f12 >= 0) {
    const groups = cmap.readUInt32BE(f12 + 12);
    for (let g = 0; g < groups; g++) {
      const r = f12 + 16 + g * 12, s = cmap.readUInt32BE(r), e = cmap.readUInt32BE(r + 4), gid = cmap.readUInt32BE(r + 8);
      for (let c = s; c <= e && c <= 0xffff; c++) map.set(c, gid + c - s);
    }
    return map;
  }
  if (f4 < 0) throw new Error('no usable cmap');
  const seg = cmap.readUInt16BE(f4 + 6) / 2, ends = f4 + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
  for (let s = 0; s < seg; s++) {
    const end = cmap.readUInt16BE(ends + s * 2), start = cmap.readUInt16BE(starts + s * 2);
    const delta = cmap.readInt16BE(deltas + s * 2), ro = cmap.readUInt16BE(ranges + s * 2);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      let gid: number;
      if (ro === 0) gid = (c + delta) & 0xffff;
      else {
        const at = ranges + s * 2 + ro + (c - start) * 2;
        gid = cmap.readUInt16BE(at); if (gid) gid = (gid + delta) & 0xffff;
      }
      if (gid) map.set(c, gid);
    }
  }
  return map;
}

function components(g: Buffer): { gid: number; at: number }[] {
  const out: { gid: number; at: number }[] = [];
  if (g.length < 10 || g.readInt16BE(0) >= 0) return out;
  let p = 10, flags: number;
  do {
    flags = g.readUInt16BE(p);
    out.push({ gid: g.readUInt16BE(p + 2), at: p + 2 });
    p += 4 + (flags & 1 ? 4 : 2);
    if (flags & 8) p += 2; else if (flags & 0x40) p += 4; else if (flags & 0x80) p += 8;
  } while (flags & 0x20);
  return out;
}

function pad(b: Buffer, to = 4): Buffer { const r = b.length % to; return r ? Buffer.concat([b, Buffer.alloc(to - r)]) : b; }

function buildCmap(pairs: [number, number][]): Buffer {
  const segs: [number, number, number][] = [];
  for (const [c, g] of pairs) {
    const last = segs[segs.length - 1];
    if (last && c === last[1] + 1 && g - c === last[2] - last[0]) last[1] = c; else segs.push([c, c, g]);
  }
  segs.push([0xffff, 0xffff, 0]);
  const n = segs.length, len = 16 + n * 8, b = Buffer.alloc(12 + len);
  b.writeUInt16BE(0, 0); b.writeUInt16BE(1, 2); b.writeUInt16BE(3, 4); b.writeUInt16BE(1, 6); b.writeUInt32BE(12, 8);
  const o = 12, sr = 2 ** Math.floor(Math.log2(n)) * 2;
  b.writeUInt16BE(4, o); b.writeUInt16BE(len, o + 2); b.writeUInt16BE(0, o + 4); b.writeUInt16BE(n * 2, o + 6);
  b.writeUInt16BE(sr, o + 8); b.writeUInt16BE(Math.log2(sr / 2), o + 10); b.writeUInt16BE(n * 2 - sr, o + 12);
  segs.forEach(([s, e, g], i) => {
    b.writeUInt16BE(e, o + 14 + i * 2);
    b.writeUInt16BE(s, o + 16 + n * 2 + i * 2);
    b.writeUInt16BE(s === 0xffff ? 1 : (g - s) & 0xffff, o + 16 + n * 4 + i * 2);
    b.writeUInt16BE(0, o + 16 + n * 6 + i * 2);
  });
  return b;
}

// STAT 은 남긴다: 사파리(아이폰·아이패드·맥)는 fvar 만 있고 STAT 이 없는 글꼴을 옛 TrueType GX 로 보고 굵기 700 을 1.5 쯤으로 바꿔 넣는다 → 늘 가장 가는 굵기로 그려졌다(T5-111)
const DROP = new Set(['GSUB', 'GPOS', 'GDEF', 'BASE', 'HVAR', 'VVAR', 'MVAR', 'vhea', 'vmtx', 'VORG', 'DSIG', 'kern', 'hdmx', 'LTSH', 'VDMX', 'meta']);

function subset(src: Tables, chars: number[]): { tables: Tables; missing: string[] } {
  const head = src.get('head')!, hhea = src.get('hhea')!, maxp = src.get('maxp')!, hmtx = src.get('hmtx')!, glyf = src.get('glyf')!, loca = src.get('loca')!;
  const longLoca = head.readInt16BE(50) === 1, numGlyphs = maxp.readUInt16BE(4), nhm = hhea.readUInt16BE(34);
  const off = (g: number) => longLoca ? loca.readUInt32BE(g * 4) : loca.readUInt16BE(g * 2) * 2;
  const glyph = (g: number) => glyf.subarray(off(g), off(g + 1));
  const cmap = readCmap(src.get('cmap')!);
  const keep = new Set<number>([0]), pairs: [number, number][] = [], missing: string[] = [];
  for (const c of chars) { const g = cmap.get(c); if (g) keep.add(g); else missing.push(String.fromCodePoint(c)); }
  const stack = [...keep];
  while (stack.length) for (const { gid } of components(glyph(stack.pop()!))) if (!keep.has(gid)) { keep.add(gid); stack.push(gid); }
  const order = [...keep].sort((a, b) => a - b), map = new Map(order.map((g, i) => [g, i]));
  for (const c of chars) { const g = cmap.get(c); if (g) pairs.push([c, map.get(g)!]); }
  pairs.sort((a, b) => a[0] - b[0]);

  const parts: Buffer[] = [], newLoca = Buffer.alloc((order.length + 1) * 4), newHmtx = Buffer.alloc(order.length * 4);
  let pos = 0;
  order.forEach((g, i) => {
    let data = Buffer.from(glyph(g));
    for (const { gid, at } of components(data)) data.writeUInt16BE(map.get(gid)!, at);
    data = pad(data);
    newLoca.writeUInt32BE(pos, i * 4); parts.push(data); pos += data.length;
    const adv = hmtx.readUInt16BE(Math.min(g, nhm - 1) * 4);
    const lsb = g < nhm ? hmtx.readInt16BE(g * 4 + 2) : hmtx.readInt16BE(nhm * 4 + (g - nhm) * 2);
    newHmtx.writeUInt16BE(adv, i * 4); newHmtx.writeInt16BE(lsb, i * 4 + 2);
  });
  newLoca.writeUInt32BE(pos, order.length * 4);

  const out: Tables = new Map();
  for (const [tag, data] of src) if (!DROP.has(tag)) out.set(tag, Buffer.from(data));
  out.set('glyf', Buffer.concat(parts)); out.set('loca', newLoca); out.set('hmtx', newHmtx); out.set('cmap', buildCmap(pairs));
  const h = out.get('head')!; h.writeInt16BE(1, 50); h.writeUInt32BE(0, 8);
  out.get('hhea')!.writeUInt16BE(order.length, 34);
  out.get('maxp')!.writeUInt16BE(order.length, 4);
  const post = Buffer.from(src.get('post')!.subarray(0, 32)); post.writeUInt32BE(0x00030000, 0); out.set('post', post);

  const gvar = src.get('gvar');
  if (gvar) {
    const axes = gvar.readUInt16BE(4), shared = gvar.readUInt16BE(6), sharedOff = gvar.readUInt32BE(8);
    const flags = gvar.readUInt16BE(14), dataOff = gvar.readUInt32BE(16);
    const goff = (g: number) => flags & 1 ? gvar.readUInt32BE(20 + g * 4) : gvar.readUInt16BE(20 + g * 2) * 2;
    if (gvar.readUInt16BE(12) !== numGlyphs) throw new Error('gvar glyph count');
    const tuples = gvar.subarray(sharedOff, sharedOff + axes * 2 * shared);
    const datas = order.map(g => pad(Buffer.from(gvar.subarray(dataOff + goff(g), dataOff + goff(g + 1))), 2));
    const hdr = Buffer.alloc(20 + (order.length + 1) * 4);
    hdr.writeUInt16BE(1, 0); hdr.writeUInt16BE(0, 2); hdr.writeUInt16BE(axes, 4); hdr.writeUInt16BE(shared, 6);
    hdr.writeUInt32BE(hdr.length, 8); hdr.writeUInt16BE(order.length, 12); hdr.writeUInt16BE(1, 14);
    hdr.writeUInt32BE(hdr.length + tuples.length, 16);
    let p = 0;
    datas.forEach((d, i) => { hdr.writeUInt32BE(p, 20 + i * 4); p += d.length; });
    hdr.writeUInt32BE(p, 20 + order.length * 4);
    out.set('gvar', Buffer.concat([hdr, tuples, ...datas]));
  }
  return { tables: out, missing };
}

const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function base128(n: number): Buffer {
  const bytes = [n & 0x7f];
  while ((n = Math.floor(n / 128)) > 0) bytes.unshift((n & 0x7f) | 0x80);
  return Buffer.from(bytes);
}

function woff2(tables: Tables): Buffer {
  const tags = [...tables.keys()].sort((a, b) => Buffer.compare(Buffer.from(a, 'latin1'), Buffer.from(b, 'latin1')));
  const dir: Buffer[] = [];
  for (const tag of tags) {
    const k = KNOWN.indexOf(tag), null3 = tag === 'glyf' || tag === 'loca' ? 0xc0 : 0;
    dir.push(Buffer.from([(k < 0 ? 63 : k) | null3]));
    if (k < 0) dir.push(Buffer.from(tag, 'latin1'));
    dir.push(base128(tables.get(tag)!.length));
  }
  const stream = Buffer.concat(tags.map(t => tables.get(t)!));
  const packed = brotliCompressSync(stream, { params: {
    [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_QUALITY]: 11,
    [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: stream.length } });
  const directory = Buffer.concat(dir);
  const sfntSize = 12 + 16 * tags.length + tags.reduce((s, t) => s + Math.ceil(tables.get(t)!.length / 4) * 4, 0);
  const body = pad(Buffer.concat([directory, packed]));
  const h = Buffer.alloc(48);
  h.write('wOF2', 0, 'latin1'); h.writeUInt32BE(0x00010000, 4); h.writeUInt32BE(48 + body.length, 8);
  h.writeUInt16BE(tags.length, 12); h.writeUInt32BE(sfntSize, 16); h.writeUInt32BE(packed.length, 20);
  h.writeUInt16BE(1, 24);
  return Buffer.concat([h, body]);
}

// ---- character set: every string the UI can show (lines.json) + UI literals in code + ASCII ----
const lines = JSON.parse(readFileSync(join(ROOT, 'data/lines.json'), 'utf8'));
function textOf(data: unknown): string {
  let s = '';
  const walk = (o: unknown): void => { if (typeof o === 'string') s += o; else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  walk(data);
  return s;
}
function uiText(): string {
  let s = textOf(lines);
  for (const dir of ['client/src/ui', 'client/src/art/lookdev']) {
    for (const f of readdirSync(join(ROOT, dir))) if (/\.(ts|css)$/.test(f)) {
      for (const m of readFileSync(join(ROOT, dir, f), 'utf8').matchAll(/['"`]([^'"`\n]*[가-힣][^'"`\n]*)['"`]/g)) s += m[1];
    }
  }
  // 방 벽 인쇄물(T5-84): 캔버스에 Sehwa 서체로 그린다
  for (const f of ['client/src/world/posters.ts', 'client/src/world/musicRoom.ts']) for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/'([^'\n]*[가-힣][^'\n]*)'/g)) s += m[1];
  for (let c = 0x20; c < 0x7f; c++) s += String.fromCharCode(c);
  // 월드 캔버스 글자 중 Sehwa 서체로 그리는 것(교무실 입구 종이·글자, T5-17)
  s += '중앙교무실 학생 출입통제 -교무부- 11.17(화) ~ 12.15(화) 세하여자고등학교 분실물 제출함 시험 시간표 보건실 올바른 손 씻기 호수제 학생회 부스 신청 받아요 건의함';
  return s + '→←✓·–—…×◆~「」‘’“”○●';
}

function chars(s: string): number[] { return [...new Set([...s].map(c => c.codePointAt(0)!))].filter(c => c > 0x1f).sort((a, b) => a - b); }

// T4: puzzle and quiz text (data/puzzles.json, data/quiz.json) is shown on screen in the UI font. Keys starting with '_' are authoring notes.
function dataText(file: string): string {
  let s = '';
  const walk = (o: unknown): void => {
    if (typeof o === 'string') s += o;
    else if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!k.startsWith('_')) walk(v);
  };
  walk(JSON.parse(readFileSync(join(ROOT, 'data', file), 'utf8')));
  return s;
}
const uiChars = chars(uiText() + dataText('puzzles.json') + dataText('quiz.json') + dataText('notes.json') + dataText('story.json'));
// The hand font (regular and bold) can be put on any UI heading or note, including text that lives in
// .ts/.css template strings, so it gets every UI character plus the paper notes. A partial bold set made
// headings mix two fonts inside one word (T3-25).
// The memo band and the opened memo write each puzzle's title/goal/memoLine/lead in the hand font (T4-2a).
// T5-11: the puzzle paper also draws prompt, clue and options in the hand font, so every string in
// puzzles.json (keys starting with '_' excluded) and quiz.json goes in, not a fixed list of fields.
function puzzleHandText(): string {
  return dataText('puzzles.json') + ' ' + dataText('quiz.json') + ' ' + dataText('story.json');
}
const handChars = chars(textOf([lines, JSON.parse(readFileSync(join(ROOT, 'data/notes.json'), 'utf8')), '0123456789 교무실']) + uiText() + puzzleHandText());
const jobs = [
  { dir: WINFONTS, src: 'NotoSansKR-VF.ttf', out: 'sehwa-sans.woff2', characters: uiChars },
  { dir: WINFONTS, src: 'NotoSerifKR-VF.ttf', out: 'sehwa-serif.woff2', characters: uiChars },
  { dir: HAND_FONTS, src: 'NanumPenScript-Regular.ttf', out: 'sehwa-pen.woff2', characters: handChars, rename: renamePen },
  { dir: HAND_FONTS, src: 'Gaegu-Regular.ttf', out: 'gaegu-regular.woff2', characters: handChars },
  { dir: HAND_FONTS, src: 'Gaegu-Bold.ttf', out: 'gaegu-bold.woff2', characters: handChars },
];
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
let total = 0;
for (const job of jobs) {
  const { characters } = job;
  const { tables, missing } = subset(readSfnt(readFileSync(join(job.dir, job.src))), characters);
  if (job.rename) tables.set('name', job.rename(tables.get('name')!));
  const data = woff2(tables);
  writeFileSync(join(OUT, job.out), data);
  total += data.length;
  console.log(`${job.out}: ${(data.length / 1024).toFixed(1)} KB, ${characters.length} chars${missing.length ? `, missing ${missing.join('')}` : ''}`);
}
console.log(`total ${(total / 1024).toFixed(1)} KB`);

// T5-105: students type team names and nicknames, so any syllable can turn up in the hand font. The other syllables of the everyday
// 2,350 (KS X 1001) and a few signs go into separate files that a browser fetches only when a name needs one (unicode-range).
const everyday: number[] = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ♡♥☆★♪'].map(c => c.codePointAt(0)!);
const ksx = new TextDecoder('euc-kr', { fatal: true });
for (let a = 0xb0; a <= 0xc8; a++) for (let b = 0xa1; b <= 0xfe; b++) everyday.push(ksx.decode(Uint8Array.of(a, b)).codePointAt(0)!);
const have = new Set(handChars), rest = [...new Set(everyday)].filter(c => !have.has(c)).sort((a, b) => a - b);
let css = '/* made by tools/fonts.ts (T5-105): the syllables the UI itself never uses, fetched only when a team name or nickname has one */\n';
const PARTS = 6, partOf = (i: number) => rest.slice(Math.floor(rest.length * i / PARTS), Math.floor(rest.length * (i + 1) / PARTS));      // a name fetches only the part it needs
for (const [src, out, weight] of [['Gaegu-Regular.ttf', 'gaegu-regular-names', 400], ['Gaegu-Bold.ttf', 'gaegu-bold-names', 700]] as const) {
  let bytes = 0;
  for (let i = 0; i < PARTS; i++) {
    const want = partOf(i), { tables, missing } = subset(readSfnt(readFileSync(join(HAND_FONTS, src))), want);
    const data = woff2(tables), gone = new Set(missing.map(c => c.codePointAt(0)!)), ranges: [number, number][] = [];
    for (const c of want) { if (gone.has(c)) continue; const last = ranges.at(-1); if (last && c === last[1] + 1) last[1] = c; else ranges.push([c, c]); }
    writeFileSync(join(OUT, `${out}-${i}.woff2`), data); bytes += data.length;
    css += `@font-face { font-family: 'Gaegu'; src: url('./${out}-${i}.woff2') format('woff2'); font-weight: ${weight}; font-display: swap; unicode-range: ${ranges.map(([a, b]) => `U+${a.toString(16)}${b > a ? `-${b.toString(16)}` : ''}`).join(',')}; }\n`;
  }
  console.log(`${out}-0..${PARTS - 1}.woff2: ${(bytes / 1024).toFixed(1)} KB, ${rest.length} chars, on demand`);
}
writeFileSync(join(OUT, 'names.css'), css);
