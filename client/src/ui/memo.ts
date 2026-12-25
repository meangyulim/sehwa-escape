// 할 일 메모 UI (T4-2a, GDD 8절, Q-12 → T5-106): 왼쪽 위 종이 띠 한 줄(`□ 지금 할 일`)과 그 옆의 노트 단추. 누르면 노트의 '할 일' 쪽이 펴진다(notebook.ts, 종이는 puzzle.ts 가 들고 있다).
// 서버는 새 메시지가 없다: welcome.memo(뼈대) + 내 조 TeamStatus(teamStatus·board)를 shared/memo.ts memoView 에 넣어 그린다.
// 답·층 번호·교무부장님 위치·점수·시간은 메모에 없다. 글자는 전부 data/lines.json(ui.memo, startBoard.spare).
import { STYLE_SCORED, STYLE_WIPED } from '@sehwa/shared/protocol';
import type { LearnRow, OneMore } from '@sehwa/shared/story';
import { memoView, type MemoNow, type MemoRow, type MemoStep, type MemoTeam, type MemoView } from '@sehwa/shared/memo';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import type { GameAudio } from '../audio/gameAudio';
import { checkMark, penSound } from './check';
import { onTapThrough } from './press';
import './memo.css';

const L = lines.ui.memo;
/** 지금 할 일이 바뀌기 전 ✓ 를 보여 주는 시간(GDD 8절 1.2초★) */
export const MEMO_CHECK_MS = 1200;
/** 띠가 들어오는 시간 */
const ENTER_MS = 450;
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
/** goal = '앞부분 — 꼬리'(T5-46): 앞부분이 메모 낱말, 꼬리는 단서 자리라 작게 덧붙인다 */
const GOAL_SEP = ' \u2014 ';
function goalParts(goal: string): [string, string] { const i = goal.indexOf(GOAL_SEP); return i < 0 ? [goal, ''] : [goal.slice(0, i), goal.slice(i)]; }
/** 단서를 이미 조원 누군가 봤다(TeamStatus.clues, T5-106): 단서 자리를 다시 찾아가지 않게 꼬리를 '단서는 노트에'로 바꾼다 */
const tailOf = (r: MemoRow, s: MemoTeam | null): string => { const t = goalParts(r.goal)[1]; return t && !r.done && s?.clues?.includes(r.id) ? GOAL_SEP + L.inHand : t; };
const nowKey = (n: MemoNow) => (n === null ? '' : n.kind === 'exit' ? 'exit' : n.row.id);

export interface MemoOpts {
  root: HTMLElement;
  audio: GameAudio;
  team: () => number;
  signal: AbortSignal;
  /** 띠·명찰·노트 단추·Tab 을 눌렀다: 노트를 펴거나 덮는다. book = 노트 단추(새 장면이 있으면 그날 밤부터) */
  onOpen: (book: boolean) => void;
  /** 노트의 '할 일' 쪽에 있는 것이 바뀌었다 */
  onChange?: () => void;
}

