// 그날 못 한 곡(T5-102): 음악실 피아노로 친 우리 조의 네 음으로 시작해, 괴담과 달리 이번에는 끝까지 간다.
// 새 소리 파일 없이 피아노 표본 하나(piano-g = 솔)의 빠르기를 바꿔 친다. 다장조라 네 음(도 레 미 솔)이 어떤 차례여도 첫 마디 화음에 맞는다.
export interface SongNote { at: number; semi: number; db: number; len: number }
/** 한 박(초) */
const BEAT = 0.6;
const SEMI: Readonly<Record<string, number>> = { 도: 0, 레: 2, 미: 4, 솔: 7 };
/** [반음, 박] — 첫째·셋째 마디는 조의 네 음 */
const TUNE: readonly (readonly (readonly [number, number])[] | null)[] = [
  null, [[7, 1], [9, 1], [7, 2]], null, [[4, 1], [2, 1], [2, 2]],
  [[9, 1], [9, 1], [7, 1], [4, 1]], [[5, 1], [4, 1], [2, 2]], [[4, 1], [2, 1], [0, 1], [-5, 1]], [[0, 4]],
];
const C = [-12, -5, -8, -5], F = [-7, 0, -3, 0], G = [-5, 2, -1, 2];
const LEFT = [C, F, C, G, F, G, C, C];
export const SONG_S = TUNE.length * 4 * BEAT + 2.4;

export function songOf(first: readonly string[]): SongNote[] {
  const four = first.map((n) => SEMI[n]).filter((n): n is number => n !== undefined), own = four.length === 4 ? four : [4, 0, 2, 7];
  const out: SongNote[] = [];
  TUNE.forEach((bar, b) => {
    let at = b * 4 * BEAT;
    for (const [semi, beats] of bar ?? own.map((s) => [s, 1] as const)) { out.push({ at, semi, db: b === 2 ? -6 : -3, len: beats * BEAT + 0.7 }); at += beats * BEAT; }
    LEFT[b]!.forEach((semi, k) => { if (b < 7 || k === 0) out.push({ at: (b * 4 + k) * BEAT, semi, db: -11, len: BEAT + 0.9 }); });
  });
  const end = 28 * BEAT;      // 마지막 마디: 위로 풀리는 화음
  [4, 7, 12, 16].forEach((semi, k) => out.push({ at: end + (0.5 + k * 0.35) * BEAT, semi, db: -9, len: 2.4 }));
  return out.sort((a, b) => a.at - b.at);
}
