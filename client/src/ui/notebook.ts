// 노트(T5-102 괴담 노트 → T5-106 두 쪽, 12/24 선생님: "쪽지랑 정보가 너무 많은데 이걸 어떻게 정리해서 볼까? 3개씩 봐야하네"):
//   할 일  = 지금 갈 곳(할 일 메모)과 손에 든 단서. 푸는 데 필요한 것은 여기에만 있다
//   그날 밤 = 이야기를 시간 순서 여덟 장면으로. 편지·체크리스트·괴담은 그 일이 있었던 장면에 붙어 있다(storyScenes.ts)
// 글과 그림은 data/story.json, 무엇을 찾았는지는 조가 푼 퍼즐(TeamStatus.solved)만 본다. 푼 순간 모두에게 뜨는 그림 한 장은 moment.ts.
import story from '../../../data/story.json';
import type { ClueCard } from '@sehwa/shared/types';
import { CLUE_SIZE, clueAlt, drawClue, whenHandReady, type ClueKind } from '../art/clueArt';
import { MARKS, shapesSvg } from '../art/storyArt';
import { checkMark } from './check';
import { onPress } from './press';
import { TEACHERS, teacherImage, teacherText } from './teacherList';
import lines from '../../../data/lines.json';
import { NOTES, PAPERS, TALES, known, scenes, type Doc, type Found, type Paper, type Scene } from './storyScenes';
import './notebook.css';

const C = story.cover;
const WORDS = story.keyWords as Record<string, string>;
export type Tab = keyof typeof C.tabs;
/** 손에 든 단서 한 장(또는 벽의 참고표: card 없음) */
export interface HeldClue { id: string; name: string; kind: ClueKind; card: ClueCard | null; alt: string }
/** 노트가 묻는 것: 우리 조 별명, 그 퍼즐을 풀어 얻은 단서 종이, 할 일 줄, 손에 든 단서들 */
export interface BookCtx extends Found {
  mates(): readonly string[];
  held(puzzle: string): ClueCard | undefined;
  todo(): HTMLElement;
  clues(): readonly HeldClue[];
  /** 찾은 선생님 인형(T5-130). 하나라도 있어야 '선생님' 쪽이 생긴다 */
  teachers(): readonly string[];
  /** 노트를 덮는다(✕) */
  close(): void;
}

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

// ---------- 부품 ----------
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
/** 단서 그림 한 장(3D 소품과 같은 그림) */
export function clueCanvas(kind: ClueKind, card: ClueCard | null, alt = card ? clueAlt(card) : ''): HTMLCanvasElement {
  const cv = h('canvas', `pz-card ${kind}`);
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', alt);
  [cv.width, cv.height] = CLUE_SIZE[kind];
  const paint = () => drawClue(cv, kind, card);
  paint(); whenHandReady(paint);
  return cv;
}
function photo(id: string, alt: string): HTMLImageElement {
  const im = h('img', 'nb-img');
  im.src = storyImage(id); im.alt = alt; im.draggable = false; im.decoding = 'async';
  return im;
}
/** 오늘 밤 남은 사람: 우리 조 별명들 + 이름 대신 달 그림 한 줄 */
export function roster(mates: readonly string[]): HTMLElement {
  const d = h('div', mates.length > 4 ? 'nb-roster many' : 'nb-roster');
  for (const name of [...mates, null]) {
    const r = h('p', name === null ? 'nb-row moon' : 'nb-row'), who = h('span'), box = h('span', 'nb-home');
    if (name === null) who.append(mark('moon')); else who.textContent = name;
    box.append(h('span', 'mr-box'), '귀가');
    r.append(who, box); d.append(r);
  }
  return d;
}
function key(cls: string, text: string, on: () => void): HTMLButtonElement {
  const b = h('button', cls, text);
  b.type = 'button'; b.dataset.sfx = 'paper';
  onPress(b, on);
  return b;
}
/** 글이 자리보다 길면 끌어서 읽는다(T5-115, 12/25 선생님: "드래그로 위아래 편히 읽었으면", "더보기말고"). 손가락은 브라우저가 밀고(notebook.css pan-y), 마우스는 여기서.
 *  더 있는 쪽의 끝이 흐려진다: 위로 올릴 것이 있으면 up, 아래로 내릴 것이 있으면 more */
function dragRead(box: HTMLElement): void {
  const on = (): void => { box.classList.toggle('more', box.scrollHeight - box.clientHeight - box.scrollTop > 6); box.classList.toggle('up', box.scrollTop > 6); };
  box.addEventListener('scroll', on, { passive: true });
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const y = e.clientY, from = box.scrollTop, off = new AbortController();
    addEventListener('pointermove', (m) => { box.scrollTop = from + y - m.clientY; }, { signal: off.signal });
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, () => off.abort(), { signal: off.signal });
  });
  on();
}

