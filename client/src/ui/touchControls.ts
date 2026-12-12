// 태블릿 터치 조작 UI (가로 화면). 왼쪽 반 = 떠 있는 조이스틱, 오른쪽 빈 곳 = 한 손가락 드래그 시점,
// 오른쪽 아래 = 조사·점프·달리기(토글)·웅크리기(토글). 모든 버튼 44px 이상. 글자는 호출자가 lines.json 의 ui 에서 넘긴다.
import { FEEL } from '../player/tuning';
import type { InputState } from '../player/input';

export interface UiLines { interact: string; run: string; crouch: string; stand: string; jump: string; stamina: string; act: Record<string, string> }

const CSS = `
.tc{position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,"Malgun Gothic",sans-serif;color:#fff}
.tc *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;touch-action:none;user-select:none}
.tc-zone{position:absolute;top:0;bottom:0;pointer-events:auto}
.tc-L{left:0;width:45%}.tc-R{right:0;width:55%}
.tc-base{position:absolute;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);display:none}
.tc-knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.45)}
.tc-btn{position:absolute;pointer-events:auto;border-radius:50%;border:2px solid rgba(255,255,255,.5);background:rgba(20,24,40,.55);color:#fff;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.15;padding:4px}
.tc-btn.on{background:rgba(120,170,255,.7)}
.tc-btn.dim{opacity:.55}
.tc-act{right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));width:96px;height:96px;font-size:17px}
.tc-jump{right:136px;bottom:40px;width:72px;height:72px}
.tc-run{right:36px;bottom:140px;width:68px;height:68px}
.tc-crouch{right:124px;bottom:128px;width:68px;height:68px}
.tc-stam{position:absolute;left:16px;top:16px;width:120px;height:8px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden}
.tc-stam>i{display:block;height:100%;width:100%;background:#9fd0ff;transform-origin:left}
`;

export class TouchControls {
  private readonly root = document.createElement('div');
  private readonly bAct = btn('tc-act');
  private readonly bJump = btn('tc-jump');
  private readonly bRun = btn('tc-run');
  private readonly bCrouch = btn('tc-crouch');
  private readonly stam = document.createElement('i');
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');

  constructor(private readonly input: InputState, private readonly lines: UiLines, parent: HTMLElement = document.body) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    this.root.className = 'tc';
    const zl = div('tc-zone tc-L'), zr = div('tc-zone tc-R');
    this.base.className = 'tc-base'; this.base.append(this.knob); this.knob.className = 'tc-knob'; zl.append(this.base);
    const stamWrap = div('tc-stam'); stamWrap.append(this.stam); stamWrap.title = lines.stamina;
    this.bAct.textContent = lines.interact; this.bJump.textContent = lines.jump; this.bRun.textContent = lines.run; this.bCrouch.textContent = lines.crouch;
    this.root.append(zl, zr, this.bAct, this.bJump, this.bRun, this.bCrouch, stamWrap);
    parent.append(this.root);
    this.bindJoystick(zl); this.bindLook(zr);
    tap(this.bAct, () => input.pressInteract()); tap(this.bJump, () => input.pressJump()); tap(this.bCrouch, () => input.pressCrouch());
    tap(this.bRun, () => { input.runLatched = !input.runLatched; });
    this.setPrompt(null);
  }

  /** 가까운 사물의 동작 이름(없으면 기본 '조사'). 흐리게 = 지금 할 수 있는 게 없음 */
  setPrompt(label: string | null): void {
    this.bAct.textContent = label ?? this.lines.interact;
    this.bAct.classList.toggle('dim', label === null);
  }
  /** 매 프레임: 스태미나(0..1), 웅크림, 달리기 토글 상태 */
  sync(stamina: number, crouching: boolean): void {
    this.stam.style.transform = `scaleX(${stamina})`;
    this.bCrouch.textContent = crouching ? this.lines.stand : this.lines.crouch;
    this.bCrouch.classList.toggle('on', crouching);
    this.bRun.classList.toggle('on', this.input.runLatched);
  }
  dispose(): void { this.root.remove(); }

  private bindJoystick(zone: HTMLElement): void {
    let id = -1, cx = 0, cy = 0;
    const move = (e: PointerEvent): void => {
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > FEEL.JOY_R) { dx = (dx / d) * FEEL.JOY_R; dy = (dy / d) * FEEL.JOY_R; }
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      const nx = dx / FEEL.JOY_R, ny = -dy / FEEL.JOY_R, m = Math.hypot(nx, ny);
      if (m < FEEL.DEADZONE) { this.input.joyX = 0; this.input.joyY = 0; return; }
      const k = (m - FEEL.DEADZONE) / (1 - FEEL.DEADZONE) / m;
      this.input.joyX = nx * k; this.input.joyY = ny * k;
    };
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = -1; this.base.style.display = 'none'; this.input.joyX = 0; this.input.joyY = 0;
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      id = e.pointerId; zone.setPointerCapture(id); cx = e.clientX; cy = e.clientY;
      this.base.style.display = 'block'; this.base.style.left = `${cx}px`; this.base.style.top = `${cy}px`;
      this.knob.style.transform = 'translate(0,0)';
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  }

  private bindLook(zone: HTMLElement): void {
    let id = -1, lx = 0, ly = 0;
    zone.addEventListener('pointerdown', (e) => { if (id === -1) { id = e.pointerId; zone.setPointerCapture(id); lx = e.clientX; ly = e.clientY; } });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      this.input.addLook(-(e.clientX - lx) * FEEL.LOOK_TOUCH, -(e.clientY - ly) * FEEL.LOOK_TOUCH);
      lx = e.clientX; ly = e.clientY;
    });
    const end = (e: PointerEvent): void => { if (e.pointerId === id) id = -1; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  }
}

function div(cls: string): HTMLDivElement { const d = document.createElement('div'); d.className = cls; return d; }
function btn(cls: string): HTMLButtonElement { const b = document.createElement('button'); b.className = `tc-btn ${cls}`; b.type = 'button'; return b; }
function tap(b: HTMLElement, fn: () => void): void { b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }); }
