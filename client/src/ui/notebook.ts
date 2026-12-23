// 괴담 노트(T5-102 '한 명 더'): 퍼즐을 풀면 나오는 증거 종이 · 그림일기 · 괴담 · 체크리스트를 그리고 모아 보는 곳.
// 글과 그림은 data/story.json, 무엇을 찾았는지는 조가 푼 퍼즐(TeamStatus.solved)만 본다 — 서버에 따로 기록하지 않는다.
// 같은 종이를 두 곳에 쓴다: 막 풀었을 때의 보상 종이(puzzle.ts)와 노트. 그래서 여기에는 '한 장을 그리는 일'과 '노트 한 권'만 있다.
import story from '../../../data/story.json';
import notes from '../../../data/notes.json';
import type { ClueCard } from '@sehwa/shared/types';
import { CLUE_SIZE, clueAlt, drawClue, whenHandReady } from '../art/clueArt';
import { MARKS, shapesSvg } from '../art/storyArt';
import { checkMark } from './check';
import { onPress } from './press';
import './notebook.css';

const C = story.cover;
interface Row { l: string; r: string; x?: boolean }
export interface Paper { title: string; by: string; head?: string; figure?: string; body: (string | Row)[]; sign?: string; memo?: string; stamp?: string; say: string[] }
interface Diary { id: string; from: string; time: string; place: string; text: string; done?: string }
interface Note { title: string; text: string; sign?: string; say?: string[] }
const PAPERS = story.papers as unknown as Record<string, Paper[]>;
const DIARY = story.diary as Diary[];
const NOTES = notes as Record<string, Note>;
const WORDS = story.keyWords as Record<string, string>;
/** 체크리스트 묶음(분실물 상자는 대기석에서만) */
const NOTE_IDS = Object.keys(NOTES).filter((k) => k !== 'lostbox');

export type Page = { kind: 'paper'; puzzle: string; at: number } | { kind: 'diary'; id: string } | { kind: 'note'; id: string };
export type Tab = keyof typeof C.tabs;
/** 노트가 묻는 것: 우리 조 별명, 손에 든 단서 종이(그 종이를 준 퍼즐 id 로), 쪽지 끝의 다음 힌트 */
export interface BookCtx {
  mates(): readonly string[];
  held(puzzle: string): ClueCard | undefined;
  tip(noteId: string): HTMLElement | null;
}

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
export const storyImage = (id: string): string => `${import.meta.env.BASE_URL}img/story/${id}.webp`;

// ---------- 표시 그림(네 친구의 서명) ----------
const MARK_NAME: Record<string, string> = { moon: '초승달', note: '음표', mic: '마이크', lab: '플라스크' };
export function mark(name: string): SVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'nb-mark'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', MARK_NAME[name] ?? '');
  s.innerHTML = shapesSvg(MARKS[name as keyof typeof MARKS] ?? []);
  return s;
}
/** 글 속의 {moon} 같은 자리를 작은 그림으로 */
export function rich(el: HTMLElement, text: string): HTMLElement {
  for (const [i, part] of text.split(/\{(moon|note|mic|lab)\}/).entries()) { if (i % 2) el.append(mark(part)); else if (part) el.append(part); }
  return el;
}

