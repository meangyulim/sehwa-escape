// 조작 연습(T5-109, 12/24 선생님: "3d 모바일 게임을 안해본 친구들은 이걸 움직이는 조작 자체가 익숙하지 않더라고 안내를 넣을까").
// 밤이 열리면 화면 왼쪽과 오른쪽에서 손가락 그림이 움직인다: 왼쪽을 밀면 걷고, 오른쪽을 밀면 둘러본다. 직접 해 봐야 ✓가 그어지고 사라진다(시간이 지나도 안 사라진다).
// 둘 다 해 보면 '두 엄지를 같이' 한 번 — 처음 하는 학생이 가장 많이 막히는 곳이다. 할 줄 아는 학생은 몇 초면 저절로 끝나고, 누를 것도 막는 것도 없다.
// 톡톡 누르기만 하면 '떼지 말고'로 바꿔 말한다. 마우스가 있는 기기는 글쇠와 마우스 그림. 전에는 한 줄 안내가 조금만 움직여도 사라져서, 걷기만 한 학생은 둘러보는 법을 끝내 못 봤다.
import type { GameAudio } from '../audio/gameAudio';
import lines from '../../../data/lines.json';
import { checkMark, penSound } from './check';
import './coach.css';

/** 미는 시간(s) · 돌린 각도(rad: 천천히 미는 학생이 전과 같은 만큼 밀면 된다, T5-129) · 둘을 같이 한 시간(s): 이만큼 해 보면 익힌 것으로 친다. BOTH_MAX_S 는 끝내 같이 못 써도 넘어가는 시간 */
export const COACH = { PUSH: .25, WALK_S: 1.2, LOOK_RAD: 1.4, TURN_RATE: .35, BOTH_S: .9, BOTH_MAX_S: 14, TAPS: 2, TAP_PX: 10 } as const;
export type CoachPhase = 'two' | 'both' | 'done';
/** 무엇을 얼마나 해 봤나(화면이 없는 순수 상태) */
export class CoachState {
  phase: CoachPhase = 'two';
  walk = 0; look = 0; both = 0;
  private t = 0;
  /** 돌리는 빠르기(rad/s): 손가락 신호는 프레임마다 오지 않으니 고르게 편다 */
  private rate = 0;
  /** thumbs = 손가락 기기: 두 엄지를 같이 써 보는 차례가 더 있다(글쇠와 마우스는 본래 두 손이다) */
  constructor(private readonly thumbs = true) {}
  /** push = 걸으려고 미는 세기(0..1), turn = 이번 프레임에 돌린 각도(rad) */
  step(dt: number, push: number, turn: number): void {
    if (this.phase === 'done' || dt <= 0) return;
    this.rate += (turn / dt - this.rate) * Math.min(1, dt * 7);
    const pushing = push > COACH.PUSH, turning = this.rate > COACH.TURN_RATE;
    if (pushing && turning) this.both = Math.min(1, this.both + dt / COACH.BOTH_S);
    if (this.phase === 'two') {
      if (pushing) this.walk = Math.min(1, this.walk + dt / COACH.WALK_S);
      this.look = Math.min(1, this.look + turn / COACH.LOOK_RAD);
      if (this.walk >= 1 && this.look >= 1) this.phase = this.both >= 1 || !this.thumbs ? 'done' : 'both';
      return;
    }
    this.t += dt;
    if (this.both >= 1 || this.t >= COACH.BOTH_MAX_S) this.phase = 'done';
  }
}

const FINGER = '<svg class="co-finger" viewBox="0 0 60 84" aria-hidden="true"><defs><linearGradient id="cofade" x1="0" y1="0" x2="0" y2="1"><stop offset=".62" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="cofm" maskUnits="userSpaceOnUse" x="0" y="0" width="60" height="84"><rect width="60" height="84" fill="url(#cofade)"/></mask></defs><circle class="co-rip" cx="30" cy="22" r="19"/><g mask="url(#cofm)"><path d="M17.5 84C16 64 15.500 42 16.500 26 17.300 13 23 6.500 30 6.500S43 13 43.500 25c.3 9-.4 16 .8 23 5 4.500 10 14 12.500 36z" fill="#f6ead8" stroke="#0e1626" stroke-width="3" stroke-linejoin="round"/><path d="M23 25.500C23.200 17.500 26 13 30 13s6.800 4.500 7 12.500c.1 3-1.500 4-7 4s-7.100-1-7-4z" fill="#fff7ec" stroke="#c9ab90" stroke-width="1.600"/><path d="M22 44c5 2 11 2 16 0" fill="none" stroke="#c9ab90" stroke-width="1.800" stroke-linecap="round"/></g></svg>';
const ARROWS = '<svg class="co-track" viewBox="0 0 200 40" aria-hidden="true"><path d="M22 20h156M34 8 20 20l14 12M166 8l14 12-14 12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const KEYS = '<span class="co-keys" aria-hidden="true"><kbd class="w">W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>';
const MOUSE = '<svg class="co-mouse" viewBox="0 0 48 70" aria-hidden="true"><rect x="3" y="3" width="42" height="64" rx="21" fill="#f3eee2" stroke="#0e1626" stroke-width="3"/><path d="M24 3v26M3 29h42" stroke="#0e1626" stroke-width="3"/><path d="M5 27a19 19 0 0 1 17-21v21z" fill="#ffc878"/></svg>';

