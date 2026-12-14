// 멋 부리기 UI (T4-7, GDD 4-2 · CONTRACTS 3절 13번). 판정은 전부 서버(C style · C wipe), 여기는 누르는 것과 보여 주는 것만.
//   1) 대기 화면 멋 부리기 종이: 제목 + 토글 3개(틴트·사복 후드·귀걸이) + 좋은 점·안 좋은 점 두 줄(Q-18 ③) — createStyleToggles
//   2) 밤 화장실 거울: 수도꼭지 손 닿는 곳에서 틴트·귀걸이만 다시 하기(2초 무방비, 서버가 묶는다) — createNightStyle.mirror
//   3) 잡힌 뒤 물티슈: 누르고 있는 시간이 3초 차면 지워진다(C wipe hold) — createNightStyle.wipe
// 글자는 전부 data/lines.json (ui.style · style). 사복 후드는 거울로 다시 못 입는다(서버가 후드를 건드리지 않는다).
import { PLAYER, SCORE, STYLE } from '@sehwa/shared/constants';
import { STYLE_BIT, STYLE_MASK, type PlayerInfo } from '@sehwa/shared/protocol';
import type { FloorLayout } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import type { GameAudio } from '../audio/gameAudio';
import { layout, type RoundNet } from './session';
import './styleUi.css';

const L = lines.ui.style;
const ITEMS = [
  { bit: STYLE_BIT.TINT, text: L.tint },
  { bit: STYLE_BIT.HOOD, text: L.hood },
  { bit: STYLE_BIT.EARRING, text: L.earring },
] as const;
const REDO = STYLE_BIT.TINT | STYLE_BIT.EARRING;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** 대기 화면: 내 조 카드 아래 멋 부리기 종이(제목·토글 3개·두 줄). 서버가 roster 로 돌려준 값이 원본이라 누른 뒤 그림은 render(bits)로 맞춘다 */
export function createStyleToggles(host: HTMLElement, onChange: (bits: number) => void) {
  host.className = 'sty-toggles';
  const row = el('div', 'sty-row');
  const title = el('h3', 'sty-head', L.title);
  const buttons = ITEMS.map(it => {
    const b = el('button', 'sty-toggle', it.text);
    b.type = 'button';
    b.dataset.sfx = 'paper';
    b.setAttribute('aria-pressed', 'false');
    row.append(b);
    return b;
  });
  // 좋은 점(별 그림 + 점수)과 안 좋은 점: 늘 보이는 두 줄, 누르거나 펼치는 것 없음. 색으로 좋고 나쁨을 가르지 않는다
  const gain = el('p', 'sty-line sty-gain'), cost = el('p', 'sty-line sty-cost', L.cost);
  gain.append(el('i', 'sty-star', '\u2605'), L.gain.replace('{score}', String(SCORE.STYLE)));
  const info = el('div', 'sty-info');
  info.append(gain, cost);
  host.append(title, row, info);
  let bits = 0;
  buttons.forEach((b, i) => b.addEventListener('click', () => { onChange((bits ^ ITEMS[i]!.bit) & STYLE_MASK); }));
  return {
    /** bits = 내 PlayerInfo.style. 조가 없으면(team 0) 숨긴다 */
    render(style: number, show: boolean) {
      bits = style & STYLE_MASK;
      host.hidden = !show;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String((bits & ITEMS[i]!.bit) !== 0)));
    },
  };
}

export interface NightStyleOpts {
  root: HTMLElement;
  net: RoundNet;
  audio: GameAudio;
  me: number;
  players(): readonly PlayerInfo[];
  /** 지울 때(물티슈가 다 찼을 때) 학생 혼잣말 */
  speak(text: string): void;
}
export interface NightStyleView {
  floor: FloorLayout;
  pos: { x: number; z: number };
  /** 밤이고, 자유롭게 걷는 중(잡힘·숨음·종이 폄·종료 아님) */
  free: boolean;
  caught: boolean;
}

