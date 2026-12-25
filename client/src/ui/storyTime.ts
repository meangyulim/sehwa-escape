// 스토리 시간(T5-125, 12/25 선생님: "중간중간 스토리 뜰 때 스토리만 볼 수 있게 읽을 수 밖에 없게", "스토리를 보여주는 타이밍이 있어야할듯").
// 문제를 푼 순간 조원 모두에게 같은 때 그림 한 장이 화면 가득 뜬다. 닫는 단추가 없고, 그동안 걷기도 단추도 쉰다. 다 읽을 만큼 지나면 저절로 닫히고 노트에서 다시 볼 수 있다.
// 언제 무엇이 떠서 언제 닫히는지는 서버가 정한다(S story, server/src/tell.ts). 전에는 걷는 중에 왼쪽 위에 작게 떠서(T5-106) 지나치기 쉬웠다.
// 화면에 댄 엄지는 아래 조작 자리에도 넘긴다: 조이스틱을 잡고 기다리면 닫히는 순간 그대로 걷는다(press.ts).
import { RULES } from '@sehwa/shared/constants';
import { LIST } from '@sehwa/shared/story';
import type { GameAudio } from '../audio/gameAudio';
import story from '../../../data/story.json';
import { appear } from './appear';
import { checkMark, penSound } from './check';
import { keyArt, mark, rich, roster, storyImage } from './notebook';
import { dropPaper, onTapThrough } from './press';
import { momentOf } from './storyScenes';
import './storyTime.css';

/** 이보다 적게(ms) 남았으면 띄우지 않는다(끝나갈 때 다시 붙었다) */
const SHORT_MS = 1500;
/** S story 의 서버 시각들 → 지금부터 몇 ms 뒤에 떠서 얼마 동안 있는가. 기기의 시계는 쓰지 않는다 */
export function tellSpan(m: { ts: number; at: number; until: number }): { wait: number; hold: number } | null {
  const wait = Math.max(0, m.at - m.ts), hold = m.until - Math.max(m.at, m.ts);
  return hold >= SHORT_MS ? { wait, hold } : null;
}

export interface StoryTimeOpts {
  root: HTMLElement; audio: GameAudio; signal: AbortSignal;
  mates(): readonly string[];
  /** 이 문제로 열쇠 조각을 얻었으면 지금까지 모은 조각들 */
  keys(puzzle: string): readonly string[] | null;
  allKeys(): readonly string[];
  /** 초승달이 누군지 이미 안다 */
  found(): boolean;
  /** 떴다 / 닫혔다 */
  on(id: string): void; off(id: string): void;
}

