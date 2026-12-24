// 푼 순간의 그림 한 장(T5-106, 12/24 선생님: "문제풀면 다같이 쪽지와 정보들이 뜨게 해야할듯 한명만 뜨면 스토리를 몰라").
// 전에는 푼 사람에게만 종이 석 장이 떴고 조원은 알림 한 줄(3초)뿐이었다. 이제 조원 모두에게 같은 순간 그림 한 장과 한 문장이 뜬다. 누를 것이 없고, 걸으면서 보고, 저절로 노트로 들어간다.
// 한 명이 찾은 단서도 같은 자리에 뜬다(찾은 사람은 이미 봤으니 나머지 조원에게). 쫓기거나 다른 종이를 펴고 있으면 끝난 뒤에(night.ts 가 calm 을 정한다).
import type { GameAudio } from '../audio/gameAudio';
import type { ClueCard } from '@sehwa/shared/types';
import story from '../../../data/story.json';
import { clueCanvas, keyArt, mark, rich, roster, storyImage } from './notebook';
import { onPress } from './press';
import { momentOf } from './storyScenes';
import './moment.css';

/** 그림이 머무는 시간(s): 짧은 글은 5초, 길면 읽을 만큼 더 */
export const holdFor = (letters: number): number => Math.min(8, Math.max(5, 3 + letters / 10));
/** 밀린 그림은 이만큼만 차례로 보여 준다. 더 앞의 것은 노트에 있다 */
const KEEP = 2;

type Item = { kind: 'solved'; puzzle: string; keys: readonly string[] | null } | { kind: 'clue'; id: string; name: string; card: ClueCard };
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
  const queue: Item[] = [];
  let el: HTMLElement | null = null, left = 0, sayAt = 0, say = '', cur: Item | null = null, whole = 0;
  function close() {
    const e = el; el = null; left = 0; cur = null;
    if (!e) return;
    e.classList.remove('on'); setTimeout(() => e.remove(), 500);
  }
  o.signal.addEventListener('abort', () => { queue.length = 0; el?.remove(); el = null; }, { once: true });

  const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  function card(pic: HTMLElement, title: string, text: string, extra: (Node | null)[], scene: string | null) {
    const box = h('button', 'mo paper') as HTMLButtonElement, side = h('span', 'mo-side'), fig = h('span', 'mo-pic');
    box.type = 'button'; box.dataset.sfx = 'paper'; box.setAttribute('aria-live', 'polite');
    fig.append(pic); side.append(h('b', '', title), rich(h('span', 'mo-text'), text)); for (const e of extra) if (e) side.append(e);
    box.append(fig, side); onPress(box, () => { close(); o.open(scene); });
    o.root.append(box); requestAnimationFrame(() => box.classList.add('on'));
    el = box; left = whole = holdFor((title + text).replace(/\s/g, '').length);
  }
  function show(q: Item) {
    cur = q;
    if (q.kind === 'clue') {
      o.audio.sample('paper', undefined, { db: -6 });
      card(clueCanvas(q.card.kind, q.card), `${story.cover.found}: ${q.name}`, story.cover.foundText, [], null);
      return;
    }
    const m = momentOf(q.puzzle)!;
    say = m.say ?? ''; sayAt = m.art ? 1.1 : 0.2;
    if (!m.art) { left = 0.4; return; }      // 이야기가 없는 문제(회로판): 말 한마디뿐
    o.audio.sample('found', undefined, { delay: .15 });
    const pic = m.art === 'roster' ? roster(o.mates()) : m.art === 'moon' ? h('span', 'mo-moon') : Object.assign(document.createElement('img'), { src: storyImage(m.art), alt: '', draggable: false });
    if (m.art === 'moon') pic.append(mark('moon'));
    card(pic, m.title ?? '', m.text ?? '', [q.keys ? keyArt(q.keys) : null, m.gain ? h('span', 'mo-gain', `＋ ${m.gain}`) : null], m.scene);
  }
  return {
    /** 조가 문제를 풀었다. keys = 이 문제로 열쇠 조각을 얻었으면 지금까지 모은 조각들 */
    solved(puzzle: string, keys: readonly string[] | null) { if (momentOf(puzzle)) queue.push({ kind: 'solved', puzzle, keys }); },
    /** 조원이 단서를 찾았다 */
    clue(id: string, name: string, c: ClueCard) { if (!queue.some((q) => q.kind === 'clue' && q.id === id)) queue.push({ kind: 'clue', id, name, card: c }); },
    /** 매 프레임. calm = 지금 보여 줘도 된다(쫓기지 않고, 펴 둔 종이도 장면도 없다) */
    step(dt: number, calm: boolean) {
      if (sayAt > 0 && (sayAt -= dt) <= 0 && say) { o.speak(say); say = ''; }
      if (left > 0) { left -= dt; if (left <= 0) close(); return; }
      cur = null;
      if (!calm || !queue.length) return;
      if (queue.length > KEEP) queue.splice(0, queue.length - KEEP);
      show(queue.shift()!);
    },
    /** 종이를 폈다: 그 아래 깔리지 않게 거둔다. 아직 다 못 읽었으면 종이를 덮은 뒤 다시 보여 준다 */
    aside() { if (!el) return; if (cur && left > whole * 0.45) queue.unshift(cur); close(); },
    /** 화면에 떠 있거나 말을 기다리는 중 */
    get open() { return !!el || sayAt > 0; },
    close() { close(); sayAt = 0; say = ''; },
    clear() { queue.length = 0; this.close(); },
  };
}
export type Moments = ReturnType<typeof createMoments>;
