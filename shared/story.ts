// '한 명 더' 이야기(T5-102)의 규칙만 모은 것: 어떤 퍼즐이 무엇을 밝히고, 어느 결말로 가는가. 글과 그림은 data/story.json 이고 여기에는 없다.
// 서버(현관 판정)와 클라(결말·노트)가 같은 함수를 쓴다.

import { RULES, STORY } from './constants';

/** 초승달의 흔적: 안 풀어도 되는 세 곳(옛 교지 · 책 속지 · 식지 않은 머그) */
export const TRACES = ['p-2f-pc', 'p-1f-library', 'p-6f-cafe'] as const;
/** 지하 표본 상자의 당직 일지 */
export const DUTY_LOG = 'p-b1-earth';
/** 이만큼 찾으면 초승달이 누구인지 안다 → 현관에서 대답할 수 있다. 하나면 된다(T5-103, 12/24 선생님: "시간이 많지 않고 아이들이 플레이에 익숙하지 않을 수도") */
export const TRACES_TO_ANSWER = 1;
/** 열쇠 셋을 모은 조에게 알려 주는 한 곳: 현관과 같은 1층이고 교과 문제가 아니다 */
export const GUIDE_TRACE = 'p-1f-library';
/** 이만큼은 남아 있어야 '한 명 더 찾기'를 권한다(s). 한번 권했으면 KEEP 까지는 그대로 둔다 */
export const ONE_MORE = { MIN_S: 240, KEEP_S: 90 } as const;

/** 스토리 시간(T5-125)에 뜨는 것은 퍼즐 id 이거나 이것: 열쇠 셋이 모인 뒤 '명단에 한 명이 더 있다' */
export const LIST = 'list';
/** 노트의 '그날 밤' 여덟 장면과 그것을 밝히는 퍼즐(T5-143, 'answer' = 현관에서 '여기 있어요'). 앞 화면과 방마다의 기록이 이 id 로 센다. data/story.json diary 와 같아야 한다(story.test.ts) */
export const SCENES: readonly (readonly [id: string, from: string])[] = [
  ['d1', 'p-2f-tray'], ['d2', 'p-4f-piano'], ['d3', 'p-3f-switch'], ['d4', 'p-4f-hall'], ['d5', DUTY_LOG], ['d6', 'p-2f-keybox'], ['d7', 'p-1f-indicator'], ['d8', 'answer'],
];
/** 그 퍼즐이 밝히는 장면(없으면 null) */
export const sceneFrom = (from: string): string | null => SCENES.find(([, f]) => f === from)?.[0] ?? null;
/** 숨은 선생님과 그 방(T5-130). 앞 화면에 적기 전에 서버가 정말 그 방에 있는 학생인지 본다. 놓인 자리는 client/src/ui/teacherList.ts */
export const HIDDEN: Readonly<Record<string, string>> = { chem: '1f-chem', pe: 'b1-pe-office', geo: 'b1-edutech' };

/** 이만큼(글자, 빈칸 빼고)을 읽는 시간(s) */
export const readS = (letters: number): number => Math.min(STORY.MAX_S, Math.max(STORY.MIN_S, 3 + letters / 10));

export const tracesOf = (solved: readonly string[]): number => TRACES.filter((id) => solved.includes(id)).length;
/** 현관에서 '여기 있어요'가 뜨는 조인가 */
export const canAnswer = (solved: readonly string[]): boolean => tracesOf(solved) >= TRACES_TO_ANSWER;

/** low = 탈출(열쇠만) · mid = 알아차림(당직 일지나 흔적 하나) · full = 대답 */
export type EndingTier = 'low' | 'mid' | 'full';
export function endingTier(solved: readonly string[], answered = false): EndingTier {
  if (answered && canAnswer(solved)) return 'full';
  return tracesOf(solved) > 0 || solved.includes(DUTY_LOG) ? 'mid' : 'low';
}

/** 열쇠 셋이 모인 조의 '한 명 더 찾기'(T5-103): find = 권한다, found = 이미 누군지 안다, null = 말하지 않는다(열쇠가 모자라거나 시간이 없다).
 *  leftS = 남은 시간(s), 모르면 Infinity. offered = 이 화면이 이미 권했다 */
export type OneMore = 'find' | 'found' | null;
export function oneMore(solved: readonly string[], keys: number, leftS: number, offered = false): OneMore {
  if (keys < RULES.KEYS_TO_WIN) return null;
  if (canAnswer(solved)) return 'found';
  return leftS >= (offered ? ONE_MORE.KEEP_S : ONE_MORE.MIN_S) ? 'find' : null;
}

/** 나머지 이야기가 있는 곳(T5-128, 12/26 선생님: "도서관 미션까지는 어찌저찌 가는데 나머지 미션들은 어떻게 정보를 알고가?"). 한 줄 = 한 곳, 단계가 둘이면(지하) 앞을 풀어야 뒤가 열린다. 글은 data/story.json learn */
export const LEARN: readonly (readonly string[])[] = [[GUIDE_TRACE], ['p-2f-pc'], ['p-b1-circuit', DUTY_LOG], ['p-6f-cafe']];
/** id = 지금 할 단계(다 했으면 마지막 단계) */
export interface LearnRow { id: string; done: boolean }
/** 할 일의 '더 알아보기'(안 해도 나갈 수 있다): 열쇠 셋을 모으고 한 명이 누군지도 안 조에게만. 시간이 모자라면 비운다 — 그때는 현관만 말한다.
 *  도서관은 풀었으면 '한 명 더 찾기 ✓' 가 그 줄이니 다시 적지 않는다. offered = 이 화면이 이미 적었다 */
export function learnMore(solved: readonly string[], keys: number, leftS: number, offered = false): LearnRow[] {
  if (oneMore(solved, keys, leftS, offered) !== 'found' || leftS < (offered ? ONE_MORE.KEEP_S : ONE_MORE.MIN_S)) return [];
  return LEARN.flatMap((steps) => {
    const next = steps.find((id) => !solved.includes(id));
    return !next && steps[0] === GUIDE_TRACE ? [] : [{ id: next ?? steps[steps.length - 1]!, done: !next }];
  });
}