// ---------- 장면에 붙은 종이 한 장 ----------
function paperEl(p: Paper, puzzle: string, ctx: BookCtx): HTMLElement {
  const d = h('div', `nb-doc by-${p.by}`);
  if (p.head) d.append(rich(h('h4'), p.head));
  if (p.figure === 'roster') d.append(roster(ctx.mates()));
  else if (p.figure === 'clue') {
    const card = ctx.held(puzzle);
    if (card) { d.classList.add('fig'); d.append(clueCanvas(card.kind, card)); } else d.append(h('p', undefined, '…'));
  } else if (p.figure === 'mug') { d.classList.add('fig'); d.append(photo('mug', p.title)); }
  for (const b of p.body) {
    if (typeof b === 'string') { d.append(rich(h('p'), b)); continue; }
    const r = h('p', 'nb-row'), right = h('span', b.x ? 'cut' : undefined, b.r);
    r.append(rich(h('span'), b.l), right); d.append(r);
  }
  if (p.stamp) d.append(rich(h('p', 'nb-stamp'), p.stamp));
  if (p.sign) d.append(rich(h('p', 'nb-sign'), p.sign));
  if (p.memo) d.append(rich(h('p', 'nb-pin'), p.memo));
  return d;
}
function docEl(d: Doc, ctx: BookCtx): { el: HTMLElement; say?: readonly string[] } {
  if (d.kind === 'paper') { const p = PAPERS[d.puzzle]![d.at]!; return { el: paperEl(p, d.puzzle, ctx), say: p.say }; }
  if (d.kind === 'note') {
    const n = NOTES[d.id]!, doc = h('div', 'nb-doc by-moon list');
    doc.append(noteText(n.text));
    if (n.sign) { const sg = h('p', 'nb-sign'); sg.append(mark(n.sign)); doc.append(sg); }
    return n.say ? { el: doc, say: n.say } : { el: doc };
  }
  const doc = h('div', 'nb-doc by-print');
  for (const t of d.at.map((i) => TALES[i]!)) doc.append(h('h4', undefined, t.title), h('p', undefined, t.text), h('p', 'nb-truth', t.truth));
  return { el: doc };
}
function saying(say: readonly string[] | undefined): HTMLElement | null {
  if (!say?.length) return null;
  const p = h('p', 'nb-say');
  p.setAttribute('aria-label', `${C.say}: ${say.join(' ')}`);
  say.forEach((t) => p.append(h('span', undefined, t)));
  return p;
}
/** 여러 장 가운데 고르는 단추 줄. 한 장뿐이면 없다 */
function chips(labels: readonly string[], at: number, pick: (i: number) => void): HTMLElement | null {
  if (labels.length < 2) return null;
  const bar = h('div', 'nb-chips');
  labels.forEach((t, i) => { const b = key(i === at ? 'nb-chip on' : 'nb-chip', t, () => pick(i)); b.setAttribute('aria-pressed', String(i === at)); bar.append(b); });
  return bar;
}

