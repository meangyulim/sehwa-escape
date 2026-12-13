// 열리는 은신처 (STORY 5절 B1a, GDD 4-3 '여는 모습', T3-70 · 연출 T3-71 ART 3-5). 서버 S hideOpen 에 맞춘 연출만 한다 — 판정은 서버 몫.
// 은신처 안 1인칭 그대로(카메라를 옮기지 않는다): '달칵' → 문틈으로 호박색 빛이 새고 → 문이 1.5초에 걸쳐 천천히 열리며 따뜻한 빛이 화면에 번진다.
// 빛의 주인은 3D 랜턴이다(교무부장님 얼굴이 랜턴 빛을 받아 읽혀야 한다). 여기 화면 막은 문틈 빛줄기와 가장자리의 따뜻한 번짐만 —
// 가운데는 비워 둔다(하얗게 타지 않게, 얼굴을 덮지 않게). 붉은빛·흔들림·놀래는 소리·느린 화면 없음.
import type { HideOpenWhy } from '@sehwa/shared/protocol';
import { doorAngle, setDoorProgress, setStallDoor, type StallPose } from '../art/stallDoor';

const CSS = `
.ho-light{position:fixed;inset:0;z-index:19;pointer-events:none;opacity:0;overflow:hidden}
.ho-light.on{opacity:1}
.ho-light.off{transition:opacity .6s ease-out;opacity:0}
.ho-light>i{position:absolute;display:block;pointer-events:none}
.ho-light>.slit{top:-5%;height:110%;left:50%;width:1px;transform:translateX(-50%);mix-blend-mode:screen;
 background:linear-gradient(90deg,rgba(255,200,120,0) 0%,rgba(255,200,120,.55) 38%,rgba(255,214,160,.85) 50%,rgba(255,200,120,.55) 62%,rgba(255,200,120,0) 100%)}
.ho-light>.fill{inset:0;
 background:radial-gradient(ellipse 62% 70% at 50% 46%,rgba(255,200,120,.10) 0%,rgba(255,190,110,.12) 45%,rgba(196,120,60,.30) 78%,rgba(70,40,22,.55) 100%)}
`;

/** 안전망: end 가 안 와도 doneAt 뒤 이만큼(서버 ms) 지나면 잠금을 푼다 */
const GRACE_MS = 1200;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);

export interface HideOpenHooks {
  /** '달칵' — 열기 시작할 때 한 번 */
  latch(): void;
}

/** 내가 숨은 은신처가 열릴 때의 화면 막(문틈 빛 → 가장자리 번짐)과 조작 잠금 */
export class HideOpenFx {
  private readonly el = document.createElement('div');
  private readonly slit = document.createElement('i');
  private readonly fill = document.createElement('i');
  private spot = '';
  private t0 = 0;
  private doneAt = 0;
  private on = false;
  private crack = false;
  private fadeTimer = 0;
  private why: HideOpenWhy = 'seen';

  constructor(private readonly hooks: HideOpenHooks) {
    if (!document.getElementById('ho-css')) {
      const st = document.createElement('style'); st.id = 'ho-css'; st.textContent = CSS; document.head.append(st);
    }
    this.el.className = 'ho-light';
    this.slit.className = 'slit'; this.fill.className = 'fill';
    this.el.append(this.fill, this.slit);
    document.body.append(this.el);
  }

  /** 열리는 중이다 = 조작 잠금·조임 풀림 */
  get opening(): boolean { return this.on; }
  get reason(): HideOpenWhy { return this.why; }

  /** 내가 숨은 은신처가 열리기 시작했다. crack = 화면 가운데에 문틈이 있다(청소도구함 양문 맞닿는 곳 · 화장실 칸은 시선이 경첩 틈을 향함) → 문틈 빛줄기.
   *  같은 spot 을 이미 열고 있으면 doneAt 만 늦춘다(일시정지 재개) */
  start(spot: string, why: HideOpenWhy, doneAt: number, serverNow: number, crack = false): void {
    if (this.on && this.spot === spot) { this.doneAt = Math.max(doneAt, serverNow + 250); return; }
    clearTimeout(this.fadeTimer);
    this.spot = spot; this.why = why; this.on = true; this.crack = crack;
    this.t0 = serverNow; this.doneAt = Math.max(doneAt, serverNow + 250);
    this.hooks.latch();
    this.el.classList.remove('off');
    this.el.classList.add('on');
    this.paint(0);
  }

