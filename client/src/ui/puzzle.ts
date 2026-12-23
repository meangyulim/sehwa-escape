// 퍼즐 종이 4종 + 쪽지 뷰어 + 보상 종이 (T4-2-1, GDD 4-1·7절, CONTRACTS 3절 5번).
// 판정은 전부 서버 몫이다: 여기서는 서버가 준 `puzzle`(문제·단서·보기)을 종이에 그리고, 학생이 고른 답을 `puzzleTry`로 보낼 뿐이다.
// 어느 방에서 열 수 있는지는 welcome.memo(MemoStep: kind·room·clueRoom·syncRooms·requires — 정답 없음)에서 안다.
// 종이는 paperSheet.ts 규칙(게임이 멈추지 않음, 조이스틱·밖을 누르면 0.2초 안에 내려감). 적던 답은 퍼즐마다 남는다.
import { onPress } from './press';
import { nextAfter, stepRooms, type MemoStep } from '@sehwa/shared/memo';
import type { TeamStatus } from '@sehwa/shared/protocol';
import { RULES } from '@sehwa/shared/constants';
import type { ClueCard, FloorId } from '@sehwa/shared/types';
import { CLUE_SIZE, clueAlt, drawClue, whenHandReady, type ClueKind } from '../art/clueArt';
import { DEVICES, wallSwitch, type Device } from './devices';
import type { PuzzleSpot } from '../world/types';
import { BROADCAST_ROOM, EXIT_ROOM } from './specialRooms';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import { keyArt, lostbox, noteText, pager, pagesOf, renderBook, type BookCtx, type Tab } from './notebook';
import type { GameAudio } from '../audio/gameAudio';
import type { Prompt } from '../player';
import { createPaperSheet, type PaperSheet } from './paperSheet';
import { layout, type Message, type RoundNet } from './session';
import './puzzle.css';

const L = lines.ui.puzzle, LC = lines.ui.clue;
const WORDS = story.keyWords as Record<string, string>;
const CODE_MAX = 8;
const FLOORS: readonly FloorId[] = ['6F', '5F', '4F', '3F', '2F', '1F', 'B1'];
type Special = 'exit' | 'broadcast';
/** 문제 풀이 종이의 겉모습(T5-79): 켜진 컴퓨터 화면 / 암석 표본 상자 */
const QUIZ_LOOK: Record<string, string> = { 'p-2f-pc': 'pc', 'p-b1-earth': 'rock' };
type Look = 'dyes';
const LOOKS: readonly Look[] = ['dyes'];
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
  onPress(b, on);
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
  /** 우리 조 별명들(괴담 노트의 오늘 밤 명단, T5-102) */
  mates?: () => readonly string[];
  /** 강당 조명을 켜고 끈 그대로 무대에(T5-102) */
  stage?: (lights: readonly string[]) => void;
  /** 지금 서 있는 방 id(world.roomAt) */
  roomId: () => string;
  /** 내 위치 · 퍼즐 소품 앞 자리(world.puzzleSpot, T4-2-2): 자리가 등록된 소품은 그 앞(r m 안)에서만 열린다 */
  pos: () => { x: number; z: number };
  spot: (key: string) => PuzzleSpot | null;
  /** 그 조의 단서 그림을 알게 됐다(조용한 물음의 답·단서 소품 조사) → 3D 소품에 그린다. null = 조가 바뀌어 지운다(T5-74) */
  onCard?: (id: string, card: ClueCard | null) => void;
  /** 그림 없는 단서(시작 교실 주번 번호)를 받았다 → 칠판에 적는다 */
  onStartClue?: (clue: string) => void;
  /** 내 시선 방향(yaw). 주면 소품은 앞 시야 원뿔 안에 있을 때만 '여기'로 친다(T5-11). 안 주면 거리만 */
  yaw?: () => number;
  /** server clock in ms */
  now: () => number;
  /** 종이를 폈다(조사 힌트 끝내기 등) */
  onOpen?: () => void;
  /** 메모에 없는 줄(extra) 가운데 지금 할 일이 된 퍼즐 id: 그 방에 들어서면 멀리서도 이름이 보인다(T5-103) */
  wanted?(): string | null;
  signal: AbortSignal;
}

