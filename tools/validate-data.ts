// 데이터 검사 (T3-64): data/*.json(building·footprints 제외)이 shared/types.ts·CONTRACTS 5절·각 파일 _note 규칙대로인지 본다.
// 사용: npx tsx tools/validate-data.ts [--data <dir>]   통과 exit 0, 오류가 있으면 파일·키·이유 표 + exit 1.
// 검사: JSON 파싱 / lines.json 빈 문자열·코드가 쓰는 키(client·server 소스의 lines.* 사용처 대조)·_note 규칙 /
//       puzzles.json id·kind·roomId·memoLine·goal·변형·requires·보상 / quiz.json / notes.json / story.json(증거·그림일기·괴담) / 글꼴 subset에 없는 글자(npx tsx tools/fonts.ts 필요).
// 한계: 키 사용처는 정규식으로 찾는다(`lines.a.b`, `LINES.a`, `const x = lines.a.b` 한 단계 별칭). 동적 키(`lines.chaser[key]`)는 앞부분까지만 본다.
import { RULES } from '@sehwa/shared/constants';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface Issue { level: 'error' | 'warn'; file: string; key: string; reason: string }
type Json = unknown;
type Obj = Record<string, Json>;

const isObj = (v: Json): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const nonEmptyStr = (v: Json): v is string => typeof v === 'string' && v.trim() !== '';

// ---------- 글꼴 cmap 읽기 (tools/fonts.ts 가 쓰는 WOFF2: glyf/loca 무변환, cmap format 4) ----------
const WOFF2_KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

export function woff2Codepoints(file: Buffer): Set<number> {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not WOFF2');
  const n = file.readUInt16BE(12), packedLen = file.readUInt32BE(20);
  let p = 48;
  const tables: { tag: string; len: number }[] = [];
  for (let i = 0; i < n; i++) {
    const flags = file[p++], idx = flags & 63, ver = flags >> 6;
    let tag: string;
    if (idx === 63) { tag = file.toString('latin1', p, p + 4); p += 4; } else tag = WOFF2_KNOWN[idx];
    const readBase128 = (): number => { let v = 0; for (let k = 0; k < 5; k++) { const b = file[p++]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) break; } return v; };
    const orig = readBase128();
    const transformed = tag === 'glyf' || tag === 'loca' ? ver === 0 : ver !== 0;
    const len = transformed ? readBase128() : orig;
    tables.push({ tag, len });
  }
  const stream = brotliDecompressSync(file.subarray(p, p + packedLen));
  let off = 0, cmap: Buffer | null = null;
  for (const t of tables) { if (t.tag === 'cmap') cmap = stream.subarray(off, off + t.len); off += t.len; }
  if (!cmap) throw new Error('no cmap');
  const out = new Set<number>();
  const count = cmap.readUInt16BE(2);
  for (let i = 0; i < count; i++) {
    const o = cmap.readUInt32BE(8 + i * 8), fmt = cmap.readUInt16BE(o);
    if (fmt === 12) {
      const groups = cmap.readUInt32BE(o + 12);
      for (let g = 0; g < groups; g++) { const r = o + 16 + g * 12; for (let c = cmap.readUInt32BE(r); c <= cmap.readUInt32BE(r + 4); c++) out.add(c); }
    } else if (fmt === 4) {
      const seg = cmap.readUInt16BE(o + 6) / 2, ends = o + 14, starts = ends + seg * 2 + 2;
      for (let s = 0; s < seg; s++) {
        const end = cmap.readUInt16BE(ends + s * 2), start = cmap.readUInt16BE(starts + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) out.add(c);
      }
    }
  }
  return out;
}

// ---------- 공용 ----------
function textOf(data: Json, skipNotes = true): string {
  let s = '';
  const walk = (o: Json): void => {
    if (typeof o === 'string') s += o + '\n';
    else if (Array.isArray(o)) o.forEach(walk);
    else if (isObj(o)) for (const [k, v] of Object.entries(o)) { if (skipNotes && k.startsWith('_')) continue; walk(v); }
  };
  walk(data);
  return s;
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '__tests__') continue;
    const f = join(dir, name), st = statSync(f);
    if (st.isDirectory()) sourceFiles(f, out); else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(f);
  }
  return out;
}

const METHODS = new Set(['length', 'map', 'filter', 'forEach', 'join', 'push', 'slice', 'at', 'includes', 'find', 'some', 'every', 'indexOf', 'concat', 'flatMap', 'reduce', 'replace', 'replaceAll', 'split', 'trim', 'toString', 'startsWith', 'endsWith']);

