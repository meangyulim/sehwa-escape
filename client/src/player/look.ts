// 둘러보는 빠르기(T5-129, 12/26 선생님: "회전 민감도가 조금 아쉬운 것 같아"). 화면이 없는 순수 계산과 기기에 남는 설정 하나.
// 전에는 어떻게 밀든 1px 에 0.0045rad 이었다: 엄지로 한 번(150px) 밀면 39도, 뒤를 돌아보려면 다섯 번을 밀어야 했다.
// → 천천히 밀면 전과 같이 세밀하고, 보통으로 밀면 1.7배, 휙 밀면 2.7배 돈다. 위아래는 그만큼 빨라지지 않는다(돌아볼 때 화면이 천장이나 바닥으로 쏠리지 않게).
import { FEEL } from './tuning';

export const LOOK = {
  /** 미는 빠르기(px/ms)와 그때의 배율. 사이는 곧게 잇는다 */
  CURVE: [[.1, 1], [.5, 1.7], [1.6, 2.7]],
  /** 위아래는 좌우가 빨라진 만큼의 이 비율만 빨라진다 */
  UP: .3,
  /** 마우스는 운영체제가 이미 빠르기를 매긴다: 위아래만 덜 돈다 */
  MOUSE_UP: .75,
  /** 느리게 · 보통 · 빠르게 */
  LEVELS: [.65, 1, 1.5],
} as const;

const KEY = 'sehwa.look';
function load(): number {
  try { const v = localStorage.getItem(KEY), n = Number(v); return v !== null && LOOK.LEVELS[n] !== undefined ? n : 1; } catch { return 1; }
}
let level = load();
/** 고른 빠르기(0 느리게 · 1 보통 · 2 빠르게). 이 기기에 남는다 */
export const lookLevel = {
  get value(): number { return level; },
  set(n: number): void { if (LOOK.LEVELS[n] === undefined) return; level = n; try { localStorage.setItem(KEY, String(n)); } catch { /* 저장을 막은 브라우저: 이번 판만 */ } },
};

/** 미는 빠르기(px/ms) → 좌우 배율 */
export function gain(v: number): number {
  const c: readonly (readonly [number, number])[] = LOOK.CURVE; let from = c[0]!;
  if (v <= from[0]) return from[1];
  for (const to of c) { if (v <= to[0]) return from[1] + (to[1] - from[1]) * (v - from[0]) / (to[0] - from[0]); from = to; }
  return from[1];
}
/** 손가락이 민 만큼(px)과 그 빠르기(px/ms) → 돌 각도(rad) */
export function fingerTurn(d: { dx: number; dy: number; v: number }): [yaw: number, pitch: number] {
  const g = gain(d.v), k = FEEL.LOOK_TOUCH * LOOK.LEVELS[level]!;
  return [-d.dx * k * g, -d.dy * k * (1 + (g - 1) * LOOK.UP)];
}
/** 마우스로 끈 만큼(px) → 돌 각도(rad) */
export function mouseTurn(dx: number, dy: number): [yaw: number, pitch: number] {
  const k = FEEL.LOOK_MOUSE * LOOK.LEVELS[level]!;
  return [-dx * k, -dy * k * LOOK.MOUSE_UP];
}
