// 할 일 메모 UI (T4-2a, GDD 8절, Q-12): 왼쪽 위 종이 띠 한 줄(`□ 지금 할 일`) + 누르면 펴지는 줄 노트 한 장.
// 서버는 새 메시지가 없다: welcome.memo(뼈대) + 내 조 TeamStatus(teamStatus·board)를 shared/memo.ts memoView 에 넣어 그린다.
// 답·단서·층 번호·교무부장님 위치·점수·시간은 메모에 없다. 글자는 전부 data/lines.json(ui.memo, startBoard.spare).
import { STYLE_SCORED, STYLE_WIPED } from '@sehwa/shared/protocol';
import type { OneMore } from '@sehwa/shared/story';
import { memoView, type MemoNow, type MemoRow, type MemoStep, type MemoTeam, type MemoView } from '@sehwa/shared/memo';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import type { GameAudio } from '../audio/gameAudio';
import { checkMark, penSound } from './check';
import { createPaperSheet } from './paperSheet';
import './memo.css';

const L = lines.ui.memo;
/** 지금 할 일이 바뀌기 전 ✓ 를 보여 주는 시간(GDD 8절 1.2초★) */
export const MEMO_CHECK_MS = 1200;
/** 새 쪽지 띠가 머무는 시간(GDD 8절 3초★) */
const NOTE_NEW_MS = 3000;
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
const nowKey = (n: MemoNow) => (n === null ? '' : n.kind === 'exit' ? 'exit' : n.row.id);

export interface MemoOpts {
  root: HTMLElement;
  audio: GameAudio;
  team: () => number;
  signal: AbortSignal;
  /** 펼친 메모의 '쪽지 n/7' 을 눌렀을 때(쪽지 뷰어 = T4-2). 없으면 root 에 'memo:notes' 이벤트만 보낸다 */
  onNotes?: (fresh?: boolean) => void;
  /** 노트에 모인 증거 수(T5-102). 없으면 체크리스트 쪽지 수 */
  found?: (solved: readonly string[]) => { n: number; max: number };
}

