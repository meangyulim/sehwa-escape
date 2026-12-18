// 층마다 다른 색(T5-36, SPACES '3·4층 복도' + 선생님 확정): 방 쪽 벽 아래 사선 칠·걸레받이·계단 벽 판·층 숫자 판에 쓴다.
// B1 연두(숫자 먹색) · 1 주황 · 2 청록(T5-17 그대로) · 3 진노랑 · 4 산호 · 5 라임 · 6 색 없음(흰 벽). 밤 채도 감소는 셰이더가 한다.
export interface FloorTheme {
  /** 복도 기둥 아래 바탕(연한 색) */
  pale: number;
  /** 계단 옆벽 판(연한 색) */
  stairPale: number;
  /** 사선 면·띠(진한 색) */
  strong: number;
  /** 걸레받이 */
  base: number;
  /** 계단 층 숫자 뒤 판 색(없으면 판 없이 흰 글자 그대로 = 2층) */
  plate: number | null;
  /** 층 숫자 글자색 */
  ink: string;
  /** 층참 뒷벽을 진한 색으로 통으로 칠한다(4층 산호빨강 벽) */
  landFull?: boolean;
}

export const FLOOR_THEME: Record<string, FloorTheme> = {
  B1: { pale: 0xdcebb4, stairPale: 0xcfe39c, strong: 0x8cc34a, base: 0x76ac36, plate: 0xb4d86a, ink: '#1d2024' },
  '1F': { pale: 0xf8e2c8, stairPale: 0xf3d3ac, strong: 0xe8862a, base: 0xd8741c, plate: 0xe8862a, ink: '#fff8ee' },
  '2F': { pale: 0xbfe3dc, stairPale: 0xa9ddd2, strong: 0x1f7f7c, base: 0x5fbfae, plate: null, ink: '#f6f6f2' },
  '3F': { pale: 0xf7eebf, stairPale: 0xf2e6a4, strong: 0xd9a21b, base: 0xc99012, plate: 0xd9a21b, ink: '#fffdf2' },
  '4F': { pale: 0xf7dcd8, stairPale: 0xf1c8c0, strong: 0xd8604a, base: 0xd2634e, plate: 0xd8604a, ink: '#fffaf6', landFull: true },
  '5F': { pale: 0xe8f1bd, stairPale: 0xdce9a2, strong: 0x9ccb3a, base: 0x86b82c, plate: 0xb6dc58, ink: '#1d2024' },
  '6F': { pale: 0xf3f2ec, stairPale: 0xecebe5, strong: 0xe2e1da, base: 0xdad8d0, plate: 0xf3f2ec, ink: '#2a2e35' },
};

/** 층 id('B1'·'1F'…)로 색. 옥상·빈 값은 6층(흰 벽) */
export function themeOf(id: string): FloorTheme {
  return FLOOR_THEME[id] ?? FLOOR_THEME['6F']!;
}
