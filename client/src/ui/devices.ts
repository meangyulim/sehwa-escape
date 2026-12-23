// 퍼즐마다 다른 장치(T5-79): 번호 누르기 하나로 통일돼 있던 답 칸을 물건답게 만진다.
//  사물함 = 숫자 바퀴 자물쇠 · 교무실 열쇠함 = 불 켜진 전자 번호판 · 도서관 서랍 = 분류 카드 뽑기 · 카페 금고 = 다이얼(오른쪽·왼쪽)
//  강당 = 조명 조작대(무대에 진짜로 불이 들어온다) · 식당 = 식판에 음식 담기
//  음악실 = 소리 나는 건반 · 화학실 = 시험관에 시약 떨어뜨리기 · 물리실 = 스위치를 닫는 회로 · 두 교실 = 벽 스위치와 짝 교실 표시등
// 장치는 답 글자만 만들어 submit 한다(판정은 서버, 답의 모양은 예전 그대로). 그림은 SVG 라 화면 크기에 맞춰 저절로 커지고 작아진다(viewBox 560×300, 누르는 곳은 되도록 50 이상).
import { isTap, onPress } from './press';
import lines from '../../../data/lines.json';
import { drawCircuit } from '../art/clueArt';
import { FOODS, STAGE_COLOR, TRAY, shapesSvg, wellScale } from '../art/storyArt';
import type { GameAudio } from '../audio/gameAudio';
import { PIANO, SAFE_STEP, fillTube, freshSafe, pianoRate, safeCode, safeNumber, toggleCard, turnSafe, wheelDigit, type SafeDial } from './deviceLogic';

const D = lines.ui.device;
export interface Device {
  el: HTMLElement;
  /** 서버가 틀렸다고 했다: 덜컥거리고 다시 할 수 있게 */
  wrong(): void;
  /** 맞았다: 열리는 모습. 보상 종이를 펴기까지 기다릴 시간(ms) */
  open(): number;
  /** 맞았을 때 종이를 먼저 내리고 방을 보게 한다(강당 무대) */
  stepBack?: true;
  /** 동시 스위치: 눌린 방과 마감(서버 ms, 0 = 취소) */
  sync?(rooms: readonly ('here' | 'there')[], until: number): void;
}
export interface DeviceCtx {
  audio: GameAudio;
  /** 종이를 내렸다 펴도 남는 상태(퍼즐마다 하나) */
  mem: { s?: unknown };
  options: string[];
  submit(answer: string | string[]): void;
  /** 강당 무대에 켜진 조명들(누른 순서) */
  stage?(lights: readonly string[]): void;
}