// ---------- 열쇠 세 조각 ----------
let uid = 0;
/** 조각마다 글이 새겨져 있다. 아직 없는 조각은 빈 자리만 */
export function keyArt(keys: readonly string[]): SVGElement {
  const has = (k: string) => keys.includes(k);
  const parts: [string, string, number, number][] = [
    ['A', 'M96 28a67 67 0 1 0 54 106l22-6-12-20 14-22-12-20-14-2A67 67 0 0 0 96 28zM74 74a21 21 0 1 1 0 42 21 21 0 0 1 0-42z', 124, 24],
    ['B', 'M214 64h196l-10 18 14 20-12 24H212l10-20-14-20z', 312, 30],
    ['C', 'M456 64h214a14 14 0 0 1 14 14v34a14 14 0 0 1-14 14h-14v42h-30v-26h-20v36h-32v-52H452l10-22-14-20z', 566, 30],
  ];
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 720 190'); s.setAttribute('class', 'nb-key'); s.setAttribute('role', 'img');
  s.setAttribute('aria-label', parts.filter(([k]) => has(k)).map(([k]) => WORDS[k]).join(' '));
  // 여벌 조각은 빈 자리 하나를 채운다: 은빛이고, 그 자리의 글이 똑같이 새겨져 있다(문장이 끊기지 않게)
  const spare = has('BONUS') ? [...parts].reverse().find(([k]) => !has(k))?.[0] : undefined, id = `nbk${++uid}`;
  s.innerHTML = `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d489"/><stop offset="1" stop-color="#b98a3a"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef1f4"/><stop offset="1" stop-color="#9aa5b0"/></linearGradient></defs>` + parts.map(([k, d, x, size]) => {
    const got = has(k), extra = k === spare;
    return `<path d="${d}" fill-rule="evenodd" stroke-linejoin="round" ${got || extra ? `fill="url(#${id}${got ? 'a' : 'b'})" stroke="${got ? '#6f4f1c' : '#5b6570'}" stroke-width="3"` : 'fill="rgba(120,90,40,.10)" stroke="#a08a5c" stroke-width="3" stroke-dasharray="9 9"'}/>`
      + (got || extra ? `<text x="${x}" y="105" font-size="${size}">${WORDS[k]}</text>` : '');
  }).join('');
  return s;
}

// ---------- 한 장 ----------
/** 이 퍼즐을 풀면 나오는 장들: 증거 → 그림일기 → 체크리스트 */
export function pagesOf(puzzle: string, noteId?: string): Page[] {
  const out: Page[] = (PAPERS[puzzle] ?? []).map((_, at) => ({ kind: 'paper', puzzle, at }));
  for (const d of DIARY) if (d.from === puzzle) out.push({ kind: 'diary', id: d.id });
  if (noteId && NOTES[noteId]) out.push({ kind: 'note', id: noteId });
  return out;
}
/** 증거 종이 수(그림일기·체크리스트는 따로 센다) */
export const paperCount = (solved: readonly string[]): { n: number; max: number } => ({
  n: solved.reduce((s, id) => s + (PAPERS[id]?.length ?? 0), 0), max: Object.values(PAPERS).reduce((s, a) => s + a.length, 0),
});

export function saying(say: readonly string[] | undefined): HTMLElement | null {
  if (!say?.length) return null;
  const p = h('p', 'nb-say');
  p.setAttribute('aria-label', `${C.say}: ${say.join(' ')}`);
  say.forEach((t) => p.append(h('span', undefined, t)));
  return p;
}
/** ☑/□ 로 시작하는 줄은 메모·엔딩 체크리스트와 같은 상자로 */
export function noteText(text: string): HTMLElement {
  const p = h('div', 'nt-text');
  for (const ln of text.split('\n')) {
    const m = /^([☑☐□])\s*(.*)$/.exec(ln);
    if (!m) { p.append(h('p', 'nt-line', ln)); continue; }
    const row = h('p', 'nt-line nt-check'), box = h('span', 'mr-box');
    if (m[1] === '☑') box.append(checkMark(false));
    row.append(box, h('span', undefined, m[2]));
    p.append(row);
  }
  return p;
}
function clueCanvas(card: ClueCard): HTMLElement {
  const cv = h('canvas', `pz-card ${card.kind}`);
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', clueAlt(card));
  [cv.width, cv.height] = CLUE_SIZE[card.kind];
  const paint = () => drawClue(cv, card.kind, card);
  paint(); whenHandReady(paint);
  return cv;
}
function photo(id: string, alt: string): HTMLImageElement {
  const im = h('img', 'nb-img');
  im.src = storyImage(id); im.alt = alt; im.draggable = false; im.decoding = 'async';
  return im;
}

