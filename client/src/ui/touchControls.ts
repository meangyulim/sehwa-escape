// 태블릿 터치 조작 UI (가로 화면). 왼쪽 반 = 떠 있는 조이스틱(손을 떼면 왼쪽 아래에 흐리게 남아 있다, T5-109: 처음 하는 학생은 아무것도 없는 화면 어디를 눌러야 하는지 모른다), 오른쪽 빈 곳 = 한 손가락 드래그 시점,
// 오른쪽 아래 = 조사·달리기(토글)·웅크리기(토글)·손전등(토글, 얻은 뒤에만, T5-89). 점프는 T5-54에서 뺐다. 모든 버튼 52px 이상, 모양은 STYLE 6절(theme.css 아이콘). 글자는 호출자가 lines.json 의 ui 에서 넘긴다.
import { fingerTurn, mouseTurn } from '../player/look';
import { FEEL } from '../player/tuning';
import { Fingers } from './fingers';
import { breathe, unlockHudAudio } from './hudAudio';
import './theme.css';
import type { InputState } from '../player/input';

// The offline player scene loads this module even on desktops without touch controls.
const query = new URLSearchParams(location.search);
if (query.get('mode') === 'player' && query.get('world') === '1') {
  void import('./offlineMap').then(({ mountOfflineMap }) => mountOfflineMap());
}

export interface UiLines { interact: string; run: string; crouch: string; stand: string; stamina: string; flash?: string; act: Record<string, string> }

const CSS = `
/* --sr = 아이폰을 눕혔을 때 카메라 쪽 여백이 큰 단추를 안쪽으로 미는 만큼. 전에는 큰 단추만 밀려 손전등과 겹쳤다(T5-123): 오른손 단추는 모두 함께 움직인다 */
.tc{--sr:max(0px,calc(env(safe-area-inset-right) - 20px));position:fixed;inset:0;pointer-events:none;z-index:20;font-family:var(--sans);color:#f3eee2}
.tc *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;touch-action:none;user-select:none}
.tc-zone{position:absolute;top:0;bottom:0;pointer-events:auto}
.tc-L{left:0;width:50%}.tc-R{right:0;width:50%}
.tc-base{position:absolute;width:150px;height:150px;margin:-75px 0 0 -75px;border-radius:50%;border:2px dashed rgba(243,238,226,.5);background:radial-gradient(circle,rgba(14,22,38,.05) 35%,rgba(14,22,38,.34) 72%);display:none}
.tc-knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:rgba(243,238,226,.9);box-shadow:inset 0 -4px 0 rgba(30,42,68,.22),0 4px 10px rgba(4,8,18,.45)}
@media (pointer:coarse){.tc-base{display:block;left:clamp(120px,20vw,200px);top:72%;opacity:.3;transition:opacity .25s}}
.tc-base.held{display:block;opacity:1;transition:none}
.tc-btn{position:absolute;pointer-events:auto;border-radius:50%;border:2px solid rgba(243,238,226,.58);background:rgba(14,22,38,.74);color:#f3eee2;font:700 12px/1.12 var(--sans);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;padding:4px;word-break:keep-all;box-shadow:0 4px 0 rgba(4,8,18,.62),0 9px 14px -6px rgba(4,8,18,.7);transition:transform .08s,box-shadow .08s,background .15s,border-color .15s,color .15s,opacity .15s}
.tc-btn::before{content:"";width:28px;height:28px;flex:none;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
.tc-btn:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(4,8,18,.62),0 3px 6px -3px rgba(4,8,18,.7)}
.tc-btn.on{background:rgba(255,200,120,.24);border-color:#ffc878;color:#ffc878}
.tc-btn.dim{opacity:.5}
/* 숨어 있는 동안 못 쓰는 버튼(달리기·웅크리기, T5-54): 50% + 눌리지 않음(손가락은 아래 시점 영역으로) */
.tc-btn.off{opacity:.5;pointer-events:none}
.tc-act{--i:var(--i-hand);right:calc(20px + var(--sr));bottom:max(20px,env(safe-area-inset-bottom));width:92px;height:92px;font-size:14px;border-color:rgba(255,200,120,.8)}
.tc-act::before{width:34px;height:34px}
.tc-run{--i:var(--i-run);right:calc(30px + var(--sr));bottom:134px;width:68px;height:68px}
.tc-crouch{--i:var(--i-crouch);right:calc(116px + var(--sr));bottom:116px;width:68px;height:68px}
/* 손에 든 것 = 분필을 들고 있을 때만 생기는 던지기 버튼(GDD 4-1). 흰 분필 그림, 찬 색(호박색 없음). 흐림 = 숨었거나 잡혀 있어 지금은 못 던짐 */
.tc-throw{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cg transform='rotate(-40 12 12)'%3E%3Crect x='9' y='2.5' width='6' height='19' rx='2.2'/%3E%3C/g%3E%3C/svg%3E");right:calc(222px + var(--sr));bottom:134px;width:72px;height:72px;border-color:rgba(205,222,248,.78);color:#e6efff;
 display:none;opacity:0;transform:scale(.6);transition:transform .3s cubic-bezier(.2,.9,.3,1.2),opacity .3s}
.tc-throw.show{display:flex}
.tc-throw.in{opacity:1;transform:scale(1)}
.tc-throw.in:active{transform:translateY(3px)}
.tc-throw.in.dim{opacity:.45;pointer-events:none}
/* 손전등(T5-89): 조가 손전등을 얻은 뒤에만. 조사 버튼 왼쪽 빈자리. 켜짐 = 찬 흰빛으로 차고 빛살이 있다, 꺼짐 = 어두운 판에 빛살 없이 빗금 */
.tc-flash{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cg transform='rotate(40 12 12)'%3E%3Cpath d='M7.6 7.4h8.8l-1.9 4.8H9.5z'/%3E%3Crect x='9.7' y='13' width='4.6' height='9.6' rx='1.5'/%3E%3C/g%3E%3C/svg%3E");right:calc(126px + var(--sr));bottom:26px;width:64px;height:64px;font-size:11px;display:none;border-color:rgba(205,222,248,.5);color:#b9c6dd}
.tc-flash.show{display:flex}
.tc-flash::before{width:26px;height:26px}
.tc-flash::after{content:"";position:absolute;left:50%;top:21px;width:32px;height:2.5px;margin:-1px 0 0 -16px;border-radius:2px;background:currentColor;transform:rotate(-42deg);box-shadow:0 0 0 2px rgba(14,22,38,.8)}
.tc-flash.lit{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cg transform='rotate(40 12 12)'%3E%3Cpath d='M7.6 7.4h8.8l-1.9 4.8H9.5z'/%3E%3Crect x='9.7' y='13' width='4.6' height='9.6' rx='1.5'/%3E%3Crect x='11.2' y='.6' width='1.6' height='4.6' rx='.8'/%3E%3Crect x='11.2' y='.6' width='1.6' height='4.6' rx='.8' transform='rotate(-38 12 9)'/%3E%3Crect x='11.2' y='.6' width='1.6' height='4.6' rx='.8' transform='rotate(38 12 9)'/%3E%3C/g%3E%3C/svg%3E");background:rgba(205,222,248,.3);border-color:#dce6ff;color:#f4f8ff}
.tc-flash.lit::after{display:none}
.tc-breath{position:absolute;inset:0;opacity:0;backdrop-filter:blur(5px);mask-image:radial-gradient(ellipse closest-side,transparent 72%,#000 135%)}
`;

