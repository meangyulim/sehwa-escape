import { LAYOUT } from '@sehwa/shared/constants';
// 월드 렌더링 치수(화면 전용). 게임 규칙 값(속도·반경·시간)은 shared/constants, 여기는 벽 두께·천장·창 높이 같은 모양 값만.
// 값의 출처는 기준 장면(art/lookdev/scene.ts)이고 STYLE.md의 재질·조명과 함께 승인된 상태다.
export const T = 0.18;                 // 벽 두께
export const CEIL_CLASS = 2.8;         // 교실·일반 방 천장
export const CEIL_CORR = 2.65;         // 복도·화장실 천장
export const CEIL_STAIR = 3.6;         // 계단실 천장(층 높이)
export const DOOR_H = 2.1;             // 문 높이(문틀 위 보)
export const WIN_S = [0.85, 2.45] as const;     // 교실 바깥(남쪽) 창 높이 (창턱, 위)
export const IWIN = [1.0, 2.25] as const;       // 교실 쪽 복도 미닫이 창 (허리 높이부터)
export const NW = { y0: 1.0, y1: 2.3 } as const; // 복도 북쪽 바깥 창
/** 청크 가시거리(m): 청크 x 구간과 카메라 x의 거리. 복도 안개 6~30m, 교실 7~28m라 이보다 먼 곳은 거의 안개 속이다.
 *  shell = 벽·창·복도 소품, inner = 방 안 내용물, hiDetail 안쪽(카메라가 그 방 안·바로 앞)만 책상·의자 상세 */
export const VIS = { shellHigh: 24, shellLow: 19, innerHigh: 12, innerLow: 11, hiDetail: 0.3 } as const;

/** 계단 통로(shaft): 천장은 층 바닥 + 5.4m(올라가는 계단 위 머리 공간 + 위층 쪽 계단이 보이는 높이). 층 바꿀 때 천장이 튀지 않도록 모든 층 같은 값 */
export const CEIL_SHAFT = 5.4;
/** 계단: 한 층 = 반층 계단 2개(올라가는 서쪽 + 올라가는 동쪽). 단 11개, 단 높이 = 층참 높이(LAYOUT.MEZZ_DY) / 11 */
export const STEPS = LAYOUT.STAIR_STEPS;     // 치수 원본은 shared(LAYOUT.STAIR_*): 서버 충돌 벽·nav 와 같아야 한다(T3-1c)
export const TREAD = LAYOUT.STAIR_TREAD;
/** 반층 방(급식실·강당) 천장 높이: 방 바닥 기준 */
export const CEIL_MEZZ: Record<string, number> = { cafeteria: 3.3, hall: 7.0 };