  /** 다 열렸다. mine = 나를 데려간다(빛을 그대로 두고 잡힘 컷으로 이어짐), 아니면 빛이 물러난다 */
  end(spot: string, mine: boolean): void {
    if (!this.on || spot !== this.spot) return;
    this.on = false;
    if (mine) { this.paint(1); clearTimeout(this.fadeTimer); this.fadeTimer = window.setTimeout(() => this.fadeOut(), 3000); return; }   // caught should follow at once; 3 s safety
    this.fadeOut();
  }

  /** 서버 시계로 매 프레임: 진행도에 맞춰 막을 그리고, 안전망 해제 */
  update(serverNow: number): void {
    if (!this.on) return;
    this.paint(clamp01((serverNow - this.t0) / Math.max(1, this.doneAt - this.t0)));
    if (serverNow > this.doneAt + GRACE_MS) this.cancel();
  }

  /** k(0..1) → 문틈 빛줄기(처음 25% 동안 생기고, 문이 열리며 넓어지다 사라짐)·가장자리 번짐(점점) */
  private paint(k: number): void {
    const a = doorAngle(this.spot);
    const open = a === null ? ease(clamp01((k - 0.25) / 0.75)) : clamp01(Math.sin(Math.min(Math.PI / 2, a)));
    if (this.crack) {
      const born = ease(clamp01(k / 0.2));
      this.slit.style.width = `${0.6 + 1.6 * born + 85 * open}vw`;
      this.slit.style.opacity = String(born * (1 - ease(clamp01((open - 0.25) / 0.6))) * 0.95);
    } else this.slit.style.opacity = '0';
    this.fill.style.opacity = String(ease(clamp01((k - 0.12) / 0.7)));
  }

  /** 숨은 곳에서 나왔거나 층·잡힘으로 장면이 끝났다 */
  cancel(): void {
    this.on = false;
    this.fadeOut();
  }

  /** 잡힘 컷이 이어질 때: 빛을 그대로 두었다가 컷이 덮은 뒤 지운다 */
  clear(): void {
    clearTimeout(this.fadeTimer);
    this.on = false;
    this.el.classList.remove('on', 'off');
  }

  private fadeOut(): void {
    if (!this.el.classList.contains('on')) return;
    this.el.classList.add('off');
    clearTimeout(this.fadeTimer);
    this.fadeTimer = window.setTimeout(() => this.el.classList.remove('on', 'off'), 650);
  }

  dispose(): void { clearTimeout(this.fadeTimer); this.el.remove(); }
}

/** 그 층에서 열리는 은신처의 3D 문(칸 문·도구함 양문): 누가 보든 같은 1.5초로 천천히 열린다(바깥에서 보는 사람도).
 *  다 열리면 잠시 그대로 두었다가 평소 자세(칸 = 조금 열림, 도구함 = 닫힘)로 돌아간다 */
export class SpotDoors {
  private readonly open = new Map<string, { t0: number; doneAt: number; from: number; endAt: number | null }>();
  /** 다 열린 뒤 문을 열어 두는 시간(ms) — 손을 내미는 장면이 끝날 때까지 */
  static readonly HOLD_MS = 1600;

  /** restOf(spot) = 다 끝난 뒤 돌아갈 자세(내가 아직 그 칸에 숨어 있으면 closed) */
  constructor(private readonly restOf: (spot: string) => StallPose = () => 'ajar') {}

  start(spot: string, doneAt: number, serverNow: number): void {
    const o = this.open.get(spot);
    if (o && o.endAt === null) { o.doneAt = doneAt; return; }
    this.open.set(spot, { t0: serverNow, doneAt: Math.max(doneAt, serverNow + 250), from: doorAngle(spot) ?? 0, endAt: null });
  }

  end(spot: string, serverNow: number): void {
    const o = this.open.get(spot);
    if (!o) return;
    setDoorProgress(spot, o.from, 1);
    o.endAt = serverNow;
  }

  update(serverNow: number): void {
    for (const [spot, o] of this.open) {
      if (o.endAt === null) {
        setDoorProgress(spot, o.from, (serverNow - o.t0) / Math.max(1, o.doneAt - o.t0));
        if (serverNow > o.doneAt + GRACE_MS) o.endAt = serverNow;
      } else if (serverNow > o.endAt + SpotDoors.HOLD_MS) { setStallDoor(spot, this.restOf(spot)); this.open.delete(spot); }
    }
  }

  /** 층이 바뀌었다: 열던 문은 평소 자세로 */
  clear(): void { for (const spot of this.open.keys()) setStallDoor(spot, 'ajar'); this.open.clear(); }
}
