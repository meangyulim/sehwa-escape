// 멋 부리기와 단속(GDD 4-2, T4-7) — 순수 함수만. 방(room.ts)·교무부장님 두뇌(chaser.ts)가 부른다.
//  style = PlayerInfo.style: STYLE_BIT(틴트 1·후드 2·귀걸이 4) + STYLE_GYM(8, 후드 압수) + STYLE_WIPED(16, 지운 적 있음).
//  멋 개수(시야·점수·별)는 늘 style & STYLE_MASK 로 센다.
import { SCORE, STYLE } from '@sehwa/shared/constants';
import { STYLE_BIT, STYLE_GYM, STYLE_MASK, STYLE_WIPED, wipeCode } from '@sehwa/shared/protocol';

/** 켠 멋 항목 수(0~3) */
export function styleCount(style: number): number {
  let n = 0;
  for (let b = style & STYLE_MASK; b; b &= b - 1) n++;
  return n;
}

/** 그 학생에 대한 교무부장님 시야 거리: 기본 + 항목당 STYLE.SIGHT_PER_ITEM(최대 +6m) */
export function styleSight(base: number, style: number): number {
  return base + STYLE.SIGHT_PER_ITEM * styleCount(style);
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

/** 잡혀서 지운 뒤: 멋 비트를 끄고, 후드였으면 GYM(체육복), 지운 적 있음 표시. 지울 게 없으면 그대로 */
export function wipedStyle(cur: number): number {
  if (styleCount(cur) === 0) return cur;
  return (cur & ~STYLE_MASK) | ((cur & STYLE_BIT.HOOD) ? STYLE_GYM : 0) | STYLE_WIPED;
}

/** 문지른 누적 시간(ms): 지난 누적 acc + 지금 누르는 중이면 since 부터 */
export function wipeHeld(acc: number, since: number | null, now: number): number {
  return acc + (since === null ? 0 : Math.max(0, now - since));
}

/** 물티슈 판정: 누적이 STYLE.WIPE_S 를 채웠는가 */
export function wipeDone(acc: number, since: number | null, now: number): boolean {
  return wipeHeld(acc, since, now) >= STYLE.WIPE_S * 1000;
}

/** 잡힌 학생의 snap 자세 칸(T5-5a, WIPE_CODE): 지울 멋이 있고 문질렀거나 누르는 중이면 물티슈 코드, 아니면 null(평소 자세) */
export function wipePosture(style: number, acc: number, since: number | null, now: number): number | null {
  if (styleCount(style) === 0 || (acc <= 0 && since === null)) return null;
  return wipeCode(wipeHeld(acc, since, now) / (STYLE.WIPE_S * 1000), since !== null);
}

/** 멋을 유지한 채 탈출한 학생 한 명의 조 점수 */
export function styleScore(style: number): number {
  return SCORE.STYLE * styleCount(style);
}

/** 잡힘 대사 lines.style.spotNight 의 번호: 켠 항목 중 하나(0 틴트·1 후드·2 귀걸이, 배열이 이 순서로 짝지어 있다). r ∈ [0,1). 없으면 -1 */
export function spotLineIndex(style: number, r: number): number {
  const on = [STYLE_BIT.TINT, STYLE_BIT.HOOD, STYLE_BIT.EARRING].flatMap((b, i) => (style & b ? [i] : []));
  if (!on.length) return -1;
  return on[Math.min(on.length - 1, Math.floor(r * on.length))]!;
}
