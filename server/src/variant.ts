// 퍼즐 조별 변형 고르기(ARCHITECTURE 7절): seed = hash(roomCode, teamId, puzzleId) → variants 중 하나. 순수 함수.
// T3-20: 시작 신호(S intro)에 그 조의 시작 교실 사물함 clue 한 줄을 싣는다. T4-1 퍼즐 엔진도 같은 함수로 고른다.
import type { PuzzleDef } from '@sehwa/shared/types';

/** FNV-1a 32비트. 같은 문자열 → 같은 값(판·서버 재시작과 무관) */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 0..n-1. n < 1 이면 -1 */
export function variantIndex(roomCode: string, team: number, puzzleId: string, n: number): number {
  if (!(n >= 1)) return -1;
  return hash32(`${roomCode}|${team}|${puzzleId}`) % n;
}

/** 시작 교실 퍼즐(roomId '@start' — 5층 3-N반 사물함)의 그 조 clue. 퍼즐·변형이 없으면 '' */
export function startClue(puzzles: readonly PuzzleDef[], roomCode: string, team: number): string {
  const p = puzzles.find((q) => q.roomId === '@start');
  const vs = p?.variants ?? [];
  const i = variantIndex(roomCode, team, p?.id ?? '', vs.length);
  return i >= 0 ? vs[i]!.clue : '';
}
