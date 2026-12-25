// 거울 앞에서(T5-118, 12/25 선생님: "틴트 사복후드 귀걸이 말고도 그냥 간단하게 커스터마이징하고 그걸 볼 수 있게 하는 준비 단계를 가질까 대기실에서").
// 방에 들어가면 한 번 저절로 열린다. 왼쪽 거울에 내 학생(밀면 돈다), 오른쪽에 머리 모양·머리 색·소품·겉옷과 틴트·귀걸이. 수업이 시작되면 저절로 닫힌다.
// 모습(look)은 보기에만, 규칙이 있는 것(틴트·후드·귀걸이)은 지금까지처럼 style. 누르면 바로 보이고 서버에도 바로 간다(곧 수업이 시작돼도 마지막에 고른 것이 남는다). 친구들에게는 서버가 모아서 알린다.
import { SCORE } from '@sehwa/shared/constants';
import { packLook, readLook, type Look } from '@sehwa/shared/look';
import { STYLE_BIT, STYLE_MASK, type C2S } from '@sehwa/shared/protocol';
import lines from '../../../data/lines.json';
import { HAIR_SWATCH, HOOD_SWATCH } from './dressColors';
import type { MirrorView } from './mirror3d';
import { onPress } from './press';
import './dress.css';

const D = lines.ui.dress, S = lines.ui.style;
const KEEP = 'sehwa.look';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export interface DressOpts {
  root: HTMLElement;
  signal: AbortSignal;
  send(m: C2S): void;
  /** 서버가 아는 내 모습·멋·조 */
  mine(): { look: Look; chosen: boolean; style: number; team: number };
  /** 열리고 닫힐 때(혼자 하기는 닫을 때까지 시작을 미룬다) */
  onChange?(open: boolean): void;
}
/** 겉옷 칸: 0 = 교복, 1~3 = 후드 세 색 */
export const wearOf = (look: Look, style: number): number => (style & STYLE_BIT.HOOD ? 1 + look.hoodie : 0);
export function withWear(look: Look, style: number, at: number): { look: Look; style: number } {
  return at > 0 ? { look: { ...look, hoodie: (at - 1) as Look['hoodie'] }, style: style | STYLE_BIT.HOOD } : { look, style: style & ~STYLE_BIT.HOOD };
}
/** 대기실의 한 줄: 지금 고른 것. 고른 것이 없는 소품은 적지 않는다 */
export function summary(look: Look, style: number): string {
  const w = wearOf(look, style);
  return [D.hair.of[look.hair], look.deco ? D.deco.of[look.deco] : '', w ? D.wear.of[w] : '', style & STYLE_BIT.TINT ? S.tint : '', style & STYLE_BIT.EARRING ? S.earring : ''].filter(Boolean).join(' · ');
}