export function createStoryTime(o: StoryTimeOpts) {
  let cur: { id: string; from: number; to: number } | null = null, el: HTMLElement | null = null, bar: HTMLElement | null = null, kept = false, closedAt = -Infinity;
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  function close() {
    const e = el, id = cur?.id; el = bar = cur = null;
    for (const t of timers) clearTimeout(t); timers.clear();
    if (!e) return;
    closedAt = performance.now();
    document.body.classList.remove('reading'); e.classList.remove('on'); dropPaper(e, 450);
    if (id) o.off(id);
  }
  o.signal.addEventListener('abort', () => { cur = null; for (const t of timers) clearTimeout(t); el?.remove(); el = null; document.body.classList.remove('reading'); }, { once: true });
  // 글쇠도 쉰다. 걷는 글쇠를 누른 채 기다리면 닫힌 뒤 이어지는 반복 신호로 그대로 걷는다
  addEventListener('keydown', (e) => { if (!el || kept || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true, signal: o.signal });

  /** 문제 하나의 그림: 때와 곳, 글, 혼잣말, 얻은 것 */
  function picture(id: string): { pic: HTMLElement; side: (HTMLElement | null)[] } | null {
    const m = momentOf(id);
    if (!m?.art) return null;
    const pic = m.art === 'roster' ? roster(o.mates()) : m.art === 'moon' ? h('span', 'st-moon') : Object.assign(document.createElement('img'), { src: storyImage(m.art), alt: '', draggable: false });
    if (m.art === 'moon') pic.append(mark('moon'));
    const keys = o.keys(id), max = RULES.KEYS_TO_WIN, n = keys ? new Set(keys).size : 0;
    o.audio.sample('found', undefined, { delay: .15 });
    return { pic, side: [m.era ? h('small', 'st-era', m.era) : null, h('b', '', m.title ?? ''), rich(h('span', 'st-text'), m.text ?? ''), m.say ? h('span', 'st-say', m.say) : null,
      keys ? h('span', 'st-gain', `＋ ${story.cover.key.replace('{n}', String(Math.min(n, max))).replace('{max}', String(max))}`) : null, m.gain ? h('span', 'st-gain', `＋ ${m.gain}`) : null] };
  }
  /** 열쇠 셋이 모였다(T5-103): 조각에 새겨진 글이 이어지고, 오늘 밤 명단에서 조원 이름에는 모두 표가 되는데 초승달 줄만 비어 있다. 다른 결말이 있다고는 말하지 않는다 */
  function list(): { pic: HTMLElement; side: (HTMLElement | null)[] } {
    const S = story.oneMore, mates = o.mates(), doc = h('div', `nb-doc by-moon st-list${mates.length > 4 ? ' two' : ''}`), say = o.found() ? S.sayFound : S.say;
    doc.append(h('h4', '', S.title));
    const row = (cls: string) => { const r = h('p', `st-row${cls}`), b = h('span', 'mr-box'); r.append(b); doc.append(r); return { r, b }; };
    const rows = mates.map((name) => { const { r, b } = row(''); r.append(h('span', '', name)); return b; }), moon = row(' moon');
    moon.r.append(mark('moon'));
    const key = h('span', 'st-key'), one = h('span', 'st-say one', say[0]), two = h('span', 'st-say two', say[1]); key.append(keyArt(o.allKeys()));
    o.audio.sample('piece');
    const step = Math.min(300, 1500 / Math.max(1, rows.length)), at = 900 + rows.length * step + 350;
    rows.forEach((b, i) => later(900 + i * step, () => { b.append(checkMark(true)); penSound(o.audio); }));
    later(at, () => { doc.classList.add('blank'); one.classList.add('on'); }); later(at + 1500, () => two.classList.add('on'));
    return { pic: doc, side: [key, one, two] };
  }
  function open(id: string) {
    const made = id === LIST ? list() : picture(id);
    if (!made) { cur = null; return; }
    const e = h('section', performance.now() - closedAt < 600 ? 'st next' : 'st'), page = h('div', 'st-page paper'), fig = h('div', 'st-pic'), side = h('div', 'st-side');
    e.setAttribute('role', 'status'); e.dataset.id = id;
    fig.append(made.pic); for (const s of made.side) if (s) side.append(s);
    bar = h('i', 'st-left'); page.append(fig, side, bar); e.append(page, h('p', 'st-note', story.cover.together));
    onTapThrough(e, () => undefined);
    o.audio.sample('paper', undefined, { db: -6 });
    o.root.append(e); el = e; document.body.classList.add('reading');
    appear(e);
    o.on(id);
  }
  /** 매 프레임(일시정지 동안에는 부르지 않는다) */
  function step(now = performance.now()) {
    if (!cur) return;
    if (!el) { if (now >= cur.from) open(cur.id); return; }
    if (kept) return;
    if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, (now - cur.from) / (cur.to - cur.from))).toFixed(4)})`;
    if (now >= cur.to) close();
  }
  return {
    /** S story 가 왔다. 같은 그림이면 시각만 고친다(일시정지가 끝났다) */
    show(m: { id: string; ts: number; at: number; until: number }) {
      const s = tellSpan(m), now = performance.now();
      if (!s) return;
      if (cur?.id === m.id) { if (!el) cur.from = now + s.wait; cur.to = now + s.wait + s.hold; return; }
      close(); cur = { id: m.id, from: now + s.wait, to: now + s.wait + s.hold };
      const art = momentOf(m.id)?.art; if (art && !['roster', 'moon'].includes(art)) new Image().src = storyImage(art);      // 뜨기 전에 받아 둔다
    },
    step,
    /** 떠 있다 */
    get open() { return !!el; },
    /** 떠 있거나 곧 뜬다 */
    get busy() { return !!cur; },
    get id() { return cur?.id ?? null; },
    clear: close,
    /** '스토리만 보기'에서 편지(노트)나 지도를 편 동안 비켜 둔다 */
    aside(on: boolean) { if (kept) el?.classList.toggle('aside', on); },
    /** 저절로 닫히지 않는다: '스토리만 보기'(T5-112)는 읽는 사람이 넘긴다 */
    keep() { kept = true; },
  };
}
export type StoryTime = ReturnType<typeof createStoryTime>;