export function createNightStyle(o: NightStyleOpts) {
  const mine = () => o.players().find(p => p.id === o.me)?.style ?? 0;

  // ---------- 거울 ----------
  const mirror = el('div', 'paper sty-mirror');
  mirror.setAttribute('role', 'group');
  mirror.setAttribute('aria-label', L.mirror);
  const mTitle = el('span', 'sty-title', L.mirror);
  const mBtns = [ITEMS[0]!, ITEMS[2]!].map(it => {
    const b = el('button', 'sty-toggle', it.text);
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    return { b, bit: it.bit };
  });
  const bar = el('i', 'sty-bar');
  mirror.append(mTitle, ...mBtns.map(x => x.b), bar);
  o.root.append(mirror);
  let faucet = '', pendingUntil = 0, wantBits = 0;
  for (const m of mBtns) {
    m.b.addEventListener('click', () => {
      if (!faucet || pendingUntil > performance.now()) return;
      wantBits = (mine() & ~REDO) | ((mine() ^ m.bit) & REDO);
      o.net.send({ t: 'style', style: wantBits, at: faucet });
      pendingUntil = performance.now() + STYLE.MIRROR_S * 1000 + 300;
      mirror.style.setProperty('--run', `${STYLE.MIRROR_S}s`);
      mirror.classList.remove('busy'); void mirror.offsetWidth; mirror.classList.add('busy');
      o.audio.sample('fabric', undefined, { db: -8 });
    });
  }

  // ---------- 물티슈 ----------
  const wipe = el('button', 'sty-wipe');
  wipe.type = 'button';
  { const sp = el('span', undefined, L.wipe); sp.append(el('small', undefined, L.wipeHint)); wipe.append(sp); }
  const fx = el('div', 'sty-wipe-fx');
  o.root.append(wipe, fx);
  let holding = false, since = 0, acc = 0, hadStyle = false;
  const setHold = (on: boolean) => {
    if (on === holding) return;
    holding = on;
    const now = performance.now();
    if (on) since = now; else acc += now - since;
    fx.classList.toggle('on', on);
    wipe.classList.toggle('rub', on);
    o.net.send({ t: 'wipe', hold: on });
    if (on) o.audio.sample('fabric', undefined, { db: -6 });
  };
  wipe.addEventListener('pointerdown', e => { e.preventDefault(); wipe.setPointerCapture(e.pointerId); setHold(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) wipe.addEventListener(ev, () => setHold(false));
  wipe.addEventListener('contextmenu', e => e.preventDefault());

  o.net.on('rescued', m => { if (m.id === o.me) { setHold(false); acc = 0; } });
  o.net.on('caught', m => { if (m.id === o.me) { acc = 0; hadStyle = (mine() & STYLE_MASK) !== 0; } });
  o.net.on('roster', () => {
    const s = mine();
    if (pendingUntil && (s & REDO) === (wantBits & REDO)) pendingUntil = 0;
    if (hadStyle && (s & STYLE_MASK) === 0) {       // 물티슈가 다 찼다: 서버가 멋을 지웠다
      hadStyle = false; setHold(false); acc = 0;
      const pool = lines.style.selfWipe;
      o.speak(pool[Math.floor(Math.random() * pool.length)] ?? '');
    }
  });
  o.net.on('error', () => { pendingUntil = 0; mirror.classList.remove('busy'); });

  const wcRooms = new Set(layout.floors.flatMap(f => f.rooms).filter(r => r.type === 'wc').map(r => r.id));
  const nearFaucet = (v: NightStyleView): string => {
    for (const ob of v.floor.objects) {
      if (ob.kind !== 'faucet' || !wcRooms.has(ob.roomId)) continue;
      if (Math.hypot(ob.pos.x - v.pos.x, ob.pos.z - v.pos.z) <= PLAYER.REACH * 0.9) return ob.id;
    }
    return '';
  };

  return {
    update(v: NightStyleView) {
      const s = mine();
      // 거울: 자유롭게 걷는 중, 화장실 수도꼭지 옆, 틴트·귀걸이를 바꿀 수 있을 때(후드는 못 바꾼다)
      faucet = v.free && !v.caught ? nearFaucet(v) : '';
      const show = faucet !== '' || (pendingUntil > performance.now() && v.free);
      mirror.classList.toggle('on', show);
      mBtns.forEach(m => m.b.setAttribute('aria-pressed', String((s & m.bit) !== 0)));
      mirror.classList.toggle('locked', pendingUntil > performance.now());
      if (!show) mirror.classList.remove('busy');
      // 물티슈: 잡혀 있고 지울 멋이 남았을 때
      const can = v.caught && (s & STYLE_MASK) !== 0;
      if (can && !hadStyle) hadStyle = true;
      wipe.classList.toggle('on', can);
      if (can) {
        const held = acc + (holding ? performance.now() - since : 0);
        wipe.style.setProperty('--p', String(Math.min(1, held / (STYLE.WIPE_S * 1000))));
      } else if (holding) setHold(false);
    },
    /** 물티슈를 누르고 있는 중 */
    get wiping() { return holding; },
    /** 잡힘 연출·종료 때 눌림 풀기 */
    release() { setHold(false); },
    dispose() { mirror.remove(); wipe.remove(); fx.remove(); },
  };
}
