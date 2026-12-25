// 조원이 찾은 단서 한 장(T5-106): 찾은 사람은 이미 봤으니 나머지 조원에게. 누를 것이 없고, 걸으면서 보고, 저절로 노트로 들어간다. 쫓기거나 다른 종이를 펴면 거두었다가 끝난 뒤에(night.ts 가 정한다).
// 조이스틱 자리에 겹치므로 엄지로 밀면 그대로 걷는다(press.ts). 문제를 푼 순간의 그림은 여기가 아니라 화면 가득 뜬다(storyTime.ts, T5-125).
import type { GameAudio } from '../audio/gameAudio';
import type { ClueCard } from '@sehwa/shared/types';
import story from '../../../data/story.json';
import { clueCanvas, rich } from './notebook';
import { dropPaper, onTapThrough } from './press';
import { momentOf } from './storyScenes';
import './moment.css';

/** 그림이 머무는 시간(s): 짧은 글은 5초, 길면 읽을 만큼 더 */
export const holdFor = (letters: number): number => Math.min(9, Math.max(5, 3 + letters / 10));
/** 밀린 그림은 이만큼만 차례로 보여 준다(더 앞의 것은 노트에 있다). 이보다 덜 읽었을 때 거둔 그림은 나중에 다시 */
const KEEP = 2, UNREAD = .45;

/** say = 그림이 없는 문제(회로판)를 푼 뒤의 말 한마디 */
export type MomentItem = { kind: 'say'; puzzle: string; text: string } | { kind: 'clue'; id: string; name: string; card: ClueCard };
/** 보여 줄 그림의 차례(화면이 없는 순수 상태) */
export class MomentQueue {
  private q: MomentItem[] = [];
  get size(): number { return this.q.length; }
  clear(): void { this.q = []; }
  /** 푼 문제. 그 문제의 단서는 이제 쓸 데가 없으니 알리지 않는다 */
  solved(puzzle: string, say?: string): void { this.q = this.q.filter((i) => !(i.kind === 'clue' && i.id === puzzle)); if (say) this.q.push({ kind: 'say', puzzle, text: say }); }
  clue(id: string, name: string, card: ClueCard): void { if (!this.q.some((i) => i.kind === 'clue' && i.id === id)) this.q.push({ kind: 'clue', id, name, card }); }
  next(): MomentItem | null { if (this.q.length > KEEP) this.q.splice(0, this.q.length - KEEP); return this.q.shift() ?? null; }
  /** 중간에 거둔 그림: 아직 다 못 읽었으면 맨 앞으로 되돌린다 */
  back(item: MomentItem, left: number, whole: number): void { if (left > whole * UNREAD) this.q.unshift(item); }
}
export interface MomentOpts {
  root: HTMLElement;
  audio: GameAudio;
  signal: AbortSignal;
  speak(text: string): void;
  /** 단서를 눌렀다: 노트의 할 일 쪽을 편다 */
  open(): void;
}

export function createMoments(o: MomentOpts) {
  const queue = new MomentQueue();
  let el: HTMLElement | null = null, left = 0, cur: MomentItem | null = null, whole = 0, kept = false;
  function close() {
    const e = el; el = null; left = 0; cur = null;
    if (!e) return;
    e.classList.remove('on'); dropPaper(e, 500);
  }
  o.signal.addEventListener('abort', () => { queue.clear(); el?.remove(); el = null; }, { once: true });

  const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  /** 떠 있던 그림을 거둔다(종이를 폈다·쫓긴다·잡혔다). 덜 읽었으면 끝난 뒤에 다시 */
  function aside() { if (!el) return; if (cur) queue.back(cur, left, whole); close(); }
  function show(q: MomentItem) {
    cur = q;
    if (q.kind === 'say') { o.speak(q.text); left = 0.4; return; }
    o.audio.sample('paper', undefined, { db: -6 });
    const title = `${story.cover.found}: ${q.name}`, text = story.cover.foundText;
    const box = h('button', 'mo paper') as HTMLButtonElement, side = h('span', 'mo-side'), fig = h('span', 'mo-pic');
    box.type = 'button'; box.dataset.sfx = 'paper'; box.setAttribute('aria-live', 'polite');
    fig.append(clueCanvas(q.card.kind, q.card)); side.append(h('b', '', title), rich(h('span', 'mo-text'), text)); box.append(fig, side);
    onTapThrough(box, () => { close(); o.open(); });
    o.root.append(box); requestAnimationFrame(() => box.classList.add('on'));
    el = box; left = whole = holdFor((title + text).replace(/\s/g, '').length);
  }
  return {
    /** 조가 문제를 풀었다: 그 단서는 거두고, 그림이 없는 문제면 말 한마디 */
    solved(puzzle: string) { if (cur?.kind === 'clue' && cur.id === puzzle) close(); const m = momentOf(puzzle); queue.solved(puzzle, m && !m.art ? m.say : undefined); },
    /** 조원이 단서를 찾았다 */
    clue(id: string, name: string, c: ClueCard) { queue.clue(id, name, c); },
    /** 매 프레임. stay = 떠 있어도 된다(쫓기지 않고, 펴 둔 종이도 장면도 없다). start = 새로 띄워도 된다(지금 누가 말하고 있지 않다) */
    step(dt: number, stay: boolean, start = stay) {
      if (!stay) aside();
      if (left > 0) { if (!kept || !el) left -= dt; if (left <= 0) close(); return; }
      cur = null;
      if (!stay || !start) return;
      const q = queue.next(); if (q) show(q);
    },
    aside,
    /** 화면에 떠 있다 */
    get open() { return !!el; },
    /** 떠 있거나, 곧 뜰 것이 있다: 다른 안내는 그 뒤에 */
    get busy() { return !!el || queue.size > 0; },
    clear() { queue.clear(); close(); },
    /** 저절로 들어가지 않는다: '스토리만 보기'(T5-112)와 화면 시험(tools/card-check.ts) */
    keep() { kept = true; },
  };
}
export type Moments = ReturnType<typeof createMoments>;