/** client·server 소스에서 lines.json 키 사용처를 모은다 → 'a.b.c' 경로와 사용한 파일들 */
export function collectLineKeyUses(root: string): Map<string, Set<string>> {
  const uses = new Map<string, Set<string>>();
  const add = (path: string, file: string): void => { if (!uses.has(path)) uses.set(path, new Set()); uses.get(path)!.add(file.slice(root.length + 1).replace(/\\/g, '/')); };
  for (const dir of ['client/src', 'server/src']) {
    for (const f of sourceFiles(join(root, dir))) {
      const src = readFileSync(f, 'utf8');
      const aliases = new Set<string>();
      const imp = src.match(/import\s+(\w+)\s+from\s+['"][^'"]*data\/lines\.json['"]/);
      if (imp) aliases.add(imp[1]);
      if (/\bLINES\b/.test(src) && f.includes('server')) aliases.add('LINES');
      if (/\blinesJson\b/.test(src)) aliases.add('linesJson');
      if (!aliases.size) continue;
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');   // 주석 제외
      const re = (a: string): RegExp => new RegExp(`\\b${a}((?:\\??\\.[A-Za-z_]\\w*)+)`, 'g');
      const sub = new Map<string, string>();   // 별칭 변수 → 기본 경로
      for (const a of aliases) {
        for (const m of code.matchAll(re(a))) {
          const path = m[1].replace(/\?/g, '').slice(1);
          if (path.split('.')[0] === 'json') continue;
          add(path, f);
          const before = code.slice(Math.max(0, (m.index ?? 0) - 80), m.index);
          const al = before.match(/(?:const|let)\s+(\w+)\s*(?::[^=]+)?=\s*\(?\s*$/);
          const after = code.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 1);
          if (al && after !== '[' && after !== '(') sub.set(al[1], path);
        }
      }
      for (const [v, base] of sub) {
        for (const m of code.matchAll(re(v))) {
          const rest = m[1].replace(/\?/g, '').slice(1);
          if (METHODS.has(rest.split('.')[0])) continue;
          add(`${base}.${rest}`, f);
        }
      }
    }
  }
  return uses;
}

function roomIdsOf(building: Json): Set<string> {
  const ids = new Set<string>();
  const floors = isObj(building) && Array.isArray(building.floors) ? building.floors : [];
  for (const fl of floors) {
    if (!isObj(fl)) continue;
    for (const side of ['south', 'north', 'mezzanines']) {
      const arr = fl[side];
      if (Array.isArray(arr)) for (const r of arr) if (isObj(r) && typeof r.id === 'string') ids.add(r.id);
    }
  }
  return ids;
}

const FONT_FILES: { file: string; text: 'ui' | 'hand' }[] = [
  { file: 'sehwa-sans.woff2', text: 'ui' }, { file: 'sehwa-serif.woff2', text: 'ui' },
  { file: 'sehwa-pen.woff2', text: 'hand' }, { file: 'gaegu-regular.woff2', text: 'hand' }, { file: 'gaegu-bold.woff2', text: 'hand' },
];

