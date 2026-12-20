// 추격 연출용 화면 덮개: 자막(교무부장님 대사) · 첫 목격 가장자리 조임(B1) · 잡힘 컷(B2, 코코아).
// 글은 전부 호출자가 data/lines.json 에서 넘긴다. 모양은 STYLE 6절(판 rgba(14,22,38,.62), 글자 #E9E4D8, 강조 #FFC878).
const CSS = `
.cv-sub{position:fixed;left:50%;bottom:max(18%,110px);transform:translateX(-50%);z-index:30;max-width:70vw;padding:10px 18px;border-radius:14px;
 background:rgba(14,22,38,.62);border:1px solid rgba(157,184,255,.18);backdrop-filter:blur(6px);color:#E9E4D8;font:600 18px/1.35 Pretendard,system-ui,"Malgun Gothic",sans-serif;
 text-align:center;pointer-events:none;opacity:0;transition:opacity .25s}
.cv-sub.on{opacity:1}.cv-sub.me{color:#FFC878}
.cv-edge{position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;transition:opacity 1s;
 background:radial-gradient(ellipse at center,rgba(8,14,34,0) 39%,rgba(14,26,66,.6) 80%,rgba(6,10,26,.92) 100%)}
.cv-edge.on{opacity:1;transition-duration:.3s}
/* T3-70: 가까울수록 깊어지는 조임. 같은 판을 한 겹 더 얹고 투명도만 올린다(가운데 55%는 언제나 비움) */
.cv-edge::after{content:"";position:absolute;inset:0;opacity:var(--d,0);transition:opacity 1s;
 background:radial-gradient(ellipse at center,rgba(8,14,34,0) 39%,rgba(14,26,66,.9) 80%,rgba(6,10,26,.9) 100%)}
.cv-dip{position:fixed;inset:0;z-index:24;pointer-events:none;opacity:0;background:#0A0F1C}
.cv-dip.on{opacity:.55;transition:opacity .08s}
.cv-dip.off{transition:opacity .35s}
.cv-cut{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#FFF4E0;
 font-family:Pretendard,system-ui,"Malgun Gothic",sans-serif;background:#0A0F1C;opacity:0;transition:opacity .5s}
.cv-cut.show{display:flex}.cv-cut.in{opacity:1}
.cv-cut .warm{position:absolute;inset:0;opacity:0;transition:opacity 1.2s .5s;background:radial-gradient(ellipse at 50% 55%,#FFC878 0%,#E8A25A 38%,#7A4A2A 80%,#2A1A12 100%)}
.cv-cut.in .warm{opacity:.9}
.cv-cut svg{position:relative;width:min(34vw,200px);height:auto}
.cv-steam{animation:cvsteam 2.4s ease-in-out infinite;transform-origin:50% 100%}
.cv-steam.b{animation-delay:.8s}.cv-steam.c{animation-delay:1.6s}
@keyframes cvsteam{0%{opacity:0;transform:translateY(8px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-14px)}}
.cv-line{position:relative;min-height:2.6em;font-size:22px;font-weight:700;text-align:center;padding:0 24px;word-break:keep-all;text-shadow:0 1px 6px rgba(60,30,10,.6)}
.cv-btn{position:relative;min-width:160px;min-height:52px;padding:0 28px;border-radius:26px;border:2px solid rgba(255,244,224,.7);background:rgba(60,30,10,.4);color:#FFF4E0;
 font:700 19px Pretendard,system-ui,"Malgun Gothic",sans-serif;opacity:0;pointer-events:none;transition:opacity .4s;touch-action:manipulation}
.cv-btn.on{opacity:1;pointer-events:auto}.cv-btn:active{transform:scale(.94);background:rgba(255,200,120,.5)}

/* T4-2-2 (GDD 4절 '잡힌 60초가 단서가 된다'): 코코아 기다림은 화면을 덮지 않는다 — 대기석에 앉은 채 벽 달력을 읽고 분실물 상자를 조사해야 하므로
   작은 쪽지 한 장(머그 + 한 줄 + 일어나기)으로 위쪽 가운데에 둔다. T4-9: 반투명 갈색 카드 금지(STYLE 6절) → 테이프 붙인 종이 쪽지.
   미니맵(오른쪽 위)과 겹치지 않게 폭을 줄이고, 좁은 폰에서는 메모 띠 아래 왼쪽으로 내린다. 남은 시간은 머그의 코코아 높이로만 */
.cv-cut.cw{position:fixed;inset:auto;top:calc(max(16px,env(safe-area-inset-top)) + 58px);left:max(392px,calc(50% - 130px));
 width:clamp(190px,calc(100vw - 392px - clamp(174px,18vw,236px) - 28px),250px);box-sizing:border-box;z-index:31;display:none;color:var(--ink);
 grid-template-columns:44px 1fr;align-items:center;gap:0 10px;padding:12px 14px 10px;border-radius:3px;pointer-events:none;transition:opacity .5s;
 background:var(--grain),linear-gradient(176deg,#f7f3e9,var(--paper) 55%,#ece5d4);filter:brightness(.88);transform:rotate(-1deg)}
.cv-cut.cw.show{display:grid}
.cv-cut.cw .warm{display:none}
.cv-cut.cw.tape::before{left:50%;margin-left:-36px;width:72px;transform:rotate(2deg)}
.cv-cut.cw svg{grid-row:1/3;width:44px}
.cv-cut.cw svg g{stroke:rgba(30,42,68,.5)}
.cv-cut.cw .cw-secs{min-height:0;grid-column:2;margin-top:4px;padding:0;font:800 14px/1.3 var(--sans);color:var(--ink);text-align:left;text-shadow:none;word-break:keep-all}
.cv-cut.cw .cw-secs[hidden]{display:none}
.cv-cut.cw .cv-line:not(.cw-secs){min-height:0;font:600 15px/1.3 var(--sans);color:var(--ink);text-align:left;padding:0;grid-column:2;text-shadow:none;word-break:keep-all}
.cv-cut.cw .cv-btn{display:none;grid-column:1/-1;min-width:0;min-height:44px;margin-top:8px;padding:0 16px;border:0;border-radius:6px;color:var(--ink);
 background:var(--grain),var(--amber);box-shadow:0 4px 0 var(--amber-deep);font:800 16px var(--sans);pointer-events:auto}
.cv-cut.cw .cv-btn:active{transform:translateY(3px);box-shadow:0 1px 0 var(--amber-deep);background:var(--grain),var(--amber)}
.cv-cut.cw .cv-btn.on{display:block}
@media (max-width:775px),(max-height:460px){.cv-cut.cw{left:max(16px,env(safe-area-inset-left));top:calc(max(16px,env(safe-area-inset-top)) + 132px);width:min(230px,60vw)}}
`;

