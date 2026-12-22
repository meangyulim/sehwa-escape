// 품질 단계: high | low + 그리는 해상도 배율(scale). URL ?q= > localStorage > 자동.
// 자동(T5-76): 노는 동안 3초마다 평균 프레임 시간을 보고 먼저 해상도를 낮추고, 그래도 느리면 low 로 내린다(govern). 해상도로 안 빨라지면(CPU 가 느린 기기) 되돌린다.
export type Tier = 'high' | 'low';

const KEY = 'sehwa.quality';
type Listener = (t: Tier) => void;
const listeners: Listener[] = [];

function initial(): { tier: Tier; locked: boolean } {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return { tier: q, locked: true };
  const saved = localStorage.getItem(KEY);
  if (saved === 'high' || saved === 'low') return { tier: saved, locked: true };
  return { tier: 'high', locked: false };
}

const init = initial();
let tier: Tier = init.tier;
const locked = init.locked;        // 수동/URL 지정이면 단계는 자동으로 바꾸지 않음(그리고 캡처가 늘 같게 배율도 그대로)

/** most pixels drawn per frame (css px x ratio^2). 1080p at ratio 1.0 = 2.07M. A 2560x1440 screen at ratio 1.5 would be 8.3M. */
const MAX_PIXELS = 2_300_000;
/** frames closer together than this are skipped: 144 Hz draws at 72, 120 Hz at 60, 60 Hz untouched (T5-55) */
export const MIN_FRAME_MS = 12;
/** pixel ratio for a w x h css-px canvas: the tier's cap, then the pixel budget (never below 0.6) */
export function budgetRatio(dpr: number, cap: number, w: number, h: number): number {
  const byBudget = Math.sqrt(MAX_PIXELS / Math.max(1, w * h));
  return Math.max(0.6, Math.min(dpr, cap, byBudget));
}

// ---- 자동 조절 ----
/** 한 번 판단하는 길이(ms)와 기준: 34fps 보다 느리면 낮추고, 56fps 보다 빠르게 오래 가면 한 단계 되돌린다 */
const WIN_MS = 3000, SLOW_MS = 1000 / 34, VERY_SLOW_MS = 1000 / 22, FAST_MS = 1000 / 56, STEP = 0.15, MIN_SCALE = 0.55, GOOD_WINDOWS = 6;
export interface Gov { tier: Tier; scale: number; /** 직전 판단에서 해상도를 낮췄으면 그때 평균(ms) */ before: number; good: number; /** 해상도로는 안 빨라지는 기기 */ stuck: boolean; /** 올렸다가 다시 느려진 적이 있으면 더 올리지 않는다 */ noRaise: boolean; raised: boolean }
export const freshGov = (t: Tier): Gov => ({ tier: t, scale: 1, before: 0, good: 0, stuck: false, noRaise: false, raised: false });
/** 한 구간의 평균(avg)과 흔들림(jitter = 평균에서 벗어난 정도의 평균)으로 다음 상태를 정한다 */
export function govern(g: Gov, avg: number, jitter: number): Gov {
  const capped30 = Math.abs(avg - 1000 / 30) < 1.2 && jitter < 2.5;   // 절전 모드로 30Hz 에 묶인 화면: 느린 것이 아니다
  if (avg <= SLOW_MS || capped30) {
    const good = avg < FAST_MS ? g.good + 1 : 0;
    if (good >= GOOD_WINDOWS && g.scale < 1 && !g.noRaise) return { ...g, scale: Math.min(1, g.scale + STEP), before: 0, good: 0, raised: true };
    return { ...g, before: 0, good, raised: g.raised && good < 2 };
  }
  const down = { ...g, good: 0, raised: false, noRaise: g.noRaise || g.raised };
  const toLow: Gov = { ...freshGov('low'), noRaise: down.noRaise };
  if (g.before && avg > g.before * 0.93) return g.tier === 'high' ? toLow : { ...down, scale: Math.min(1, g.scale + STEP), before: 0, stuck: true };   // 화소가 아니라 물체 수·계산이 문제
  if (g.tier === 'high' && avg > VERY_SLOW_MS) return toLow;
  if (!g.stuck && g.scale - STEP >= MIN_SCALE - 1e-6) return { ...down, scale: g.scale - STEP, before: avg };
  return g.tier === 'high' ? toLow : { ...down, before: 0 };
}

let gov = freshGov(tier);
let sum = 0, frames = 0, from = 0;
let times: number[] = [];
const resLis: (() => void)[] = [];

export const quality = {
  get tier(): Tier { return tier; },
  /** 그리는 해상도 배율(1 = 단계 그대로) */
  get scale(): number { return gov.scale; },
  set(t: Tier, persist = true): void {
    if (persist) localStorage.setItem(KEY, t);
    gov = freshGov(t);
    if (t === tier) return;
    tier = t;
    for (const l of listeners) l(t);
  },
  onChange(l: Listener): void { listeners.push(l); },
  /** 배율만 바뀌었을 때(단계는 그대로) */
  onScale(l: () => void): void { resLis.push(l); },
  /** 매 프레임 호출. 앞 1초(워밍업)는 보지 않는다. 0.1초로 잘린 프레임(층 짓기·탭 전환)은 빼고 센다 */
  sample(dtMs: number, elapsedMs: number): void {
    if (locked || elapsedMs < 1000) return;
    if (!from) from = elapsedMs;
    if (dtMs < 99) { sum += dtMs; frames++; times.push(dtMs); }
    if (elapsedMs - from < WIN_MS) return;
    from = elapsedMs;
    if (frames >= 20) {
      const avg = sum / frames, jitter = times.reduce((a, t) => a + Math.abs(t - avg), 0) / frames, was = gov;
      gov = govern(gov, avg, jitter);
      if (gov.tier !== tier) { tier = gov.tier; for (const l of listeners) l(tier); } else if (gov.scale !== was.scale) for (const l of resLis) l();
    }
    sum = 0; frames = 0; times = [];
  },
};