// ---------- 그리기 도구 ----------
type Attr = Record<string, string | number>;
const NS = 'http://www.w3.org/2000/svg';
function S(tag: string, a: Attr = {}, ...kids: (SVGElement | string)[]): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in a) e.setAttribute(k, String(a[k]));
  e.append(...kids);
  return e;
}
const text = (s: string, x: number, y: number, size: number, fill: string, a: Attr = {}): SVGElement =>
  S('text', { x, y, 'font-size': size, fill, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': 800, ...a }, s);
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, a: Attr = {}): SVGElement => S('rect', { x, y, width, height, rx, fill, ...a });
const path = (d: string, stroke: string, w: number, a: Attr = {}): SVGElement => S('path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', ...a });
const DOWN: Attr = { x1: 0, y1: 0, x2: 0, y2: 1 }, ACROSS: Attr = { x1: 0, y1: 0, x2: 1, y2: 0 };
const grad = (id: string, stops: [number, string][], a: Attr = DOWN): SVGElement => S('linearGradient', { id, ...a }, ...stops.map(([o, c]) => S('stop', { offset: o, 'stop-color': c })));
let uid = 0;
function board(cls: string, label: string): { el: HTMLElement; svg: SVGSVGElement; id: string } {
  const svg = S('svg', { viewBox: '0 0 560 300', role: 'group', 'aria-label': label }) as SVGSVGElement;
  const el = document.createElement('div');
  el.className = `dv ${cls}`;
  el.append(svg);
  return { el, svg, id: `dv${++uid}` };
}
/** 누르는 조각: 누른 순간 듣는다 */
function tap(e: SVGElement, name: string, on: () => void): SVGElement {
  e.classList.add('dv-hit'); e.setAttribute('role', 'button'); e.setAttribute('aria-label', name); e.setAttribute('tabindex', '0');
  e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); on(); });
  e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); on(); } });
  return e;
}
function key(label: string, on: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pz-key go dv-go'; b.textContent = label;
  onPress(b, on);
  return b;
}
const shake = (e: Element, px = 6): void => {
  e.animate([0, -px, px, -px / 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
};
const tick = (audio: GameAudio, n: number, db = -4): void => { audio.sample((['dial-tick-1', 'dial-tick-2', 'dial-tick-3'] as const)[((n % 3) + 3) % 3]!, undefined, { db }); };
/** 화면 좌표 → 그림 좌표 */
const spotOf = (svg: SVGSVGElement, e: PointerEvent): { x: number; y: number } => { const b = svg.getBoundingClientRect(), k = 560 / b.width; return { x: (e.clientX - b.left) * k, y: (e.clientY - b.top) * k }; };

// ---------- 사물함: 숫자 바퀴 자물쇠 ----------
function padlock(c: DeviceCtx): Device {
  const { el, svg, id } = board('padlock', D.padlock);
  const v = (c.mem.s ??= [0, 0, 0, 0]) as number[];
  svg.append(S('defs', {}, grad(`${id}b`, [[0, '#f0cf7a'], [0.45, '#cf9f3e'], [1, '#8a6420']]), grad(`${id}s`, [[0, '#e9edf1'], [0.5, '#9aa2ab'], [1, '#dfe4e8']], ACROSS),
    grad(`${id}w`, [[0, '#0b0c10'], [0.28, 'rgba(20,22,28,.35)'], [0.5, 'rgba(255,255,255,.08)'], [0.72, 'rgba(20,22,28,.35)'], [1, '#0b0c10']])));
  const shackle = S('g', { class: 'dv-shackle' }, path('M196 138 V92 a84 74 0 0 1 168 0 V138', `url(#${id}s)`, 26, { 'stroke-linecap': 'butt' }));
  svg.append(shackle, rect(122, 122, 316, 170, 20, `url(#${id}b)`, { stroke: '#5f4413', 'stroke-width': 3 }), rect(134, 132, 292, 8, 4, 'rgba(255,255,255,.35)'));
  const ROW = 46, CY = 214;
  for (let i = 0; i < 4; i++) {
    const x = 143 + i * 70, strip = S('g', { 'clip-path': `url(#${id}c${i})` });
    const digits = [-2, -1, 0, 1, 2].map(() => text('', x + 32, 0, 46, '#f4efe2'));
    strip.append(...digits);
    const wheel = S('g', { class: 'dv-wheel dv-hit', role: 'spinbutton', 'aria-label': `${i + 1}` }, S('clipPath', { id: `${id}c${i}` }, rect(x, 158, 64, 112, 7, '#000')), rect(x, 158, 64, 112, 7, '#23262e'), strip,
      rect(x, 158, 64, 112, 7, `url(#${id}w)`, { stroke: '#4a3410', 'stroke-width': 3 }));
    let last = wheelDigit(v[i]!);
    const set = (n: number): void => {
      v[i] = n;
      const d = wheelDigit(n), base = Math.round(n);
      if (d !== last) { last = d; tick(c.audio, d, -3); }
      digits.forEach((t, k) => { const q = base + k - 2; t.textContent = String(wheelDigit(q)); t.setAttribute('y', String(CY + (q - n) * ROW)); });
      wheel.setAttribute('aria-valuenow', String(d));
    };
    let from: { y: number; v: number; at: number; dy: number } | null = null;
    wheel.addEventListener('pointerdown', (e) => { e.preventDefault(); wheel.setPointerCapture(e.pointerId); from = { y: spotOf(svg, e).y, v: v[i]!, at: performance.now(), dy: 0 }; });
    wheel.addEventListener('pointermove', (e) => {
      if (!from) return;
      from.dy = spotOf(svg, e).y - from.y;
      if (Math.abs(from.dy) > 6) set(from.v - from.dy / ROW);
    });
    wheel.addEventListener('pointerup', () => {
      if (!from) return;
      const f = from; from = null;
      const to = Math.round(v[i]!);
      // 톡 누르면 위·아래로 한 칸(누르며 손이 떨려도). 끌었는데 반 칸이 안 되면 끈 쪽으로 한 칸: 누르거나 끌면 늘 움직인다(T5-92)
      set(isTap(performance.now() - f.at, f.dy, ROW) ? f.v + (f.y < CY ? -1 : 1) : to === f.v ? f.v - Math.sign(f.dy) : to);
    });
    wheel.addEventListener('pointercancel', () => { from = null; set(Math.round(v[i]!)); });
    wheel.addEventListener('wheel', (e) => { e.preventDefault(); set(Math.round(v[i]!) + Math.sign(e.deltaY)); }, { passive: false });
    svg.append(wheel);
    set(v[i]!);
  }
  svg.append(S('path', { d: 'M126 214 l12 -8 v16 z M434 214 l-12 -8 v16 z', fill: '#c4302b' }));
  const pull = (): void => c.submit(v.map(wheelDigit).join(''));
  tap(shackle, D.pull, pull);
  el.append(key(D.pull, pull));
  return {
    el,
    wrong() { c.audio.sample('door-locked', undefined, { db: -4, rate: 1.5 }); shackle.animate([0, -7, 0, -5, 0].map((y) => ({ transform: `translateY(${y}px)` })), { duration: 360 }); },
    open() { c.audio.sample('lock-open'); shackle.classList.add('up'); return 750; },
  };
}

// ---------- 교무실 열쇠함: 전자 번호판 ----------
/** 일곱 토막 숫자(a 위 · b 오른쪽 위 · c 오른쪽 아래 · d 아래 · e 왼쪽 아래 · f 왼쪽 위 · g 가운데) */
const SEG: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', E: 'afged', r: 'eg', o: 'gcde', P: 'abfge', n: 'gce' };
const SEG_AT = [['a', 5, 0, 20, 5], ['b', 25, 4, 5, 18], ['c', 25, 25, 5, 18], ['d', 5, 42, 20, 5], ['e', 0, 25, 5, 18], ['f', 0, 4, 5, 18], ['g', 5, 21, 20, 5]] as const;
function keypad(c: DeviceCtx): Device {
  const { el, svg, id } = board('keypad', D.keypad);
  svg.append(S('defs', {}, grad(`${id}p`, [[0, '#4a4f58'], [1, '#24272d']]), grad(`${id}k`, [[0, '#f2efe6'], [1, '#c9c3b2']])));
  svg.append(rect(132, 4, 296, 292, 16, `url(#${id}p)`, { stroke: '#15171b', 'stroke-width': 3 }), rect(150, 16, 206, 58, 6, '#0c140d', { stroke: '#000', 'stroke-width': 2 }));
  const red = S('circle', { cx: 392, cy: 32, r: 9, fill: '#5a1512' }), green = S('circle', { cx: 392, cy: 58, r: 9, fill: '#123d1c' });
  const cells = [0, 1, 2, 3].map((i) => S('g', { transform: `translate(${172 + i * 46} 22) skewX(-6)` }));
  svg.append(red, green, ...cells);
  const draw = (s: string, on = '#7dff9a'): void => cells.forEach((g, i) => {
    const lit = SEG[s[i] ?? ''] ?? '';
    g.replaceChildren(...SEG_AT.map(([k, x, y, w, h]) => rect(x, y, w, h, 2, lit.includes(k) ? on : '#14251a')));
  });
  let code = (c.mem.s as string | undefined) ?? '', busy = false;
  const set = (s: string): void => { code = s; c.mem.s = s; draw(s); };
  const press = (k: string): void => {
    if (busy) return;
    c.audio.sample('beep', undefined, { rate: k === 'C' ? 0.75 : 1 });
    if (k === 'C') { set(''); return; }
    if (code.length >= 4) return;
    set(code + k);
    if (code.length === 4) { busy = true; setTimeout(() => { busy = false; c.submit(code); }, 260); }   // 진짜 전자 자물쇠처럼 넷째 숫자에서 저절로 확인한다
  };
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].forEach((k, i) => {
    const x = 148 + (i % 3) * 90, y = 84 + Math.floor(i / 3) * 52, name = k === 'C' ? D.clear : k;
    const g = S('g', { class: 'dv-key' }, rect(x, y + 4, 84, 46, 8, '#0f1115'), S('g', { class: 'cap' }, rect(x, y, 84, 46, 8, `url(#${id}k)`), text(name, x + 42, y + 24, k === 'C' ? 18 : 28, k === 'C' ? '#a3231f' : '#23262c')));
    svg.append(tap(g, name, () => press(k)));
  });
  svg.append(path('M346 264 a9 9 0 1 1 0 .1 M356 264 h40 v10 M384 264 v9', '#c9a24a', 5));
  draw(code);
  return {
    el,
    wrong() {
      busy = true; red.setAttribute('fill', '#ff4a3c'); draw('Erro', '#ff6a55'); shake(svg, 4);
      c.audio.sample('beep-no');
      setTimeout(() => { red.setAttribute('fill', '#5a1512'); set(''); busy = false; }, 800);
    },
    open() { busy = true; green.setAttribute('fill', '#5dff86'); draw('oPEn'); c.audio.sample('beep-ok'); return 850; },
  };
}

// ---------- 도서관 서랍: 분류 카드 ----------
function cards(c: DeviceCtx): Device {
  const { el, svg, id } = board('cards', D.cards);
  svg.append(S('defs', {}, grad(`${id}w`, [[0, '#b98d5c'], [1, '#8a6238']]), grad(`${id}d`, [[0, '#a87c4c'], [1, '#7c5630']])));
  svg.append(rect(6, 58, 548, 238, 10, `url(#${id}w)`, { stroke: '#4a3218', 'stroke-width': 3 }));
  let picked = (c.mem.s as string[] | undefined) ?? [];
  const slots = [0, 1, 2].map((i) => { const t = text('', 220 + i * 60, 28, 32, '#1e2a44'); svg.append(rect(196 + i * 60, 4, 48, 46, 4, '#fbf8ee', { stroke: '#c4302b', 'stroke-width': 3 }), t); return t; });
  const tabs = new Map<string, { g: SVGElement; badge: SVGElement }>();
  const go = key(D.drawer, () => c.submit(picked.join('')));
  const paint = (): void => {
    slots.forEach((t, i) => { t.textContent = picked[i] ?? ''; });
    for (const [k, { g, badge }] of tabs) { const at = picked.indexOf(k); g.classList.toggle('out', at >= 0); badge.textContent = at >= 0 ? String(at + 1) : ''; }
    go.disabled = picked.length < 3;
  };
  for (let n = 0; n < 10; n++) {
    const k = String(n), x = 18 + (n % 5) * 106, y = n < 5 ? 76 : 188, badge = text('', x + 84, y + 16, 20, '#c4302b');
    const face = S('g', { class: 'face' }, rect(x + 8, y - 4, 82, 40, 3, '#fbf6e4', { stroke: '#c9bd9a' }), rect(x, y, 98, 98, 6, `url(#${id}d)`, { stroke: '#51371a', 'stroke-width': 2 }),
      rect(x + 12, y + 18, 74, 34, 4, '#fbf6e4', { stroke: '#c9a24a', 'stroke-width': 4 }), text(`${n}00`, x + 49, y + 36, 24, '#2a2418'), path(`M${x + 34} ${y + 72} a15 12 0 0 0 30 0`, '#e0c06a', 6),
      S('circle', { class: 'bg', cx: x + 84, cy: y + 16, r: 14, fill: '#fff5dc', stroke: '#c4302b', 'stroke-width': 3 }), badge);
    const g = S('g', { class: 'dv-card' }, rect(x, y + 4, 98, 98, 6, '#3d2912'), face);
    svg.append(tap(g, `${n}00`, () => {
      const before = picked.length;
      picked = toggleCard(picked, k, 3); c.mem.s = picked;
      if (picked.length !== before) c.audio.sample(picked.length > before ? 'card-pick' : 'card-put', undefined, { rate: .95 + Math.random() * .12 });
      paint();
    }));
    tabs.set(k, { g, badge });
  }
  el.append(go); paint();
  return {
    el,
    wrong() { c.audio.sample('door-locked', undefined, { db: -4 }); shake(svg, 5); setTimeout(() => { picked = []; c.mem.s = picked; paint(); }, 420); },
    open() { c.audio.sample('slide'); el.classList.add('opened'); return 700; },
  };
}

// ---------- 카페 금고: 다이얼 ----------
function safe(c: DeviceCtx): Device {
  const { el, svg, id } = board('safe', D.safe);
  svg.append(S('defs', {}, grad(`${id}b`, [[0, '#4c545e'], [1, '#252a31']]), grad(`${id}h`, [[0, '#f1f3f5'], [1, '#8f979f']]),
    S('radialGradient', { id: `${id}d` }, S('stop', { offset: 0, 'stop-color': '#5b626c' }), S('stop', { offset: 0.72, 'stop-color': '#2b2f36' }), S('stop', { offset: 1, 'stop-color': '#16181c' }))));
  svg.append(rect(4, 4, 552, 292, 14, `url(#${id}b)`, { stroke: '#14171b', 'stroke-width': 3 }));
  const CX = 168, CY = 158, R = 126;
  const dial = S('g', { class: 'dv-dial dv-hit', role: 'slider', 'aria-label': D.safe }, S('circle', { cx: CX, cy: CY, r: R, fill: `url(#${id}d)`, stroke: '#0c0e11', 'stroke-width': 3 }));
  for (let k = 0; k < 30; k++) {   // 오른쪽으로 돌리면 수가 커지도록 왼쪽으로 돌아가며 적었다
    const big = k % 5 === 0;
    dial.append(S('g', { transform: `rotate(${-k * SAFE_STEP} ${CX} ${CY})` }, path(`M${CX} ${CY - R + 5} v${big ? 13 : 8}`, '#e9e4d4', big ? 4 : 2), text(String(k), CX, CY - R + 31, big ? 18 : 14, big ? '#fff6da' : '#c9c4b4')));
  }
  dial.append(S('circle', { cx: CX, cy: CY, r: 52, fill: `url(#${id}h)`, stroke: '#2b2f36', 'stroke-width': 3 }), ...[0, 30, 60, 90, 120, 150].map((r) => path(`M${CX - 48} ${CY} h96`, 'rgba(40,46,54,.28)', 4, { transform: `rotate(${r} ${CX} ${CY})` })), S('circle', { cx: CX, cy: CY - 34, r: 7, fill: '#c4302b' }));
  dial.style.transformOrigin = `${CX}px ${CY}px`;
  svg.append(dial, S('path', { d: `M${CX} ${CY - R + 1} l-11 -21 h22 z`, fill: '#ffcf6a', stroke: '#5f4413', 'stroke-width': 2 }));
  // 창 둘: ① 오른쪽(↻)으로 돌려 첫 수 ② 왼쪽(↺)으로 되돌려 둘째 수
  const wins = [0, 1].map((i) => {
    const y = 22 + i * 74, t = text('', 456, y + 29, 36, '#1e2a44');
    const arrow = S('g', { transform: i ? `translate(710 ${y}) scale(-1 1)` : `translate(0 ${y})` }, path('M336 44 a21 21 0 1 1 38 0', '#ffcf6a', 6), S('path', { d: 'M384 34 l-7 20 l-14 -14 z', fill: '#ffcf6a' }));
    const g = S('g', { class: 'dv-win' }, arrow, rect(414, y, 84, 58, 6, '#fbf8ee', { stroke: '#c9a24a', 'stroke-width': 4 }), t);
    svg.append(g);
    return { g, t };
  });
  const HX = 400, HY = 232;
  const spokes = S('g', {}, ...[0, 60, 120].map((r) => path(`M${HX - 46} ${HY} h92`, '#cfd5da', 13, { transform: `rotate(${r} ${HX} ${HY})` })), S('circle', { cx: HX, cy: HY, r: 18, fill: '#9aa2ab', stroke: '#2b2f36', 'stroke-width': 3 }));
  spokes.style.transformOrigin = `${HX}px ${HY}px`;
  const handle = S('g', { class: 'dv-spokes' }, S('circle', { cx: HX, cy: HY, r: 58, fill: 'transparent' }), spokes, text(D.handle, 500, HY, 17, '#e9e4d4'));
  let s = (c.mem.s ??= freshSafe()) as SafeDial, last = safeNumber(s.a), prev: number | null = null;
  const paint = (): void => {
    dial.style.transform = `rotate(${s.a}deg)`;
    const n = String(safeNumber(s.a));
    dial.setAttribute('aria-valuenow', n);
    wins[0]!.t.textContent = s.first === null ? n : String(s.first); wins[1]!.t.textContent = s.first === null ? '' : n;
    wins[0]!.g.classList.toggle('live', s.first === null); wins[1]!.g.classList.toggle('live', s.first !== null); handle.classList.toggle('ready', s.first !== null);
  };
  const angle = (e: PointerEvent): number => { const p = spotOf(svg, e); return Math.atan2(p.y - CY, p.x - CX) * 180 / Math.PI; };
  const turn = (da: number): void => {
    const had = s.first;
    s = turnSafe(s, da); c.mem.s = s;
    const n = safeNumber(s.a);
    if (n !== last) { last = n; tick(c.audio, n, -5); }
    if (had === null && s.first !== null) c.audio.sample('hide-latch', undefined, { db: -10, rate: 1.6 });
    paint();
  };
  let pressed: { x: number; at: number; sum: number } | null = null;
  dial.addEventListener('pointerdown', (e) => { e.preventDefault(); dial.setPointerCapture(e.pointerId); prev = angle(e); pressed = { x: spotOf(svg, e).x, at: performance.now(), sum: 0 }; });
  dial.addEventListener('pointermove', (e) => { if (prev === null) return; const a = angle(e); let d = a - prev; if (d > 180) d -= 360; else if (d < -180) d += 360; prev = a; if (pressed) pressed.sum += d; turn(d); });
  // 톡 누르면 누른 쪽(오른쪽 = 시계 방향)으로 한 눈금. 전에는 끌기·휠만 받아 클릭이 먹지 않았다(T5-92)
  dial.addEventListener('pointerup', () => { if (pressed && isTap(performance.now() - pressed.at, pressed.sum, SAFE_STEP)) turn((pressed.x >= CX ? SAFE_STEP : -SAFE_STEP) - pressed.sum); prev = null; pressed = null; });
  dial.addEventListener('pointercancel', () => { prev = null; pressed = null; });
  dial.addEventListener('wheel', (e) => { e.preventDefault(); turn(Math.sign(e.deltaY) * SAFE_STEP); }, { passive: false });
  svg.append(tap(handle, D.handle, () => { const code = safeCode(s); if (code) c.submit(code); else shake(wins[1]!.g, 4); }));
  paint();
  return {
    el,
    wrong() {
      c.audio.sample('door-locked', undefined, { db: -4, rate: 0.8 });
      spokes.animate([0, 10, 0].map((r) => ({ transform: `rotate(${r}deg)` })), { duration: 260 });
      s = freshSafe(); c.mem.s = s; last = 0; dial.style.transition = 'transform .5s'; paint();
      setTimeout(() => { dial.style.transition = ''; }, 520);
    },
    open() { c.audio.sample('safe-open'); spokes.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }], { duration: 600, fill: 'forwards', easing: 'ease-out' }); return 800; },
  };
}