function injectCss(): void {
  if (document.getElementById('cv-css')) return;
  const s = document.createElement('style'); s.id = 'cv-css'; s.textContent = CSS; document.head.append(s);
}

/** 교무부장님·내 목소리 자막. 한 번에 한 줄, 새 줄이 오면 바로 바뀐다 */
export class Subtitle {
  private readonly el = document.createElement('div');
  private timer = 0;
  constructor() { injectCss(); this.el.className = 'cv-sub'; document.body.append(this.el); }
  show(text: string, opts: { me?: boolean; ms?: number } = {}): void {
    if (!text) return;
    this.el.textContent = text;
    this.el.classList.toggle('me', !!opts.me);
    this.el.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), opts.ms ?? 2000);
  }
}

/** 쫓기는 본인에게만: 추격 대상인 동안 화면 가장자리가 어두운 남색으로 조여든다(들어올 때 0.3초, 풀릴 때 1초) */
export class EdgeSqueeze {
  private readonly el = document.createElement('div');
  private timer = 0;
  constructor() { injectCss(); this.el.className = 'cv-edge'; document.body.append(this.el); }
  set(on: boolean): void { clearTimeout(this.timer); this.el.classList.toggle('on', on); if (!on) this.depth(0); }
  /** 0 = 기본 조임, 1 = 가장 깊은 조임(기본의 1.6배쯤). 거리에 따라 매 프레임 불러도 된다 */
  depth(t: number): void { this.el.style.setProperty('--d', String(Math.max(0, Math.min(1, t)).toFixed(3))); }
  pulse(ms = 2200): void {
    this.el.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), ms);
  }
}

/** 층을 옮길 때 화면이 잠깐 어두워졌다 돌아온다(0.08초 + 0.35초). 조작은 막지 않는다. */
export class FloorDip {
  private readonly el = document.createElement('div');
  private timer = 0;
  constructor() { injectCss(); this.el.className = 'cv-dip off'; document.body.append(this.el); }
  play(): void {
    clearTimeout(this.timer);
    this.el.classList.remove('off'); this.el.classList.add('on');
    this.timer = window.setTimeout(() => { this.el.classList.add('off'); this.el.classList.remove('on'); }, 90);
  }
}

export interface CaughtCutText { lines: string[]; restart: string }

/**
 * B2 잡힘 컷: 암전 → 따뜻한 방, 김 나는 머그(코코아). 잡힌 사람의 혼잣말이 한 줄씩 나오고, 버튼(44px 이상)을 누르면 다시 시작한다.
 * 버튼을 안 눌러도 autoMs 뒤에는 저절로 시작한다(태블릿에서 멈춰 서지 않게).
 */