export class TouchControls {
  private readonly root = document.createElement('div');
  private readonly bAct = btn('tc-act');
  private readonly bRun = btn('tc-run');
  private readonly bCrouch = btn('tc-crouch');
  private readonly bThrow = btn('tc-throw');
  private readonly bFlash = btn('tc-flash');
  private readonly blur = div('tc-breath');
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly fingers = new Fingers();
  private readonly off = new AbortController();

  constructor(private readonly input: InputState, private readonly lines: UiLines, parent: HTMLElement = document.body) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    this.root.className = 'tc';
    const zl = div('tc-zone tc-L'), zr = div('tc-zone tc-R');
    this.base.className = 'tc-base'; this.base.append(this.knob); this.knob.className = 'tc-knob'; zl.append(this.base);
    window.addEventListener('pointerdown', unlockHudAudio, { once:true });
    window.addEventListener('keydown', unlockHudAudio, { once:true });
    this.bAct.textContent = lines.interact; this.bRun.textContent = lines.run; this.bCrouch.textContent = lines.crouch; this.bThrow.textContent = lines.act['chalk.throw'] ?? ''; this.bFlash.textContent = lines.flash ?? '';
    this.root.append(this.blur, zl, zr, this.bAct, this.bRun, this.bCrouch, this.bThrow, this.bFlash);
    parent.append(this.root);
    this.bindFingers(zl, zr);
    this.bindKey(this.bAct, () => input.pressInteract()); this.bindKey(this.bThrow, () => input.pressThrow());
    this.bindKey(this.bCrouch, () => input.pressCrouch(), true); this.bindKey(this.bFlash, () => input.pressFlash(), true); this.bindKey(this.bRun, () => { input.runLatched = !input.runLatched; }, true);
    this.setPrompt(null);
  }

  /** 가까운 사물의 동작 이름(없으면 기본 '조사'). 흐리게 = 지금 할 수 있는 게 없음 */
  setPrompt(label: string | null): void {
    this.bAct.textContent = label ?? this.lines.interact;
    this.bAct.classList.toggle('dim', label === null);
  }
  /** 던지기 버튼: none = 빈손(버튼 없음), ready = 들고 있음, dim = 들고 있지만 지금은 못 던짐(숨음·잡힘) */
  setThrow(state: 'none' | 'ready' | 'dim'): void {
    const on = state !== 'none';
    if (on && !this.bThrow.classList.contains('show')) {
      this.bThrow.classList.add('show');
      void this.bThrow.offsetWidth;                 // display 가 먼저 켜져야 0.3초 전환이 돈다
    }
    this.bThrow.classList.toggle('in', on);
    this.bThrow.classList.toggle('dim', state === 'dim');
    if (!on && this.bThrow.classList.contains('show')) window.setTimeout(() => { if (!this.bThrow.classList.contains('in')) this.bThrow.classList.remove('show'); }, 320);
  }
  /** 손전등 버튼(T5-89): none = 아직 없음, on / off = 켜 둠 / 꺼 둠 */
  setFlash(state: 'none' | 'on' | 'off'): void {
    this.bFlash.classList.toggle('show', state !== 'none'); this.bFlash.classList.toggle('lit', state === 'on'); this.bFlash.setAttribute('aria-pressed', String(state === 'on'));
  }
  /** 움직이려고 미는 세기(0..1) */
  get pushMag(): number { return Math.min(1, Math.hypot(this.input.moveX, this.input.moveY)); }
  /** 조사 버튼이 '문 열기' 글자로 잠깐 커졌다 돌아온다 */
  pulseAct(label: string): void {
    this.bAct.textContent = label; this.bAct.classList.remove('dim');
    this.bAct.animate([{ transform:'scale(1)' }, { transform:'scale(1.3)' }, { transform:'scale(1)' }], { duration:700, iterations:2 });
  }
  /** 매 프레임: 스태미나(0..1), 웅크림, 달리기 토글 상태. hidden = 숨어 있는 동안 달리기·웅크리기를 흐리게(STYLE 6절 50%) */
  sync(stamina: number, crouching: boolean, volume = 1, hidden = false): void {
    const effort = Math.max(0, 1 - stamina / .4);
    this.blur.style.opacity = effort.toFixed(2);
    if (effort > 0) breathe(effort, volume);
    this.bCrouch.textContent = crouching ? this.lines.stand : this.lines.crouch;
    this.bCrouch.classList.toggle('on', crouching);
    this.bRun.classList.toggle('on', this.input.runLatched);
    this.bRun.classList.toggle('off', hidden); this.bCrouch.classList.toggle('off', hidden);
  }
  dispose(): void { this.off.abort(); this.root.remove(); }

  /** 손가락 하나하나를 창 전체에서 따라간다. 구역이 포인터를 붙잡게(setPointerCapture) 하지 않는다: 아이폰은 붙잡은 뒤에도 뗀 신호를 처음 누른 종이로 보낸다 */
  private bindFingers(left: HTMLElement, right: HTMLElement): void {
    const F = this.fingers, opt = { capture: true, passive: true, signal: this.off.signal } as const;
    for (const [zone, side] of [[left, 'walk'], [right, 'look']] as const) zone.addEventListener('pointerdown', (e) => {
      F.down(e.pointerId, side, e.clientX, e.clientY, e.timeStamp, innerWidth, e.isTrusted ? 0 : SLOP); this.stick();      // 믿을 수 없는(isTrusted 아닌) 이벤트 = 종이가 넘겨준 손가락(press.ts onTapThrough)
      if (e.pointerType === 'mouse' && e.isTrusted) try { zone.setPointerCapture(e.pointerId); } catch { /* 이미 뗐다 */ }      // 마우스는 창 밖으로 나가도 이어지게
    });
    addEventListener('pointermove', (e) => {
      if (!F.has(e.pointerId)) return;
      const d = F.move(e.pointerId, e.clientX, e.clientY, e.timeStamp);
      if (d) this.input.addLook(...(e.pointerType === 'mouse' ? mouseTurn(d.dx, d.dy) : fingerTurn(d))); else this.stick();
    }, opt);
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => { if (F.has(e.pointerId)) { F.up(e.pointerId); this.stick(); } }, opt);
    // 떠난 신호를 놓쳤어도 다음에 손을 대거나 뗄 때 풀린다: 터치 이벤트에는 지금 닿아 있는 손가락이 모두 들어 있다
    for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) addEventListener(t, (e) => { F.sync(Array.from(e.touches, (q) => ({ x: q.clientX, y: q.clientY }))); this.stick(); }, opt);
    const drop = (): void => { F.clear(); this.stick(); };
    // 창을 떠났을 때만. capture 로 들으면 종이의 단추가 포커스를 잃을 때마다 걸려, 안드로이드에서 종이를 덮고 걷기 시작하면 0.15초 뒤에 손을 놓쳤다(T5-111 검토)
    addEventListener('blur', drop, { signal: this.off.signal }); document.addEventListener('visibilitychange', drop, opt);
  }
  /** 조이스틱 그림과 걷는 방향을 지금 잡은 손가락에 맞춘다 */
  private stick(): void {
    const s = this.fingers.stick, b = this.base.style;
    this.base.classList.toggle('held', !!s);
    if (!s) { b.left = b.top = this.knob.style.transform = ''; this.input.joyX = 0; this.input.joyY = 0; return; }
    b.left = `${s.cx}px`; b.top = `${s.cy}px`;
    const d = Math.hypot(s.dx, s.dy), r = Math.min(1, FEEL.JOY_R / (d || 1)), dx = s.dx * r, dy = s.dy * r;
    this.knob.style.transform = `translate(${dx}px,${dy}px)`;
    const nx = dx / FEEL.JOY_R, ny = -dy / FEEL.JOY_R, m = Math.hypot(nx, ny);
    if (m < FEEL.DEADZONE) { this.input.joyX = 0; this.input.joyY = 0; return; }
    const k = (m - FEEL.DEADZONE) / (1 - FEEL.DEADZONE) / m;
    this.input.joyX = nx * k; this.input.joyY = ny * k;
  }
  /** 단추: 톡 누르면 눌리고, 단추 위에서 밀면 시점이 돈다(오른 엄지는 늘 단추 위에 놓인다. 화면이 낮은 폰에서는 빈자리가 거의 없다, T5-111).
   *  꾹 누르고 있으면 뗄 때까지 기다리지 않고 KEY_MS 에 눌린다. toggle = 켜고 끄는 단추: 그렇게 눌린 뒤 밀기 시작했으면 도로 돌려놓는다 */
  private bindKey(b: HTMLElement, fn: () => void, toggle = false): void {
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const { pointerId: id, clientX: x, clientY: y } = e, off = new AbortController(), opt = { capture: true, passive: true, signal: off.signal } as const;
      this.fingers.down(id, 'look', x, y, e.timeStamp, innerWidth, SLOP);
      let on = false, slid = false;
      const flip = (): void => { on = !on; fn(); }, timer = window.setTimeout(flip, KEY_MS), far = (m: PointerEvent): number => Math.hypot(m.clientX - x, m.clientY - y);
      off.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      addEventListener('pointermove', (m) => {
        if (m.pointerId !== id || slid || far(m) < SLOP) return;
        slid = true; clearTimeout(timer);
        if (on && toggle && m.timeStamp - e.timeStamp < UNDO_MS) flip();      // 한참 누르고 있다가 미는 것은 켠 채로 둘러보는 것이다
      }, opt);
      addEventListener('pointerup', (u) => {
        if (u.pointerId !== id) return;
        if (!on && (!slid || (u.timeStamp - e.timeStamp < FLICK_MS && far(u) < FLICK_PX))) flip();
        off.abort();
      }, opt);
      addEventListener('pointercancel', (u) => { if (u.pointerId === id) off.abort(); }, opt);
      this.off.signal.addEventListener('abort', () => off.abort(), { once: true });
    });
  }
}

/** 단추나 종이 위에서 시작한 손가락은 이만큼(px) 밀어야 끄는 것이다. 그 안은 누르며 손이 구른 것 */
const SLOP = 18;
/** 단추를 이만큼(ms) 누르고 있으면 뗄 때까지 기다리지 않는다 */
const KEY_MS = 150;
/** 누른 지 이만큼(ms) 안에 밀기 시작했으면 둘러보려고 엄지를 얹은 것이다: 켜고 끄는 단추를 도로 돌려놓는다. 더 오래 누르고 있었으면 일부러 켠 것 */
const UNDO_MS = 700;
/** 이보다 짧게(ms) 이만큼(px)도 안 밀고 뗐으면 톡 누르다 미끄러진 것이다 */
const FLICK_MS = 200, FLICK_PX = 40;

function div(cls: string): HTMLDivElement { const d = document.createElement('div'); d.className = cls; return d; }
function btn(cls: string): HTMLButtonElement { const b = document.createElement('button'); b.className = `tc-btn ${cls}`; b.type = 'button'; return b; }