// ---------- 음악실: 건반 ----------
const NOTE_COLOR: Record<string, string> = { 도: '#e0463c', 레: '#e07f1f', 미: '#c99a12', 솔: '#3a78d8' };
function piano(c: DeviceCtx): Device {
  const { el, svg, id } = board('piano', D.piano);
  svg.append(S('defs', {}, grad(`${id}w`, [[0, '#e9e5da'], [0.9, '#fdfbf4'], [1, '#cfc9ba']]), grad(`${id}b`, [[0, '#3a3d45'], [0.85, '#15171b'], [1, '#30333a']])));
  svg.append(rect(2, 2, 556, 296, 8, '#17191d'), rect(14, 10, 532, 50, 5, '#fbf8ee'));
  let seq = (c.mem.s as string[] | undefined) ?? [], busy = false;
  const dots = [0, 1, 2, 3].map((i) => { const o = S('circle', { cx: 180 + i * 58, cy: 35, r: 18, fill: '#e4decd', stroke: '#b9b19a', 'stroke-width': 2 }), t = text('', 180 + i * 58, 36, 18, '#fff'); svg.append(o, t); return { o, t }; });
  const paint = (): void => dots.forEach(({ o, t }, i) => { const n = seq[i]; o.setAttribute('fill', n ? NOTE_COLOR[n] ?? '#555' : '#e4decd'); t.textContent = n ?? ''; });
  const reset = (): void => { seq = []; c.mem.s = seq; paint(); };
  const strike = (g: SVGElement, semi: number): void => { g.classList.add('down'); setTimeout(() => g.classList.remove('down'), 170); c.audio.sample('piano-g', undefined, { rate: pianoRate(semi), length: 1.4 }); };
  const W = 66.5;
  PIANO.forEach(({ name, semi }, i) => {
    const x = 14 + i * W, on = c.options.includes(name);
    const g = S('g', { class: 'dv-white' }, rect(x + 1.5, 68, W - 3, 222, 5, `url(#${id}w)`, { stroke: '#8d8776' }));
    if (on) g.append(S('circle', { cx: x + W / 2, cy: 250, r: 23, fill: NOTE_COLOR[name] ?? '#555', stroke: '#fff', 'stroke-width': 3 }), text(name, x + W / 2, 251, 22, '#fff'));
    svg.append(tap(g, name, () => {
      strike(g, semi);
      if (!on || busy || seq.length >= 4) return;            // 스티커 없는 건반은 소리만 난다
      seq = [...seq, name]; c.mem.s = seq; paint();
      if (seq.length === 4) { busy = true; setTimeout(() => { busy = false; c.submit(seq); }, 520); }
    }));
  });
  for (const [at, semi] of [[1, 1], [2, 3], [4, 6], [5, 8], [6, 10]] as const) { const g = S('g', { class: 'dv-black' }, rect(14 + at * W - 20, 66, 40, 128, 4, `url(#${id}b)`)); svg.append(tap(g, '♯', () => strike(g, semi))); }
  svg.append(tap(S('g', {}, rect(436, 13, 102, 44, 6, '#e6dfcd', { stroke: '#b9b19a' }), text(D.again, 487, 36, 17, '#1e2a44')), D.again, () => { if (!busy) reset(); }));
  paint();
  return {
    el,
    wrong() { [-12, -11, -6].forEach((s, i) => c.audio.sample('piano-g', undefined, { rate: pianoRate(s), db: -5, length: 0.5, delay: i * 0.02 })); shake(svg, 5); setTimeout(reset, 420); },
    open() { [0, 4, 7, 12].forEach((s, i) => c.audio.sample('piano-g', undefined, { rate: pianoRate(s), db: -2, length: 1.6, delay: 0.12 + i * 0.13 })); return 1100; },
  };
}