export class CaughtCut {
  private readonly el = document.createElement('div');
  private readonly line = document.createElement('div');
  private readonly btn = document.createElement('button');
  private timers: number[] = [];
  private active = false;
  constructor(private readonly text: CaughtCutText, private readonly onChime: () => void = () => {}) {
    injectCss();
    this.el.className = 'cv-cut';
    this.el.innerHTML = `<div class="warm"></div>
<svg viewBox="0 0 120 120" aria-hidden="true">
 <g fill="none" stroke="#FFF4E0" stroke-width="4" stroke-linecap="round">
  <path class="cv-steam" d="M44 40 q-8 -10 0 -20"/><path class="cv-steam b" d="M60 40 q-8 -10 0 -20"/><path class="cv-steam c" d="M76 40 q-8 -10 0 -20"/>
 </g>
 <path d="M28 50 h64 v34 a22 22 0 0 1 -22 22 h-20 a22 22 0 0 1 -22 -22 z" fill="#F3F2EF" stroke="#0A0F1C" stroke-width="4" stroke-linejoin="round"/>
 <path d="M92 58 h6 a12 12 0 0 1 0 24 h-8" fill="none" stroke="#0A0F1C" stroke-width="4" stroke-linecap="round"/>
 <ellipse cx="60" cy="52" rx="32" ry="6" fill="#6B3E26"/>
</svg>`;
    this.line.className = 'cv-line';
    this.btn.className = 'cv-btn'; this.btn.type = 'button'; this.btn.textContent = text.restart;
    this.el.append(this.line, this.btn);
    document.body.append(this.el);
  }
  get isActive(): boolean { return this.active; }

  show(onRestart: () => void, autoMs = 12000): void {
    if (this.active) return;
    this.active = true;
    const done = () => {
      if (!this.active) return;
      this.active = false; this.timers.forEach(clearTimeout); this.timers = [];
      this.el.classList.remove('in'); this.btn.classList.remove('on');
      this.timers.push(window.setTimeout(() => { this.el.classList.remove('show'); onRestart(); }, 350));
    };
    this.btn.onclick = done;
    this.line.textContent = '';
    this.el.classList.add('show');
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('in')));
    this.timers.push(window.setTimeout(this.onChime, 700));
    this.text.lines.slice(0, 3).forEach((t, i) => this.timers.push(window.setTimeout(() => { this.line.textContent = t; }, 1100 + i * 2200)));
    this.timers.push(window.setTimeout(() => this.btn.classList.add('on'), 2800));
    this.timers.push(window.setTimeout(done, autoMs));
  }
}

/** wait = "{s}초 뒤 ..." (ui.cocoaWait), ready = ui.cocoaReady */
export interface CocoaWaitText { lines: string[]; ready: string; leave: string; wait: string; /** no teammate to rescue (solo): no key = no countdown line */ waitSolo?: string }

/**
 * Night net mode caught screen (GDD 4, P-23): the same warm room as CaughtCut, but the mug empties until `releaseAt`
 * (server clock). When it is empty the '일어나기' button (44px+) lights up and calls onLeave (C standUp).
 * A teammate's rescue hides it from outside via hide().
 */
