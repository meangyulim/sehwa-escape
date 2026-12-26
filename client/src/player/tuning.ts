// 클라 전용 조작감 값(서버가 판정하지 않는 것). 공유 값은 shared/constants.ts 의 PLAYER.
export const FEEL = {
  EYE_CROUCH: 0.95,        // 웅크린 눈높이(m)
  EYE_HIDDEN: 0.85,        // 숨은 눈높이(m)
  EYE_SEATED: 1.2,         // 교무실 대기석에 앉은 눈높이(m, T5-82)
  GROUND_LERP: 30,         // 계단 경사를 따라 발 높이가 붙는 속도(출렁임 완화)
  EYE_LERP: 14,            // 눈높이 보간 속도
  STAMINA_RESUME: 0.25,    // 바닥나면 이 비율까지 차야 다시 달릴 수 있다
  DT_MAX: 0.05,            // 한 프레임 최대 dt (끊김 시 벽 통과 방지)
  STEP: 0.12,              // 충돌 하위 단계 최대 이동량(m) < PLAYER.RADIUS
  BODY_SLACK: 0.1,         // 가구에는 몸을 이만큼 작게 본다(m): 벽 0.3, 가구 0.2 (T5-94)
  BODY_STEP: 0.2,          // 가구 충돌: 발 높이 + 이 값보다 낮은 상자(러그·종이·낮은 턱)는 막지 않는다(T3-49)
  BODY_TOP: 1.5,           // 가구 충돌: 발 높이 + 이 값보다 높이 떠 있는 상자(천장·벽 위쪽 물건)는 막지 않는다
  PITCH_MAX: 1.25,        // 위아래 시선 한계(rad)
  LOOK_MOUSE: 0.006,       // rad / px (T5-129 전 게임 안에서는 손가락과 같은 0.0045)
  LOOK_TOUCH: 0.0045,      // rad / px, 천천히 밀 때. 빨리 밀면 더 돈다(look.ts)
  LEVEL_AFTER: 0.9,        // 조이스틱으로 앞으로 걷는 동안 이만큼(초) 시점을 안 건드리면 고개가 천천히 수평으로 돌아온다(T5-109)
  LEVEL_RATE: 1.1,         // 그 빠르기(1/초)
  FACE_COS: 0.34,          // 사물 조작: 시선 앞쪽 판정(cos 70°)
  NEAR_ANY: 0.25,          // 이 거리 안(몸 바로 밑)이면 방향 무관. 등 뒤 사물은 고르지 않는다(T5-11)
  DOOR_FIRST_DIST: 1.0,    // 문을 정면으로 보고 이 거리 안이면 문이 먼저(T3-66)
  STRAIGHT_COS: 0.94,      // 다른 사물을 이 정도(약 20°)로 똑바로 보면 문보다 그 사물
  RUN_NOISE_S: 0.5,        // 달리는 동안 run 소리 간격
  JOY_R: 56,               // 조이스틱 반경(px)
  DEADZONE: 0.12,
  NIGHT_FADE_MS: 6000,     // 밤 시작 암전 뒤 프롤로그 자막 4줄을 읽는 시간(T5-43, 줄당 약 1.5초)
  SUBTITLE_MS: 2000,       // 교무부장님 자막 길이(GDD 5절 2초 규칙)
  REACH_SLACK: 0.4,        // 로컬 사물 판정 여유(서버와 같은 PLAYER.REACH + 이 값)
} as const;
