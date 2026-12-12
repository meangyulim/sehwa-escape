// 추격 연출용 화면 덮개: 자막(교무부장님 대사) · 첫 목격 가장자리 조임(B1) · 잡힘 컷(B2, 코코아).
// 글은 전부 호출자가 data/lines.json 에서 넘긴다. 모양은 STYLE 6절(판 rgba(14,22,38,.62), 글자 #E9E4D8, 강조 #FFC878).
const CSS = `
.cv-sub{position:fixed;left:50%;bottom:max(18%,110px);transform:translateX(-50%);z-index:30;max-width:70vw;padding:10px 18px;border-radius:14px;
 background:rgba(14,22,38,.62);border:1px solid rgba(157,184,255,.18);backdrop-filter:blur(6px);color:#E9E4D8;font:600 18px/1.35 Pretendard,system-ui,"Malgun Gothic",sans-serif;
 text-align:center;pointer-events:none;opacity:0;transition:opacity .25s}
.cv-sub.on{opacity:1}.cv-sub.me{color:#FFC878}
.cv-edge{position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;transition:opacity 1s;
 background:radial-gradient(ellipse at center,rgba(8,14,34,0) 36%,rgba(14,26,66,.6) 80%,rgba(6,10,26,.92) 100%)}
.cv-edge.on{opacity:1;transition-duration:.3s}
.cv-cut{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#FFF4E0;
 font-family:Pretendard,system-ui,"Malgun Gothic",sans-serif;background:#0A0F1C;opacity:0;transition:opacity .5s}
.cv-cut.show{display:flex}.cv-cut.in{opacity:1}
.cv-cut .warm{position:absolute;inset:0;opacity:0;transition:opacity 1.2s .5s;background:radial-gradient(ellipse at 50% 55%,#FFC878 0%,#E8A25A 38%,#7A4A2A 80%,#2A1A12 100%)}
.cv-cut.in .warm{opacity:.9}
.cv-cut svg{position:relative;width:min(34vw,200px);height:auto}
.cv-steam{animation:cvsteam 2.4s ease-in-out infinite;transform-origin:50% 100%}
.cv-steam.b{animation-delay:.8s}.cv-steam.c{animation-delay:1.6s}
@keyframes cvsteam{0%{opacity:0;transform:translateY(8px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-14px)}}
.cv-line{position:relative;min-height:2.6em;font-size:22px;font-weight:700;text-align:center;padding:0 24px;text-shadow:0 1px 6px rgba(60,30,10,.6)}
.cv-btn{position:relative;min-width:160px;min-height:52px;padding:0 28px;border-radius:26px;border:2px solid rgba(255,244,224,.7);background:rgba(60,30,10,.4);color:#FFF4E0;
 font:700 19px Pretendard,system-ui,"Malgun Gothic",sans-serif;opacity:0;pointer-events:none;transition:opacity .4s;touch-action:manipulation}
.cv-btn.on{opacity:1;pointer-events:auto}.cv-btn:active{transform:scale(.94);background:rgba(255,200,120,.5)}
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
  set(on: boolean): void { clearTimeout(this.timer); this.el.classList.toggle('on', on); }
  pulse(ms = 2200): void {
    this.el.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), ms);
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