export interface CoachOpts {
  root: HTMLElement;
  audio: GameAudio;
  signal: AbortSignal;
  /** 손가락으로 하는 기기인가(아니면 글쇠·마우스) */
  touch: boolean;
}
const T = lines.ui.coach;
type Side = 'walk' | 'look';

export function createCoach(o: CoachOpts) {
  const st = new CoachState(o.touch);
  const el = document.createElement('div'); el.className = `coach${o.touch ? '' : ' pc'}`; el.setAttribute('role', 'status');
  const make = (side: Side) => {
    const box = document.createElement('div'), pad = document.createElement('div'), tag = document.createElement('p'), text = document.createElement('span'), tick = document.createElement('i');
    box.className = `co-side co-${side}`; pad.className = 'co-pad'; tick.className = 'mr-box';
    pad.innerHTML = !o.touch ? (side === 'walk' ? KEYS : MOUSE) : side === 'walk' ? `<i class="co-knob"></i>${FINGER}` : `${ARROWS}${FINGER}`;
    text.textContent = o.touch ? T[side] : side === 'walk' ? T.keys : T.mouse;
    tag.className = 'co-tag'; tag.append(tick, text); box.append(tag, pad); el.append(box);
    return { box, text, tick, done: false, taps: 0 };
  };
  const sides = { walk: make('walk'), look: make('look') };
  o.root.append(el);

  // 톡톡 누르기만 하나: 댄 채로 밀어야 한다는 것을 모르는 것이다
  const down = new Map<number, { side: Side; x: number; y: number }>();
  const zone = (e: PointerEvent): Side | null => { const t = e.target as Element | null; return t?.closest?.('.tc-L') ? 'walk' : t?.closest?.('.tc-R') ? 'look' : null; };
  addEventListener('pointerdown', (e) => { const side = zone(e); if (side && st.phase !== 'done') down.set(e.pointerId, { side, x: e.clientX, y: e.clientY }); }, { capture: true, passive: true, signal: o.signal });
  const up = (e: PointerEvent) => {
    const d = down.get(e.pointerId); down.delete(e.pointerId);
    if (!d || !o.touch || Math.hypot(e.clientX - d.x, e.clientY - d.y) > COACH.TAP_PX) return;
    const s = sides[d.side];
    if (!s.done && ++s.taps >= COACH.TAPS) { s.text.textContent = T.hold; s.box.classList.add('hold'); }
  };
  for (const ev of ['pointerup', 'pointercancel'] as const) addEventListener(ev, up, { capture: true, passive: true, signal: o.signal });
  o.signal.addEventListener('abort', () => { el.remove(); }, { once: true });

  let yaw: number | null = null, shown = false, gone = false;
  function finish(side: Side) {
    const s = sides[side]; s.done = true;
    s.tick.append(checkMark(true)); penSound(o.audio); s.box.classList.add('done');
  }
  return {
    /** 매 프레임. show = 지금 보여도 된다(밤이 열렸고, 종이를 펴거나 쫓기거나 숨지 않았다). 안 보이는 동안에도 해 본 것은 센다 */
    step(dt: number, push: number, nowYaw: number, show: boolean) {
      if (gone) return;
      const d = yaw === null ? 0 : Math.abs(Math.atan2(Math.sin(nowYaw - yaw), Math.cos(nowYaw - yaw))); yaw = nowYaw;
      if (show) st.step(dt, push, d > .8 ? 0 : d);      // 한 프레임에 확 돈 것은 자리를 옮긴 것이다
      if (show !== shown) { shown = show; el.classList.toggle('on', show); }
      for (const side of ['walk', 'look'] as const) {
        const s = sides[side], v = st[side];
        s.box.style.setProperty('--p', v.toFixed(2));
        s.box.classList.toggle('live', side === 'walk' ? push > 0 : d > 0);
        if (!s.done && v >= 1) finish(side);
      }
      el.classList.toggle('both', st.phase === 'both');
      if (st.phase === 'done') { gone = true; el.classList.remove('on'); setTimeout(() => { el.remove(); }, 900); }
    },
    get phase(): CoachPhase { return st.phase; },
    /** 화면 아래 한 줄(ui.nightHints[0])을 띄울 때인가: 두 엄지를 같이 쓸 차례 */
    get both(): boolean { return st.phase === 'both' && o.touch; },
    /** 그만둔다(이미 해 본 학생, 판이 끝남) */
    skip() { st.phase = 'done'; gone = true; el.remove(); },
  };
}
export type Coach = ReturnType<typeof createCoach>;
