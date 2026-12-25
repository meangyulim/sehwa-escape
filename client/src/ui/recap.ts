// 그날 밤(T5-106, 12/24 선생님: "한명만 뜨면 스토리를 몰라"): 나간 조에게 그림일기를 시간 순서대로 넘겨 준다. 푸는 순서는 조마다 달라서 그동안은 이야기가 뒤섞여 보였다.
// 찾지 못한 장면은 때만 적힌 빈 칸으로 짧게 지나간다 — 무엇을 놓쳤는지 말하지 않고 궁금하게만 한다. 누르면 다음 장. 크레딧(credits.ts)에는 같은 여덟 장이 한자리에 모인다.
import type { GameAudio } from '../audio/gameAudio';
import story from '../../../data/story.json';
import { appear, preload, whenReady } from './appear';
import { mark, storyImage } from './notebook';
import type { Scene } from './storyScenes';
import './recap.css';

/** fade = 장막이 걷히는 시간, turn = 앞 장이 새 장 밑에서 사라질 때까지, wait = 그림을 기다려 주는 시간 */
const T = { found: 2700, blank: 1200, last: 2800, fade: 600, turn: 1100, wait: 1200 } as const;
const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/** 장면 그림: 찾은 것은 그림, 모르는 것은 초승달이나 물음표 하나 */
export function scenePicture(s: Scene): HTMLElement {
  if (s.art) return Object.assign(document.createElement('img'), { src: storyImage(s.art), alt: s.text, draggable: false });
  const b = h('span', 'rc-blank');
  if (s.text) b.append(mark('moon')); else b.textContent = story.cover.unknown;
  return b;
}
/** 글이 길면 읽을 만큼 더(ms) */
export const sceneMs = (s: Scene): number => (s.art ? Math.min(3800, Math.max(T.found, 1700 + s.text.replace(/\s/g, '').length * 50)) : s.text ? T.last : T.blank);

export interface RecapOpts {
  layer: HTMLElement;
  audio: GameAudio;
  signal: AbortSignal;
  scenes: readonly Scene[];
  /** 판이 끝나 모두와 걸음을 맞춰야 한다: 거기서 멈춘다 */
  stop(): boolean;
  /** whole = 끝까지 봤다(도중에 판이 끝나 멈춘 것이 아니다) */
  done(whole: boolean): void;
}
export function playRecap(o: RecapOpts): void {
  let i = -1, timer = 0, over = false;
  const box = h('div', 'rc'), head = h('p', 'rc-head', story.recap.title), dots = h('p', 'rc-dots'), tip = h('p', 'rc-tip', story.recap.tip);
  o.scenes.forEach(() => dots.append(h('i')));
  box.append(head, dots, tip); o.layer.append(box);
  const finish = (whole: boolean) => { if (over) return; over = true; clearTimeout(timer); box.classList.remove('on'); setTimeout(() => { box.remove(); if (!o.signal.aborted) o.done(whole); }, T.fade); };
  const next = () => {
    clearTimeout(timer);
    if (over || o.signal.aborted) return;
    const s = o.scenes[++i];
    if (!s || o.stop()) return finish(!s);
    const at = i, f = h('figure', s.art ? 'rc-page' : 'rc-page blank'), cap = h('figcaption'), pic = scenePicture(s);
    cap.append(h('b', '', s.art || s.text ? `${s.time}, ${s.place}` : s.time)); if (s.text) cap.append(h('span', '', s.text));
    f.append(pic, cap); box.insertBefore(f, dots);
    // 새 장이 앞 장 위로 스르르 덮이고, 다 덮인 뒤에 앞 장이 사라진다. 기다리는 사이에 다음 장으로 넘겼으면 이 장은 없던 것
    const lay = () => {
      if (over || at !== i) { f.remove(); return; }
      const old = box.querySelector('figure.on');
      appear(f);
      if (old) { old.classList.remove('on'); old.classList.add('off'); setTimeout(() => old.remove(), T.turn); }
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k <= i));
      o.audio.sample('paper', undefined, { db: s.art ? -10 : -16 });
      timer = window.setTimeout(next, sceneMs(s));
    };
    if (pic instanceof HTMLImageElement) whenReady(pic, T.wait, lay); else lay();
  };
  o.signal.addEventListener('abort', () => { over = true; clearTimeout(timer); box.remove(); }, { once: true });
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); next(); });
  preload(o.scenes.flatMap((s) => (s.art ? [storyImage(s.art)] : [])));
  appear(box);
  timer = window.setTimeout(next, 450);
}