export function createDress(o: DressOpts) {
  let look = o.mine().look, style = o.mine().style & STYLE_MASK, touched = -Infinity, sentLook = -1, sentStyle = -1, again = 0, view: MirrorView | null = null, box: HTMLElement | null = null, off: AbortController | null = null;
  // 새 수업에 새로 들어왔는데(서버가 내 모습을 모른다) 이 탭에서 고른 적이 있으면 그 모습으로
  const kept = (() => { try { return readLook(Number(sessionStorage.getItem(KEEP) ?? NaN)); } catch { return null; } })();
  if (kept && !o.mine().chosen) { look = kept; o.send({ t: 'look', look: packLook(kept) }); }

  const flush = (): void => {
    const n = packLook(look);
    if (n !== sentLook) { sentLook = n; o.send({ t: 'look', look: n }); try { sessionStorage.setItem(KEEP, String(n)); } catch { /* 사생활 보호 모드 */ } }
    if (style !== sentStyle) { sentStyle = style; o.send({ t: 'style', style }); }
  };
  function change(next: { look: Look; style: number }): void {
    if (sentLook < 0) sentLook = o.mine().chosen ? packLook(o.mine().look) : -1;
    if (sentStyle < 0) sentStyle = o.mine().style & STYLE_MASK;
    look = next.look; style = next.style; touched = performance.now(); again = 0;
    flush(); paint();
  }
  let paint = (): void => { /* 닫혀 있다 */ };

  function open(): void {
    if (box) return;
    off = new AbortController(); const { signal } = off;
    box = el('div', 'dress-back'); const sheet = el('section', 'paper dress'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', D.title);
    // ---- 거울 ----
    const glass = el('div', 'dr-glass wait'), note = el('small', '', D.wait);
    glass.append(note);
    glass.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      let x = e.clientX; const id = e.pointerId, drag = new AbortController(), opt = { signal: drag.signal };
      try { glass.setPointerCapture(id); } catch { /* 이미 뗐다 */ }
      glass.addEventListener('pointermove', (m) => { if (m.pointerId !== id) return; view?.turn(m.clientX - x); x = m.clientX; }, opt);
      for (const t of ['pointerup', 'pointercancel'] as const) glass.addEventListener(t, (u) => { if (u.pointerId === id) drag.abort(); }, opt);
    }, { signal });
    // ---- 고르는 칸 ----
    const side = el('div', 'dr-side'), head = el('div', 'dr-head'), done = el('button', 'key amber', D.done); done.type = 'button'; done.dataset.sfx = 'paper'; onPress(done, close);
    const words = el('div'); words.append(el('h3', '', D.title), el('small', '', D.auto)); head.append(words, done); side.append(head);
    const painters: (() => void)[] = [];
    const row = (name: string, labels: readonly string[], at: () => number, pick: (i: number) => void, face: (b: HTMLElement, i: number) => void): HTMLElement => {
      const r = el('div', 'dr-row'), opts = el('div', 'dr-opts'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', name);
      const all = labels.map((t, i) => { const b = el('button', 'dr-o'); b.type = 'button'; b.setAttribute('aria-label', t); b.dataset.sfx = 'paper'; face(b, i); onPress(b, () => { if (at() !== i) pick(i); }); opts.append(b); return b; });
      painters.push(() => all.forEach((b, i) => b.setAttribute('aria-pressed', String(at() === i))));
      r.append(el('b', '', name), opts); side.append(r);
      return opts;
    };
    const word = (of: readonly string[]) => (b: HTMLElement, i: number): void => { b.textContent = of[i]!; };
    const dot = (color: string): HTMLElement => { const i = el('i'); i.style.background = color; return i; };
    row(D.hair.label, D.hair.of, () => look.hair, (i) => change({ look: { ...look, hair: i as Look['hair'] }, style }), word(D.hair.of));
    const toned = row(D.tone.label, D.tone.of, () => look.tone, (i) => change({ look: { ...look, tone: i as Look['tone'] }, style }), (b, i) => { b.classList.add('dr-dot'); b.append(dot(HAIR_SWATCH[i]!)); }), toneName = el('em');
    toned.append(toneName); painters.push(() => { toneName.textContent = D.tone.of[look.tone]!; });      // 점만으로는 무슨 색인지 헷갈린다
    row(D.deco.label, D.deco.of, () => look.deco, (i) => change({ look: { ...look, deco: i as Look['deco'] }, style }), word(D.deco.of));
    row(D.wear.label, D.wear.of, () => wearOf(look, style), (i) => change(withWear(look, style, i)), (b, i) => { if (i) b.append(dot(HOOD_SWATCH[i - 1]!), D.wear.short); else b.textContent = D.wear.of[0]!; });
    // 규칙이 있는 둘: 무엇이 좋고 무엇이 위험한지 같이 적는다
    const rules = el('div', 'dr-rules');
    for (const [bit, text, tag] of [[STYLE_BIT.TINT, S.tint, S.tintTag], [STYLE_BIT.EARRING, S.earring, S.earringTag]] as const) {
      const b = el('button', 'sty-toggle dr-check'); b.type = 'button'; b.dataset.sfx = 'paper'; const w = el('span', '', text); b.append(w, el('small', '', tag));
      onPress(b, () => change({ look, style: style ^ bit })); painters.push(() => b.setAttribute('aria-pressed', String((style & bit) !== 0))); rules.append(b);
    }
    const gain = el('p', 'dr-gain'); gain.append(el('i', 'sty-star', '★'), S.gain.replace('{score}', String(SCORE.STYLE))); rules.append(gain); side.append(rules);
    sheet.append(glass, side); box.append(sheet); o.root.append(box);
    const mirror = (): void => { view?.show({ look, style, team: Math.max(1, o.mine().team) }); };
    paint = () => { painters.forEach((f) => f()); mirror(); };
    painters.forEach((f) => f());
    // 그림은 게임 코드와 함께 온다(대기실이 이미 받고 있다). 그동안 고르는 것은 된다
    void import('./mirror3d').then(({ createMirror }) => {
      if (signal.aborted) return;
      if (view?.lost) drop();
      view ??= createMirror();
      if (!view) { note.textContent = D.none; glass.classList.add('blind'); return; }
      glass.prepend(view.canvas); mirror(); view.wake(); note.textContent = D.turn; requestAnimationFrame(() => glass.classList.remove('wait'));
      const ro = new ResizeObserver(() => view?.fit()); ro.observe(glass); signal.addEventListener('abort', () => ro.disconnect(), { once: true });
    }).catch(() => { note.textContent = D.none; glass.classList.add('blind'); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); }, { signal });
    requestAnimationFrame(() => box?.classList.add('on')); o.onChange?.(true);
  }
  function close(): void {
    if (!box) return;
    const b = box; box = null; off?.abort(); off = null; paint = () => { /* 닫혀 있다 */ };
    b.classList.remove('on'); view?.rest(); setTimeout(() => b.remove(), 180);
    if (!o.signal.aborted) o.onChange?.(false);
  }
  function drop(): void { const v = view; view = null; v?.dispose(); }
  o.signal.addEventListener('abort', () => { close(); drop(); }, { once: true });

  return {
    open, close,
    /** 수업이 시작됐다: 닫고, 거울의 그리개도 돌려준다(밤에는 게임만 그린다) */
    leave(): void { close(); if (view) setTimeout(drop, 220); },
    get isOpen() { return box !== null; },
    /** 지금 고른 모습(서버의 답보다 앞선다) */
    get now() { return { look, style }; },
    /** 명단이 왔다. 손을 멈춘 지 한참인데 서버가 아는 것이 내가 고른 것과 다르면(보내는 사이 와이파이가 끊겼다) 다시 보내 보고, 그래도 다르면 서버가 아는 것으로 맞춘다 */
    sync(): void {
      if (performance.now() - touched < 4000) return;
      const m = o.mine(), theirs = m.chosen ? packLook(m.look) : -1, worn = m.style & STYLE_MASK;
      if (again < 2 && ((sentLook >= 0 && sentLook !== theirs) || (sentStyle >= 0 && sentStyle !== worn))) { again++; touched = performance.now(); sentLook = theirs; sentStyle = worn; flush(); return; }
      if (m.chosen) look = m.look;
      style = worn; sentLook = theirs; sentStyle = style; paint();
    },
  };
}
export type Dress = ReturnType<typeof createDress>;
