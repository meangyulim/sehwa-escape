// 현관에서의 물음(T5-102): 초승달의 흔적을 둘 이상 찾은 조가 문을 열려 하면, 밤새 피해 다닌 그 목소리가 다시 부른다. 이번에는 대답할 수 있다.
// 언제 묻고 무엇을 받아들일지는 서버가 정한다(S exitAsk → C useExit {answer}). 묻는 동안 현관 안 조원은 잡히지 않는다.
import story from '../../../data/story.json';
import type { GameAudio } from '../audio/gameAudio';
import { keyArt } from './notebook';
import { onPress } from './press';
import type { RoundNet } from './session';
import './exitAsk.css';

const A = story.ask;
/** 한 줄이 머무는 시간. 화면을 누르면 바로 다음 줄 */
const LINE_MS = 2900;
export interface ExitAskOpts {
  root: HTMLElement; net: RoundNet; audio: GameAudio; signal: AbortSignal;
  /** 지금 현관 안에 있나 */
  here(): boolean;
  keys(): readonly string[];
  now(): number;
  /** 현관에 없는 조원에게는 한 줄만 */
  away(text: string): void;
  onOpen(): void;
}
export function createExitAsk(o: ExitAskOpts) {
  let el: HTMLElement | null = null, timer = 0, closer = 0;
  const closeAt = (until: number) => { clearTimeout(closer); closer = window.setTimeout(close, Math.max(4000, until - o.now())); };
  const close = () => { clearTimeout(timer); clearTimeout(closer); el?.remove(); el = null; };
  o.signal.addEventListener('abort', close, { once: true });
  function open(until: number) {
    close(); o.onOpen();
    const box = document.createElement('section'); el = box;
    box.className = 'xa'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
    const line = document.createElement('p'), act = document.createElement('div'); act.className = 'xa-act';
    box.append(keyArt(o.keys()), line, act); o.root.append(box);
    requestAnimationFrame(() => box.classList.add('on'));
    let i = -1;
    const next = () => {
      clearTimeout(timer);
      if (++i >= A.lines.length) return choose();
      const l = A.lines[i]!;
      line.className = l.who; line.textContent = l.text;
      if (l.who === 'chaser') o.audio.play('chaserHum');
      timer = window.setTimeout(next, LINE_MS);
    };
    // 거절(조원이 모자란다)되거나 끊겨서 못 갔을 수 있다: 잠깐 뒤 다시 누를 수 있게 돌려놓는다. 나갔으면 창이 닫힌다
    const send = (answer: boolean) => { o.net.send({ t: 'useExit', answer }); act.classList.add('sent'); window.setTimeout(() => act.classList.remove('sent'), 1500); };
    const choose = () => {
      const yes = document.createElement('button'), no = document.createElement('button');
      yes.type = no.type = 'button'; yes.className = 'xa-yes'; no.className = 'xa-no'; yes.textContent = A.answer; no.textContent = A.leave;
      onPress(yes, () => send(true)); onPress(no, () => send(false));
      act.replaceChildren(yes, no); yes.focus({ preventScroll: true });
    };
    box.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('button') && i < A.lines.length) next(); });
    closeAt(until);
    next();
  }
  // 늦게 온 조원이 문을 다시 눌러도 읽던 말을 처음부터 다시 하지 않는다
  o.net.on('exitAsk', (m) => { if (el) closeAt(m.until); else if (o.here()) open(m.until); else o.away(A.away); });
  return { close, get open() { return !!el; } };
}
