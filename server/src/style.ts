// 멋 부리기와 단속(GDD 4-2, T4-7 · '다음 판 규칙' T5-34) — 순수 함수만. 방(room.ts)·교무부장님 두뇌(chaser.ts)가 부른다.
//  style = PlayerInfo.style: STYLE_BIT(틴트 1·후드 2·귀걸이 4) + STYLE_GYM(8, 후드 압수) + STYLE_WIPED(16, 틴트·귀걸이를 지운 적 있음).
//  지울 것이 있는가는 style & STYLE_MASK, 점수·별은 style & STYLE_SCORED(틴트·귀걸이), 시야는 비트마다 STYLE.SIGHT.
import { SCORE, STYLE } from '@sehwa/shared/constants';
import { STYLE_BIT, STYLE_GYM, STYLE_MASK, STYLE_SCORED, STYLE_WIPED, wipeCode } from '@sehwa/shared/protocol';

function bits(v: number): number {
  let n = 0;
  for (let b = v; b; b &= b - 1) n++;
  return n;
}

/** 켠 멋 항목 수(0~3) — 지울 것이 있는가 */
export function styleCount(style: number): number {
  return bits(style & STYLE_MASK);
}

/** 점수·별에 세는 멋 수(0~2): 틴트·귀걸이(T5-34, 후드는 장식) */
export function scoredCount(style: number): number {
  return bits(style & STYLE_SCORED);
}

/** 그 학생에 대한 교무부장님 시야 거리: 기본 + 틴트 STYLE.SIGHT.TINT + 후드 .HOOD + 귀걸이 .EARRING (T5-34) */
export function styleSight(base: number, style: number): number {
  return base
    + (style & STYLE_BIT.TINT ? STYLE.SIGHT.TINT : 0)
    + (style & STYLE_BIT.HOOD ? STYLE.SIGHT.HOOD : 0)
    + (style & STYLE_BIT.EARRING ? STYLE.SIGHT.EARRING : 0);
}

/** 대기 화면 토글(C style, lobby): 멋 비트만 받는다 */
export function lobbyStyle(req: number): number {
  return req & STYLE_MASK;
}

const REDO = STYLE_BIT.TINT | STYLE_BIT.EARRING;
/** 화장실 거울(C style, 밤): 틴트·귀걸이만 req 대로, 후드·GYM·WIPED 는 지금 그대로(사복은 다시 못 입음) */
export function mirrorStyle(cur: number, req: number): number {
  return (cur & ~REDO) | (req & REDO);
}

/** 교무실에서 다 지운 뒤: 멋 비트를 끄고, 후드였으면 GYM(체육복), 틴트·귀걸이를 지웠으면 WIPED. 지울 게 없으면 그대로 */
export function wipedStyle(cur: number): number {
  if (styleCount(cur) === 0) return cur;
  return (cur & ~STYLE_MASK) | ((cur & STYLE_BIT.HOOD) ? STYLE_GYM : 0) | ((cur & STYLE_SCORED) ? STYLE_WIPED : 0);
}

/** 교무실 지우기 전체 시간(ms, T5-34): 틴트 닦기 STYLE.WIPE_S → 귀걸이 빼기 STYLE.EARRING_OFF_S, 하지 않은 것은 건너뜀. 후드만이면 0(바로 반납) */
export function officeWipeMs(style: number): number {
  return ((style & STYLE_BIT.TINT ? STYLE.WIPE_S : 0) + (style & STYLE_BIT.EARRING ? STYLE.EARRING_OFF_S : 0)) * 1000;
}

/** 저절로 지우기(T5-34): since(시작 서버 시각)부터 totalMs 가 지났는가 */
export function wipeDone(since: number | null, now: number, totalMs: number): boolean {
  return since !== null && now - since >= totalMs;
}

/** 지우는 중인 학생의 snap 자세 칸(T5-5a, WIPE_CODE): totalMs 동안 since 부터 k 0→1, 늘 hold. 지우는 중이 아니면 null(평소 자세) */
export function wipePosture(totalMs: number, since: number | null, now: number): number | null {
  if (totalMs <= 0 || since === null) return null;
  return wipeCode((now - since) / totalMs, true);
}

/** 틴트 봐주기(T5-34): 틴트를 바른 채이고 이번 판에 봐주기를 STYLE.SPARE_MAX 번 다 쓰지 않았다 */
export function canSpare(style: number, used: number): boolean {
  return (style & STYLE_BIT.TINT) !== 0 && used < STYLE.SPARE_MAX;
}

/** 봐주기로 다 닦은 뒤: 틴트만 끄고 WIPED. 후드·귀걸이는 그대로(반납하지 않음) */
export function sparedStyle(cur: number): number {
  return (cur & ~STYLE_BIT.TINT) | STYLE_WIPED;
}

/** 멋을 유지한 채 탈출한 학생 한 명의 조 점수: 틴트·귀걸이 하나당 SCORE.STYLE(후드 0) */
export function styleScore(style: number): number {
  return SCORE.STYLE * scoredCount(style);
}

/** 잡힘 대사 lines.style.spotNight 의 번호: 켠 항목 중 하나(0 틴트·1 후드·2 귀걸이, 배열이 이 순서로 짝지어 있다). r ∈ [0,1). 없으면 -1 */
export function spotLineIndex(style: number, r: number): number {
  const on = [STYLE_BIT.TINT, STYLE_BIT.HOOD, STYLE_BIT.EARRING].flatMap((b, i) => (style & b ? [i] : []));
  if (!on.length) return -1;
  return on[Math.min(on.length - 1, Math.floor(r * on.length))]!;
}
