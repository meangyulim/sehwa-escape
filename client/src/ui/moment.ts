// 푼 순간의 그림 한 장(T5-106, 12/24 선생님: "문제풀면 다같이 쪽지와 정보들이 뜨게 해야할듯 한명만 뜨면 스토리를 몰라").
// 전에는 푼 사람에게만 종이 석 장이 떴고 조원은 알림 한 줄(3초)뿐이었다. 이제 조원 모두에게 같은 순간 그림 한 장과 한 문장이 뜬다. 누를 것이 없고, 걸으면서 보고, 저절로 노트로 들어간다.
// 한 명이 찾은 단서도 같은 자리에 뜬다(찾은 사람은 이미 봤으니 나머지 조원에게). 쫓기거나 다른 종이를 펴면 거두었다가 끝난 뒤에(night.ts 가 정한다). 조이스틱 자리에 겹치므로 엄지로 밀면 그대로 걷는다(press.ts).
import type { GameAudio } from '../audio/gameAudio';
import { RULES } from '@sehwa/shared/constants';
import type { ClueCard } from '@sehwa/shared/types';
import story from '../../../data/story.json';
import { clueCanvas, keyArt, mark, rich, roster, storyImage } from './notebook';
import { dropPaper, onTapThrough } from './press';
import { momentOf } from './storyScenes';
import './moment.css';

/** 그림이 머무는 시간(s): 짧은 글은 5초, 길면 읽을 만큼 더 */
export const holdFor = (letters: number): number => Math.min(9, Math.max(5, 3 + letters / 10));
/** 밀린 그림은 이만큼만 차례로 보여 준다(더 앞의 것은 노트에 있다). 이보다 덜 읽었을 때 거둔 그림은 나중에 다시 */
const KEEP = 2, UNREAD = .45;
/** 폰(높이 620px 이하): 혼잣말을 화면 아래 자막 대신 그림 안에 적는다. 자막이 그림 위에 겹쳤다 */
const SMALL = 620;

export type MomentItem = { kind: 'solved'; puzzle: string; keys: readonly string[] | null } | { kind: 'clue'; id: string; name: string; card: ClueCard };
/** 보여 줄 그림의 차례(화면이 없는 순수 상태) */
export class MomentQueue {
  private q: MomentItem[] = [];
  get size(): number { return this.q.length; }
  clear(): void { this.q = []; }
  /** 푼 문제. 그 문제의 단서는 이제 쓸 데가 없으니 알리지 않는다 */
  solved(puzzle: string, keys: readonly string[] | null): void { this.q = this.q.filter((i) => !(i.kind === 'clue' && i.id === puzzle)); this.q.push({ kind: 'solved', puzzle, keys }); }
  clue(id: string, name: string, card: ClueCard): void { if (!this.q.some((i) => i.kind === 'clue' && i.id === id)) this.q.push({ kind: 'clue', id, name, card }); }
  next(): MomentItem | null { if (this.q.length > KEEP) this.q.splice(0, this.q.length - KEEP); return this.q.shift() ?? null; }
  /** 중간에 거둔 그림: 아직 다 못 읽었으면 맨 앞으로 되돌린다 */
  back(item: MomentItem, left: number, whole: number): void { if (left > whole * UNREAD) this.q.unshift(item); }
}
export interface MomentOpts {
  root: HTMLElement;
  audio: GameAudio;
  signal: AbortSignal;
  mates(): readonly string[];
  speak(text: string): void;
  /** 그림을 눌렀다: 노트의 그 장면을 편다. scene null = 할 일 쪽(단서) */
  open(scene: string | null): void;
}

