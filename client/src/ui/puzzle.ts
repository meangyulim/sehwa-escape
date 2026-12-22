// 퍼즐 종이 4종 + 쪽지 뷰어 + 보상 종이 (T4-2-1, GDD 4-1·7절, CONTRACTS 3절 5번).
// 판정은 전부 서버 몫이다: 여기서는 서버가 준 `puzzle`(문제·단서·보기)을 종이에 그리고, 학생이 고른 답을 `puzzleTry`로 보낼 뿐이다.
// 어느 방에서 열 수 있는지는 welcome.memo(MemoStep: kind·room·clueRoom·syncRooms·requires — 정답 없음)에서 안다.
// 종이는 paperSheet.ts 규칙(게임이 멈추지 않음, 조이스틱·밖을 누르면 0.2초 안에 내려감). 적던 답은 퍼즐마다 남는다.
import { stepRooms, type MemoStep } from '@sehwa/shared/memo';
import type { TeamStatus } from '@sehwa/shared/protocol';
import { RULES } from '@sehwa/shared/constants';
import type { FloorId } from '@sehwa/shared/types';
import { BROADCAST_ROOM, EXIT_ROOM } from './specialRooms';
import lines from '../../../data/lines.json';
import { checkMark } from './check';
import notes from '../../../data/notes.json';
import type { GameAudio } from '../audio/gameAudio';
import type { Prompt } from '../player';
import { createPaperSheet, type PaperSheet } from './paperSheet';
import { layout, type Message, type RoundNet } from './session';
import './puzzle.css';

const L = lines.ui.puzzle;
const NOTES = notes as Record<string, { title: string; text: string }>;
const CODE_MAX = 8;
const FLOORS: readonly FloorId[] = ['6F', '5F', '4F', '3F', '2F', '1F', 'B1'];
type Special = 'exit' | 'broadcast';
const SP = L.special as { exit: Record<'title' | 'ready' | 'need' | 'open', string>; broadcast: Record<'title' | 'locked' | 'pick' | 'none', string>; floors: Record<FloorId, string> };
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function button(cls: string, text: string, on: () => void): HTMLButtonElement {
  const b = h('button', `pz-key ${cls}`, text);
  b.type = 'button';
  b.dataset.sfx = 'paper';
  b.addEventListener('click', on);
  return b;
}

/** 동시 스위치 기다림 신호(T4-1b 가 계약에 넣는다): 누른 학생의 같은 조에게. room '' · until 0 = 취소 */
export interface SyncWait { puzzle: string; room: string; until: number }
interface Draft { code: string; seq: string[]; picks: number[]; page: number }

export interface PuzzleOpts {
  root: HTMLElement;
  net: RoundNet;
  audio: GameAudio;
  team: () => number;
  /** 지금 서 있는 방 id(world.roomAt) */
  roomId: () => string;
  /** 내 위치 · 퍼즐 소품 앞 자리(world.puzzleSpot, T4-2-2): 자리가 등록된 소품은 그 앞(r m 안)에서만 열린다 */
  pos: () => { x: number; z: number };
  spot: (key: string) => { x: number; z: number; r: number; h?: number } | null;
  /** 내 시선 방향(yaw). 주면 소품 자리는 앞 시야 원뿔 안에 있을 때만 '여기'로 친다(T5-11). 안 주면 거리만 */
  yaw?: () => number;
  /** server clock in ms */
  now: () => number;
  /** 종이를 폈다(조사 힌트 끝내기 등) */
  onOpen?: () => void;
  signal: AbortSignal;
}

/** 소품 자리를 '보고 있다'고 치는 시선 원뿔(cos 60°)과, 이 거리 안이면 방향 무관(T5-11) */
const FACE_COS = 0.5, FACE_NEAR = 0.5;

