// 열리는 은신처 (STORY 5절 B1a, GDD 4-3 '여는 모습', T3-70). 서버 S hideOpen 에 맞춘 연출만 한다 — 판정은 서버 몫.
// 은신처 안 1인칭 그대로(카메라를 옮기지 않는다): '달칵' → 틈으로 들던 호박색 빛이 doneAt 까지 화면을 채운다. 그동안 조작은 잠긴다.
// 붉은빛·흔들림·놀래는 소리·느린 화면 없음. 빛은 호박색에서 멈추고 하얗게 타지 않는다(가운데 최대 .85).
import type { HideOpenWhy } from '@sehwa/shared/protocol';
import { setStallDoor } from '../art/stallDoor';

const CSS = `
.ho-light{position:fixed;inset:0;z-index:19;pointer-events:none;opacity:0;overflow:hidden}
.ho-light.on{opacity:1}
.ho-light.off{transition:opacity .6s ease-out;opacity:0}
.ho-light>i{position:absolute;left:0;top:0;width:100%;height:100%;display:block;transform-origin:50% 50%;transform:scaleX(.03);opacity:0;
 background:radial-gradient(ellipse at 50% 56%,rgba(255,200,120,.85) 0%,rgba(232,162,90,.78) 40%,rgba(122,74,42,.5) 78%,rgba(42,26,18,.2) 100%)}
.ho-light.on>i{transition:transform var(--ho-ms,1500ms) cubic-bezier(.5,0,.8,.6),opacity var(--ho-ms,1500ms) cubic-bezier(.4,0,.9,.7);transform:scaleX(1);opacity:1}
`;

/** 안전망: end 가 안 와도 doneAt 뒤 이만큼(서버 ms) 지나면 잠금을 푼다 */
const GRACE_MS = 1200;

export interface HideOpenHooks {
  /** '달칵' — 열기 시작할 때 한 번 */
  latch(): void;
}

export class HideOpenFx {
  private readonly el = document.createElement('div');
  private readonly beam = document.createElement('i');
  private spot = '';
  private doneAt = 0;
  private on = false;
  private wide = false;
  private fadeTimer = 0;
  private why: HideOpenWhy = 'seen';

  constructor(private readonly hooks: HideOpenHooks) {
    if (!document.getElementById('ho-css')) {
      const st = document.createElement('style'); st.id = 'ho-css'; st.textContent = CSS; document.head.append(st);
    }
    this.el.className = 'ho-light'; this.el.append(this.beam);
    document.body.append(this.el);
  }

  /** 열리는 중이다 = 조작 잠금·조임 풀림 */
  get opening(): boolean { return this.on; }
  get reason(): HideOpenWhy { return this.why; }

  /** 내가 숨은 은신처가 열리기 시작했다. 같은 spot 을 이미 열고 있으면 doneAt 만 늦춘다(일시정지 재개) */
  start(spot: string, why: HideOpenWhy, doneAt: number, serverNow: number): void {
    const ms = Math.max(250, doneAt - serverNow);
    this.doneAt = doneAt;
    if (this.on && this.spot === spot) { this.el.style.setProperty('--ho-ms', `${ms}ms`); return; }
    clearTimeout(this.fadeTimer);
    this.spot = spot; this.why = why; this.on = true; this.wide = false;
    this.hooks.latch();
    setStallDoor(spot, 'ajar');
    this.el.classList.remove('on', 'off');
    this.el.style.setProperty('--ho-ms', `${ms}ms`);
    void this.el.offsetWidth;                      // restart the transition from the thin slit
    this.el.classList.add('on');
  }

  /** 다 열렸다. mine = 나를 데려간다(빛을 그대로 두고 잡힘 컷으로 이어짐), 아니면 빛이 물러나고 문이 닫힌다 */
  end(spot: string, mine: boolean): void {
    if (!this.on || spot !== this.spot) return;
    this.on = false;
    if (mine) { setStallDoor(spot, 'wide'); clearTimeout(this.fadeTimer); this.fadeTimer = window.setTimeout(() => this.fadeOut(), 3000); return; }   // caught should follow at once; 3 s safety
    this.fadeOut();
    setStallDoor(spot, 'closed');
  }

  /** 서버 시계로 매 프레임: 문 칸 문을 중간쯤에 활짝, 안전망 해제 */
  update(serverNow: number): void {
    if (!this.on) return;
    if (!this.wide && serverNow >= this.doneAt - 600) { this.wide = true; setStallDoor(this.spot, 'wide'); }
    if (serverNow > this.doneAt + GRACE_MS) this.cancel();
  }

  /** 숨은 곳에서 나왔거나 층·잡힘으로 장면이 끝났다 */
  cancel(): void {
    if (this.on) setStallDoor(this.spot, 'closed');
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