// ---------- 화학실 시약장: 시험관 ----------
const DYE: Record<string, string> = { 노랑: '#f2d24a', 초록: '#4ac26a', 파랑: '#3a78d8', 빨강: '#e0463c', 보라: '#8a58c8' };
function tubes(c: DeviceCtx): Device {
  const { el, svg, id } = board('tubes', D.tubes);
  svg.append(S('defs', {}, grad(`${id}g`, [[0, 'rgba(255,255,255,.75)'], [0.3, 'rgba(255,255,255,.12)'], [0.8, 'rgba(255,255,255,.05)'], [1, 'rgba(255,255,255,.4)']], ACROSS), grad(`${id}r`, [[0, '#c79a63'], [1, '#8d6637']])));
  let t = (c.mem.s ??= [null, null, null]) as (string | null)[], busy = false;
  const TX = [200, 280, 360], TOP = 160, BOT = 286;
  const liquids = TX.map((x) => rect(x - 19, TOP + 26, 38, BOT - TOP - 29, 17, '#888', { class: 'dv-liquid' }));
  const paint = (): void => liquids.forEach((l, i) => { const q = t[i]; l.classList.toggle('full', !!q); if (q) l.style.fill = DYE[q] ?? '#888'; });
  const glass = TX.map((x, i) => tap(S('g', { class: 'dv-tube' }, rect(x - 36, TOP - 14, 72, 150, 0, 'transparent'), liquids[i]!,
    S('path', { d: `M${x - 22} ${TOP} V${BOT - 20} a22 20 0 0 0 44 0 V${TOP}`, fill: `url(#${id}g)`, stroke: '#7d8a99', 'stroke-width': 4 }), path(`M${x - 27} ${TOP} h54`, '#7d8a99', 6)), `${i + 1}`, () => {
    if (busy || !t[i]) return;
    t = t.map((q, k) => (k === i ? null : q)); c.mem.s = t;   // 눌러서 쏟아 버린다
    c.audio.sample('drop', undefined, { rate: .62 }); c.audio.sample('drop', undefined, { rate: .5, delay: .09 }); paint();     // glug: poured out
  }));
  svg.append(...glass, rect(150, 210, 260, 18, 5, `url(#${id}r)`, { stroke: '#5c401d', 'stroke-width': 2, 'pointer-events': 'none' }), rect(150, 210, 260, 5, 0, 'rgba(255,255,255,.25)', { 'pointer-events': 'none' }));
  const drop = S('path', { d: 'M0 -9 C7 2 8 7 0 11 C-8 7 -7 2 0 -9 z', opacity: 0, 'pointer-events': 'none' });
  c.options.forEach((name, i) => {
    const x = 64 + i * 108;
    const g = S('g', { class: 'dv-bottle' }, rect(x - 48, 0, 96, 138, 0, 'transparent'), S('path', { d: `M${x - 24} 54 q0 -10 10 -12 v-12 h28 v12 q10 2 10 12 v42 q0 8 -8 8 h-32 q-8 0 -8 -8 z`, fill: DYE[name] ?? '#888', stroke: '#33404e', 'stroke-width': 3 }),
      path(`M${x - 16} 60 v32`, 'rgba(255,255,255,.55)', 5), rect(x - 11, 6, 22, 26, 9, '#c4302b', { stroke: '#7a1a17', 'stroke-width': 2 }), text(name, x, 122, 20, '#1e2a44'));
    svg.append(tap(g, name, () => {
      if (busy) return;
      const r = fillTube(t, name);
      if (r.at < 0) return;
      t = r.tubes; c.mem.s = t;
      const tx = TX[r.at]!;
      drop.setAttribute('fill', DYE[name] ?? '#888');
      drop.animate([{ transform: `translate(${x}px, 44px)`, opacity: 1 }, { transform: `translate(${tx}px, ${TOP - 34}px)`, opacity: 1, offset: 0.55 }, { transform: `translate(${tx}px, ${TOP + 70}px)`, opacity: 1 }], { duration: 380, easing: 'ease-in' });
      setTimeout(() => { c.audio.sample('drop', undefined, { rate: [0.84, 0.94, 1.06, 1.19, 1.33][i % 5] }); paint(); }, 340);
      if (!t.includes(null)) { busy = true; setTimeout(() => { busy = false; c.submit(t as string[]); }, 1050); }   // 셋이 다 차면 시약장이 스스로 확인한다
    }));
  });
  svg.append(drop); paint();
  return {
    el,
    wrong() {
      busy = true; liquids.forEach((l) => { l.style.fill = '#6b6350'; }); shake(svg, 5);   // 섞여서 탁해졌다
      c.audio.sample('door-locked', undefined, { db: -5 });
      setTimeout(() => { t = [null, null, null]; c.mem.s = t; paint(); busy = false; }, 850);
    },
    open() { el.classList.add('glow'); c.audio.sample('locker-open'); [1, 1.26, 1.5].forEach((r, i) => c.audio.sample('xylo', undefined, { db: -6, rate: r, delay: i * 0.12 })); return 900; },
  };
}

