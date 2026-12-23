// '한 명 더' 이야기(T5-102)의 규칙만 모은 것: 어떤 퍼즐이 무엇을 밝히고, 어느 결말로 가는가. 글과 그림은 data/story.json 이고 여기에는 없다.
// 서버(현관 판정)와 클라(결말·노트)가 같은 함수를 쓴다.

/** 초승달의 흔적: 안 풀어도 되는 세 곳(옛 교지 · 책 속지 · 식지 않은 머그) */
export const TRACES = ['p-2f-pc', 'p-1f-library', 'p-6f-cafe'] as const;
/** 지하 표본 상자의 당직 일지 */
export const DUTY_LOG = 'p-b1-earth';
/** 이만큼 찾으면 초승달이 누구인지 안다 → 현관에서 대답할 수 있다 */
export const TRACES_TO_ANSWER = 2;

export const tracesOf = (solved: readonly string[]): number => TRACES.filter((id) => solved.includes(id)).length;
/** 현관에서 '여기 있어요'가 뜨는 조인가 */
export const canAnswer = (solved: readonly string[]): boolean => tracesOf(solved) >= TRACES_TO_ANSWER;

/** low = 탈출(열쇠만) · mid = 알아차림(당직 일지나 흔적 하나) · full = 대답 */
export type EndingTier = 'low' | 'mid' | 'full';
export function endingTier(solved: readonly string[], answered = false): EndingTier {
  if (answered && canAnswer(solved)) return 'full';
  return tracesOf(solved) > 0 || solved.includes(DUTY_LOG) ? 'mid' : 'low';
}