// ---------- 노트 한 권 ----------
export interface Book {
  /** 조의 진행이 바뀌었다: 펴 있는 쪽을 그대로 다시 그린다 */
  refresh(): void;
}
/** 노트를 body 에 그린다. first = 펴는 쪽, scene = 그날 밤에서 펼 장면(없으면 가장 나중에 찾은 장면), seen(id) = 그 장면을 봤다. only = 그 쪽만 있다(나간 뒤에는 할 일이 없다) */
export function renderBook(body: HTMLElement, ctx: BookCtx, first: Tab, scene: string | null, isNew: (id: string) => boolean, seen: (id: string) => void, only = false): Book {
  body.className = 'nb';
  const nav = h('nav', 'nb-tabs'), page = h('div', 'nb-main');
  let tab = first, at = scene, doc = 0, clue = 0;

  const todo = (): Node[] => {
    const left = h('div', 'nb-todo'), right = h('div', 'nb-hand'), list = ctx.clues();
    left.append(ctx.todo());
    right.append(h('h4', undefined, C.hand));
    if (!list.length) right.append(h('p', 'nb-empty', C.handEmpty));
    else {
      clue = Math.min(clue, list.length - 1);
      const c = list[clue]!, bar = chips(list.map((q) => q.name), clue, (i) => { clue = i; paint(); });
      if (bar) right.append(bar);
      right.append(clueCanvas(c.kind, c.card, c.alt));
    }
    return [left, right];
  };
  const who = (): Node[] => {
    const got = ctx.teachers(), W = lines.ui.teachers;
    return [...TEACHERS.map((id) => {
      const on = got.includes(id), t = teacherText(id), d = h('div', on ? 'nb-who' : 'nb-who not'), text = h('div');
      if (on) { const im = h('img'); im.src = teacherImage(id); im.alt = ''; im.draggable = false; d.append(im); text.append(h('b', undefined, t.name), ...(t.say ? [h('p', 'nb-who-say', `“${t.say}”`)] : []), ...t.text.map((x) => h('p', undefined, x))); }
      else { d.append(h('i', undefined, C.unknown)); text.append(h('p', undefined, W.hidden)); }
      d.append(text); return d;
    }), ...(got.length === TEACHERS.length ? [h('p', 'nb-who-all', W.all)] : [])];
  };
  const night = (): Node[] => {
    const all = scenes(ctx), open = all.filter(known);
    const newest = [...ctx.solved].reverse().map((p) => open.find((s) => s.docs.some((d) => d.kind === 'paper' && d.puzzle === p))).find((s) => !!s);
    const s = open.find((q) => q.id === at) ?? newest ?? null;
    if (s && s.id !== at) { at = s.id; doc = 0; }
    if (s) seen(s.id);
    const strip = h('div', 'nb-strip');
    for (const q of all) {
      const on = known(q), b = key(`nb-cell${q === s ? ' on' : ''}${on && isNew(q.id) ? ' new' : ''}`, '', () => { at = q.id; doc = 0; paint(); });
      b.disabled = !on; b.setAttribute('aria-pressed', String(q === s)); b.setAttribute('aria-label', `${q.time} ${on ? q.place : ''}`);
      const thumb = h('i');
      if (q.art === 'roster') thumb.append(mark('moon')); else if (q.art) thumb.append(photo(q.art, '')); else if (on || q.text) thumb.append(mark('moon')); else thumb.textContent = C.unknown;
      b.append(thumb, h('small', undefined, q.tab ?? q.time.replace(/ \d+분$/, '')));
      strip.append(b);
    }
    if (!s) return [strip, h('p', 'nb-empty', story.diary[story.diary.length - 1]!.text)];
    return [strip, sceneEl(s)];
  };
  const sceneEl = (s: Scene): HTMLElement => {
    const el = h('div', 'nb-scene'), fig = h('figure'), cap = h('figcaption'), right = h('div', 'nb-papers');
    if (s.art === 'roster') { const r = h('div', 'nb-doc by-moon nb-frame'); r.append(roster(ctx.mates())); fig.append(r); }
    else if (s.art) fig.append(photo(s.art, s.text));
    else { const m = h('div', 'nb-frame nb-unknown'); m.append(mark('moon')); fig.append(m); }
    cap.append(h('b', undefined, `${s.time}, ${s.place}`), ` ${s.text}`); fig.append(cap);
    doc = Math.min(doc, Math.max(0, s.docs.length - 1));
    const d = s.docs[doc], bar = chips(s.docs.map((q) => q.label), doc, (i) => { doc = i; paint(); });
    if (bar) right.append(bar);
    el.append(fig, right);
    if (d) {      // 혼잣말은 편지 위에 겹치지 않게 따로 놓는다: 낮은 폰에서는 편지가 반 줄만 보였다(T5-111, 12/24 선생님 화면)
      const e = docEl(d, ctx), box = h('div', 'nb-read'), say = saying(e.say);
      box.append(e.el); right.append(box);
      if (say) el.append(say);
      requestAnimationFrame(() => dragRead(box));
    }
    return el;
  };
  /** 노트에 그려질 것 전부. 순위판이 올 때마다 다시 그려 읽던 자리를 잃지 않게, 달라졌을 때만 그린다 */
  const sig = (): string => JSON.stringify([ctx.solved, ctx.answered, ctx.mates(), ctx.clues().map((c) => c.id), ctx.solved.map((p) => !!ctx.held(p)), ctx.teachers(), ctx.todo().outerHTML]);
  let drawn = '', read = '';
  function paint(): void {
    const top = page.querySelector('.nb-read')?.scrollTop ?? 0;
    const n = scenes(ctx).slice(1), count = `${n.filter(known).length}/${n.length}`;
    nav.replaceChildren(...(Object.keys(C.tabs) as Tab[]).filter((k) => (!only || k === first) && (k !== 'who' || ctx.teachers().length)).map((k) => { const b = key(k === tab ? 'nb-tab on' : 'nb-tab', C.tabs[k], () => { tab = k; paint(); }); if (k !== 'todo') b.append(h('em', undefined, k === 'night' ? ` ${count}` : ` ${ctx.teachers().length}/${TEACHERS.length}`)); b.setAttribute('aria-pressed', String(k === tab)); return b; }));
    const shut = key('nb-shut', '✕', ctx.close); shut.setAttribute('aria-label', C.close); nav.append(shut);
    page.className = `nb-main ${tab}`;
    page.replaceChildren(...(tab === 'todo' ? todo() : tab === 'who' ? who() : night()));
    const now = `${tab}|${at}|${doc}`, box = page.querySelector('.nb-read');
    if (box && now === read) box.scrollTop = top;
    read = now; drawn = sig();
  }
  body.replaceChildren(nav, page);
  paint();
  return { refresh: () => { if (sig() !== drawn) paint(); } };
}
