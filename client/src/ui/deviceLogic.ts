// 퍼즐 장치의 계산(화면 없음, 시험은 deviceLogic.test.ts). 정답은 여기 없다 — 판정은 서버 몫이고 장치는 답 글자만 만든다.

/** 숫자 바퀴: 끌어 돌린 위치(실수) → 창에 보이는 숫자 0~9 */
export const wheelDigit = (v: number): number => ((Math.round(v) % 10) + 10) % 10;

/** 금고 다이얼(눈금 30). 진짜 금고처럼 오른쪽으로 돌려 첫 수, 왼쪽으로 되돌려 둘째 수. 다시 오른쪽으로 돌리면 처음부터.
 *  a = 오른쪽으로 돌린 각도(도), ext = 지금 방향으로 가장 멀리 간 각도, first = 방향을 바꾼 순간 잠긴 첫 수 */
export interface SafeDial { a: number; ext: number; first: number | null }
export const SAFE_MARKS = 30, SAFE_STEP = 360 / SAFE_MARKS;
/** 손떨림으로 방향이 바뀐 것으로 치지 않는 눈금 수: 첫 수를 잠글 때 / 처음부터 다시 할 때 */
const LOCK_BACK = 1.5, RESTART = 2.5;
export const freshSafe = (): SafeDial => ({ a: 0, ext: 0, first: null });
export const safeNumber = (a: number): number => ((Math.round(a / SAFE_STEP) % SAFE_MARKS) + SAFE_MARKS) % SAFE_MARKS;
export function turnSafe(s: SafeDial, da: number): SafeDial {
  const a = s.a + da;
  if (s.first === null) {
    if (a >= s.ext) return { a, ext: a, first: null };
    return s.ext - a > LOCK_BACK * SAFE_STEP ? { a, ext: a, first: safeNumber(s.ext) } : { ...s, a };
  }
  if (a <= s.ext) return { ...s, a, ext: a };
  return a - s.ext > RESTART * SAFE_STEP ? { a, ext: a, first: null } : { ...s, a };
}
export const safeCode = (s: SafeDial): string => (s.first === null ? '' : `${s.first}${safeNumber(s.a)}`);

/** 분류 카드: 뽑은 차례대로, 다시 누르면 도로 넣는다. max 장까지 */
export function toggleCard(picked: readonly string[], c: string, max: number): string[] {
  return picked.includes(c) ? picked.filter((x) => x !== c) : picked.length < max ? [...picked, c] : [...picked];
}
/** 시험관: 빈 첫 칸에 채운다. 다 찼으면 그대로(at = -1) */
export function fillTube(tubes: readonly (string | null)[], color: string): { tubes: (string | null)[]; at: number } {
  const at = tubes.findIndex((t) => t === null), next = [...tubes];
  if (at >= 0) next[at] = color;
  return { tubes: next, at };
}
/** 건반: 도 = 0(반음 수). 녹음은 솔(7) 하나라 재생 빠르기로 음을 만든다 */
export const PIANO: readonly { name: string; semi: number }[] = [
  { name: '도', semi: 0 }, { name: '레', semi: 2 }, { name: '미', semi: 4 }, { name: '파', semi: 5 }, { name: '솔', semi: 7 }, { name: '라', semi: 9 }, { name: '시', semi: 11 }, { name: '높은 도', semi: 12 },
];
export const pianoRate = (semi: number): number => 2 ** ((semi - 7) / 12);
