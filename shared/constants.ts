// 모든 조정값은 여기. GDD의 ★ 값. 코드에 숫자를 직접 쓰지 말 것.
export const WORLD = { L: 130, FLOOR_H: 3.6, CORRIDOR_HALF: 1.5, SOUTH_DEPTH: 7.5, NORTH_DEPTH: 6, DOOR_W: 1.0 } as const;
// 건물 생성기(shared/layout.ts) 전용 치수. 문·계단·길찾기 노드 배치 규칙의 숫자.
export const LAYOUT = {
  WC_W: 6, NORTH_ROOM_W: 7,            // 북쪽 방 기본 폭 (wc / 그 외)
  STAIR_W: 3, STAIR_OPEN_W: 2,         // 계단실 폭, 복도 쪽 개구부 폭
  SMALL_ROOM_W: 6,                     // 이보다 좁은 남쪽 방은 문 1개
  DOOR_FRAC: [0.2, 0.8],               // 남쪽 방 문 위치(방 폭 비율)
  PARTIAL_MARGIN: 3,                   // 부분 층: 마지막 연결 계단 동쪽 여유
  NAV_STEP: 3, ROOM_UNIT_W: 9,                          // 복도 노드 간격 상한
  NAV_OUT: 0.5, NAV_IN: 0.6,           // 문 밖(복도 쪽) / 문 안 노드가 벽에서 떨어진 거리
  STAIR_NODE_S: 1.0, STAIR_NODE_N: 1.0, // 계단 노드: 복도 벽에서 / 안쪽 벽에서 떨어진 거리
} as const;
export const NET ={ TICK_HZ: 10, POSE_HZ: 10, TEAM_HZ: 2, INTERP_MS: 100, PORT: 8787 } as const;
export const PLAYER = { WALK: 2.2, RUN: 4.2, CROUCH: 1.1, RADIUS: 0.3, EYE: 1.5, STAMINA_S: 6, STAMINA_REGEN_S: 10 } as const;
export const CHASER = {
  WALK: 2.0, CHASE: 4.4, FOV_DEG: 70, SIGHT: 14, HEAR_RUN: 12, HEAR_FAIL: 20,
  CATCH_DIST: 1.2, SEARCH_S: 8, MAX_CHASE_SAME_S: 20, RESCUE_GRACE_S: 5,
} as const;
export const RULES = {
  GAME_MIN: 27, KEYS_TO_WIN: 3, RESCUE_HOLD_S: 5, TEAM_WIPE_RESPAWN_S: 60,
  BROADCAST_COOLDOWN_S: 90, QUIZ_FAILS_TO_NOISE: 3, MAX_TEAMS: 6, MAX_PER_TEAM: 6,
} as const;
export const SCORE = { ESCAPE: [1000, 800, 650, 550, 500, 450], PUZZLE: 100, CAUGHT: -50, RESCUE: 30 } as const;
