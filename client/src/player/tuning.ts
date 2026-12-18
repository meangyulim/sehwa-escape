// 클라 전용 조작감 값(서버가 판정하지 않는 것). 공유 값은 shared/constants.ts 의 PLAYER.
export const FEEL = {
  EYE_CROUCH: 0.95,        // 웅크린 눈높이(m)
  EYE_HIDDEN: 0.85,        // 숨은 눈높이(m)
  GROUND_LERP: 30,         // 계단 경사를 따라 발 높이가 붙는 속도(출렁임 완화)
  EYE_LERP: 14,            // 눈높이 보간 속도
  GRAVITY: 9.8,            // 점프 중력(점프 시간 = 2*sqrt(2h/g) ≈ 0.6s = PLAYER.JUMP_MIN_S)
  STAMINA_RESUME: 0.25,    // 바닥나면 이 비율까지 차야 다시 달릴 수 있다
  DT_MAX: 0.05,            // 한 프레임 최대 dt (끊김 시 벽 통과 방지)
  STEP: 0.12,              // 충돌 하위 단계 최대 이동량(m) < PLAYER.RADIUS
  BODY_STEP: 0.2,          // 가구 충돌: 발 높이 + 이 값보다 낮은 상자(러그·종이·낮은 턱)는 막지 않는다(T3-49)
  BODY_TOP: 1.5,           // 가구 충돌: 발 높이 + 이 값보다 높이 떠 있는 상자(천장·벽 위쪽 물건)는 막지 않는다
  PITCH_MAX: 1.25,        // 위아래 시선 한계(rad)
  LOOK_MOUSE: 0.0022,      // rad / px
  LOOK_TOUCH: 0.0045,
  FACE_COS: 0.34,          // 사물 조작: 시선 앞쪽 판정(cos 70°)
  NEAR_ANY: 0.25,          // 이 거리 안(몸 바로 밑)이면 방향 무관. 등 뒤 사물은 고르지 않는다(T5-11)
  DOOR_FIRST_DIST: 1.0,    // 문을 정면으로 보고 이 거리 안이면 문이 먼저(T3-66)
  STRAIGHT_COS: 0.94,      // 다른 사물을 이 정도(약 20°)로 똑바로 보면 문보다 그 사물
  CHAIR_BIAS: 0.5,        // 의자는 다른 사물보다 후순위(거리에 더함)
  CHAIR_BUMP: 0.35,        // 달리다 의자에 부딪히는 거리(반지름 + 이 값)
  RUN_NOISE_S: 0.5,        // 달리는 동안 run 소리 간격
  JOY_R: 56,               // 조이스틱 반경(px)
  DEADZONE: 0.12,
  RESCUE_REACH: 2.6,       // 구출 버튼이 뜨는 거리: 잡힌 같은 조원이 이 안에(서버는 거리를 안 보고 대기 방 안인지만 본다)
  NIGHT_FADE_MS: 6000,     // 밤 시작 암전 뒤 프롤로그 자막 4줄을 읽는 시간(T5-43, 줄당 약 1.5초)
  SUBTITLE_MS: 2000,       // 교무부장님 자막 길이(GDD 5절 2초 규칙)
  REACH_SLACK: 0.4,        // 로컬 사물 판정 여유(서버와 같은 PLAYER.REACH + 이 값)
} as const;