// ---------- 강당: 조명 조작대 (T5-102) ----------
function lightDesk(c: DeviceCtx): Device {
  const { el, svg, id } = board('lightdesk', D.lights);
  svg.append(S('defs', {}, grad(`${id}d`, [[0, '#474d57'], [1, '#23262c']]), grad(`${id}s`, [[0, '#15171b'], [1, '#2c3037']])));
  svg.append(rect(4, 4, 552, 292, 14, `url(#${id}d)`, { stroke: '#121418', 'stroke-width': 3 }));
  let seq = (c.mem.s as string[] | undefined) ?? [], busy = false;
  // 위: 무대 모형(켠 순서대로 빛이 떨어진다). 아래: 색 단추 넷과 레버
  svg.append(rect(24, 18, 408, 92, 6, '#0d1014'), rect(24, 96, 408, 14, 0, '#1f8a78'));
  const beams = [0, 1, 2, 3].map((i) => { const x = 78 + i * 100, b = S('path', { d: `M${x - 7} 24 h14 l42 78 h-98 z`, fill: '#fff', opacity: 0 }); svg.append(b, S('circle', { cx: x, cy: 24, r: 8, fill: '#5b626c' })); return b; });
  const keys = c.options.map((name, i) => {
    const x = 26 + i * 130, hue = STAGE_COLOR[name] ?? '#fff';
    const lamp = S('circle', { cx: x + 59, cy: 160, r: 30, fill: hue, opacity: .28 }), knob = S('g', { class: 'dv-fader' }, rect(x + 37, 236, 44, 24, 5, '#e6e2d6', { stroke: '#8d8776' }), path(`M${x + 43} 248 h32`, '#8d8776', 2));
    const face = name === '달' ? S('path', { d: `M${x + 68} 138 a25 25 0 1 0 14 38 a22 22 0 0 1 -14 -38 z`, fill: '#2a2418', opacity: .8 }) : S('g');
    const g = S('g', { class: 'dv-lightkey' }, rect(x, 120, 118, 170, 10, `url(#${id}s)`, { stroke: '#0f1115', 'stroke-width': 2 }), rect(x + 55, 204, 8, 66, 4, '#07080a'), lamp, face, text(name, x + 59, 277, 20, '#f1ede2'), knob);
    svg.append(tap(g, name, () => {
      if (busy || seq.includes(name)) return;
      seq = [...seq, name]; c.mem.s = seq; paint();
      c.audio.sample('switch-on', undefined, { db: -3, rate: .92 + seq.length * .06 }); c.audio.sample('fluor', undefined, { db: -14, length: .5 });
      if (seq.length === c.options.length) { busy = true; setTimeout(() => { busy = false; c.submit(seq); }, 700); }
    }));
    return { name, lamp, knob };
  });
  const paint = (): void => {
    for (const k of keys) { const on = seq.includes(k.name); k.lamp.setAttribute('opacity', on ? '1' : '.28'); k.knob.style.transform = on ? 'translateY(-32px)' : ''; }
    beams.forEach((b, i) => { const n = seq[i]; b.setAttribute('fill', STAGE_COLOR[n ?? ''] ?? '#fff'); b.setAttribute('opacity', n ? '.55' : '0'); });
    c.stage?.(seq);
  };
  const reset = (): void => { seq = []; c.mem.s = seq; paint(); };
  el.append((() => { const b = key(D.off, () => { if (!busy && seq.length) { c.audio.sample('switch-off'); reset(); } }); b.classList.replace('go', 'small'); return b; })());
  paint();
  return {
    el, stepBack: true,
    wrong() { busy = true; c.audio.sample('switch-off', undefined, { db: 0 }); shake(svg, 5); setTimeout(() => { reset(); busy = false; }, 420); },
    open() { return 9500; },      // 막이 열리고 곡이 흐르기 시작하는 것을 본 뒤에 편지
  };
}