// ---------- 검사 본체 ----------
export function validateData(opts: { dataDir?: string; root?: string } = {}): Issue[] {
  const root = opts.root ?? ROOT;
  const dir = resolve(opts.dataDir ?? join(root, 'data'));
  const issues: Issue[] = [];
  const err = (file: string, key: string, reason: string): void => { issues.push({ level: 'error', file, key, reason }); };
  const warn = (file: string, key: string, reason: string): void => { issues.push({ level: 'warn', file, key, reason }); };

  const load = (name: string): Json | undefined => {
    const f = join(dir, name);
    if (!existsSync(f)) { err(name, '-', '파일이 없다'); return undefined; }
    try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { err(name, '-', `JSON 파싱 실패: ${(e as Error).message}`); return undefined; }
  };
  const lines = load('lines.json'), puzzlesRaw = load('puzzles.json'), quizRaw = load('quiz.json'), notes = load('notes.json');
  const story = opts.dataDir && !existsSync(join(dir, 'story.json')) ? undefined : load('story.json');
  const building = (() => { const f = join(dir, 'building.json'); try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : JSON.parse(readFileSync(join(root, 'data/building.json'), 'utf8')); } catch { return undefined; } })();
  const rooms = roomIdsOf(building);

  // ===== lines.json =====
  if (isObj(lines)) {
    const F = 'lines.json';
    const walk = (o: Json, path: string): void => {
      if (typeof o === 'string') { if (o.trim() === '') err(F, path, '빈 문자열'); }
      else if (Array.isArray(o)) {
        if (!o.length) err(F, path, '빈 배열');
        o.forEach((v, i) => walk(v, `${path}[${i}]`));
      } else if (isObj(o)) {
        for (const [k, v] of Object.entries(o)) { if (k.startsWith('_')) continue; walk(v, path ? `${path}.${k}` : k); }
      } else if (o !== undefined) err(F, path, `문자열·배열·객체가 아닌 값(${typeof o})`);
    };
    walk(lines, '');

    // 코드가 쓰는 키가 다 있는가
    const resolveKey = (path: string): string | null => {
      let node: Json = lines;
      const segs = path.split('.');
      for (let i = 0; i < segs.length; i++) {
        if (typeof node === 'string' || Array.isArray(node)) return null;   // 잎에 도달(이후는 메서드·인덱스)
        if (!isObj(node) || !(segs[i] in node)) return segs.slice(0, i + 1).join('.');
        node = node[segs[i]];
      }
      return null;
    };
    for (const [path, files] of collectLineKeyUses(root)) {
      const miss = resolveKey(path);
      if (miss) err(F, miss, `코드가 쓰는데 없는 키 (쓰는 곳: ${[...files].slice(0, 3).join(', ')}${files.size > 3 ? ' 외' : ''})`);
    }

    // _note·STORY 규칙
    const L = lines as Obj;
    const arrOf = (path: string): string[] | undefined => {
      let n: Json = lines;
      for (const s of path.split('.')) { if (!isObj(n)) return undefined; n = n[s]; }
      return Array.isArray(n) && n.every((x) => typeof x === 'string') ? n as string[] : undefined;
    };
    const strOf = (path: string): string | undefined => {
      let n: Json = lines;
      for (const s of path.split('.')) { if (!isObj(n)) return undefined; n = n[s]; }
      return typeof n === 'string' ? n : undefined;
    };
    const exactLen = (path: string, n: number): void => { const a = arrOf(path); if (a && a.length !== n) err(F, path, `${n}줄 고정인데 ${a.length}줄`); };
    exactLen('chaser.dayHum', 3); exactLen('chaser.dayRun', 3); exactLen('ui.nightHints', 6); exactLen('lateJoin', 1); exactLen('startBoard.routes', 3);
    const bc = arrOf('broadcast');
    if (bc) { if (bc.length > 3) err(F, 'broadcast', `3줄까지만인데 ${bc.length}줄`); bc.forEach((s, i) => { if (!s.includes('{floor}')) err(F, `broadcast[${i}]`, '{floor} 가 없다'); }); }
    const tc = arrOf('teamCaught');
    tc?.forEach((s, i) => { for (const ph of ['{name}', '{room}']) if (!s.includes(ph)) err(F, `teamCaught[${i}]`, `${ph} 가 없다`); });
    const dh = arrOf('chaser.dayHum'), lost = arrOf('chaser.lost'), caught = arrOf('chaser.caught'), pat = arrOf('chaser.patrolHum');
    if (dh && lost && dh[0] !== lost[0]) err(F, 'chaser.dayHum[0]', `lost[0] 와 한 글자도 다르지 않아야 한다 ('${dh[0]}' ≠ '${lost[0]}')`);
    if (dh && caught && dh[1] !== caught[0]) err(F, 'chaser.dayHum[1]', `caught[0] 와 한 글자도 다르지 않아야 한다 ('${dh[1]}' ≠ '${caught[0]}')`);
    if (dh && pat && dh[2] !== pat[2]) err(F, 'chaser.dayHum[2]', `patrolHum[2] 와 한 글자도 다르지 않아야 한다 ('${dh[2]}' ≠ '${pat[2]}')`);
    const dr = arrOf('chaser.dayRun'), cs = arrOf('chaser.chaseStart');
    if (dr && cs && !cs.includes(dr[0])) err(F, 'chaser.dayRun[0]', `chaseStart 의 같은 줄과 같아야 한다 ('${dr[0]}')`);
    const head = strOf('startBoard.head'), memoHead = strOf('ui.memo.head');
    if (head && memoHead && head.replace('-학생회-', '').trim() !== memoHead.trim()) err(F, 'ui.memo.head', `startBoard.head 에서 '-학생회-' 만 뺀 글자와 같아야 한다 ('${head.replace('-학생회-', '').trim()}')`);
    if (!isObj(L.startBoard) || !nonEmptyStr(L.startBoard.spare)) err(F, 'startBoard.spare', '여벌 줄이 없다');

    // ===== puzzles.json =====
    if (isObj(puzzlesRaw)) {
      const routes = arrOf('startBoard.routes');
      checkPuzzles(puzzlesRaw, routes);
    }
  } else if (lines !== undefined) err('lines.json', '-', '최상위가 객체가 아니다');

  function checkPuzzles(raw: Obj, routes: string[] | undefined): void {
    const P = 'puzzles.json';
    const list = raw.puzzles;
    if (!Array.isArray(list)) { err(P, 'puzzles', '배열이 아니다'); return; }
    const noteIds = new Set(isObj(notes) ? Object.keys(notes) : []);
    const quizItems = isObj(quizRaw) && Array.isArray(quizRaw.items) ? quizRaw.items.filter(isObj) : [];
    const kinds = ['code', 'sequence', 'quiz', 'sync'], memoLines = ['first', 'A', 'B', 'C', 'spare', 'extra'], keys = ['A', 'B', 'C', 'BONUS'];
    const ids = new Set<string>();
    for (const p of list) if (isObj(p) && typeof p.id === 'string') { if (ids.has(p.id)) err(P, p.id, 'id 중복'); ids.add(p.id); }
    const roomOk = (id: string): boolean => id === '@start' || rooms.has(id);

    const sr = raw.startRooms;
    if (!Array.isArray(sr) || sr.length !== RULES.MAX_TEAMS) err(P, 'startRooms', `조 ${RULES.MAX_TEAMS}개의 교실 id 배열이어야 한다`);
    else sr.forEach((r, i) => { if (typeof r !== 'string' || !rooms.has(r)) err(P, `startRooms[${i}]`, `building.json 에 없는 방 '${String(r)}'`); });
    if (Array.isArray(raw.specials)) {
      for (const s of raw.specials) {
        if (!isObj(s)) { err(P, 'specials', '객체가 아닌 항목'); continue; }
        const k = `specials.${String(s.id)}`;
        if (!nonEmptyStr(s.id) || !nonEmptyStr(s.kind)) err(P, k, 'id·kind 가 비었다');
        if (typeof s.roomId !== 'string' || !rooms.has(s.roomId)) err(P, `${k}.roomId`, `building.json 에 없는 방 '${String(s.roomId)}'`);
      }
    } else err(P, 'specials', '배열이 아니다');

    const firstGoal: Record<string, string> = {};
    for (const p of list) {
      if (!isObj(p)) { err(P, 'puzzles', '객체가 아닌 항목'); continue; }
      const id = typeof p.id === 'string' ? p.id : '(id 없음)';
      for (const k of ['id', 'kind', 'roomId', 'title', 'prompt', 'goal', 'memoLine']) if (!nonEmptyStr(p[k])) err(P, `${id}.${k}`, '필수 키가 없거나 비었다');
      if (typeof p.kind === 'string' && !kinds.includes(p.kind)) err(P, `${id}.kind`, `알 수 없는 kind '${p.kind}'`);
      if (typeof p.memoLine === 'string' && !memoLines.includes(p.memoLine)) err(P, `${id}.memoLine`, `first·A·B·C·spare·extra 중 하나여야 한다 ('${p.memoLine}')`);
      if (typeof p.roomId === 'string' && !roomOk(p.roomId)) err(P, `${id}.roomId`, `building.json 에 없는 방 '${p.roomId}'`);
      if (p.clueRoomId !== undefined && (typeof p.clueRoomId !== 'string' || !roomOk(p.clueRoomId))) err(P, `${id}.clueRoomId`, `building.json 에 없는 방 '${String(p.clueRoomId)}'`);
      if (typeof p.goal === 'string') { const head = p.goal.split(' — ')[0]!; if (head.replace(/\s/g, '').length > 16) err(P, `${id}.goal`, `' — ' 앞부분은 띄어쓰기 빼고 16자 이하여야 한다 (${head.replace(/\s/g, '').length}자)`); }
      if (p.lead !== undefined && !nonEmptyStr(p.lead)) err(P, `${id}.lead`, '있으면 비어 있으면 안 된다');
      if (p.tip !== undefined && (!nonEmptyStr(p.tip) || (p.tip as string).length > 60)) err(P, `${id}.tip`, '있으면 1~60자');
      if (['A', 'B', 'C'].includes(p.memoLine as string) && !nonEmptyStr(p.tip)) err(P, `${id}.tip`, '열쇠 줄 퍼즐에는 앞 쪽지에 붙는 힌트가 있어야 한다');
      if (typeof p.memoLine === 'string' && typeof p.goal === 'string' && !(p.memoLine in firstGoal)) firstGoal[p.memoLine] = p.goal.split(' — ')[0]!;
      if (Array.isArray(p.requires)) p.requires.forEach((r, i) => { if (typeof r !== 'string' || !ids.has(r)) err(P, `${id}.requires[${i}]`, `없는 퍼즐 id '${String(r)}'`); else if (r === id) err(P, `${id}.requires[${i}]`, '자기 자신을 요구'); });
      else if (p.requires !== undefined) err(P, `${id}.requires`, '배열이 아니다');
      const rw = p.reward;
      if (!isObj(rw)) err(P, `${id}.reward`, '없다');
      else {
        if (rw.key !== undefined && !keys.includes(rw.key as string)) err(P, `${id}.reward.key`, `A·B·C·BONUS 중 하나여야 한다 ('${String(rw.key)}')`);
        if (rw.noteId !== undefined && (typeof rw.noteId !== 'string' || !noteIds.has(rw.noteId))) err(P, `${id}.reward.noteId`, `notes.json 에 없는 쪽지 '${String(rw.noteId)}'`);
        if (rw.item !== undefined && !nonEmptyStr(rw.item)) err(P, `${id}.reward.item`, '비었다');
        if (rw.score !== undefined && (typeof rw.score !== 'number' || rw.score < 0)) err(P, `${id}.reward.score`, '0 이상 숫자여야 한다');
        if (!('key' in rw || 'item' in rw || 'noteId' in rw || 'score' in rw)) err(P, `${id}.reward`, '보상이 하나도 없다');
      }
      if (p.kind === 'code' || p.kind === 'sequence') {
        const vs = p.variants;
        if (!Array.isArray(vs) || !vs.length) err(P, `${id}.variants`, `${String(p.kind)} 퍼즐은 변형이 1개 이상 필요하다`);
        else {
          const opts = Array.isArray(p.options) ? p.options : [];
          if (p.kind === 'sequence') {
            if (opts.length < 2 || !opts.every(nonEmptyStr)) err(P, `${id}.options`, 'sequence 는 비지 않은 options 가 2개 이상 필요하다');
            else if (new Set(opts).size !== opts.length) err(P, `${id}.options`, '중복 항목');
          }
          const lens = new Set<number>();
          vs.forEach((v, i) => {
            const k = `${id}.variants[${i}]`;
            if (!isObj(v)) { err(P, k, '객체가 아니다'); return; }
            if (!nonEmptyStr(v.clue)) err(P, `${k}.clue`, '단서가 비었다');
            if (p.kind === 'code') {
              if (!nonEmptyStr(v.answer)) err(P, `${k}.answer`, 'code 정답은 비지 않은 문자열');
              else lens.add(v.answer.length);
            } else if (!Array.isArray(v.answer) || !v.answer.length) err(P, `${k}.answer`, 'sequence 정답은 비지 않은 배열');
            else {
              lens.add(v.answer.length);
              v.answer.forEach((a, j) => { if (!opts.includes(a)) err(P, `${k}.answer[${j}]`, `options 에 없는 항목 '${String(a)}'`); });
            }
          });
          if (lens.size > 1) err(P, `${id}.variants`, `변형마다 정답 길이가 다르다 (${[...lens].join('·')})`);
        }
      }
      if (p.kind === 'quiz') {
        const tags = p.quizTags, cnt = p.quizCount;
        if (!Array.isArray(tags) || !tags.length) err(P, `${id}.quizTags`, 'quiz 퍼즐은 quizTags 가 필요하다');
        if (typeof cnt !== 'number' || cnt < 1) err(P, `${id}.quizCount`, 'quiz 퍼즐은 1 이상의 quizCount 가 필요하다');
        if (Array.isArray(tags) && typeof cnt === 'number') {
          const n = quizItems.filter((q) => Array.isArray(q.tags) && (tags as string[]).some((t) => (q.tags as string[]).includes(t))).length;
          if (n < cnt) err(P, `${id}.quizCount`, `태그 ${tags.join('·')} 문항이 ${n}개뿐이라 ${cnt}문항을 못 낸다`);
        }
      }
      if (p.kind === 'sync') {
        const s = p.syncRoomIds;
        if (!Array.isArray(s) || s.length !== 2) err(P, `${id}.syncRoomIds`, 'sync 퍼즐은 방 id 2개가 필요하다');
        else s.forEach((r, i) => { if (typeof r !== 'string' || !rooms.has(r)) err(P, `${id}.syncRoomIds[${i}]`, `building.json 에 없는 방 '${String(r)}'`); });
      }
    }
    // startBoard.routes 의 낱말 = A·B·C 줄 첫 단계 goal (한 글자도 다르지 않게)
    if (routes) {
      const goals = new Set(['A', 'B', 'C'].map((l) => firstGoal[l]).filter(Boolean));
      routes.forEach((r, i) => r.split('→').map((s) => s.trim()).forEach((w) => { if (!goals.has(w)) err('lines.json', `startBoard.routes[${i}]`, `'${w}' 는 puzzles.json A·B·C 줄 첫 단계 goal(${[...goals].join(' / ')})과 다르다`); }));
    }
  }

  // ===== quiz.json =====
  if (isObj(quizRaw)) {
    const Q = 'quiz.json', items = quizRaw.items;
    if (!Array.isArray(items)) err(Q, 'items', '배열이 아니다');
    else {
      const seen = new Set<string>(), tagsOk = ['mixed', 'earth', 'physics', 'chem', 'bio', 'korean', 'math', 'english', 'history', 'society'];
      items.forEach((q, i) => {
        if (!isObj(q)) { err(Q, `items[${i}]`, '객체가 아니다'); return; }
        const id = typeof q.id === 'string' && q.id ? q.id : `items[${i}]`;
        if (!nonEmptyStr(q.id)) err(Q, `${id}.id`, 'id 가 없다'); else if (seen.has(q.id)) err(Q, id, 'id 중복'); else seen.add(q.id);
        if (!nonEmptyStr(q.q)) err(Q, `${id}.q`, '문제가 비었다');
        if (!Array.isArray(q.tags) || !q.tags.length) err(Q, `${id}.tags`, 'tags 가 없다');
        else {
          q.tags.forEach((t) => { if (!tagsOk.includes(t as string)) err(Q, `${id}.tags`, `알 수 없는 태그 '${String(t)}'`); });
          if (!q.tags.includes('mixed')) err(Q, `${id}.tags`, "'mixed' 태그가 빠졌다");
        }
        const ch = q.choices;
        if (!Array.isArray(ch) || ch.length !== 4 || !ch.every(nonEmptyStr)) err(Q, `${id}.choices`, '비지 않은 선택지 4개여야 한다');
        else if (new Set(ch.map((c) => (c as string).trim())).size !== 4) err(Q, `${id}.choices`, '같은 선택지가 있다');
        if (!Number.isInteger(q.answer) || (q.answer as number) < 0 || (q.answer as number) > 3) err(Q, `${id}.answer`, `0~3 정수여야 한다 (${String(q.answer)})`);
      });
      if (items.length < 120) warn(Q, 'items', `${items.length}문항 (목표 120문항)`);
    }
  } else if (quizRaw !== undefined) err('quiz.json', '-', '최상위가 객체가 아니다');

  // ===== notes.json =====
  if (isObj(notes)) {
    for (const [id, n] of Object.entries(notes)) {
      if (id.startsWith('_')) continue;
      if (!isObj(n)) { err('notes.json', id, '객체가 아니다'); continue; }
      if (!nonEmptyStr(n.title)) err('notes.json', `${id}.title`, '제목이 비었다');
      if (!nonEmptyStr(n.text)) err('notes.json', `${id}.text`, '본문이 비었다');
    }
  } else if (notes !== undefined) err('notes.json', '-', '최상위가 객체가 아니다');

  // ===== story.json (T5-102) =====
  if (isObj(story)) {
    const S = 'story.json', pz = isObj(puzzlesRaw) && Array.isArray(puzzlesRaw.puzzles) ? puzzlesRaw.puzzles.filter(isObj) : [], ids = new Set(pz.map((p) => String(p.id)));
    const papers = isObj(story.papers) ? story.papers : {}, diary = Array.isArray(story.diary) ? story.diary.filter(isObj) : [], tales = Array.isArray(story.tales) ? story.tales.filter(isObj) : [];
    if (diary.length !== 8) err(S, 'diary', `그림일기는 8장이다 (${diary.length}장)`);
    // 푼 순간의 그림 한 장(T5-106): 퍼즐마다 하나. 걸으면서 읽는 글이라 짧다
    const moments = isObj(story.moments) ? story.moments : {}, letters = (t: unknown) => String(t ?? '').replace(/\{\w+\}|\s/g, '').length;
    for (const id of ids) if (!isObj(moments[id])) err(S, `moments.${id}`, '이 퍼즐을 푼 순간에 뜰 것이 없다');
    for (const [id, m] of Object.entries(moments)) {
      if (!ids.has(id)) { err(S, `moments.${id}`, '없는 퍼즐 id'); continue; }
      if (!isObj(m)) continue;
      const own = diary.find((d) => d.id === m.art);
      if (m.art !== undefined && !own && !['roster', 'moon', 'mug'].includes(String(m.art))) err(S, `moments.${id}.art`, `없는 그림 '${String(m.art)}'`);
      if (own && own.from !== id) err(S, `moments.${id}.art`, `그 장면(${String(own.id)})은 '${String(own.from)}'의 것이다`);
      if (m.art !== undefined && !own && !(nonEmptyStr(m.title) && nonEmptyStr(m.text))) err(S, `moments.${id}`, '그림일기가 아니면 title·text 가 있어야 한다');
      if (letters(own ? own.text : m.text) > 45) err(S, `moments.${id}.text`, '걸으면서 읽는 글이라 45자를 넘기지 않는다');
      if (!nonEmptyStr(m.say) || letters(m.say) > 26) err(S, `moments.${id}.say`, '혼잣말 한 줄(26자까지)이 있어야 한다');
    }
    if (!isObj(story.first) || !ids.has(String(story.first.from))) err(S, 'first', '노트의 첫 장이 없거나 from 이 없는 퍼즐이다');
    for (const d of diary) {
      if (d.from !== 'answer' && !ids.has(String(d.from))) err(S, `diary.${String(d.id)}.from`, `없는 퍼즐 id '${String(d.from)}'`);
      if (!existsSync(join(root, 'client/public/img/story', `${String(d.id)}.webp`))) err(S, `diary.${String(d.id)}`, 'client/public/img/story 에 그림이 없다');
    }
    if (tales.length !== 7) err(S, 'tales', `괴담은 일곱이다 (${tales.length}개)`);
    for (const t of tales) for (const id of Array.isArray(t.from) ? t.from : []) if (!ids.has(String(id))) err(S, `tales.${String(t.title)}`, `없는 퍼즐 id '${String(id)}'`);
    for (const [id, list] of Object.entries(papers)) {
      if (!ids.has(id)) { err(S, `papers.${id}`, '없는 퍼즐 id'); continue; }
      for (const [i, p] of (Array.isArray(list) ? list.filter(isObj) : []).entries()) {
        const k = `papers.${id}[${i}]`, say = Array.isArray(p.say) ? p.say : [], body = Array.isArray(p.body) ? p.body : [];
        if (!nonEmptyStr(p.title)) err(S, `${k}.title`, '제목이 비었다');
        if (say.length < 1 || say.length > 2) err(S, `${k}.say`, `혼잣말은 한두 줄이다 (${say.length}줄)`);
        for (const s of say) if (typeof s !== 'string' || s.length > 36) err(S, `${k}.say`, `한 줄이 36자를 넘는다: ${String(s)}`);
        if (!body.length && !nonEmptyStr(p.figure)) err(S, k, '글도 그림도 없다');
        if (body.reduce((n: number, b) => n + (typeof b === 'string' ? b.length : 0), 0) > 180) err(S, `${k}.body`, '쫓기며 읽는 글이라 180자를 넘기지 않는다');
      }
    }
    // 열쇠 줄 퍼즐은 모두 증거를 남긴다: 꼭 가는 길만 걸어도 이야기가 이어지게
    for (const p of pz) if (['first', 'A', 'B', 'C'].includes(String(p.memoLine)) && !(String(p.id) in papers)) err(S, `papers.${String(p.id)}`, '열쇠 줄 퍼즐인데 증거가 없다');
  }

  // ===== 글꼴 subset =====
  const fontDir = join(root, 'client/src/ui/fonts');
  const need: { file: string; key: string; text: string }[] = [];
  if (lines !== undefined) need.push({ file: 'lines.json', key: 'lines', text: textOf(lines) });
  if (notes !== undefined) need.push({ file: 'notes.json', key: 'notes', text: textOf(notes) });
  if (story !== undefined) need.push({ file: 'story.json', key: 'story', text: textOf(story) });
  // 기호(♪ □ ★ 등)는 원본 글꼴에 없어 시스템 글꼴로 대체되는 일이 있다 → 알림. 한글 음절(또 sans/serif 의 영문·숫자·문장부호)이 빠졌을 때만 오류
  // 퍼즐 종이는 prompt·clue·options 등 puzzles.json 글을 손글씨 글꼴로 그린다(T5-11) → 한글이 빠지면 오류
  if (puzzlesRaw !== undefined) need.push({ file: 'puzzles.json', key: 'puzzles', text: textOf(puzzlesRaw) });
  const cpsOf = new Map<string, Set<number>>();
  for (const f of FONT_FILES) {
    const path = join(fontDir, f.file);
    if (!existsSync(path)) { warn('fonts', f.file, '글꼴 파일이 없어 글자 검사를 건너뜀 (npx tsx tools/fonts.ts)'); continue; }
    try { cpsOf.set(f.file, woff2Codepoints(readFileSync(path))); } catch (e) { warn('fonts', f.file, `글꼴을 읽지 못해 건너뜀: ${(e as Error).message}`); }
  }
  const isHangul = (c: number): boolean => c >= 0xac00 && c <= 0xd7a3;
  const gather = new Map<string, { sev: 'error' | 'warn'; set: Set<string> }>();
  for (const f of FONT_FILES) {
    const cps = cpsOf.get(f.file);
    if (!cps) continue;
    for (const n of need) {
      if (f.text === 'ui' && (n.file === 'notes.json' || n.file === 'puzzles.json')) continue;   // 쪽지는 손글씨 글꼴로만 나온다 (fonts.ts: handChars)
      for (const ch of n.text) {
        const c = ch.codePointAt(0)!;
        if (c <= 0x20 || cps.has(c)) continue;
        const hard = isHangul(c) || (f.text === 'ui' && c < 0x2000);
        const k = `${n.file}\u0000${f.file}\u0000${hard ? 'error' : 'warn'}`;
        if (!gather.has(k)) gather.set(k, { sev: hard ? 'error' : 'warn', set: new Set() });
        gather.get(k)!.set.add(ch);
      }
    }
  }
  for (const [k, { sev, set }] of gather) {
    const [file, font] = k.split('\u0000');
    const list = `${[...set].slice(0, 20).join('')}${set.size > 20 ? ` 외 ${set.size - 20}자` : ''}`;
    if (sev === 'error') err(file, `글꼴 ${font}`, `subset에 없는 글자 ${list} → npx tsx tools/fonts.ts 필요`);
    else warn(file, `글꼴 ${font}`, `subset에 없는 기호 ${list} (원본 글꼴에 없으면 sans 로 대체됨, 정상일 수 있음)`);
  }
  // 퍼즐·퀴즈 글은 fonts.ts 가 모으지 않는다 → 알림만(오류 아님)
  const sans = join(fontDir, 'sehwa-sans.woff2');
  if (existsSync(sans)) {
    try {
      const cps = woff2Codepoints(readFileSync(sans));
      for (const [file, data] of [['puzzles.json', puzzlesRaw], ['quiz.json', quizRaw]] as [string, Json][]) {
        if (data === undefined) continue;
        const miss = new Set<string>();
        for (const ch of textOf(data)) { const c = ch.codePointAt(0)!; if (c > 0x20 && !cps.has(c)) miss.add(ch); }
        if (miss.size) warn(file, '글꼴 sehwa-sans.woff2', `subset에 없는 글자 ${miss.size}자 (${[...miss].slice(0, 20).join('')}) — fonts.ts 가 이 파일 글자를 모으지 않아 시스템 글꼴로 대체됨`);
      }
    } catch { /* 위에서 이미 경고 */ }
  }
  return issues;
}

export function formatIssues(issues: Issue[]): string {
  const rows = issues.map((i) => [i.level === 'error' ? '오류' : '알림', i.file, i.key, i.reason]);
  if (!rows.length) return '';
  const w = [0, 1, 2].map((c) => Math.max(...rows.map((r) => [...r[c]].length)));
  return rows.map((r) => `${r[0]} | ${r[1].padEnd(w[1])} | ${r[2].padEnd(w[2])} | ${r[3]}`).join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const i = process.argv.indexOf('--data');
  const issues = validateData({ dataDir: i >= 0 ? process.argv[i + 1] : undefined });
  const errors = issues.filter((x) => x.level === 'error');
  if (issues.length) console.log(formatIssues(issues));
  console.log(errors.length ? `\n실패: 오류 ${errors.length}건` : `\n통과 (알림 ${issues.length}건)`);
  process.exit(errors.length ? 1 : 0);
}
