// '스토리만 보기'의 단추(T5-112). 걷기·조사 단추가 있던 오른쪽 아래에 '다음'이 크게 있다. 노트를 펴 둔 동안에도 남아 있어 그대로 다음 장면으로 간다.
// 결말이 흐르는 동안에는 왼쪽 위에 '다른 결말' 하나만 작게.
import type { EndingTier } from '@sehwa/shared/story';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import { onPress } from '../ui/press';
import './storyBar.css';

const T = lines.ui.tell;
export interface SceneInfo { n: number; of: number; name: string; /** 노트에 편지가 있는 장면 */ letter: boolean; back: boolean; /** 현관: '다음' 대신 게임의 물음에 답한다 */ door: boolean }
export interface BarActions { next(): void; back(): void; letter(): void; low(): void; open(end: EndingTier | null): void }
export interface Bar { hide(): void; cut(): void; scene(s: SceneInfo): void; ending(now: EndingTier): void }

export function createBar(root: HTMLElement, signal: AbortSignal, a: BarActions): Bar {
  const button = (cls: string, text: string, on: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = `key ${cls}`; b.dataset.sfx = 'paper'; b.textContent = text; onPress(b, on); return b; };
  const bar = document.createElement('div'), name = document.createElement('p'), fin = document.createElement('div'), list = document.createElement('div');
  bar.className = 'tell-bar'; name.className = 'tell-name'; fin.className = 'tell-end'; list.className = 'tell-list';
  const letter = button('tell-letter', T.letter, a.letter), back = button('tell-back', T.back, a.back), next = button('tell-next', T.next, a.next), low = button('tell-low', T.low, a.low);
  bar.append(name, letter, low, back, next);
  const other = button('tell-other', T.other, () => { list.hidden = !list.hidden; });
  fin.append(other, list);
  bar.hidden = fin.hidden = list.hidden = true;
  root.classList.add('tell'); root.append(bar, fin);
  // 컴퓨터에서는 Enter 로도 넘긴다(단추에 초점이 있으면 단추가 알아서 눌린다)
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat && !bar.hidden && !next.hidden && !(e.target as Element | null)?.closest?.('button')) a.next(); }, { signal });
  signal.addEventListener('abort', () => { bar.remove(); fin.remove(); root.classList.remove('tell'); }, { once: true });

  const show = (s: SceneInfo | null) => {
    bar.hidden = false; fin.hidden = true;
    name.replaceChildren(...(s ? [Object.assign(document.createElement('b'), { textContent: `${s.n}/${s.of}` }), ` ${s.name}`] : [T.cut]));
    letter.hidden = !s?.letter; back.hidden = !s?.back; low.hidden = !s?.door; next.hidden = !!s?.door;
  };
  return {
    hide() { bar.hidden = true; },
    cut() { show(null); },
    scene: show,
    ending(now) {
      bar.hidden = true; fin.hidden = false; list.hidden = true;
      list.replaceChildren(...(['full', 'mid', 'low'] as const).filter((k) => k !== now).map((k) => button('', story.endings[k].name, () => a.open(k))), button('', T.again, () => a.open(null)));
    },
  };
}