function paperEl(p: Paper, puzzle: string, ctx: BookCtx): HTMLElement {
  const d = h('div', `nb-doc by-${p.by}`);
  if (p.head) d.append(rich(h('h4'), p.head));
  if (p.figure === 'roster') {
    for (const name of [...ctx.mates(), null]) {
      const r = h('p', 'nb-row'), who = h('span'), box = h('span', 'nb-home');
      if (name === null) who.append(mark('moon')); else who.textContent = name;
      box.append(h('span', 'mr-box'), '귀가');
      r.append(who, box); d.append(r);
    }
  } else if (p.figure === 'clue') {
    const card = ctx.held(puzzle);
    if (card) { d.classList.add('fig'); d.append(clueCanvas(card)); } else d.append(h('p', undefined, '…'));
  } else if (p.figure === 'mug') { d.classList.add('fig'); d.append(photo('mug', p.title)); }
  for (const b of p.body) {
    if (typeof b === 'string') { d.append(rich(h('p'), b)); continue; }
    const r = h('p', 'nb-row'), right = h('span', b.x ? 'cut' : undefined, b.r);
    r.append(rich(h('span'), b.l), right); d.append(r);
  }
  if (p.stamp) d.append(rich(h('p', 'nb-stamp'), p.stamp));
  if (p.sign) d.append(rich(h('p', 'nb-sign'), p.sign));
  if (!p.memo) return d;
  const w = h('div', 'nb-pair');
  w.append(d, rich(h('p', 'nb-doc by-council small'), p.memo));
  return w;
}

/** 한 장: 왼쪽에 종이나 그림, 아래(좁은 화면)·옆(넓은 화면)에 제목과 혼잣말 */
export function renderPage(pg: Page, ctx: BookCtx): HTMLElement {
  const el = h('section', `nb-page ${pg.kind}`);
  if (pg.kind === 'paper') {
    const p = PAPERS[pg.puzzle]![pg.at]!;
    if (p.figure === 'clue' || p.figure === 'mug') el.classList.add('fig');
    el.append(h('h3', undefined, p.title), paperEl(p, pg.puzzle, ctx));
    const s = saying(p.say); if (s) el.append(s);
  } else if (pg.kind === 'diary') {
    const d = DIARY.find((q) => q.id === pg.id)!;
    const cap = h('div', 'nb-cap'); cap.append(h('h3', undefined, `${d.time}, ${d.place}`), h('p', undefined, d.done ?? d.text));
    el.append(photo(d.id, d.text), cap);
  } else {
    const n = NOTES[pg.id]!, doc = h('div', 'nb-doc by-moon list');
    doc.append(noteText(n.text));
    if (n.sign) { const sg = h('p', 'nb-sign'); sg.append(mark(n.sign)); doc.append(sg); }
    el.append(h('h3', undefined, n.title), doc);
    const s = saying(n.say), tip = ctx.tip(pg.id);
    if (s) el.append(s);
    if (tip) el.append(tip);
  }
  return el;
}

function key(cls: string, text: string, on: () => void): HTMLButtonElement {
  const b = h('button', `pz-key ${cls}`, text);
  b.type = 'button'; b.dataset.sfx = 'paper';
  onPress(b, on);
  return b;
}

/** 종이가 화면보다 길면 맨 아래에 '더 있다' 표시(▾)를 붙인다. 끝까지 내리면 사라진다 */
export function markMore(inside: HTMLElement): void {
  const sheet = inside.closest<HTMLElement>('.paper-sheet');
  if (!sheet) return;
  const on = () => sheet.classList.toggle('more', sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop > 12);
  if (!sheet.dataset.more) { sheet.dataset.more = '1'; sheet.addEventListener('scroll', on, { passive: true }); }
  on();
}
/** 여러 장을 앞·다음으로 넘긴다. 단추 줄은 늘 종이 맨 아래에 붙어 있다(긴 장에서도). foot = 어느 장에서나 보이는 줄(다음 갈 곳) */
export function pager(pages: readonly Page[], ctx: BookCtx, at = 0, foot: readonly HTMLElement[] = []): { el: HTMLElement; refresh(): void } {
  const el = h('div', 'nb-pager'), slot = h('div', 'nb-slot'), bar = h('div', 'nb-bar');
  let i = Math.min(Math.max(0, at), pages.length - 1);
  const paint = () => {
    slot.replaceChildren(renderPage(pages[i]!, ctx));
    for (let e: HTMLElement | null = el; e; e = e.parentElement) if (e.scrollTop) e.scrollTop = 0;
    requestAnimationFrame(() => markMore(el));
    if (pages.length < 2) { bar.remove(); return; }
    const prev = key('small', C.prev, () => { if (i > 0) { i--; paint(); } }), next = key('small go', C.next, () => { if (i < pages.length - 1) { i++; paint(); } });
    prev.disabled = i === 0; next.disabled = i === pages.length - 1;
    bar.replaceChildren(prev, h('span', undefined, fill(C.page, { i: i + 1, n: pages.length })), next);
    if (!bar.isConnected) el.append(bar);
  };
  el.append(slot, ...foot, bar); paint();
  return { el, refresh: paint };
}