export class CocoaWait {
  private readonly el = document.createElement('div');
  private readonly line = document.createElement('div');
  private readonly btn = document.createElement('button');
  private readonly liquid: SVGRectElement;
  private readonly surface: SVGEllipseElement;
  private readonly secs: HTMLElement;
  private readonly steam: SVGElement[];
  private timers: number[] = [];
  private releaseAt = 0;
  private total = 1;
  private shown = false;
  private ready = false;
  private lockUntil = 0;
  private wiping = false;
  private solo = false;
  private secsShown = '';
  constructor(private readonly text: CocoaWaitText, private readonly onLeave: () => void, private readonly onChime: () => void = () => {}) {
    injectCss();
    this.el.className = 'cv-cut cw paper tape';
    this.el.innerHTML = `<div class="warm"></div>
<svg viewBox="0 0 120 120" aria-hidden="true">
 <g fill="none" stroke="#FFF4E0" stroke-width="4" stroke-linecap="round">
  <path class="cv-steam" d="M44 40 q-8 -10 0 -20"/><path class="cv-steam b" d="M60 40 q-8 -10 0 -20"/><path class="cv-steam c" d="M76 40 q-8 -10 0 -20"/>
 </g>
 <clipPath id="cw-body"><path d="M28 50 h64 v34 a22 22 0 0 1 -22 22 h-20 a22 22 0 0 1 -22 -22 z"/></clipPath>
 <path d="M28 50 h64 v34 a22 22 0 0 1 -22 22 h-20 a22 22 0 0 1 -22 -22 z" fill="#F3F2EF"/>
 <rect class="cw-liq" x="28" y="52" width="64" height="56" fill="#6B3E26" clip-path="url(#cw-body)"/>
 <ellipse class="cw-surf" cx="60" cy="52" rx="32" ry="6" fill="#8A5636" clip-path="url(#cw-body)"/>
 <path d="M28 50 h64 v34 a22 22 0 0 1 -22 22 h-20 a22 22 0 0 1 -22 -22 z" fill="none" stroke="#0A0F1C" stroke-width="4" stroke-linejoin="round"/>
 <path d="M92 58 h6 a12 12 0 0 1 0 24 h-8" fill="none" stroke="#0A0F1C" stroke-width="4" stroke-linecap="round"/>
</svg>
<div class="cv-line cw-secs"></div>`;
    this.liquid = this.el.querySelector<SVGRectElement>('.cw-liq')!;
    this.surface = this.el.querySelector<SVGEllipseElement>('.cw-surf')!;
    this.secs = this.el.querySelector<HTMLElement>('.cw-secs')!;
    this.secs.hidden = true;
    this.steam = [this.el.querySelector('.cv-steam')!.parentElement as unknown as SVGElement];     // the group (the paths' own animation owns their opacity)
    this.line.className = 'cv-line';
    this.btn.className = 'cv-btn'; this.btn.type = 'button'; this.btn.textContent = text.leave;
    this.btn.onclick = () => this.leave();
    this.el.append(this.line, this.btn);
    document.body.append(this.el);
  }
  get isShown(): boolean { return this.shown; }

  /** releaseAt = server ms. totalMs = full cocoa duration (RULES.SELF_RELEASE_S * 1000), only for the mug level. */
  show(releaseAt: number, totalMs: number): void {
    this.releaseAt = releaseAt; this.total = Math.max(1, totalMs);
    if (this.shown) return;
    this.shown = true; this.ready = false; this.lockUntil = 0;
    this.btn.classList.remove('on'); this.line.textContent = '';
    this.el.classList.add('show');
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('in')));
    this.timers.push(window.setTimeout(this.onChime, 700));
    this.text.lines.slice(0, 3).forEach((t, i) => this.timers.push(window.setTimeout(() => { if (!this.ready) this.line.textContent = t; }, 1100 + i * 2200)));
  }
  /** Solo (no teammate): the countdown line uses text.waitSolo, and is empty when that key is missing */
  setSolo(on: boolean): void { this.solo = on; }
  /** The server moved releaseAt (pause) */
  setRelease(releaseAt: number): void { this.releaseAt = releaseAt; }
  /** While the player rubs off the style the countdown line is hidden (T5-32) */
  setWiping(on: boolean): void { this.wiping = on; }
  /** Server said 'too early': keep the button off for a moment */
  retry(ms = 800): void { this.lockUntil = performance.now() + ms; this.ready = false; this.btn.classList.remove('on'); }

  /** Every frame while shown, with the estimated server time (ms) */
  update(serverNow: number): void {
    if (!this.shown) return;
    const left = this.releaseAt - serverNow;
    const frac = Math.max(0, Math.min(1, left / this.total));
    const y = 56 + (1 - frac) * 48;
    this.liquid.setAttribute('y', String(y));
    this.surface.setAttribute('cy', String(y));
    this.steam.forEach(e => e.setAttribute('opacity', String(frac > 0.12 ? Math.min(1, frac * 1.4) : 0)));     // no numbers (ART_SIGNATURE 5): the cocoa sinks and the steam thins
    const tpl = this.solo ? this.text.waitSolo : this.text.wait;
    const secs = left > 0 && !this.wiping && tpl ? tpl.replace('{s}', String(Math.ceil(left / 1000))) : '';
    if (secs !== this.secsShown) { this.secsShown = secs; this.secs.textContent = secs; this.secs.hidden = secs === ''; }
    const ok = left <= 0 && performance.now() >= this.lockUntil;
    if (ok && !this.ready) {
      this.ready = true;
      this.line.textContent = this.text.ready;
      this.btn.classList.add('on');
    }
  }

  private leave(): void {
    if (!this.ready) return;
    this.ready = false; this.btn.classList.remove('on');
    this.lockUntil = performance.now() + 1500;
    this.onLeave();
  }

  hide(): void {
    if (!this.shown) return;
    this.shown = false; this.ready = false; this.wiping = false; this.secsShown = ''; this.secs.hidden = true;
    this.timers.forEach(clearTimeout); this.timers = [];
    this.el.classList.remove('in'); this.btn.classList.remove('on');
    this.timers.push(window.setTimeout(() => this.el.classList.remove('show'), 500));
  }
}
