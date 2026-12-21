// 멋 부리기 UI (T4-7, GDD 4-2 · CONTRACTS 3절 13번). 판정은 전부 서버(C style · C wipe), 여기는 누르는 것과 보여 주는 것만.
//   1) 대기 화면 멋 부리기 종이: 제목 + 토글 3개(틴트·사복 후드·귀걸이) + 좋은 점·안 좋은 점 두 줄(Q-18 ③) — createStyleToggles
//   2) 밤 화장실 거울: 수도꼭지 손 닿는 곳에서 틴트·귀걸이만 다시 하기(2초 무방비, 서버가 묶는다) — createNightStyle.mirror
//   3) 물티슈(T5-34): 버튼 없음. 교무실 지우기·틴트 봐주기(S spared)는 서버가 저절로 닦고, 여기는 그동안의 물티슈 연출만 — createNightStyle
// 글자는 전부 data/lines.json (ui.style · style). 사복 후드는 거울로 다시 못 입는다(서버가 후드를 건드리지 않는다).
import { PLAYER, SCORE, STYLE } from '@sehwa/shared/constants';
import { STYLE_BIT, STYLE_MASK, type PlayerInfo } from '@sehwa/shared/protocol';
import type { FloorLayout } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import type { GameAudio } from '../audio/gameAudio';
import { layout, type RoundNet } from './session';
import './styleUi.css';

const L = lines.ui.style;
// tag = 토글 밑 꼬리표 한 줄(T5-61, lines.json ui.style.tintTag·earringTag·hoodTag). 키가 없으면 그리지 않는다.
const TAGS = L as unknown as Record<string, string | undefined>;
const ITEMS = [
  { bit: STYLE_BIT.TINT, text: L.tint, tag: TAGS.tintTag },
  { bit: STYLE_BIT.HOOD, text: L.hood, tag: TAGS.hoodTag },
  { bit: STYLE_BIT.EARRING, text: L.earring, tag: TAGS.earringTag },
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
    const item = el('div', 'sty-item');
    item.append(b);
    if (it.tag) { const t = el('span', 'sty-tag', it.tag); t.id = `sty-tag-${it.bit}`; b.setAttribute('aria-describedby', t.id); item.append(t); }
    row.append(item);
    return b;
  });
  // 맨 아래 한 줄(별 그림 + 점수): 늘 보이고 누르거나 펼치는 것 없음. 안 좋은 점 줄(cost)은 그리지 않는다(T5-61)
  const gain = el('p', 'sty-line sty-gain');
  gain.append(el('i', 'sty-star', '\u2605'), L.gain.replace('{score}', String(SCORE.STYLE)));
  const info = el('div', 'sty-info');
  info.append(gain);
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
  /** 지울 때(서버가 다 닦았을 때) 학생 혼잣말 */
  speak(text: string): void;
  /** 서버 시각(ms) — S spared.until 과 같은 시계 */
  serverNow(): number;
}
export interface NightStyleView {
  floor: FloorLayout;
  pos: { x: number; z: number };
  /** 밤이고, 자유롭게 걷는 중(잡힘·숨음·종이 폄·종료 아님) */
  free: boolean;
  caught: boolean;
  /** 대기석에 앉아 연출이 끝난 뒤(잡힘 컷이 끝나야 물티슈 연출을 보인다) */
  seated?: boolean;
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
  // T5-34: 버튼 없음. 교무실 지우기(caught)·틴트 봐주기(spared)는 서버가 저절로 닦는다. 여기서는 그동안 화면 아래 물티슈를 문지르고 본인 말풍선만.
  const fx = el('div', 'sty-wipe-fx');
  o.root.append(fx);
  let wipeUntil = 0, hadStyle = false, sparedWait = false;
  const startWipe = (ms: number) => {
    if (ms <= 0) return;
    wipeUntil = performance.now() + ms;
    o.audio.sample('fabric', undefined, { db: -6 });
  };
  const stopWipe = () => { wipeUntil = 0; };

  o.net.on('rescued', m => { if (m.id === o.me) { stopWipe(); hadStyle = false; sparedWait = false; } });
  o.net.on('caught', m => {
    if (m.id !== o.me) return;
    sparedWait = false;
    hadStyle = (mine() & STYLE_MASK) !== 0;
    const s = mine();
    startWipe(((s & STYLE_BIT.TINT ? STYLE.WIPE_S : 0) + (s & STYLE_BIT.EARRING ? STYLE.EARRING_OFF_S : 0)) * 1000);
  });
  o.net.on('spared', m => {
    if (m.id !== o.me) return;
    sparedWait = true;
    startWipe(Math.max(0, m.until - o.serverNow()));
  });
  o.net.on('roster', () => {
    const s = mine();
    if (pendingUntil && (s & REDO) === (wantBits & REDO)) pendingUntil = 0;
    const done = (hadStyle && (s & STYLE_MASK) === 0) || (sparedWait && (s & STYLE_BIT.TINT) === 0);
    if (done) {       // 서버가 멋을 지웠다
      hadStyle = false; sparedWait = false; stopWipe();
      const pool = lines.style.selfWipe;
      o.speak(pool[Math.floor(Math.random() * pool.length)] ?? '');
    }
  });
  o.net.on('error', () => { pendingUntil = 0; mirror.classList.remove('busy'); });

  // T5-67: 거리만 보면 계단·옆방에서도 벽 너머 수도꼭지가 잡힌다 → 그 화장실 방 안에 서 있을 때만(서버도 벽을 넘으면 거절한다)
  const wcRects = new Map(layout.floors.flatMap(f => f.rooms).filter(r => r.type === 'wc').map(r => [r.id, r.rect] as const));
  const IN = 0.05;
  const nearFaucet = (v: NightStyleView): string => {
    for (const ob of v.floor.objects) {
      const r = ob.kind === 'faucet' ? wcRects.get(ob.roomId) : undefined;
      if (!r || v.pos.x < r.x0 - IN || v.pos.x > r.x1 + IN || v.pos.z < r.z0 - IN || v.pos.z > r.z1 + IN) continue;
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
      // 물티슈: 서버가 닦는 동안(교무실·봐주기) 화면 아래 물티슈가 문지른다
      if (wipeUntil && (performance.now() >= wipeUntil || (!v.caught && !sparedWait))) stopWipe();
      fx.classList.toggle('on', wipeUntil > 0 && (sparedWait || v.seated === true));
    },
    /** 서버가 닦는 중(교무실 지우기·봐주기) */
    get wiping() { return wipeUntil > 0; },
    /** 잡힘 연출·종료 때 닦기 표시 끄기 */
    release() { stopWipe(); fx.classList.remove('on'); },
    dispose() { mirror.remove(); fx.remove(); },
  };
}