// ---------- 노트 한 권 ----------
export interface BookState { solved: readonly string[]; notes: readonly string[]; answered: boolean }
/** 노트를 body 에 그린다. first = 펴는 쪽(기본: 그날 밤). last = 증거 쪽을 맨 끝 장부터 */
export function renderBook(body: HTMLElement, st: BookState, ctx: BookCtx, first: Tab = 'night', last = false): void {
  body.className = 'nb';
  const tabs = h('nav', 'nb-tabs'), page = h('div', 'nb-main');
  const count = paperCount(st.solved);
  const show = (t: Tab, end = false) => {
    tabs.replaceChildren(...(Object.keys(C.tabs) as Tab[]).map((k) => { const b = key(k === t ? 'tab on' : 'tab', k === 'papers' ? `${C.tabs[k]} ${count.n}/${count.max}` : k === 'notes' ? `${C.tabs[k]} ${st.notes.length}/${NOTE_IDS.length}` : C.tabs[k], () => show(k)); b.setAttribute('aria-pressed', String(k === t)); return b; }));
    page.className = `nb-main ${t}`; page.scrollTop = 0;
    page.replaceChildren(...(t === 'night' ? night() : t === 'tales' ? tales() : t === 'papers' ? papers(end) : checklists()));
    requestAnimationFrame(() => markMore(page));
  };
  const has = (d: Diary) => (d.from === 'answer' ? st.answered : st.solved.includes(d.from));
  const night = (): Node[] => {
    const grid = h('div', 'nb-night');
    for (const d of DIARY) {
      const got = has(d), b = h('button', got ? 'nb-slot8 on' : 'nb-slot8');
      b.type = 'button'; b.disabled = !got;
      b.append(got ? photo(d.id, d.text) : h('i', undefined, C.unknown), h('b', undefined, d.time), h('small', undefined, got ? d.place : ''));
      if (!got && d.from === 'answer') { b.querySelector('i')!.replaceChildren(mark('moon')); b.querySelector('small')!.textContent = d.text; }
      if (got) onPress(b, () => {
        const pages: Page[] = DIARY.filter(has).map((q) => ({ kind: 'diary', id: q.id }));
        page.replaceChildren(pager(pages, ctx, pages.findIndex((q) => q.kind === 'diary' && q.id === d.id)).el, key('small nb-back', C.back, () => show('night')));
      });
      grid.append(b);
    }
    return [grid];
  };
  const empty = () => [h('p', 'nt-empty', C.empty)];
  const papers = (end: boolean): Node[] => {
    const pages = st.solved.flatMap((id) => pagesOf(id).filter((q) => q.kind === 'paper'));
    return pages.length ? [pager(pages, ctx, end ? pages.length - 1 : 0).el] : empty();
  };
  const checklists = (): Node[] => {
    const pages: Page[] = st.notes.filter((id) => NOTES[id]).map((id) => ({ kind: 'note', id }));
    return pages.length ? [pager(pages, ctx, pages.length - 1).el] : empty();
  };
  const tales = (): Node[] => {
    const ol = h('ol', 'nb-tales');
    for (const t of story.tales) {
      const li = h('li'), head = h('p', 'nb-tale-h');
      head.append(h('b', undefined, t.title), h('small', undefined, t.place));
      li.append(head, h('p', undefined, t.text));
      if (t.from.some((id) => st.solved.includes(id))) li.append(h('p', 'truth', t.truth));
      ol.append(li);
    }
    return [ol];
  };
  body.replaceChildren(tabs, page);
  show(first, last);
}
/** 분실물 상자(대기석) */
export function lostbox(): HTMLElement {
  const n = NOTES.lostbox!, d = h('section', 'nb-page note'), doc = h('div', 'nb-doc by-moon list');
  doc.append(noteText(n.text)); d.append(h('h3', undefined, n.title), doc);
  return d;
}
