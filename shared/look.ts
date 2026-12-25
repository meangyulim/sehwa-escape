// 학생의 모습(T5-118): 대기실의 거울 앞에서 고른다. 게임 규칙·점수와는 상관없다(규칙이 있는 틴트·후드·귀걸이는 PlayerInfo.style).
// 고르는 차례와 가짓수는 여기, 글자는 lines.json ui.dress, 그림은 client/src/art/characters.ts.
export interface Look {
  /** 머리 모양: 단발 · 묶은 머리 · 긴 머리 */
  hair: 0 | 1 | 2;
  /** 머리 색: 검정 · 짙은 갈색 · 밝은 갈색 · 자두색 */
  tone: 0 | 1 | 2 | 3;
  /** 소품: 없음 · 리본 · 안경 · 머리띠 */
  deco: 0 | 1 | 2 | 3;
  /** 사복 후드의 색(후드를 입었을 때만 보인다): 장미 · 세이지 · 라벤더 */
  hoodie: 0 | 1 | 2;
}
export const LOOKS = { hair: 3, tone: 4, deco: 4, hoodie: 3 } as const;

/** 주고받는 숫자 하나로(PlayerInfo.look, C look) */
export const packLook = (l: Look): number => l.hair | (l.tone << 2) | (l.deco << 4) | (l.hoodie << 6);
/** 숫자를 모습으로. 모르는 값이면 null(옛 화면·잘못된 값) */
export function readLook(n: unknown): Look | null {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 255) return null;
  const l = { hair: n & 3, tone: (n >> 2) & 3, deco: (n >> 4) & 3, hoodie: (n >> 6) & 3 };
  return l.hair < LOOKS.hair && l.hoodie < LOOKS.hoodie ? (l as Look) : null;
}

/** 고르지 않은 학생의 모습: id 로 정해 모든 화면이 같은 학생을 같게 그린다(T3-58). id % 3 이 아니라 섞는다: 조를 번갈아 채우면 한 조가 다 같은 머리가 된다 */
export function lookOfId(id: number): Look {
  let x = Math.imul(id ^ 2950, 0x9e3779b1);
  x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x >>>= 0;
  const hair = (x % 3) as Look['hair'];
  return { hair, tone: hair === 1 ? 1 : 0, deco: 0, hoodie: ((x >>> 8) % 3) as Look['hoodie'] };
}
/** 그 학생이 지금 보이는 모습 */
export const lookOf = (p: { id: number; look?: number }): Look => readLook(p.look) ?? lookOfId(p.id);