// ---------- 식당: 빈 식판 (T5-102) ----------
function lunchTray(c: DeviceCtx): Device {
  const { el, svg, id } = board('tray', D.tray);
  let put = (c.mem.s ??= [null, null, null, null, null]) as (string | null)[], hold = '', busy = false;
  svg.append(S('defs', {}, grad(`${id}t`, [[0, '#e8ecef'], [1, '#a9b1b8']]), grad(`${id}w`, [[0, '#8f989f'], [0.3, '#c3cad0'], [1, '#dfe4e8']])));
  svg.append(rect(16, 4, TRAY.w, TRAY.h, 20, `url(#${id}t)`, { stroke: '#7d868e', 'stroke-width': 3 }));
  const food = (name: string, x: number, y: number, k: number): SVGElement => { const g = S('g', { transform: `translate(${x} ${y}) scale(${k})`, 'pointer-events': 'none' }); g.innerHTML = shapesSvg(FOODS[name] ?? []); return g; };
  const wells = TRAY.wells.map(([wx, wy, w, hh], i) => {
    const x = wx + 16, y = wy + 4;
    const slot = S('g', {}), edge = rect(x - w / 2, y - hh / 2, w, hh, 16, `url(#${id}w)`, { stroke: '#8a939b', 'stroke-width': 2.5 });
    svg.append(tap(S('g', { class: 'dv-well' }, edge, slot), `${i + 1}`, () => {
      if (busy) return;
      if (hold) { put = put.map((q, k) => (k === i ? hold : q === hold ? null : q)); hold = ''; c.audio.sample('mug', undefined, { db: -8, rate: 1.25 }); }
      else if (put[i]) { hold = put[i]!; put = put.map((q, k) => (k === i ? null : q)); c.audio.sample('tap', undefined, { db: -6 }); }
      c.mem.s = put; paint();
    }));
    return { slot, edge, x, y, k: wellScale(i) };
  });
  const serve = c.options.map((name, i) => {
    const y = 30 + i * 59, ring = rect(452, y - 28, 100, 56, 10, '#f6f1e2', { stroke: '#b9b19a', 'stroke-width': 2 });
    const g = S('g', { class: 'dv-food' }, ring, food(name, 480, y, .56), text(name, 528, y, 17, '#1e2a44'));
    svg.append(tap(g, name, () => { if (busy) return; hold = hold === name ? '' : name; c.audio.sample('tap', undefined, { db: -6 }); paint(); }));
    return { name, ring, g };
  });
  const go = key(D.serve, () => { if (!busy) c.submit(put.map((q) => q ?? '')); });
  const tip = text(D.trayTip, 226, 272, 17, '#4a453a');
  svg.append(tip);
  const paint = (): void => {
    wells.forEach((w, i) => { const q = put[i]; w.slot.replaceChildren(...(q ? [food(q, w.x, w.y, w.k)] : [])); w.edge.setAttribute('stroke', hold ? '#d08a1e' : '#8a939b'); });
    for (const s of serve) { s.ring.setAttribute('fill', hold === s.name ? '#ffd98a' : '#f6f1e2'); s.g.style.opacity = put.includes(s.name) && hold !== s.name ? '.4' : '1'; }
    go.hidden = put.includes(null); tip.setAttribute('opacity', go.hidden ? '1' : '0');      // 다 담으면 안내 자리에 단추가 나온다
  };
  el.append(go); go.classList.add('low'); paint();
  return {
    el,
    wrong() {      // 와르르: 식판을 떨어뜨렸다(서버 noise 가 온 층에 들린다)
      busy = true; shake(svg, 9); c.audio.sample('slam', undefined, { db: -2, rate: 1.5 }); c.audio.sample('mug', undefined, { db: -2, rate: .8, delay: .12 }); c.audio.sample('mug', undefined, { db: -5, rate: 1.1, delay: .3 });
      setTimeout(() => { put = [null, null, null, null, null]; hold = ''; c.mem.s = put; paint(); busy = false; }, 520);
    },
    open() { c.audio.sample('paper', undefined, { delay: .25 }); c.audio.sample('mug', undefined, { db: -6 }); return 700; },
  };
}