export function createMemo(o: MemoOpts) {
  const { root, audio } = o;
  let skel: MemoStep[] = [];
  let status: MemoTeam | null = null;
  let view: MemoView | null = null;
  let prevDone = new Map<string, boolean>();
  let shown = false, everShown = false;
  let shownKey: string | null = null, checking: number | null = null;
  let holdBand = false, holdTimer = 0, prevNotes = -1;
  let oneMore: OneMore = null;
  let caughtNames: string[] = [], caughtRoom = '', caughtFloor = '', styleBits = 0;

  // ---------- 띠 ----------
  const band = el('button', 'memo-band paper');
  band.type = 'button';
  band.dataset.sfx = 'paper';
  const box = el('span', 'mb-box');
  const text = el('span', 'mb-text');
  const chip = el('span', 'mb-chip');
  const more = el('span', 'mb-more'), moreBox = el('span', 'mb-box'); more.hidden = true; more.append(moreBox, el('span', 'mb-text', story.oneMore.memo), el('small', 'mb-tail', GOAL_SEP + story.oneMore.where));
  band.append(box, text, more, chip);
  root.append(band);

  // ---------- 펼친 메모 ----------
  const sheet = createPaperSheet(root, {
    className: 'memo-sheet', label: L.title, signal: o.signal,
    keep: () => [band, root.querySelector('.team')],
    onChange: open => { band.setAttribute('aria-expanded', String(open)); if (open) audio.sample('paper', undefined, { db: -8 }); },
  });
  band.setAttribute('aria-expanded', 'false');
  const endHold = () => { clearTimeout(holdTimer); holdBand = false; band.classList.remove('note-new'); if (view) setBand(view); };
  const toggle = () => {
    if (holdBand) { endHold(); (o.onNotes ?? (() => root.dispatchEvent(new CustomEvent('memo:notes'))))(true); return; }   // 새 쪽지 띠 = 눌러서 읽기
    if (shown && view) sheet.toggle();
  };
  band.addEventListener('click', toggle);
  const team = root.querySelector<HTMLElement>('.team');
  team?.addEventListener('click', toggle);
  addEventListener('keydown', e => { if (e.code === 'Tab' && !e.repeat && shown) { e.preventDefault(); toggle(); } }, { signal: o.signal });

  function setBand(v: MemoView) {
    if (holdBand) return;
    const n = v.now;
    box.replaceChildren();
    text.replaceChildren();
    if (n?.kind === 'row') {
      const [front, tail] = goalParts(n.row.goal);
      text.append(front);
      if (tail) text.append(el('small', 'mb-tail', tail));
      if (n.row.total > 1) text.append(el('small', 'mb-step', `${n.row.step}/${n.row.total}`));
    } else text.textContent = n?.kind === 'exit' ? L.exitNow : L.head;
    shownKey = nowKey(n);
    band.classList.remove('checking');
  }

  function renderChip() {
    chip.textContent = caughtNames.length ? fill(L.caughtChip, { room: caughtRoom, n: caughtNames.length }) : '';
    chip.hidden = !caughtNames.length;
    if (view) renderSheet(view, new Set());
  }

  function rowEl(r: MemoRow, fresh: boolean): HTMLElement {
    const li = el('li', 'mrow');
    if (r.hint) { li.classList.add('hint'); li.append(el('span', 'mr-box'), el('span', 'mr-text', lines.startBoard.spare)); return li; }
    const b = el('span', 'mr-box');
    if (r.done) b.append(checkMark(fresh));
    const [front, tail] = goalParts(r.goal);
    const gt = el('span', 'mr-text', front);
    if (tail) gt.append(el('small', 'mb-tail', tail));
    li.append(b, gt);
    if (r.total > 1 && !r.done) li.append(el('small', 'mr-step', `${r.step}/${r.total}`));
    if (r.key) { const k = el('i', 'ico mr-key'); k.classList.toggle('got', r.keyGot); li.append(k); }
    return li;
  }

  function renderSheet(v: MemoView, fresh: Set<string>) {
    const head = el('header', 'ms-title');
    head.append(el('h3', undefined, L.title));
    const notes = el('button', 'ms-notes', fill(L.notes, found(v)));
    notes.type = 'button';
    notes.dataset.sfx = 'paper';
    notes.addEventListener('click', () => { (o.onNotes ?? (() => root.dispatchEvent(new CustomEvent('memo:notes'))))(); });
    head.append(notes);

    const list = el('ol', 'ms-rows');
    const h = el('li', 'mrow mr-head');
    const hb = el('span', 'mr-box');
    if (v.head.escaped) hb.append(checkMark(fresh.has('head')));
    h.append(hb, el('span', 'mr-text', L.head));
    const ring = el('span', 'mr-ring');
    for (let i = 0; i < 3; i++) { const k = el('i', 'ico mr-key'); k.classList.toggle('got', i < v.head.keys); ring.append(k); }
    h.append(ring);
    if (v.head.ready) { h.classList.add('ready'); h.append(el('small', 'mr-rule', L.exitRule)); }
    list.append(h);
    if (oneMore && v.head.ready) {      // 열쇠 셋이 모인 뒤(T5-103): 나가도 되고, 한 명을 더 찾아도 된다
      const li = el('li', 'mrow mr-more'), b = el('span', 'mr-box'), t = el('span', 'mr-text', story.oneMore.memo);
      if (oneMore === 'found') b.append(checkMark(fresh.has('more'))); else t.append(el('small', 'mb-tail', GOAL_SEP + story.oneMore.where));
      li.append(b, t); list.append(li);
    }
    for (const r of v.rows) list.append(rowEl(r, fresh.has(r.line)));
    if (caughtNames.length) {
      const c = el('li', 'mrow mr-caught');
      c.append(el('span', 'mr-box'), el('span', 'mr-text', fill(L.caught, { floor: caughtFloor, room: caughtRoom, names: caughtNames.join(' · ') }).trim()));
      list.append(c);
    }
    // 멋 부린 학생 본인에게만 별 한 줄(GDD 4-2): 보임 = 틴트·귀걸이(STYLE_SCORED) 비트 또는 WIPED, 다 지우면 줄이 그어진다
    if ((styleBits & STYLE_SCORED) !== 0 || (styleBits & STYLE_WIPED) !== 0) {
      const st = el('li', 'mrow mr-style');
      st.classList.toggle('struck', (styleBits & STYLE_SCORED) === 0);
      st.append(el('span', 'mr-box', '\u2605'), el('span', 'mr-text', L.style));
      list.append(st);
    }
    sheet.el.replaceChildren(head, list);
  }

  // ---------- 상태 ----------
  const found = (v: MemoView) => (status && o.found ? o.found(status.solved) : v.notes);
  function update() {
    if (!status || !skel.length) { band.classList.add('empty'); return; }
    band.classList.remove('empty');
    const first = view === null;
    const v = memoView(status, skel);
    const fresh = new Set<string>();
    if (!first) for (const r of v.rows) if (r.done && prevDone.get(r.line) !== true) fresh.add(r.line);
    if (!first && v.head.escaped && !view!.head.escaped) fresh.add('head');
    prevDone = new Map(v.rows.map(r => [r.line, r.done]));
    const gotNote = !first && prevNotes >= 0 && found(v).n > prevNotes;
    prevNotes = found(v).n;
    // T5-85: a key piece is the whole team's moment (every teammate hears it, whoever solved it); a found note answers with two soft strings
    if (view && v.head.keys > view.head.keys) audio.sample('piece', undefined, { delay: .5 });
    else if (gotNote) audio.sample('found', undefined, { delay: .15 });
    view = v;
    renderSheet(v, fresh);
    if (gotNote && shown) {
      clearTimeout(checking ?? 0); checking = null; band.classList.remove('checking');
      holdBand = false; setBand(v);        // 지금 할 일 글자는 먼저 갱신해 두고, 3초 동안 새 쪽지 알림으로 덮는다
      holdBand = true; band.classList.add('note-new');
      box.replaceChildren(); text.replaceChildren(fill(L.noteNew, found(v)));
      clearTimeout(holdTimer); holdTimer = window.setTimeout(endHold, NOTE_NEW_MS);
    } else if (first || shownKey === null || !shown) { clearTimeout(checking ?? 0); checking = null; setBand(v); }
    else if (nowKey(v.now) !== shownKey && checking === null) {
      // 조원 누가 풀든: □ 에 ✓ 가 그어지고(펜 소리) 1.2초 뒤 다음 할 일로
      band.classList.add('checking');
      box.replaceChildren(checkMark(true));
      penSound(audio);
      checking = window.setTimeout(() => { checking = null; if (view) setBand(view); }, MEMO_CHECK_MS);
    }
  }
  o.signal.addEventListener('abort', () => { clearTimeout(checking ?? 0); clearTimeout(holdTimer); band.remove(); sheet.dispose(); }, { once: true });

  return {
    /** welcome.memo (학생 welcome 에 늘 실림). 비어 있으면 띠를 그리지 않는다(✓가 안 그어지는 목록은 고장으로 읽힌다) */
    load(s: readonly MemoStep[] | undefined) { skel = [...(s ?? [])]; view = null; update(); },
    /** 내 조의 TeamStatus (teamStatus·board). 다른 조 것은 무시 */
    setStatus(s: MemoTeam) { if (s.team !== o.team()) return; status = s; update(); },
    /** 잡힌 조원(별명)과 대기 방 이름·층 — 띠의 작은 명찰(방 이름만)과 펼친 메모의 맨 아랫줄("2층 교무실: 별명") */
    setCaught(names: readonly string[], room: string, floor = '') {
      if (names.length === caughtNames.length && names.every((n, i) => n === caughtNames[i]) && room === caughtRoom && floor === caughtFloor) return;
      caughtNames = [...names]; caughtRoom = room; caughtFloor = floor; renderChip();
    },
    /** 열쇠 셋이 모인 뒤의 둘째 줄(T5-103, shared/story.ts oneMore): find = □ 한 명 더 찾기 — 갈 곳, found = ✓ */
    setOneMore(s: OneMore) {
      if (s === oneMore) return;
      const drew = s === 'found' && oneMore === 'find';
      if (s === 'find' && shown) { more.classList.add('new'); audio.sample('paper', undefined, { db: -8 }); setTimeout(() => more.classList.remove('new'), 7000); }
      oneMore = s; more.hidden = !s; band.classList.toggle('two', !!s); more.classList.toggle('done', s === 'found');
      moreBox.replaceChildren(...(s === 'found' ? [checkMark(drew)] : [])); if (drew) penSound(audio);
      if (view) renderSheet(view, new Set(drew ? ['more'] : []));
    },
    /** 내 PlayerInfo.style (roster 때마다). 별 한 줄이 보이거나 그어진다 */
    setStyle(bits: number) { if (bits === styleBits) return; styleBits = bits; if (view) renderSheet(view, new Set()); },
    /** 밤이 열렸고 낮 컷·잡힘 연출·결과가 아닐 때만 true. 처음 true 가 되면 0.45초에 들어오며 종이 소리 */
    setShown(on: boolean) {
      if (on === shown) return;
      shown = on;
      root.classList.toggle('memo-on', on);
      if (!on) sheet.close();
      else if (!everShown) { everShown = true; audio.sample('paper', undefined, { db: -6 }); }
    },
    get open() { return sheet.isOpen; },
    close: () => sheet.close(),
    toggle,
    ENTER_MS,
  };
}
export type Memo = ReturnType<typeof createMemo>;