export function createMoments(o: MomentOpts) {
  const queue = new MomentQueue();
  let el: HTMLElement | null = null, left = 0, sayAt = 0, say = '', cur: MomentItem | null = null, whole = 0, kept = false;
  function close() {
    const e = el; el = null; left = 0; cur = null;
    if (!e) return;
    e.classList.remove('on'); dropPaper(e, 500);
  }
  o.signal.addEventListener('abort', () => { queue.clear(); el?.remove(); el = null; }, { once: true });

  const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  /** 떠 있던 그림을 거둔다(종이를 폈다·쫓긴다·잡혔다). 덜 읽었으면 끝난 뒤에 다시 */
  function aside() { if (!el) return; if (cur) queue.back(cur, left, whole); close(); sayAt = 0; say = ''; }
  function card(pic: HTMLElement, title: string, text: string, extra: (Node | null)[], scene: string | null, era = '') {
    const box = h('button', 'mo paper') as HTMLButtonElement, side = h('span', 'mo-side'), fig = h('span', 'mo-pic');
    box.type = 'button'; box.dataset.sfx = 'paper'; box.setAttribute('aria-live', 'polite');
    fig.append(pic); if (era) side.append(h('small', 'mo-era', era)); side.append(h('b', '', title), rich(h('span', 'mo-text'), text)); for (const e of extra) if (e) side.append(e);
    box.append(fig, side); const inside = kept || innerHeight <= SMALL ? say : ''; if (inside) { box.append(h('span', 'mo-say', inside)); sayAt = 0; say = ''; }
    onTapThrough(box, () => { close(); o.open(scene); });
    o.root.append(box); requestAnimationFrame(() => box.classList.add('on'));
    el = box; left = whole = holdFor((title + text + inside).replace(/\s/g, '').length);
  }
  function show(q: MomentItem) {
    cur = q;
    if (q.kind === 'clue') {
      o.audio.sample('paper', undefined, { db: -6 });
      say = ''; sayAt = 0;
      card(clueCanvas(q.card.kind, q.card), `${story.cover.found}: ${q.name}`, story.cover.foundText, [], null);
      return;
    }
    const m = momentOf(q.puzzle)!;
    say = m.say ?? ''; sayAt = m.art ? 1.1 : 0.2;
    if (!m.art) { left = 0.4; return; }      // 이야기가 없는 문제(회로판): 말 한마디뿐
    o.audio.sample('found', undefined, { delay: .15 });
    const pic = m.art === 'roster' ? roster(o.mates()) : m.art === 'moon' ? h('span', 'mo-moon') : Object.assign(document.createElement('img'), { src: storyImage(m.art), alt: '', draggable: false });
    if (m.art === 'moon') pic.append(mark('moon'));
    const n = q.keys ? new Set(q.keys).size : 0, max = RULES.KEYS_TO_WIN, key = q.keys ? h('span', 'mo-gain', `＋ ${story.cover.key.replace('{n}', String(Math.min(n, max))).replace('{max}', String(max))}`) : null;
    card(pic, m.title ?? '', m.text ?? '', [q.keys ? keyArt(q.keys) : null, key, m.gain ? h('span', 'mo-gain', `＋ ${m.gain}`) : null], m.scene, m.era);
  }
  return {
    /** 조가 문제를 풀었다. keys = 이 문제로 열쇠 조각을 얻었으면 지금까지 모은 조각들 */
    solved(puzzle: string, keys: readonly string[] | null) { if (cur?.kind === 'clue' && cur.id === puzzle) close(); if (momentOf(puzzle)) queue.solved(puzzle, keys); },
    /** 조원이 단서를 찾았다 */
    clue(id: string, name: string, c: ClueCard) { queue.clue(id, name, c); },
    /** 매 프레임. stay = 떠 있어도 된다(쫓기지 않고, 펴 둔 종이도 장면도 없다). start = 새로 띄워도 된다(지금 누가 말하고 있지 않다) */
    step(dt: number, stay: boolean, start = stay) {
      if (!stay) aside();
      if (sayAt > 0 && (sayAt -= dt) <= 0 && say) { o.speak(say); say = ''; }
      if (left > 0) { if (!kept || !el) left -= dt; if (left <= 0) close(); return; }
      cur = null;
      if (!stay || !start) return;
      const q = queue.next(); if (q) show(q);
    },
    aside,
    /** 화면에 떠 있거나 말을 기다리는 중 */
    get open() { return !!el || sayAt > 0; },
    /** 떠 있거나, 곧 뜰 것이 있다: 다른 안내는 그 뒤에 */
    get busy() { return !!el || sayAt > 0 || queue.size > 0; },
    clear() { queue.clear(); close(); sayAt = 0; say = ''; },
    /** 그림이 저절로 들어가지 않고 치울 때까지 떠 있는다: '스토리만 보기'(T5-112)는 읽는 사람이 넘긴다 */
    keep() { kept = true; },
  };
}
export type Moments = ReturnType<typeof createMoments>;