// ---------- 물리실: 회로 ----------
function circuit(c: DeviceCtx): Device {
  const W = 1120, H = 600, el = document.createElement('div'), cv = document.createElement('canvas');
  el.className = 'dv circuit'; cv.width = W; cv.height = H; cv.setAttribute('role', 'group'); cv.setAttribute('aria-label', D.circuit); el.append(cv);
  const g = cv.getContext('2d')!;
  let seq = (c.mem.s as string[] | undefined) ?? [], busy = false, dark = false;
  let spots: { id: string; x: number; y: number }[] = [];
  const dot = (x: number, y: number, r: number, fill: string): void => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const paint = (): void => {
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2f7a50'); bg.addColorStop(1, '#1d5637');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let y = 20; y < H; y += 28) for (let x = 20; x < W; x += 28) dot(x, y, 3, 'rgba(255,255,255,.05)');
    for (const [x, y] of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26]] as const) { dot(x, y, 13, '#c9a24a'); g.fillStyle = '#5f4413'; g.fillRect(x - 8, y - 2, 16, 4); }
    spots = drawCircuit(g, 90, 40, 940, 520, { ink: '#f3ecd2', labels: true, closed: new Set(dark ? [] : seq), live: '#ffd24a' });
    for (const q of spots) {
      const at = seq.indexOf(q.id);
      g.lineWidth = 5; g.strokeStyle = at >= 0 ? '#ffd24a' : 'rgba(243,236,210,.4)'; g.setLineDash(at >= 0 ? [] : [10, 10]);
      g.beginPath(); g.ellipse(q.x, q.y - 16, 92, 38, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      if (at < 0) continue;
      dot(q.x - 88, q.y - 46, 24, '#ffd24a');
      g.fillStyle = '#3d2c08'; g.font = "800 32px 'Sehwa Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(at + 1), q.x - 88, q.y - 45);   // 몇 번째로 닫았나
    }
  };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (busy) return;
    const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H;
    const hit = spots.map((q) => ({ q, d: Math.hypot(q.x - x, (q.y - 8 - y) * 1.5) })).sort((a, k) => a.d - k.d)[0];
    if (!hit || hit.d > 130) return;
    const on = !seq.includes(hit.q.id);
    seq = on ? [...seq, hit.q.id] : seq.filter((q) => q !== hit.q.id); c.mem.s = seq;
    c.audio.sample(on ? 'switch-on' : 'switch-off', undefined, { db: -2 }); paint();
    if (seq.length === c.options.length) { busy = true; setTimeout(() => { busy = false; c.submit(seq); }, 750); }
  });
  paint(); void document.fonts?.load("800 32px 'Sehwa Sans'", 'S1').then(paint, () => {});
  return {
    el,
    wrong() {   // 퓨즈가 나가듯 깜빡이다 다 열린다
      busy = true; let k = 0;
      c.audio.sample('switch-off', undefined, { rate: 0.7 }); shake(cv, 5);
      const t = setInterval(() => { dark = k % 2 === 0; paint(); if (++k > 5) { clearInterval(t); dark = false; seq = []; c.mem.s = seq; paint(); busy = false; } }, 110);
    },
    open() { c.audio.sample('ding', undefined, { db: -8 }); el.classList.add('bright'); return 800; },
  };
}

