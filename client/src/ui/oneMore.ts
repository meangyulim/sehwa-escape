// 열쇠 셋이 모인 순간(T5-103): 조각에 새겨진 글이 이어지고("혼자 두고 가지 말 것"), 오늘 밤 명단에서 초승달 줄만 비어 있다.
// 다른 결말이 있다고 말하지 않는다(12/24 선생님: "진엔딩이라고 말하는 게임은 없긴 해"). 궁금하게만 하고, 갈 곳은 할 일 메모(memo.ts)가 적어 준다.
// 화면을 막지 않는다: 교무부장님이 달려오는 중일 수 있어서 걸으면서 본다(누를 것 없음). 언제 보일지는 night.ts 가 고른다.
import story from '../../../data/story.json';
import type { GameAudio } from '../audio/gameAudio';
import { checkMark, penSound } from './check';
import { keyArt, mark } from './notebook';
import './oneMore.css';

const S = story.oneMore;
const T = { list: 1700, tick: 320, moon: 700, say: 2900, hold: 3600 } as const;

export interface OneMoreCard { root: HTMLElement; audio: GameAudio; signal: AbortSignal; speak(text: string): void }
export function createOneMoreCard(o: OneMoreCard) {
  let el: HTMLElement | null = null;
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  function close() { for (const t of timers) clearTimeout(t); timers.clear(); const e = el; el = null; if (e) { e.classList.remove('on'); setTimeout(() => e.remove(), 600); } }
  o.signal.addEventListener('abort', () => { close(); }, { once: true });

  /** found = 초승달이 누군지 이미 안다. after = 종이를 거두는 순간(메모에 줄이 생긴다: 한 번에 하나만 보게) */
  function show(keys: readonly string[], mates: readonly string[], found: boolean, after: () => void) {
    close();
    const box = document.createElement('section'); el = box;
    box.className = 'om'; box.setAttribute('role', 'status'); box.setAttribute('aria-label', [S.title, ...(found ? S.sayFound : S.say)].join(' '));
    const doc = document.createElement('div'); doc.className = 'nb-doc by-moon om-list'; doc.classList.toggle('two', mates.length > 4);
    const head = document.createElement('h4'); head.textContent = S.title;
    const row = (cls: string) => { const r = document.createElement('p'), b = document.createElement('span'); r.className = `om-row ${cls}`; b.className = 'mr-box'; r.append(b); doc.append(r); return { r, b }; };
    doc.append(head);
    const rows = mates.map((name) => { const { r, b } = row(''); r.append(Object.assign(document.createElement('span'), { textContent: name })); return b; });
    const moon = row('moon'); moon.r.append(mark('moon'));
    box.append(keyArt(keys), doc); o.root.append(box);
    requestAnimationFrame(() => box.classList.add('on'));
    o.audio.sample('piece');
    later(T.list, () => { box.classList.add('list'); o.audio.sample('paper', undefined, { db: -6 }); });
    rows.forEach((b, i) => later(T.list + 500 + i * T.tick, () => { b.append(checkMark(true)); penSound(o.audio); }));
    const at = T.list + 500 + rows.length * T.tick + T.moon, say = found ? S.sayFound : S.say;
    later(at, () => { box.classList.add('blank'); o.speak(say[0] ?? ''); });
    later(at + T.say, () => o.speak(say[1] ?? ''));
    later(at + T.say + T.hold, () => { close(); after(); });
  }
  return { show, close, get open() { return !!el; } };
}