export function createMemo(o: MemoOpts) {
  const { root, audio } = o;
  let skel: MemoStep[] = [];
  let status: MemoTeam | null = null;
  let view: MemoView | null = null;
  let shown = false, everShown = false;
  let shownKey: string | null = null, shownTail = '', checking: number | null = null;
  let oneMore: OneMore = null, learn: readonly LearnRow[] = [], marker = 0;
  /** 새로 적힌 줄: 종이 소리와 7초 동안 형광펜 */
  const freshLine = () => { more.classList.add('new'); audio.sample('paper', undefined, { db: -8 }); clearTimeout(marker); marker = window.setTimeout(() => more.classList.remove('new'), 7000); };
  let caughtNames: string[] = [], caughtRoom = '', caughtFloor = '', styleBits = 0;
  const changed = () => o.onChange?.();

  // ---------- 띠 + 노트 단추 ----------
  const bar = el('div', 'memo-bar'), band = el('button', 'memo-band paper');
  band.type = 'button'; band.dataset.sfx = 'paper';
  const box = el('span', 'mb-box');
  const text = el('span', 'mb-text');
  const chip = el('span', 'mb-chip');
  const more = el('span', 'mb-more'), moreBox = el('span', 'mb-box'), moreTail = el('small', 'mb-tail', GOAL_SEP + story.oneMore.where); more.hidden = true; more.append(moreBox, el('span', 'mb-text', story.oneMore.memo), moreTail);
  band.append(box, text, more, chip);
  const book = el('button', 'memo-book paper'), fresh = el('em');
  book.type = 'button'; book.dataset.sfx = 'paper'; book.setAttribute('aria-label', L.book); fresh.hidden = true; book.append(el('i'), fresh);
  bar.append(band, book); root.append(bar);

  const open = (b: boolean) => { if (shown) o.onOpen(b); };
  onTapThrough(band, () => open(false)); onTapThrough(book, () => open(true));      // 낮은 폰에서는 띠가 조이스틱 바로 위다: 거기서 밀어도 걷는다(T5-111)
  root.querySelector<HTMLElement>('.team')?.addEventListener('click', () => open(false), { signal: o.signal });
  addEventListener('keydown', e => { if (e.code === 'Tab' && !e.repeat && shown) { e.preventDefault(); open(false); } }, { signal: o.signal });

  function setBand(v: MemoView) {
    const n = v.now;
    box.replaceChildren();
    text.replaceChildren();
    if (n?.kind === 'row') {
      const [front] = goalParts(n.row.goal), tail = tailOf(n.row, status);
      text.append(front);
      if (tail) text.append(el('small', 'mb-tail', tail));
      if (n.row.total > 1) text.append(el('small', 'mb-step', `${n.row.step}/${n.row.total}`));
    } else text.textContent = n?.kind === 'exit' ? L.exitNow : L.head;
    shownKey = nowKey(n); shownTail = n?.kind === 'row' ? tailOf(n.row, status) : '';
    band.classList.remove('checking');
  }

  // ---------- 노트의 '할 일' 쪽 ----------
  const tick = (on: boolean) => { const b = el('span', 'mr-box'); if (on) b.append(checkMark(false)); return b; };
  function rowEl(r: MemoRow, now: boolean): HTMLElement {
    const li = el('li', 'mrow');
    if (r.hint) { li.classList.add('spare'); li.append(tick(false), el('span', 'mr-text', lines.startBoard.spare)); return li; }
    const [front, tail] = goalParts(r.goal), t = el('span', 'mr-text', front), tip = now ? skel.find(s => s.id === r.id)?.tip : undefined;
    li.classList.toggle('done', r.done); li.classList.toggle('now', now);
    // 지금 할 일에는 다음 힌트(T5-95)를 여기 한 곳에만 붙인다(T5-106, 전에는 쪽지마다 있었다). 나머지 줄은 단서 자리만
    if (!r.done && (tip ?? tail)) t.append(el('small', 'mr-tip', tip ?? tail.slice(GOAL_SEP.length)));
    li.append(tick(r.done), t);
    if (r.key) { const k = el('i', 'ico mr-key'); k.classList.toggle('got', r.keyGot); li.append(k); }
    return li;
  }
  /** 열쇠 셋 → 한 명 더 찾기 → 더 알아보기 → 열쇠 줄 셋 → 여벌 → 잡힌 조원 · 멋. 끝난 첫 줄과 안 풀어도 되는 곳은 '그날 밤'에 있으니 여기서는 뺀다 */
  function todo(): HTMLElement {
    const list = el('ol', 'ms-rows');
    if (!view) return list;
    const v = view, h = el('li', 'mrow mr-head'), ring = el('span', 'mr-ring');
    for (let i = 0; i < 3; i++) { const k = el('i', 'ico mr-key'); k.classList.toggle('got', i < v.head.keys); ring.append(k); }
    h.append(tick(v.head.escaped), el('span', 'mr-text', L.head), ring);
    if (v.head.ready) { h.classList.add('ready'); h.append(el('small', 'mr-rule', L.exitRule)); }
    list.append(h);
    if (oneMore && v.head.ready) {      // 열쇠 셋이 모인 뒤(T5-103): 나가도 되고, 한 명을 더 찾아도 된다
      const li = el('li', 'mrow mr-more'), t = el('span', 'mr-text', story.oneMore.memo);
      if (oneMore !== 'found') t.append(el('small', 'mr-tip', story.oneMore.where));
      li.append(tick(oneMore === 'found'), t); list.append(li);
    }
    if (learn.length) {      // 한 명이 누군지 안 뒤(T5-128): 남은 이야기가 있는 곳. 지하는 여기 적히니 여벌 줄은 뺀다(시간이 모자라 이 칸이 없을 때도: 그때는 현관만)
      const top = el('li', 'mrow mr-learn'); top.append(el('b', undefined, story.learn.title), el('small', undefined, story.learn.note)); list.append(top);
      for (const r of learn) {
        const p = (story.learn.places as Record<string, { where: string; what: string }>)[r.id]!, li = el('li', 'mrow mr-place'), t = el('span', 'mr-text', p.where);
        t.append(el('small', 'mr-tip', p.what)); li.classList.toggle('done', r.done); li.append(tick(r.done), t); list.append(li);
      }
    }
    const now = v.now?.kind === 'row' ? v.now.row.id : '';
    for (const r of v.rows) if (r.line !== 'extra' && !(r.line === 'spare' && oneMore === 'found') && !(r.line === 'first' && r.done)) list.append(rowEl(r, !r.done && r.id === now));
    if (caughtNames.length) {
      const c = el('li', 'mrow mr-caught');
      c.append(tick(false), el('span', 'mr-text', fill(L.caught, { floor: caughtFloor, room: caughtRoom, names: caughtNames.join(' · ') }).trim()));
      list.append(c);
    }
    // 멋 부린 학생 본인에게만 별 한 줄(GDD 4-2): 보임 = 틴트·귀걸이(STYLE_SCORED) 비트 또는 WIPED, 다 지우면 줄이 그어진다
    if ((styleBits & STYLE_SCORED) !== 0 || (styleBits & STYLE_WIPED) !== 0) {
      const st = el('li', 'mrow mr-style');
      st.classList.toggle('struck', (styleBits & STYLE_SCORED) === 0);
      st.append(el('span', 'mr-box', '\u2605'), el('span', 'mr-text', L.style));
      list.append(st);
    }
    return list;
  }

  // ---------- 상태 ----------
  function update() {
    if (!status || !skel.length) { bar.classList.add('empty'); return; }
    bar.classList.remove('empty');
    const first = view === null, v = memoView(status, skel);
    // T5-85: a key piece is the whole team's moment (every teammate hears it, whoever solved it)
    if (view && v.head.keys > view.head.keys) audio.sample('piece', undefined, { delay: .5 });
    view = v;
    if (first || shownKey === null || !shown) { clearTimeout(checking ?? 0); checking = null; setBand(v); }
    else if (nowKey(v.now) !== shownKey && checking === null) {
      // 조원 누가 풀든: □ 에 ✓ 가 그어지고(펜 소리) 1.2초 뒤 다음 할 일로
      band.classList.add('checking');
      box.replaceChildren(checkMark(true));
      penSound(audio);
      checking = window.setTimeout(() => { checking = null; if (view) setBand(view); }, MEMO_CHECK_MS);
    } else if (checking === null && v.now?.kind === 'row' && tailOf(v.now.row, status) !== shownTail) setBand(v);
    changed();
  }
  o.signal.addEventListener('abort', () => { clearTimeout(checking ?? 0); bar.remove(); }, { once: true });

  return {
    /** welcome.memo (학생 welcome 에 늘 실림). 비어 있으면 띠를 그리지 않는다(✓가 안 그어지는 목록은 고장으로 읽힌다) */
    load(s: readonly MemoStep[] | undefined) { skel = [...(s ?? [])]; view = null; update(); },
    /** 내 조의 TeamStatus (teamStatus·board). 다른 조 것은 무시 */
    setStatus(s: MemoTeam) { if (s.team !== o.team()) return; status = s; update(); },
    /** 잡힌 조원(별명)과 대기 방 이름·층 — 띠의 작은 명찰(방 이름만)과 '할 일' 쪽의 맨 아랫줄("2층 교무실: 별명") */
    setCaught(names: readonly string[], room: string, floor = '') {
      if (names.length === caughtNames.length && names.every((n, i) => n === caughtNames[i]) && room === caughtRoom && floor === caughtFloor) return;
      caughtNames = [...names]; caughtRoom = room; caughtFloor = floor;
      chip.textContent = caughtNames.length ? fill(L.caughtChip, { room: caughtRoom, n: caughtNames.length }) : '';
      chip.hidden = !caughtNames.length;
      changed();
    },
    /** 열쇠 셋이 모인 뒤의 둘째 줄(T5-103, shared/story.ts oneMore): find = □ 한 명 더 찾기 — 갈 곳, found = ✓ */
    setOneMore(s: OneMore) {
      if (s === oneMore) return;
      const drew = s === 'found' && oneMore === 'find';
      if (s === 'find' && shown) freshLine();
      oneMore = s; more.hidden = !s; band.classList.toggle('two', !!s); more.classList.toggle('done', s === 'found');
      moreBox.replaceChildren(...(s === 'found' ? [checkMark(drew)] : [])); if (drew) penSound(audio);
      changed();
    },
    /** '더 알아보기'(T5-128, shared/story.ts learnMore). 띠에는 어디에 적혀 있는지만: 남은 곳이 있는 동안 '더 알아볼 곳은 노트에' */
    setLearn(rows: readonly LearnRow[]) {
      const key = (l: readonly LearnRow[]) => l.map(r => `${r.id}${r.done}`).join();
      if (key(rows) === key(learn)) return;
      const left = rows.some(r => !r.done), fresh = left && !learn.length;
      learn = rows; more.classList.toggle('learn', left); moreTail.textContent = GOAL_SEP + (left ? story.learn.inBook : story.oneMore.where);
      if (fresh && shown) freshLine();
      changed();
    },
    /** 내 PlayerInfo.style (roster 때마다). 별 한 줄이 보이거나 그어진다 */
    setStyle(bits: number) { if (bits === styleBits) return; styleBits = bits; changed(); },
    /** 노트에 아직 안 본 장면 수: 단추의 빨간 동그라미 */
    setFresh(n: number) { fresh.hidden = n <= 0; fresh.textContent = String(n); },
    /** 밤이 열렸고 낮 컷·잡힘 연출·결과가 아닐 때만 true. 처음 true 가 되면 0.45초에 들어오며 종이 소리 */
    setShown(on: boolean) {
      if (on === shown) return;
      shown = on;
      root.classList.toggle('memo-on', on);
      if (on && !everShown) { everShown = true; audio.sample('paper', undefined, { db: -6 }); }
    },
    todo,
    /** 밖을 누르면 덮이는 종이가 이것들은 '밖'으로 치지 않게(누르면 스스로 여닫는다) */
    keep: (): (Element | null)[] => [bar, root.querySelector('.team')],
    ENTER_MS,
  };
}
export type Memo = ReturnType<typeof createMemo>;