// ---------- 두 교실: 벽 스위치 ----------
export interface WallCtx { audio: GameAudio; here: string; there: string; press(): void; now(): number }
export function wallSwitch(c: WallCtx): Device {
  const { el, svg, id } = board('wall', D.wall);
  svg.append(S('defs', {}, grad(`${id}p`, [[0, '#fbfaf5'], [1, '#d9d5c8']]), grad(`${id}r`, [[0, '#ffffff'], [1, '#c9c4b6']])));
  svg.append(rect(176, 18, 208, 264, 16, `url(#${id}p)`, { stroke: '#a49e8c', 'stroke-width': 3 }), ...[34, 266].map((y) => S('circle', { cx: 280, cy: y, r: 6, fill: '#a9a392' })));
  const lamp = (x: number, name: string): SVGElement => { const l = S('circle', { cx: x, cy: 118, r: 34, class: 'dv-lamp' }); svg.append(S('circle', { cx: x, cy: 118, r: 42, fill: '#2b2f36' }), l, text(name, x, 186, 26, '#1e2a44')); return l; };
  const mine = lamp(88, c.here), theirs = lamp(472, c.there);
  const ring = rect(206, 56, 148, 188, 18, 'none', { stroke: '#ffb43a', 'stroke-width': 9, pathLength: 100, 'stroke-dasharray': '0 100' });
  const rock = S('g', { class: 'dv-rocker' }, rect(216, 66, 128, 168, 12, `url(#${id}r)`, { stroke: '#8f8978', 'stroke-width': 3 }), path('M280 92 v34', '#c4302b', 9), S('circle', { cx: 280, cy: 196, r: 15, fill: 'none', stroke: '#6b665a', 'stroke-width': 7 }));
  svg.append(ring, tap(rock, D.wall, () => { rock.classList.add('on'); c.audio.sample('switch-on'); c.press(); }));
  let until = 0, timer = 0, span = 1;   // span = 기다리는 시간 전체(ms): 신호가 처음 왔을 때 남은 시간
  const step = (): void => {
    const left = until - c.now();
    ring.setAttribute('stroke-dasharray', `${Math.max(0, Math.min(100, left / span * 100))} 100`);
    if (left <= 0 || !el.isConnected) { clearInterval(timer); timer = 0; }
  };
  return {
    el,
    sync(rooms, u) {
      mine.classList.toggle('lit', rooms.includes('here')); theirs.classList.toggle('lit', rooms.includes('there'));
      if (!rooms.includes('here')) rock.classList.remove('on');
      if (u !== until) span = Math.max(1, u - c.now());
      until = u; clearInterval(timer); timer = 0;
      if (u) { timer = window.setInterval(step, 50); step(); } else ring.setAttribute('stroke-dasharray', '0 100');
    },
    wrong() { c.audio.sample('switch-off'); rock.classList.remove('on'); },
    open() { clearInterval(timer); for (const e of [mine, theirs]) e.classList.add('lit'); rock.classList.add('on'); c.audio.sample('ding', undefined, { db: -8 }); return 800; },
  };
}

/** 퍼즐 id → 장치. 없는 퍼즐은 예전 답 칸(puzzle.ts)을 쓴다 */
export const DEVICES: Readonly<Record<string, (c: DeviceCtx) => Device>> = {
  'p-5f-locker': padlock, 'p-2f-keybox': keypad, 'p-1f-library': cards, 'p-6f-cafe': safe, 'p-4f-piano': piano, 'p-1f-indicator': tubes, 'p-b1-circuit': circuit,
  'p-4f-hall': lightDesk, 'p-2f-tray': lunchTray,
};