/** 소품을 '보고 있다'고 치는 시선 원뿔(cos 60°)과, 이 거리 안이면 방향 무관(T5-11). 여럿이면 가장 똑바로 보는 것(T5-75) */
const FACE_COS = 0.5, FACE_NEAR = 0.35;
/** 조용한 물음(T5-74): 방에 들어선 뒤 답이 없으면 PEEK_MS 뒤 다시(서버가 아는 내 자리가 화면보다 조금 늦다), PEEK_TRIES 번 뒤로는 PEEK_SLOW_MS 마다(끊김·숨어 있음) */
const PEEK_MS = 900, PEEK_TRIES = 3, PEEK_SLOW_MS = 6000;

/** 멀리서도 보이는 방 안 이름표(T5-101): 지금 할 일의 단서와 물건이 이 방 어디 있는지. n = 순서(①②, 하나뿐이면 0), now = 지금 갈 곳, done = 이미 본 단서 */
export interface GuideMark { text: string; at: PuzzleSpot['at']; n: number; now: boolean; done: boolean }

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
  /** 장치가 종이를 내렸다 펴도 기억할 것(퍼즐마다) */
  const mems = new Map<string, { s?: unknown }>();
  /** 펴 있는 장치(T5-79): 틀려도 다시 그리지 않고 그 자리에서 덜컥거린다 */
  let dev: { id: string; d: Device; note: HTMLElement } | null = null;
  let over = false;           // 판이 끝났다: 늦게 펴질 종이(강당의 편지)를 엔딩 위에 펴지 않는다
  let opening = false;        // 맞아서 열리는 동안(보상 종이를 펴기 전)
  const draft = (id: string): Draft => { let d = drafts.get(id); if (!d) { d = { code: '', seq: [], picks: [], page: 0 }; drafts.set(id, d); } return d; };
  let cur: { step: MemoStep; msg: Message<'puzzle'>; force?: boolean; atPuzzle?: boolean; locked?: boolean } | null = null;
  let openingAt = false;      // 마지막 조사를 퍼즐 소품 앞에서 눌렀는가(종이에 답 칸을 보일지)
  let view: 'puzzle' | 'reward' = 'puzzle';
  let reward: Message<'puzzleResult'>['reward'] | undefined;
  let feedback = '';
  /** 세 번 틀린 조에게 서버가 준 넣는 법 한 줄(퍼즐 id → 글) */
  const hints = new Map<string, string>();
  /** 이 조의 단서 그림(퍼즐 id → 그림) */
  const cards = new Map<string, ClueCard>();
  /** 단서를 눈으로 본 퍼즐(종이를 폈거나 대기석에서 달력을 봤다): 이름표가 다음 순서로 넘어간다 */
  const read = new Set<string>();
  /** 조용한 물음에 답을 받은 퍼즐(그림이 없는 것 포함) */
  const asked = new Set<string>();
  let cardTeam = 0, peekRoom = '', peekAt = 0, peekLeft = 0;
  let wait: SyncWait | null = null;
  /** 동시 스위치: 지금 눌려 있는 방들 */
  const pressed = new Set<string>();
  let ticker = 0;

  const sheet: PaperSheet = createPaperSheet(root, {
    className: 'puzzle-sheet', label: '', signal: o.signal,
    onChange: open => { if (!open) sheet.el.classList.remove('more'); root.classList.toggle('puzzle-open', open); if (open) { o.audio.sample('paper', undefined, { db: -8 }); o.onOpen?.(); } else { clearInterval(ticker); ticker = 0; } },
  });
  const noteSheet: PaperSheet = createPaperSheet(root, {
    className: 'note-sheet', label: '', signal: o.signal,
    onChange: open => { if (open) { o.audio.sample('paper', undefined, { db: -8 }); o.onOpen?.(); } },
  });

  // ---------- 어디서 열 수 있나 ----------
  /** 소품을 얼마나 똑바로 보고 있나(1 = 정면). 못 고르면 -1. 거리는 서는 자리(x, z, r), 방향은 물건 자체(at)로 잰다 */
  const aim = (s: PuzzleSpot): number => {
    const p = o.pos();
    if (Math.hypot(s.x - p.x, s.z - p.z) > s.r) return -1;
    const dx = s.at.x - p.x, dz = s.at.z - p.z, d = Math.hypot(dx, dz);
    if (!o.yaw) return 1;
    const c = (dx * -Math.sin(o.yaw()) + dz * -Math.cos(o.yaw())) / (d || 1);
    return c >= FACE_COS ? c : d < FACE_NEAR ? 0 : -1;   // 코앞이면 등지고 있어도 되지만, 보고 있는 것이 늘 먼저
  };
  /** 동시 스위치 = 그 방의 전등 스위치 앞 */
  const switches = new Map(layout.floors.flatMap(f => f.objects).filter(x => x.kind === 'lightSwitch').map(x => [x.roomId, x.pos] as const));
  const switchSpot = (room: string): PuzzleSpot | null => {
    const p = switches.get(room);
    return p ? { x: p.x, z: p.z, r: 2.4, at: { x: p.x, h: 1.25, z: p.z } } : null;
  };
  /** look = 퍼즐이 아닌 벽 참고표(화학실 지시약 색 표): 서버에 묻지 않고 그림만 편다 */
  interface Here { step?: MemoStep; look?: Look; atPuzzle: boolean; strong: boolean; locked?: boolean; at?: PuzzleSpot['at'] }
  /** 손 버튼이 가리킬 것: 자리가 있는 소품 가운데 가장 똑바로 보는 것, 없으면 방 안 어디서나 열리는 것 */
  function stepHere(): Here | null {
    const t = o.team();
    if (!t) return null;
    const here = o.roomId();
    let best: Here | null = null, bestAim = -1, loose: Here | null = null;
    const offer = (s: PuzzleSpot, h: Here) => { const a = aim(s); if (a > bestAim) { bestAim = a; best = { ...h, at: s.at }; } };
    for (const s of skel) {
      if (!s.kind || solved.has(s.id)) continue;
      const r = stepRooms(s, t), inPuzzle = r.puzzle.includes(here);
      if (!inPuzzle && r.clue !== here) continue;
      const ps = s.kind === 'sync' ? switchSpot(here) : o.spot(`${s.id}|${here}`);
      // T5-46 ④: 앞 단계가 안 끝난 물건은 소품 앞에서만 '아직 안 열린다. 먼저: …' 종이를 보여 준다(자리가 없는 방 안 어디서나형은 그대로 숨김)
      const locked = !!s.requires?.some(q => !solved.has(q));
      if (inPuzzle && ps) offer(ps, { step: s, atPuzzle: true, strong: true, ...(locked ? { locked: true } : {}) });
      else if (inPuzzle && !locked) loose ??= { step: s, atPuzzle: true, strong: false };
      if (locked || r.clue !== here) continue;
      if (s.held) continue;      // 단서 종이는 손에 있다(T5-102): 방에 단서 소품이 없다
      const cs = o.spot(`${s.id}|${here}|clue`);
      if (cs) offer(cs, { step: s, atPuzzle: false, strong: true });
      else if (!inPuzzle) loose ??= { step: s, atPuzzle: false, strong: false };   // T5-19: 같은 방인데 단서 소품 자리가 없으면(시작 교실 칠판은 그 자체로 읽힌다) 손 버튼 없음
    }
    for (const k of LOOKS) { const s = o.spot(`look|${here}|${k}`); if (s) offer(s, { look: k, atPuzzle: false, strong: true }); }
    return best ?? loose;
  }
  /** 매 프레임: 조가 바뀌었으면 옛 조의 종이·답·도움말·그림을 거두고, 단서 방에 들어서면 조용히 그 조의 단서 그림을 물어 3D 소품에 그린다(T5-74). 종이는 펴지 않는다 */
  function peek() {
    const t = o.team(), here = o.roomId(), now = performance.now();
    if (t !== cardTeam) {
      if (cardTeam) { sheet.close(); cur = null; dev = null; drafts.clear(); mems.clear(); pressed.clear(); feedback = ''; wait = null; }
      for (const id of cards.keys()) o.onCard?.(id, null);
      cards.clear(); hints.clear(); asked.clear(); read.clear(); cardTeam = t; peekRoom = '';
    }
    if (!t) return;
    if (here !== peekRoom) { peekRoom = here; peekLeft = PEEK_TRIES; peekAt = now; }
    if (now < peekAt) return;
    peekAt = now + (--peekLeft > 0 ? PEEK_MS : PEEK_SLOW_MS);
    for (const s of skel) if ((s.kind === 'code' || s.kind === 'sequence') && !asked.has(s.id) && (s.held ? solved.has(s.held) : stepRooms(s, t).clue === here)) net.send({ t: 'puzzleOpen', id: s.id, peek: true });
  }
  function gotCard(id: string, card: ClueCard | undefined) { if (card && !cards.has(id)) { cards.set(id, card); o.onCard?.(id, card); if (skel.find(s => s.id === id)?.held) refresh?.(); } }
  /** 펴 둔 증거 종이를 다시 그린다(손에 든 단서 그림이 늦게 왔을 때) */
  let refresh: (() => void) | null = null;
  const book: BookCtx = {
    mates: () => o.mates?.() ?? [],
    held: from => { const s = skel.find(q => q.held === from); return s && cards.get(s.id); },
    tip: noteId => { const from = skel.find(s => s.note === noteId); return from ? nextTip(from.id) : null; },
  };

  /** 현관(조가 아직 안 나감)·방송실 안이면 그 특수 손 버튼(방 안 어디서나 — 가리키는 사물이 없을 때만) */
  function specialHere(): Special | null {
    if (!o.team() || (status && status.escapedRank !== null)) return null;
    const here = o.roomId();
    return here === EXIT_ROOM ? 'exit' : here === BROADCAST_ROOM ? 'broadcast' : null;
  }
  /** 조사 버튼이 퍼즐을 가리키는가: 소품 자리가 있는 퍼즐은 문·은신처·분필·간식만 빼고 가져가고(스위치 앞에서도 이긴다), 방 안 어디서나 열리는 퍼즐은 가리키는 사물이 없을 때만 */
  const facing = (x: number, z: number): number => { const p = o.pos(), dx = x - p.x, dz = z - p.z; return o.yaw ? (dx * -Math.sin(o.yaw()) + dz * -Math.cos(o.yaw())) / (Math.hypot(dx, dz) || 1) : 0; };
  /** 문 옆에 붙은 소품(교무실 달력, T5-101): 소품을 문보다 뚜렷이 똑바로 보고 있으면 소품이 이긴다 */
  const pastDoor = (p: Prompt, at?: PuzzleSpot['at']): boolean => p.def.kind === 'door' && !!at && facing(at.x, at.z) > Math.max(.8, facing(p.def.pos.x, p.def.pos.z) + .03);
  const claims = (p: Prompt | null, hidden: boolean, strong: boolean, at?: PuzzleSpot['at']) => !hidden && (!p || (strong && pastDoor(p, at)) || (strong && p.def.kind !== 'door' && p.def.kind !== 'hideSpot' && p.def.kind !== 'chalk' && p.def.kind !== 'snack'));

  // ---------- 종이 그리기 ----------
  function render() {
    if (!cur && !special) return;
    if (!cur) return renderSpecial(special!);
    if (special) return renderSpecial(special);
    if (dev && view === 'puzzle' && dev.id === cur.step.id && dev.d.el.isConnected) { note(); return; }
    dev = null;
    const { step, msg } = cur;
    sheet.el.setAttribute('aria-label', step.title ?? '');
    const t = o.team(), rooms = stepRooms(step, t);
    const atPuzzle = !cur.locked && (!!cur.force || (!!cur.atPuzzle && rooms.puzzle.includes(o.roomId())));
    const body = h('div', 'pz-body');
    sheet.el.replaceChildren(body); delete sheet.el.dataset.look;
    if (view === 'reward') return renderReward(body, step);
    const make = DEVICES[step.id];
    if (atPuzzle && (make || step.kind === 'sync')) return renderDevice(body, step, msg, make);
    const text = h('div', 'pz-text');
    if (!atPuzzle && !cur.locked && msg.card) {   // 단서 소품 앞: 소품과 같은 그림 한 장. 넣는 법·답은 글로 적지 않는다(T5-74)
      text.append(h('h3', undefined, step.clueName ?? step.title ?? ''), clueFigure(msg.card.kind, msg.card, clueAlt(msg.card)), h('p', 'pz-use', (LC.how as Record<string, string>)[step.id] ?? fill(LC.use, { title: step.title ?? '' })));
      body.append(text); body.classList.add('single', 'clue');
      return;
    }
    text.append(h('h3', undefined, step.title ?? ''), h('p', 'pz-prompt', msg.prompt));
    const hint = hints.get(step.id);
    if (atPuzzle && hint) text.append(h('p', 'pz-hint', hint));
    if (feedback) text.append(h('p', 'pz-feedback', feedback));
    const input = h('div', 'pz-input');
    body.append(text, input);
    if (!atPuzzle) { input.hidden = true; body.classList.add('single'); return; }
    if (step.kind === 'code') renderCode(text, input, step.id, msg.len);
    else if (step.kind === 'sequence' && msg.options) renderSequence(text, input, step.id, msg.options);
    else if (step.kind === 'quiz' && msg.quiz) { sheet.el.dataset.look = QUIZ_LOOK[step.id] ?? ''; renderQuiz(text, input, step.id, msg.quiz); }
    else { input.hidden = true; body.classList.add('single'); }
  }

  /** 장치 화면(devices.ts): 제목·할 일 한 줄 + 장치 + 도움말 줄 */
  function renderDevice(body: HTMLElement, step: MemoStep, msg: Message<'puzzle'>, make: (typeof DEVICES)[string] | undefined) {
    const id = step.id, mem = mems.get(id) ?? {}; mems.set(id, mem);
    const d = make ? make({ audio: o.audio, mem, options: msg.options ?? [], submit: a => submit(id, a), ...(o.stage ? { stage: o.stage } : {}) }) : wall(step);
    dev = { id, d, note: h('div', 'pz-notes') };
    body.classList.add('single', 'device');
    const title = h('h3', undefined, step.title ?? ''), held = step.held ? cards.get(id) : undefined;
    body.append(title, h('p', 'pz-prompt', msg.prompt), d.el, dev.note);
    if (held) {      // 손에 든 단서 종이(공연 순서표·실험 노트): 장치와 번갈아 본다
      const name = step.clueName ?? '', fig = clueFigure(held.kind, held, clueAlt(held)), say = (on: boolean) => fill(on ? story.cover.clueHide : story.cover.clueSee, { w: name });
      const b = button('small pz-held', say(false), () => { fig.hidden = !fig.hidden; d.el.hidden = !fig.hidden; b.textContent = say(!fig.hidden); });
      fig.hidden = true; title.append(b); body.insertBefore(fig, d.el);
    }
    note(); if (!make) paintSync();
  }
  /** 장치 아래 한 줄: 틀렸을 때 한마디, 세 번 틀린 뒤의 넣는 법 */
  function note() {
    if (!dev) return;
    const hint = hints.get(dev.id);
    const left = wait && wait.puzzle === dev.id ? Math.ceil((wait.until - o.now()) / 1000) : 0;
    dev.note.replaceChildren(...(left > 0 ? [h('p', 'pz-wait', fill(L.syncWait, { s: left }))] : []), ...(feedback ? [h('p', 'pz-feedback', feedback)] : []), ...(hint ? [h('p', 'pz-hint', hint)] : []));
  }
  const roomName = (id: string) => layout.floors.flatMap(f => f.rooms).find(r => r.id === id)?.name ?? id;
  function wall(step: MemoStep): Device {
    const here = o.roomId(), there = step.syncRooms?.find(r => r !== here) ?? '';
    return wallSwitch({ audio: o.audio, here: roomName(here), there: roomName(there), now: o.now,
      press: () => { feedback = ''; note(); net.send({ t: 'syncPress', id: step.id, roomId: o.roomId(), down: true }); } });
  }
  function paintSync() {
    const w = wait && dev && wait.puzzle === dev.id && wait.until > o.now() ? wait : null, here = o.roomId();
    dev?.d.sync?.(w ? [...pressed].map(r => (r === here ? 'here' : 'there')) : [], w?.until ?? 0);
  }

  function clueFigure(kind: ClueKind, card: ClueCard | null, alt: string): HTMLElement {
    const cv = h('canvas', `pz-card ${kind}`);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', alt);
    [cv.width, cv.height] = CLUE_SIZE[kind];
    const paint = () => drawClue(cv, kind, card);
    paint(); whenHandReady(paint);
    return cv;
  }

  // 서버는 한 학생의 답을 0.8초에 한 번만 받는다(SRV.PUZZLE_TRY_MS). 그 안에 다시 누르면 거절돼 '한 번에 안 눌린' 것처럼 보였다 → 모자란 만큼 기다렸다 보낸다(T5-92)
  const TRY_GAP = 900; let triedAt = -TRY_GAP, tryTimer = 0;
  const submit = (id: string, answer: string | string[] | number[]) => {
    feedback = ''; note(); clearTimeout(tryTimer);
    tryTimer = window.setTimeout(() => { triedAt = performance.now(); net.send({ t: 'puzzleTry', id, answer }); }, Math.max(0, triedAt + TRY_GAP - performance.now()));
  };

  function renderCode(text: HTMLElement, input: HTMLElement, id: string, len = 0) {
    const d = draft(id);
    const shown = h('div', 'pz-code');
    const paint = () => {
      shown.replaceChildren(...Array.from({ length: Math.max(len || (d.code ? 0 : 4), d.code.length) }, (_, i) => d.code[i] ?? '').map(c => h('span', c ? 'on' : '', c)));
      go.disabled = len ? d.code.length < len : !d.code;
    };
    const pad = h('div', 'pz-pad');
    const add = (c: string) => { if (d.code.length < (len || CODE_MAX)) d.code += c; paint(); };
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
        const b = button(i === d.page ? 'page on pz-page' : 'page pz-page', fill(L.quizStep, { i: i + 1, n: quiz.length }), () => { d.page = i; paint(); });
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

  function renderSpecial(k: Special) {
    const body = h('div', 'pz-body'); delete sheet.el.dataset.look;
    sheet.el.setAttribute('aria-label', SP[k].title);
    sheet.el.replaceChildren(body);
    const text = h('div', 'pz-text'), input = h('div', 'pz-input');
    text.append(h('h3', undefined, SP[k].title));
    body.append(text, input);
    if (k === 'exit') {
      const n = status?.keys.length ?? 0;
      const ready = n >= RULES.KEYS_TO_WIN;
      if (n) text.append(keyArt(status?.keys ?? []));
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

  /** 보상 종이(T5-102): 얻은 것 한 줄 + 증거 → 그림일기 → 체크리스트를 한 장씩. 어느 장에서 덮어도 다음 갈 곳(lead)은 읽힌다 */
  function renderReward(body: HTMLElement, step: MemoStep) {
    const r = reward ?? {};
    body.className = 'pz-body single'; sheet.el.dataset.look = 'story';
    const gain = h('p', 'nb-gain');
    gain.append(h('b', undefined, L.solved));
    if (r.key) gain.append(keyArt([...new Set([...(status?.keys ?? []), r.key])]), fill(story.cover.keyGot, { w: WORDS[r.key] ?? '' }));
    const item = r.item ? (L.item as Record<string, string>)[r.item] : '';
    if (item) gain.append(item);
    const pages = pagesOf(step.id, r.note);
    body.append(gain);
    const foot: HTMLElement[] = r.lead ? [h('p', 'pz-lead', r.lead)] : [];
    if (!r.note && !r.lead) { const tip = nextTip(step.id); if (tip) foot.push(tip); }
    if (pages.length) { const p = pager(pages, book, 0, foot); refresh = p.refresh; body.append(p.el); } else body.append(...foot);
  }

  /** 보상 종이·쪽지 끝의 '다음 힌트'(T5-95): 그 퍼즐을 푼 때 우리 조가 다음에 갈 곳에서 무엇을 보면 되는지. 이미 끝냈으면 ✓ */
  function nextTip(id: string): HTMLElement | null {
    const nx = nextAfter(o.team(), status?.solved ?? [], skel, id);
    const say = nx?.kind === 'exit' ? L.tipExit : nx?.step.tip;
    if (!nx || !say) return null;
    const done = nx.kind === 'exit' ? status?.escapedRank != null : solved.has(nx.step.id);
    const box = h('div', 'nt-tip');
    box.append(h('b', undefined, L.tipHead), noteText((done ? '☑ ' : '□ ') + say));
    return box;
  }

  // ---------- 괴담 노트 ----------
  /** 노트를 편다(T5-102): 그날 밤 · 증거 · 괴담 · 체크리스트. fresh = 방금 찾은 증거부터. lost = 대기석의 분실물 상자 한 장만 */
  function showBook(first: Tab = 'night', fresh = false, lost = false) {
    const body = h('div');
    noteSheet.el.setAttribute('aria-label', story.cover.title);
    noteSheet.el.classList.toggle('book', !lost);
    noteSheet.el.replaceChildren(body);
    if (lost) body.append(lostbox());
    else renderBook(body, { solved: status?.solved ?? [], notes: teamNotes, answered: !!status?.answered }, book, first, fresh);
    sheet.close();
    noteSheet.open();
  }

  // ---------- 네트워크 ----------
  net.on('puzzle', m => {
    const step = skel.find(s => s.id === m.id);
    if (!step) return;
    gotCard(m.id, m.card);
    if (m.hint) hints.set(m.id, m.hint);
    if (m.peek) { asked.add(m.id); if (m.clue) o.onStartClue?.(m.clue); return; }
    if (opening) return;
    dev = null;
    if (!openingAt && m.card) read.add(m.id);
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
    if (m.ok) {
      const show = () => { opening = false; if (over || o.signal.aborted || status?.escapedRank != null || !cur || cur.step.id !== m.id) return; special = null; view = 'reward'; reward = m.reward; wait = null; pressed.clear(); dev = null; render(); noteSheet.close(); sheet.open(); };
      if (dev?.id !== m.id || !sheet.isOpen || !dev.d.el.isConnected) return show();
      opening = true; feedback = ''; note();
      if (dev.d.stepBack) sheet.close();     // 무대가 바뀌는 것을 보게 종이를 먼저 내린다(강당, T5-102)
      setTimeout(show, dev.d.open());       // 장치가 열리는 모습을 보고 나서 보상 종이
      return;
    }
    const d = draft(m.id);
    d.code = ''; d.seq = []; d.picks = []; d.page = 0;
    feedback = L.wrong;
    if (m.hint) hints.set(m.id, m.hint);
    if (dev?.id === m.id && dev.d.el.isConnected) { dev.d.wrong(); note(); }
    else if (sheet.isOpen) render();
  });
  const onSync = (m: SyncWait) => {
    if (m.until > 0) pressed.add(m.room); else pressed.clear();
    wait = m.until > 0 ? m : null;
    if (cur?.step.id !== m.puzzle || view !== 'puzzle') return;
    if (!m.until) { feedback = L.syncLate; dev?.d.wrong(); }
    paintSync(); if (sheet.isOpen) render();
  };
  (net as unknown as { on(t: string, h: (m: SyncWait) => void): () => void }).on('syncWait', onSync);
  net.on('end', () => { over = true; });
  // 현관 문·마이크를 누른 직후의 거절(열쇠·과반·쿨다운)은 그 종이에도 적는다(화면 위 알림은 night.ts 가 띄운다)
  net.on('error', m => { if (special && sheet.isOpen && performance.now() - specialSentAt < 2500) { feedback = m.msg ?? ''; render(); } });
  o.signal.addEventListener('abort', () => { clearInterval(ticker); sheet.dispose(); noteSheet.dispose(); root.classList.remove('puzzle-open'); }, { once: true });

  return {
    /** welcome.memo(뼈대) */
    load(s: readonly MemoStep[] | undefined) { skel = [...(s ?? [])]; },
    /** 내 조 상태(teamStatus·board) */
    setStatus(s: TeamStatus) {
      if (s.team !== o.team()) return;
      if (s.solved.length !== solved.size) { peekAt = 0; peekLeft = PEEK_TRIES; }      // 방금 손에 들어온 단서 종이의 그림을 바로 묻는다(T5-102)
      solved = new Set(s.solved); teamNotes = s.notes ?? []; status = s;
      if (cur && view === 'puzzle' && !opening && !special && solved.has(cur.step.id) && sheet.isOpen) sheet.close();   // 다른 조원이 먼저 풀었다
      if (special && sheet.isOpen) { if (s.escapedRank !== null) sheet.close(); else render(); }
    },
    /** 조사 버튼 글자: 퍼즐을 열 수 있으면 그 이름, 아니면 null */
    label(p: Prompt | null, hidden: boolean): string | null {
      const s = stepHere();
      if (s) return claims(p, hidden, s.strong, s.at) ? (s.look ? LC.look[s.look] : s.atPuzzle ? s.step!.title : s.step!.clueName ?? s.step!.title) ?? null : null;
      const k = specialHere();
      return k && claims(p, hidden, false) ? SP[k].title : null;
    },
    /** 조사 버튼이 퍼즐을 가리킬 때 그 소품 자리(꼬리표를 거기 붙인다, T5-55). 자리가 없으면 null */
    labelSpot(p: Prompt | null, hidden: boolean): PuzzleSpot['at'] | null {
      const s = stepHere();
      if (s) return claims(p, hidden, s.strong, s.at) ? s.at ?? null : null;
      const k = specialHere();
      return k && claims(p, hidden, false) ? o.spot(`${k}|${o.roomId()}`)?.at ?? null : null;
    },
    /** 우리 조가 음악실에서 친 네 음(강당의 곡이 이것으로 시작한다). 이 기기가 모르면 빈 배열 */
    tune(): readonly string[] { const c = cards.get('p-4f-piano'); return c?.kind === 'staff' ? c.notes : []; },
    /** 매 프레임: 새로 들어선 방의 단서 그림 물어보기 */
    update: peek,
    /** 다른 길로 알게 된 단서 그림(잡힌 학생의 대기석 달력) */
    card(id: string, card: ClueCard | undefined) { gotCard(id, card); if (card) read.add(id); },
    /** 지금 이 방에서 풀 수 있는 것의 자리들(T5-101, 12/23 선생님: "열쇠함 여는 방법과 열쇠함 위치를 알 방법이 없네"). 메모에 없는 줄(도서관·카페)은 스스로 찾게 뺀다. wanted = 지금 메모가 시키는 그런 곳(T5-103 '한 명 더 찾기') */
    guide(): GuideMark[] {
      const t = o.team(), here = o.roomId(), out: GuideMark[] = [];
      if (!t || sheet.isOpen || noteSheet.isOpen) return out;
      for (const s of skel) {
        if (!s.kind || (s.line === 'extra' && s.id !== o.wanted?.()) || solved.has(s.id) || s.requires?.some(q => !solved.has(q))) continue;
        const r = stepRooms(s, t);
        const cs = r.clue === here && !s.held ? o.spot(`${s.id}|${here}|clue`) : null;
        const ps = !r.puzzle.includes(here) ? null : s.kind === 'sync' ? switchSpot(here) : o.spot(`${s.id}|${here}`);
        const seen = read.has(s.id), two = !!cs && !!ps;
        if (cs) out.push({ text: s.clueName ?? s.title ?? '', at: cs.at, n: two ? 1 : 0, now: !seen, done: seen });
        if (ps) out.push({ text: s.title ?? '', at: ps.at, n: two ? 2 : 0, now: !cs || seen, done: false });
      }
      return out;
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
      if (!claims(p, hidden, s.strong, s.at)) return false;
      if (s.look) {
        cur = null; special = null; noteSheet.close();
        const body = h('div', 'pz-body single clue'), text = h('div', 'pz-text');
        delete sheet.el.dataset.look;
        text.append(h('h3', undefined, LC.look[s.look]), clueFigure(s.look, null, LC.alt[s.look]));
        body.append(text); sheet.el.setAttribute('aria-label', LC.look[s.look]); sheet.el.replaceChildren(body); sheet.open();
        return true;
      }
      const step = s.step!;
      if (s.locked) {
        const first = skel.find(q => step.requires?.includes(q.id) && !solved.has(q.id));
        cur = { step, msg: { t: 'puzzle', id: step.id, prompt: fill(L.needFirst, { goal: first?.goal ?? '' }) }, locked: true }; special = null;
        view = 'puzzle'; feedback = ''; noteSheet.close(); render(); sheet.open();
        return true;
      }
      openingAt = s.atPuzzle; special = null;
      net.send({ t: 'puzzleOpen', id: step.id });
      return true;
    },
    /** 괴담 노트(할 일 메모의 '괴담 노트 n/13', fresh = '새 증거' 띠를 눌렀다) */
    showNotes: (fresh = false) => showBook(fresh ? 'papers' : 'night', fresh),
    close() { sheet.close(); noteSheet.close(); },
    /** 퍼즐 종이만 내린다(잡혔을 때: 분실물 상자 쪽지는 앉은 채 읽는다) */
    closePuzzle() { sheet.close(); },
    /** 분실물 상자(notes.lostbox, 대기석에서 '조사') */
    showLostbox() { showBook('night', false, true); },
    get open() { return sheet.isOpen || noteSheet.isOpen; },
    /** 시험용: 손에 든 단서 종이의 그림 */
    heldCard: (id: string) => cards.get(id) ?? null,
    /** 시험용 가짜 신호(캡처·단위 시험): 퍼즐 방 안인 것처럼 종이를 편다 / 동시 스위치 기다림 신호를 받는다 */
    syncWait: onSync,
    debugOpen(m: Message<'puzzle'>) {
      const step = skel.find(s => s.id === m.id);
      if (!step) return;
      cur = { step, msg: m, force: true }; special = null; dev = null; view = 'puzzle'; feedback = '';
      render(); sheet.open();
    },
  };
}
export type Puzzle = ReturnType<typeof createPuzzle>;