export function createPuzzle(o: PuzzleOpts) {
  const { root, net } = o;
  let skel: MemoStep[] = [];
  let solved = new Set<string>();
  let teamNotes: string[] = [];
  let status: TeamStatus | null = null;
  /** 현관 문·방송실 마이크 종이(T5-72): 퍼즐이 아닌 손 버튼. 펴 있으면 render 가 이것을 그린다 */
  let special: Special | null = null;
  let specialSentAt = 0;
  const drafts = new Map<string, Draft>();
  const draft = (id: string): Draft => { let d = drafts.get(id); if (!d) { d = { code: '', seq: [], picks: [], page: 0 }; drafts.set(id, d); } return d; };
  let cur: { step: MemoStep; msg: Message<'puzzle'>; force?: boolean; atPuzzle?: boolean; locked?: boolean } | null = null;
  let openingAt = false;      // 마지막 조사를 퍼즐 소품 앞에서 눌렀는가(종이에 답 칸을 보일지)
  let view: 'puzzle' | 'reward' = 'puzzle';
  let reward: Message<'puzzleResult'>['reward'] | undefined;
  let feedback = '';
  let wait: SyncWait | null = null;
  let ticker = 0;

  const sheet: PaperSheet = createPaperSheet(root, {
    className: 'puzzle-sheet', label: '', signal: o.signal,
    onChange: open => { root.classList.toggle('puzzle-open', open); if (open) { o.audio.sample('paper', undefined, { db: -8 }); o.onOpen?.(); } else { clearInterval(ticker); ticker = 0; } },
  });
  const noteSheet: PaperSheet = createPaperSheet(root, {
    className: 'note-sheet', label: '', signal: o.signal,
    onChange: open => { if (open) { o.audio.sample('paper', undefined, { db: -8 }); o.onOpen?.(); } },
  });

  // ---------- 어디서 열 수 있나 ----------
  const near = (spot: { x: number; z: number; r: number } | null) => {
    if (!spot) return true;           // 자리가 등록되지 않은 소품 = 방 안 어디서나
    const p = o.pos();
    const dx = spot.x - p.x, dz = spot.z - p.z, d = Math.hypot(dx, dz);
    if (d > spot.r) return false;
    if (!o.yaw || d < FACE_NEAR) return true;
    return (dx * -Math.sin(o.yaw()) + dz * -Math.cos(o.yaw())) / d >= FACE_COS;
  };
  /** 동시 스위치 = 그 방의 전등 스위치 앞 */
  const switchSpot = (room: string): { x: number; z: number; r: number; h?: number } | null => {
    const sw = layout.floors.flatMap(f => f.objects).find(x => x.kind === 'lightSwitch' && x.roomId === room);
    return sw ? { x: sw.pos.x, z: sw.pos.z, r: 2.4 } : null;
  };
  function stepHere(): { step: MemoStep; atPuzzle: boolean; strong: boolean; locked?: boolean } | null {
    const t = o.team();
    if (!t) return null;
    const here = o.roomId();
    let clue: { step: MemoStep; strong: boolean } | null = null;
    for (const s of skel) {
      if (!s.kind || solved.has(s.id)) continue;
      const r = stepRooms(s, t);
      const ps = s.kind === 'sync' ? switchSpot(here) : o.spot(`${s.id}|${here}`);
      // T5-46 ④: 앞 단계가 안 끝난 물건은 소품 앞에서만 '아직 안 열린다. 먼저: …' 종이를 보여 준다(자리가 없는 방 안 어디서나형은 그대로 숨김)
      if (s.requires?.some(q => !solved.has(q))) {
        if (ps && r.puzzle.includes(here) && near(ps)) return { step: s, atPuzzle: true, strong: true, locked: true };
        continue;
      }
      if (r.puzzle.includes(here) && near(ps)) return { step: s, atPuzzle: true, strong: !!ps };
      const cs = o.spot(`${s.id}|${here}|clue`);
      if (!cs && r.puzzle.includes(here)) continue;   // T5-19: clue and puzzle in one room with no clue prop (the board shows it itself) = no hand button away from the puzzle spot
      if (!clue && r.clue === here && near(cs)) clue = { step: s, strong: !!cs };
    }
    return clue ? { step: clue.step, atPuzzle: false, strong: clue.strong } : null;
  }
  /** 현관(조가 아직 안 나감)·방송실 안이면 그 특수 손 버튼(방 안 어디서나 — 가리키는 사물이 없을 때만) */
  function specialHere(): Special | null {
    if (!o.team() || (status && status.escapedRank !== null)) return null;
    const here = o.roomId();
    return here === EXIT_ROOM ? 'exit' : here === BROADCAST_ROOM ? 'broadcast' : null;
  }
  /** 조사 버튼이 퍼즐을 가리키는가: 소품 자리가 있는 퍼즐은 문·은신처·분필·간식만 빼고 가져가고(스위치 앞에서도 이긴다), 방 안 어디서나 열리는 퍼즐은 가리키는 사물이 없을 때만 */
  const claims = (p: Prompt | null, hidden: boolean, strong: boolean) => !hidden && (!p || (strong && p.def.kind !== 'door' && p.def.kind !== 'hideSpot' && p.def.kind !== 'chalk' && p.def.kind !== 'snack'));

  // ---------- 종이 그리기 ----------
  function render() {
    if (!cur && !special) return;
    if (!cur) return renderSpecial(special!);
    if (special) return renderSpecial(special);
    const { step, msg } = cur;
    sheet.el.setAttribute('aria-label', step.title ?? '');
    const t = o.team(), rooms = stepRooms(step, t);
    const atPuzzle = !cur.locked && (!!cur.force || (!!cur.atPuzzle && rooms.puzzle.includes(o.roomId())));
    const body = h('div', 'pz-body');
    sheet.el.replaceChildren(body);
    if (view === 'reward') return renderReward(body, step);
    const text = h('div', 'pz-text');
    text.append(h('h3', undefined, step.title ?? ''), h('p', 'pz-prompt', msg.prompt));
    if (msg.clue) text.append(h('p', 'pz-clue', msg.clue));
    if (feedback) text.append(h('p', 'pz-feedback', feedback));
    const input = h('div', 'pz-input');
    body.append(text, input);
    if (!atPuzzle) { input.hidden = true; body.classList.add('single'); return; }
    if (step.kind === 'code') renderCode(text, input, step.id);
    else if (step.kind === 'sequence' && msg.options) renderSequence(text, input, step.id, msg.options);
    else if (step.kind === 'quiz' && msg.quiz) renderQuiz(text, input, step.id, msg.quiz);
    else if (step.kind === 'sync') renderSync(text, input, step);
    else { input.hidden = true; body.classList.add('single'); }
  }

  const submit = (id: string, answer: string | string[] | number[]) => { feedback = ''; net.send({ t: 'puzzleTry', id, answer }); };

  function renderCode(text: HTMLElement, input: HTMLElement, id: string) {
    const d = draft(id);
    const shown = h('div', 'pz-code');
    const paint = () => {
      shown.replaceChildren(...(d.code ? [...d.code] : ['', '', '', '']).map(c => h('span', c ? 'on' : '', c)));
      go.disabled = !d.code;
    };
    const pad = h('div', 'pz-pad');
    const add = (c: string) => { if (d.code.length < CODE_MAX) d.code += c; paint(); };
    for (const c of '123456789') pad.append(button('', c, () => add(c)));
    const go = button('go', L.submit, () => submit(id, d.code));
    pad.append(button('small', L.erase, () => { d.code = d.code.slice(0, -1); paint(); }), button('', '0', () => add('0')), go);
    text.append(shown);
    input.append(pad);
    paint();
  }

  function renderSequence(text: HTMLElement, input: HTMLElement, id: string, options: string[]) {
    const d = draft(id);
    const slots = h('div', 'pz-seq');
    const paint = () => { slots.replaceChildren(...d.seq.map(s => h('span', 'on', s))); if (!d.seq.length) slots.append(h('span')); go.disabled = !d.seq.length; };
    const grid = h('div', 'pz-opts');
    for (const op of options) grid.append(button('opt', op, () => { d.seq.push(op); paint(); }));
    const go = button('go', L.submit, () => submit(id, [...d.seq]));
    const bar = h('div', 'pz-bar');
    bar.append(button('small', L.erase, () => { d.seq.pop(); paint(); }), go);
    text.append(slots);
    input.append(grid, bar);
    paint();
  }

  function renderQuiz(text: HTMLElement, input: HTMLElement, id: string, quiz: NonNullable<Message<'puzzle'>['quiz']>) {
    const d = draft(id);
    if (d.page >= quiz.length) d.page = 0;
    const qbox = h('div', 'pz-qbox');
    text.append(qbox);
    const paint = () => {
      const q = quiz[d.page]!;
      const pager = h('div', 'pz-pager');
      quiz.forEach((_, i) => {
        const b = button(i === d.page ? 'page on' : 'page', fill(L.quizStep, { i: i + 1, n: quiz.length }), () => { d.page = i; paint(); });
        if (d.picks[i] !== undefined) b.classList.add('done');
        pager.append(b);
      });
      qbox.replaceChildren(pager, h('p', 'pz-q', q.q));
      const list = h('div', 'pz-choices');
      q.choices.forEach((c, i) => list.append(button(d.picks[d.page] === i ? 'choice on' : 'choice', c, () => {
        d.picks[d.page] = i;
        if (d.page < quiz.length - 1) d.page++;
        paint();
      })));
      const go = button('go', L.submit, () => submit(id, quiz.map((_, i) => d.picks[i]!)));
      go.disabled = !quiz.every((_, i) => d.picks[i] !== undefined);
      const bar = h('div', 'pz-bar');
      bar.append(go);
      input.replaceChildren(list, bar);
    };
    paint();
  }

  function renderSync(text: HTMLElement, input: HTMLElement, step: MemoStep) {
    const status = h('p', 'pz-wait');
    const tick = () => {
      const w = wait && wait.puzzle === step.id ? wait : null;
      const left = w && w.until > 0 ? Math.max(0, Math.ceil((w.until - o.now()) / 1000)) : 0;
      status.textContent = w && w.until > 0 && left > 0 ? fill(L.syncWait, { s: left }) : w && w.until === 0 ? '' : status.textContent;
    };
    text.append(status);
    input.append(button('press', L.press, () => {
      feedback = '';
      net.send({ t: 'syncPress', id: step.id, roomId: o.roomId(), down: true });
    }));
    clearInterval(ticker);
    ticker = window.setInterval(tick, 200);
    tick();
  }

  function renderSpecial(k: Special) {
    const body = h('div', 'pz-body');
    sheet.el.setAttribute('aria-label', SP[k].title);
    sheet.el.replaceChildren(body);
    const text = h('div', 'pz-text'), input = h('div', 'pz-input');
    text.append(h('h3', undefined, SP[k].title));
    body.append(text, input);
    if (k === 'exit') {
      const n = status?.keys.length ?? 0;
      const ready = n >= RULES.KEYS_TO_WIN;
      text.append(h('p', 'pz-prompt', ready ? SP.exit.ready : fill(SP.exit.need, { n, max: RULES.KEYS_TO_WIN })));
      if (ready) input.append(button('wide', SP.exit.open, () => { feedback = ''; specialSentAt = performance.now(); net.send({ t: 'useExit' }); }));
    } else {
      const has = (status?.items ?? []).includes('broadcastKey');
      const left = status?.broadcastsLeft ?? RULES.BROADCASTS_PER_TEAM;
      text.append(h('p', 'pz-prompt', !has ? SP.broadcast.locked : left <= 0 ? SP.broadcast.none : fill(SP.broadcast.pick, { n: left })));
      if (has && left > 0) {
        const grid = h('div', 'pz-floors');
        for (const f of FLOORS) grid.append(button('floor', SP.floors[f], () => { feedback = ''; specialSentAt = performance.now(); net.send({ t: 'broadcast', floor: f }); sheet.close(); }));
        input.append(grid);
      }
    }
    if (feedback) text.append(h('p', 'pz-feedback', feedback));
    if (!input.childElementCount) { input.hidden = true; body.classList.add('single'); }
  }

  function renderReward(body: HTMLElement, step: MemoStep) {
    const r = reward ?? {};
    const text = h('div', 'pz-text');
    text.append(h('h3', undefined, step.title ?? ''), h('p', 'pz-solved', L.solved));
    const list = h('ul', 'pz-reward');
    if (r.key) list.append(h('li', undefined, fill(L.keyGot, { k: r.key === 'BONUS' ? '★' : r.key })));
    if (r.item) list.append(h('li', undefined, (L.item as Record<string, string>)[r.item] ?? ''));
    if (r.note) {
      const li = h('li', undefined, L.noteGot + ' ');
      li.append(button('small', L.readNote, () => { sheet.close(); showNote(r.note); }));
      list.append(li);
    }
    text.append(list);
    if (r.lead) text.append(h('p', 'pz-lead', r.lead));
    body.append(text);
    body.classList.add('single');
  }

  /** 쪽지 본문: ☑/□ 로 시작하는 줄은 메모·엔딩 체크리스트와 같은 상자 + .chk 로 그린다 */
  function noteText(text: string): HTMLElement {
    const p = h('div', 'nt-text');
    for (const ln of text.split('\n')) {
      const m = /^([☑☐□])\s*(.*)$/.exec(ln);
      if (!m) { p.append(h('p', 'nt-line', ln)); continue; }
      const row = h('p', 'nt-line nt-check');
      const box = h('span', 'mr-box');
      if (m[1] === '☑') box.append(checkMark(false));
      row.append(box, h('span', undefined, m[2]));
      p.append(row);
    }
    return p;
  }

  // ---------- 쪽지 뷰어 ----------
  function showNote(pick?: string, lost = false) {
    const ids = lost ? ['lostbox'] : teamNotes.filter(id => NOTES[id]);
    const body = h('div', 'nt-body');
    const all = Object.keys(NOTES).filter(k => k !== 'lostbox').length;
    noteSheet.el.setAttribute('aria-label', fill(lines.ui.memo.notes, { n: ids.length, max: all }));
    noteSheet.el.replaceChildren(body);
    if (!ids.length) { body.append(h('p', 'nt-empty', L.notesEmpty)); body.classList.add('single'); noteSheet.open(); return; }
    let at = Math.max(0, pick ? ids.indexOf(pick) : ids.length - 1);
    const list = h('div', 'nt-list');
    const page = h('div', 'nt-page');
    const paint = () => {
      list.replaceChildren(...ids.map((id, i) => button(i === at ? 'note on' : 'note', String(i + 1), () => { at = i; paint(); })));
      const n = NOTES[ids[at]!]!;
      page.replaceChildren(h('h3', undefined, n.title), noteText(n.text));
    };
    if (ids.length > 1) body.append(list); else body.classList.add('single');
    body.append(page);
    paint();
    sheet.close();
    noteSheet.open();
  }

  // ---------- 네트워크 ----------
  net.on('puzzle', m => {
    const step = skel.find(s => s.id === m.id);
    if (!step) return;
    cur = { step, msg: m, atPuzzle: openingAt }; special = null;
    view = 'puzzle'; feedback = '';
    noteSheet.close();
    render();
    sheet.open();
  });
  net.on('puzzleResult', m => {
    if (!cur || m.id !== cur.step.id) {
      const step = skel.find(s => s.id === m.id);
      if (!step || !m.ok) return;
      cur = { step, msg: { t: 'puzzle', id: m.id, prompt: '' } };
    }
    if (m.ok) { special = null; view = 'reward'; reward = m.reward; wait = null; render(); noteSheet.close(); sheet.open(); return; }
    const d = draft(m.id);
    d.code = ''; d.seq = []; d.picks = []; d.page = 0;
    feedback = L.wrong;
    if (sheet.isOpen) render();
  });
  const onSync = (m: SyncWait) => {
    wait = m.until > 0 ? m : null;
    if (!m.until && cur?.step.id === m.puzzle && view === 'puzzle') { feedback = L.syncLate; render(); }
  };
  (net as unknown as { on(t: string, h: (m: SyncWait) => void): () => void }).on('syncWait', onSync);
  // 현관 문·마이크를 누른 직후의 거절(열쇠·과반·쿨다운)은 그 종이에도 적는다(화면 위 알림은 night.ts 가 띄운다)
  net.on('error', m => { if (special && sheet.isOpen && performance.now() - specialSentAt < 2500) { feedback = m.msg ?? ''; render(); } });
  o.signal.addEventListener('abort', () => { clearInterval(ticker); sheet.dispose(); noteSheet.dispose(); root.classList.remove('puzzle-open'); }, { once: true });

  return {
    /** welcome.memo(뼈대) */
    load(s: readonly MemoStep[] | undefined) { skel = [...(s ?? [])]; },
    /** 내 조 상태(teamStatus·board) */
    setStatus(s: TeamStatus) {
      if (s.team !== o.team()) return;
      solved = new Set(s.solved); teamNotes = s.notes ?? []; status = s;
      if (special && sheet.isOpen) { if (s.escapedRank !== null) sheet.close(); else render(); }
    },
    /** 조사 버튼 글자: 퍼즐을 열 수 있으면 그 이름, 아니면 null */
    label(p: Prompt | null, hidden: boolean): string | null {
      const s = stepHere();
      if (s) return claims(p, hidden, s.strong) ? (s.atPuzzle ? s.step.title : s.step.clueName ?? s.step.title) ?? null : null;
      const k = specialHere();
      return k && claims(p, hidden, false) ? SP[k].title : null;
    },
    /** 조사 버튼이 퍼즐을 가리킬 때 그 소품 자리(꼬리표를 거기 붙인다, T5-55). 자리가 없으면 null */
    labelSpot(p: Prompt | null, hidden: boolean): { x: number; z: number; h?: number } | null {
      const s = stepHere();
      if (!s || !claims(p, hidden, s.strong)) return null;
      const here = o.roomId();
      const sp = s.step.kind === 'sync' ? switchSpot(here) : o.spot(s.atPuzzle ? `${s.step.id}|${here}` : `${s.step.id}|${here}|clue`);
      return sp ? { x: sp.x, z: sp.z, h: sp.h } : null;
    },
    /** 조사를 눌렀다(controller.beforeInteract): 퍼즐을 열면 true */
    interact(p: Prompt | null, hidden: boolean): boolean {
      const s = stepHere();
      if (!s) {
        const k = specialHere();
        if (!k || !claims(p, hidden, false)) return false;
        cur = null; special = k; view = 'puzzle'; feedback = ''; noteSheet.close(); render(); sheet.open();
        return true;
      }
      if (!claims(p, hidden, s.strong)) return false;
      if (s.locked) {
        const first = skel.find(q => s.step.requires?.includes(q.id) && !solved.has(q.id));
        cur = { step: s.step, msg: { t: 'puzzle', id: s.step.id, prompt: fill(L.needFirst, { goal: first?.goal ?? '' }) }, locked: true }; special = null;
        view = 'puzzle'; feedback = ''; noteSheet.close(); render(); sheet.open();
        return true;
      }
      openingAt = s.atPuzzle; special = null;
      net.send({ t: 'puzzleOpen', id: s.step.id });
      return true;
    },
    /** 쪽지 뷰어(할 일 메모의 '쪽지 n/7') */
    showNotes: () => showNote(),
    close() { sheet.close(); noteSheet.close(); },
    /** 퍼즐 종이만 내린다(잡혔을 때: 분실물 상자 쪽지는 앉은 채 읽는다) */
    closePuzzle() { sheet.close(); },
    /** 분실물 상자(notes.lostbox, 대기석에서 '조사') */
    showLostbox() { showNote('lostbox', true); },
    get open() { return sheet.isOpen || noteSheet.isOpen; },
    /** 시험용 가짜 신호(캡처·단위 시험): 퍼즐 방 안인 것처럼 종이를 편다 / 동시 스위치 기다림 신호를 받는다 */
    syncWait: onSync,
    debugOpen(m: Message<'puzzle'>) {
      const step = skel.find(s => s.id === m.id);
      if (!step) return;
      cur = { step, msg: m, force: true }; special = null; view = 'puzzle'; feedback = '';
      render(); sheet.open();
    },
  };
}
export type Puzzle = ReturnType<typeof createPuzzle>;
