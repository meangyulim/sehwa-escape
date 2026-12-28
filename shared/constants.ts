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
  // 계단실 안(T3-1c, 월드 client/src/world/stairs.ts 와 같은 치수): 복도 쪽부터 입구 구역 STAIR_ENTRY_D → 계단 구역(단 STAIR_STEPS × STAIR_TREAD,
  //  중앙 벽으로 올라가는 쪽·내려가는 쪽이 갈림) → 층참 구역(폭 전체).
  STAIR_ENTRY_D: 1.0, STAIR_STEPS: 11, STAIR_TREAD: 0.28,
  STAIR_NODE_S: 0.5, STAIR_NODE_N: 0.6, // 계단 노드: 복도 벽에서(입구 구역 가운데) / 안쪽 벽에서(층참 구역) 떨어진 거리. N 0.6: 비행 노드→층참 노드 선이 중앙 벽 끝에서 0.3m 넘게(T3-10 ⑥)
  MEZZ_DY: WORLD.FLOOR_H / 2,          // 반층 방(P-10) 바닥 = 아래층 + 1.8m (계단참 높이)
  // 사물 자동 배치(T1-1a). 앞=칠판=방의 서쪽 벽(x0).
  OBJ_INSET: 0.15,                     // 벽에 붙는 사물(스위치·블라인드·전자칠판)이 벽에서 방 안쪽으로 떨어진 거리
  SWITCH_OFF: 0.6,                     // 전등 스위치: 문 중심에서 벽을 따라 떨어진 거리
  BOARD_DZ: -0.25, // 교실 앞벽 중심 z에서 칠판 중심까지(전자칠판 틀과 안 겹치게, T5-12). 칠판에 붙는 글씨 판(ui/chalk)도 이 값을 쓴다(T5-73)
  SMARTBOARD_DZ: 2.75, CHALK_DZ: -1.0, // 교실 앞벽 중심 z에서 전자칠판(장식, T5-54)·분필의 z 오프셋
  SNACK_COUNT: 3,                      // 매점 간식 수량(방 전체 한정) ★
  // 화장실 수도꼭지(T1-1b): client/src/art/prefabs.ts wcRoom 의 가운데 세면기 자리에 맞춘다.
  //  세면대는 서쪽 벽(x0)을 따라 놓이고, 가운데 볼은 복도 벽에서 1.35(가림벽)+0.4+3.1/2 = 3.3m 안쪽.
  WC_SINK_DX: 0.5,                     // 서쪽 벽(x0)에서 세면대 앞 가장자리 쪽으로
  WC_SINK_DZ: 3.3,                     // 복도 쪽 벽에서 방 안쪽으로(가운데 세면기)
} as const;
// 교실 좌석(GDD 0절, Q-5): 4열 × 6행, 열 사이 통로 3개 각 1.0m 이상. 좌석 수는 classroomSeats() 결과에서 읽는다.
//  열 = 칠판에서 본 좌우(z 방향)로 늘어선 책상 줄, 행 = 앞(칠판)→뒤(사물함, x 방향).
export const SEAT = {
  COLS: 4, ROWS: 6,
  DESK_W: 0.6, DESK_D: 0.46,           // 책상 폭(z) · 깊이(x)
  CHAIR_OFF: 0.17, CHAIR_BACK: 0.205,  // 책상 중심 → 밀어 넣은 의자 중심 / 의자 중심 → 등받이 끝 (x, 뒤쪽)
  AISLE: 1.05,                         // 열 사이 통로 폭(책상 모서리 사이)
  FRONT: 2.2,                          // 앞벽(x0) → 첫 행 책상 앞 모서리 (칠판·교탁·교탁 앞 통로)
  BACK: 1.5,                           // 뒷벽(x1) → 마지막 행 의자 등받이 끝 (사물함 0.47 + 통로)
  MIN_ROW_GAP: 0.1,                    // 행 사이 최소 여유. 방이 짧으면 행 수를 줄인다
} as const;
export const NET ={ TICK_HZ: 10, POSE_HZ: 10, TEAM_HZ: 2, INTERP_MS: 100, PORT: 8787 } as const;
export const PLAYER = {
  WALK: 2.2, RUN: 4.2, CROUCH: 1.1, RADIUS: 0.3, EYE: 1.5, STAMINA_S: 6, STAMINA_REGEN_S: 10,
  REACH: 1.6,                          // 사물 조작 거리(서버 판정)
  THROW_RANGE: 8,                      // 분필 던지기 최대 거리 ★
  EAT_S: 2,                            // 간식 먹는 동안 무방비 ★
} as const;
// 사물·소리 효과 수치(소리 반경·쿨다운·되돌림 시간)는 shared/interactables.ts 의 OBJ·NOISE_RADIUS 표에 있다.
export const CHASER = {
  WALK: 2.0, CHASE: 4.4, FOV_DEG: 70, SIGHT: 14, HEAR_RUN: 12, HEAR_FAIL: 20,
  CATCH_DIST: 1.2, SEARCH_S: 8, MAX_CHASE_SAME_S: 20,
  RESCUE_GRACE_S: 10,                  // 풀려난 뒤(구출·스스로 일어나기·틴트 봐주기) 무적 ★ (T5-56: 5→10)
  GRACE_AWAY_R: 12,                    // 무적 학생 곁을 떠나는 거리: 그 안에 서 있거나 가려던 곳이 그 안이면 바깥 순찰 지점으로 간다. 그 안의 소리는 듣지 않는다 (T5-56)
  DOOR_OPEN_S: 1.5,                    // 닫힌 문을 여는 데 걸리는 시간 ★ (P-13)
  REVERT_S: 1.0,                       // 열린 문 닫기·불 끄기·물 잠그기 동작 시간 (임시)
  DARK_SIGHT: 1.5,                     // 손전등을 끈 학생은 이만큼 더 가까이 와야 알아본다(m, T5-89, 12/23 선생님: "크게 말고 작게") ★
  TRACE_NOTICE: 14,                    // 흔적(열린 문·켜진 불·틀린 물·켜진 전자칠판)을 알아채는 거리. 시야·벽 가림 적용 (임시)
  TRACE_INSPECT_S: 6,                  // 흔적이 있는 방을 살피는 시간 ★ (임시)
  TRACE_MEMORY_S: 90,                  // 알아챈 흔적을 기억하는 시간. 지나면 순찰 우선순위에서 뺀다 (임시)
  // 두뇌(server/src/chaser.ts) 세부값 — 모두 임시, T1-5 시뮬레이션으로 조정
  GIVE_UP_IGNORE_S: 15,                // 20초 추격 후 포기한 대상을 다시 쫓지 않는 시간
  CATCH_PAUSE_S: 3,                    // 잡은 뒤 그 자리에 서 있는 시간
  SUSPECT_LOOK_S: 3,                   // 소리 난 곳에 도착해 둘러보는 시간
  SEARCH_RADIUS: 8,                    // 수색 중 놓친 지점에서 돌아다니는 반경
  SEARCH_LOOK_S: 1.5,                  // 수색 지점마다 둘러보는 시간
  LOOK_SPIN: 1.6,                      // 둘러볼 때 도는 속도 (rad/s)
  SAME_SPOT: 2,                        // 확인하러 가는 곳에서 이 거리 안의 새 소리는 같은 소리로 본다(계속 나는 물소리 등)
  STAND_OFF: 0.5,                      // 사물을 되돌릴 때 사물 앞에 서는 거리 (문은 방 바깥쪽)
  STUCK_S: 3,                          // 걷는 중 이 시간 동안 제자리면 계획을 버리고 새로 짠다
  // T2-3
  LINE_GAP_S: 8,                       // 같은 대사 묶음은 이 간격에 한 번 ★ (GDD 5절) — 낮의 '뛰지 말고~!'
  DAY_SCOLD_DIST: 6,                   // 낮: 이 거리 안(벽 가림 없음)에서 달리는 학생에게 '뛰지 말고~!' (임시)
  GREET_DIST: 2.0,                     // 낮: 이 거리 안에서 C greet → 합장 인사 (임시)
  DAY_BOW_S: 2,                        // 낮: 합장 인사하며 멈춰 있는 시간 (임시)
  SPEEDUP_MAX: 0.3,                    // 밤: 판 끝 무렵 순찰·확인·수색 걸음 배율 1 + 이 값 (시간에 비례, GDD 5절 (b)) (임시)
  // T3-2 층 고르기(GDD 5절 P-24) · 층간 추격 · 방송 유인 · 보조 순찰자(3단계 0명, 두뇌만)
  FLOOR_STAY_S: 60,                    // 한 층에 머무는 시간 ★. 방송·딩이면 새로 센다
  FLOOR_STAY_EXTRA_S: 30,              // 시간이 찼을 때 추격·수색 중이면 끝날 때까지, 최대 이만큼 더 ★
  // 층을 떠나는 길(T5-90, 12/23 선생님: "계단에서 내려오자마자 나를 발견하면 그냥 지나쳐가는 버그"): 눈앞의 학생은 쫓고, 끝나면 하던 대로 떠난다
  LEAVE_SEE_R: 8,                      // 떠나는 길에도 이 거리 안에서 보인 학생은 쫓는다(m) ★
  LEAVE_CHASES: 2,                     // 한 층을 떠나는 동안 그렇게 쫓는 횟수(붐비는 층에 눌러앉지 않게). 넘으면 LEAVE_TOUCH_R 안만
  HOLD_AWAY: 14,                       // 잡힌 학생이 앉아 있는 동안 교무실에서 이 거리(m) 안 복도·방은 순찰하지 않는다(T5-93, 12/23 선생님: "다시 순찰 돌러 가셨으면")
  // 열쇠 셋이 모이면 달려온다(T5-96, 12/23 선생님: "열쇠조각 3개 모으면 부장님이 달려오는 상황"). 조마다 한 번
  RUSH_WAIT_S: 4,                      // 알림이 뜨고 이만큼 뒤에 뛰기 시작한다(먼저 움직일 틈)
  VISIT_WAIT_S: 7, VISIT_S: 45,        // 강당 조명을 다 켠 뒤(PuzzleDef.visit, T5-102): 이만큼 있다가 그 방을 한 번 보러 온다 / 다른 일을 하던 중이면 이만큼까지 기다렸다가
  VISIT_NEAR_S: 2.6, VISIT_UNSEEN_R: 6,   // 강당에 있는 학생이 모두 숨으면 바로 온다(T5-119): 문까지 이만큼(초) 뛰어올 자리에서 나타난다 / 그 자리나 떠나는 자리에서 이 거리(m) 안이거나 훤히 보이는 데 학생이 있으면 있던 곳에서 뛰어온다
  VISIT_AWAY_S: 90, VISIT_FAR: 2,          // 다녀간 뒤(T5-121): 이만큼(초) 그 층을 순찰하러 고르지 않는다 / 이만큼 넘게 떨어진 층으로 간다
  VISIT_ENTER_S: 0.8, VISIT_STAGE_S: 3.6, VISIT_PEEK_S: 3.4,   // 보러 와서(T5-106, shared/layout.ts hallTour): 문 안에서 멈칫 / 무대 앞에서 달을 보는 시간 / 숨은 학생이 있는 막 앞에서 바라보는 시간(열지 않는다)
  RUSH_S: 20,                          // 그때 다른 학생을 쫓는 중이면 이만큼까지 기다렸다 달려온다. 따라다니지는 않는다: 뛰기 시작할 때의 자리로 한 번
                                       // (계속 따라오게 하면 걷는 학생 40명 중 33명이 잡혔다. 한 번이면 0~3명 더)
  LEAVE_TOUCH_R: 2.5,                  // 몸이 스칠 만큼 가까우면 횟수와 상관없이(m)
  ARRIVE_LOOK_S: 6, ARRIVE_LOOK_R: 5,  // 계단으로 막 온 층에서 이 시간(초) 동안 이 거리(m) 안은 옆까지 둘러본다(좌우 110도)
  FLOOR_UNVISITED_DIV: 30,             // 다음 층 가중치 = 학생 수 + 안 간 시간(초) ÷ 이 값
  // 조마다 교무부장님이 한 명씩일 때(separate, T5-104, 12/24 선생님: 조별로 따로): 학생이 한 조뿐이라 있는 층만 고르면 내내 그 조 곁에 있다(잡힘 2.5배).
  // 빈 층도 돌아본다: 빈 층 하나의 무게 1 에 조가 있는 층은 ROAM_TEAM_W, 빈 층에서도 ROAM_STAY_S 는 머문다. 방송·열쇠 셋·강당 불은 그대로 바로 온다
  ROAM_TEAM_W: 2, ROAM_STAY_S: 60,
  OPENING_S: 60,                       // 밤 시작 후 이 시간 동안 밤 시작 층(5층)은 후보에서 뺀다 ★
  HUM_GAP_S: 12, HUM_JITTER_S: 8,      // 순찰 혼잣말 간격(밤 patrolHum 클라·낮 dayHum 서버 같은 값): GAP + 0~JITTER 초
  FOLLOW_S: 10,                        // 놓친 뒤 이 시간 안에 계단 근처에 도착했고 대상이 바로 위·아래층이면 계단을 따라 그 층으로 간다 (임시)
  FOLLOW_STAIR_R: 3,                   // '계단 근처' = 계단실 사각형을 이만큼 넓힌 안 (임시)
  HELPER_CALL_GAP_S: 8,                // 보조 순찰자: 학생을 보고 교무부장님을 부르는 최소 간격 (임시)
  HELPER_CALL_S: 1.5,                  // 보조 순찰자: 부르는 동안 멈춰 서 있는 시간 (임시)
  SPOT_PAUSE_S: 0,                     // 들킨 순간 멈칫(T3-29): 처음 본 학생 쪽을 보며 이 시간 서 있다가 쫓는다(그동안 SUSPECT). 보통·어려움 0, 쉬움은 DIFFICULTY.easy
  // T3-68 은신처 열기(GDD 4-3, Q-15). 은신처 앞에 서는 거리는 STAND_OFF(0.5m)
  HIDE_SEEN_S: 1.0,                    // ★ 숨는 순간 또는 직전 이 시간 안에 시야에 있었으면 '봤다' → 그 은신처로 와서 연다(①). 쉬움은 DIFFICULTY.easy
  HIDE_OPEN_S: 1.5,                    // ★ 은신처를 여는 시간(문 여는 DOOR_OPEN_S 와 같은 값). 본 은신처(①)·수색 중 한 곳(②) 공통
  SEARCH_OPEN_R: 4,                    // ★ 수색에 들어갈 때 놓친 지점에서 이 거리 안(벽·닫힌 문 너머 제외) 가장 가까운 은신처 한 곳을 연다(②). 0 = 안 엶. 난이도별 DIFFICULTY
  // T5-42 표적 바꾸기(GDD 5절, P-30): 추격 중 다른 학생이 시야 안 + SWITCH_R 안 + 거리 ≤ 지금 표적 × SWITCH_RATIO, 이 상태 SWITCH_HOLD_S → 그 학생을 쫓는다
  SWITCH_R: 4,                         // ★ 난이도별 DIFFICULTY(쉬움 3·어려움 5). 시뮬 쉬움 1인당 잡힘이 2.0을 넘으면 쉬움만 2로
  SWITCH_RATIO: 0.7,                   // ★ 새 학생이 지금 표적보다 이 배율 이하로 가까울 때만(뭉쳐 달아나는 학생 사이에서 오락가락하지 않게)
  SWITCH_HOLD_S: 0.4,                  // ★ 위 조건이 이만큼 이어져야 바꾼다
  SWITCH_GAP_S: 3,                     // ★ 바꾼 뒤 이 시간 동안은 다시 바꾸지 않는다
  SWITCH_MAX: 2,                       // ★ 한 추격(CHASE 에 들어와 수색·순찰로 나갈 때까지)에 바꾸는 횟수 상한
} as const;
// 난이도(T3-28, 선생님 결정 12/13): 대기 중 교사 화면에서 고른다(admin difficulty). 교무부장님 두뇌(ChaserState.tune)와 학생 체력이 이 줄을 읽는다.
//  normal = 위 CHASER·PLAYER 값 그대로. 여기 없는 값은 모든 난이도에서 CHASER·PLAYER 값. 연출용 거리(대사 들리는 범위·chaserHint near)는 CHASER.SIGHT 그대로.
export interface DifficultyTune {
  CHASE: number; SIGHT: number; FOV_DEG: number; HEAR_RUN: number; MAX_CHASE_SAME_S: number; SPEEDUP_MAX: number; CATCH_DIST: number;
  STAMINA_S: number; STAMINA_REGEN_S: number; SPOT_PAUSE_S: number;
  HIDE_SEEN_S: number; SEARCH_OPEN_R: number;   // T3-68 은신처 열기(GDD 4-3)
  SWITCH_R: number;                             // T5-42 표적 바꾸기(GDD 5절)
}
const NORMAL_TUNE: DifficultyTune = {
  CHASE: CHASER.CHASE, SIGHT: CHASER.SIGHT, FOV_DEG: CHASER.FOV_DEG, HEAR_RUN: CHASER.HEAR_RUN, MAX_CHASE_SAME_S: CHASER.MAX_CHASE_SAME_S,
  SPEEDUP_MAX: CHASER.SPEEDUP_MAX, CATCH_DIST: CHASER.CATCH_DIST, STAMINA_S: PLAYER.STAMINA_S, STAMINA_REGEN_S: PLAYER.STAMINA_REGEN_S,
  SPOT_PAUSE_S: CHASER.SPOT_PAUSE_S, HIDE_SEEN_S: CHASER.HIDE_SEEN_S, SEARCH_OPEN_R: CHASER.SEARCH_OPEN_R, SWITCH_R: CHASER.SWITCH_R,
};
export const DIFFICULTY = {
  // ★ 아주 쉬움(T5-105): 자꾸 잡히는 조를 위한 한 단계 아래. 걷는 것보다 조금 빠르게만 쫓고, 코앞이라야 알아보고, 숨은 곳은 열어 보지 않는다
  gentle: { CHASE: 3.4, SIGHT: 7.5, FOV_DEG: 50, HEAR_RUN: 6, MAX_CHASE_SAME_S: 8, SPEEDUP_MAX: 0, CATCH_DIST: 0.9, STAMINA_S: 12, STAMINA_REGEN_S: 6, SPOT_PAUSE_S: 1.6,
    HIDE_SEEN_S: 0.3, SEARCH_OPEN_R: 0, SWITCH_R: 2 },
  // ★ 쉬움: 추격 3.9 = 학생 달리기 4.2의 0.93배(들켜도 달아날 수 있게), 시야·청각 좁게, 같은 대상 12초면 포기, 체력 9초·7초에 다 참, 들킨 순간 1초 멈칫(T3-29),
  //   숨는 걸 '봤다' 0.5초·수색 중 여는 은신처 3m 안(T3-68 — 시뮬 1인당 잡힘이 2.0을 넘으면 SEARCH_OPEN_R 만 0으로)
  easy: { CHASE: 3.9, SIGHT: 10, FOV_DEG: 60, HEAR_RUN: 9, MAX_CHASE_SAME_S: 12, SPEEDUP_MAX: 0.15, CATCH_DIST: 1.0, STAMINA_S: 9, STAMINA_REGEN_S: 7, SPOT_PAUSE_S: 1.0,
    HIDE_SEEN_S: 0.5, SEARCH_OPEN_R: 3, SWITCH_R: 3 },
  normal: NORMAL_TUNE,
  // ★ 어려움: 추격 4.6·시야 16·시야각 80·체력 5초·수색 중 여는 은신처 6m 안·표적 바꾸기 5m 안, 나머지 보통
  hard: { ...NORMAL_TUNE, CHASE: 4.6, SIGHT: 16, FOV_DEG: 80, STAMINA_S: 5, SEARCH_OPEN_R: 6, SWITCH_R: 5 },
} as const satisfies Record<string, DifficultyTune>;
export type Difficulty = keyof typeof DIFFICULTY;
export const DIFFICULTIES: readonly Difficulty[] = ['gentle', 'easy', 'normal', 'hard'];
/** 바닥에 길 화살표가 나오는 난이도(T5-110, 12/24 선생님: "아주쉬움에 넣어주고"). 방 이름이 적힌 지도는 모든 난이도에서 본다("지도는 전부 볼 수 있게") */
export const WAY_LEVEL: Difficulty = 'gentle';
/** 이 난이도로 끝까지 간 조가 나가면 결과 종이에 붙는 별(T5-105): 보통 하나, 어려움 둘. 밤에 낮췄으면 가장 낮았던 난이도로 친다 */
export const STARS: Partial<Record<Difficulty, 1 | 2>> = { normal: 1, hard: 2 };
/** 조 이름 길이(글자). 비우면 'N조' */
export const TEAM_NAME_MAX = 10;
export const DIFFICULTY_DEFAULT: Difficulty = 'easy';   // ★ 새 수업의 난이도(선생님 결정: 기본 쉬움)
export const RULES = {
  GAME_MIN: 35, KEYS_TO_WIN: 3, RESCUE_HOLD_S: 5,
  TIME_WARN_MIN: 5,                    // 남은 시간이 이만큼이면 방송 차임 + 교무부장님 혼잣말 한 번(STORY B4, S announce timeWarn). 마지막 곡도 이때 시작한다(T5-85) ★
  INTRO_S: 20,                         // 낮 한 컷(T3-20, P-26): 시작 신호부터 밤 시계 0초까지 ★. 이동안 입력 무시·타이머 정지·교무부장님 교무실 정지
  INTRO_LATE_S: 10,                    // 컷이 이만큼 넘게 지났으면 컷 없이 밤부터(클라 판정, GDD 3-2). 그 안이면 지금 초부터 이어서 본다. 3 → 10(T5-85): 3초를 넘긴 느린 태블릿이 컷을 통째로 놓치고 17초를 대기 화면에서 보냈다 ★
  READY_WAIT_S: 12,                    // '시작'을 눌렀을 때 아직 3D 를 준비하는 기기(C load)를 기다려 주는 최대 시간(T5-85). 다 되면 바로, 넘으면 그대로 시작. 다시 누르면 기다리지 않고 시작 ★
  SELF_RELEASE_S: 60,                  // 잡힌 사람 개인: 코코아를 다 마시면(이 시간 뒤) C standUp 으로 스스로 일어남 ★ (P-23). 풀려난 뒤 무적은 CHASER.RESCUE_GRACE_S
  BROADCAST_COOLDOWN_S: 90, QUIZ_FAILS_TO_NOISE: 3, HINT_AFTER_FAILS: 3, MAX_TEAMS: 10, MAX_PER_TEAM: 6,   // 방 10개까지(T5-105, 12/24 선생님: "방 개수를 더 늘려야할 것 같네") = 시작 교실 5층 3-1~3-10반. 몇 개 열지는 교사가 정한다
  ROOM_NO_MAX: 99,                     // 자유롭게 하는 수업(T5-143)의 방 번호 끝. 방은 누를 때마다 하나씩 생기고, 열한 번째부터는 교실과 색을 다시 쓴다(seatNo)
  MAX_PLAYERS: 40,                     // 한 수업 접속 상한(한 반 30명 + 여유). 서버 부하 시험은 30명
  BROADCASTS_PER_TEAM: 2,              // 전교 방송은 조마다 이만큼(Q-9, GDD 5절 '방송'). 남은 횟수는 board 의 TeamStatus.broadcastsLeft ★
} as const;
/** 방 번호 → 시작 교실·색 번호 1~MAX_TEAMS (T5-143: 11번 방은 다시 3-1반. 학교가 방마다 따로라 마주치지 않는다) */
export const seatNo = (team: number): number => ((Math.max(1, Math.trunc(team)) - 1) % RULES.MAX_TEAMS) + 1;
/** 반 이름 길이(글자) */
export const CLASS_NAME_MAX = 12;
export const SCORE = { ESCAPE: [1000, 800, 650, 550, 500, 450, 420, 400, 380, 360], PUZZLE: 100, CAUGHT: -50, RESCUE: 30,
  STYLE: 50,                           // 멋을 유지한 채 탈출: 항목(PlayerInfo.style & STYLE_MASK 의 비트) 하나당 조 점수 ★ (GDD 4-2, T4-7)
} as const;
// 스토리 시간(T5-125): 문제를 푼 순간 조원 모두에게 같은 때 화면 가득 뜨는 그림 한 장. 그동안 조작이 쉬고 교무부장님도 그 조를 건드리지 않는다. 차례와 시간은 server/src/tell.ts
export const STORY = {
  LEAD_S: 1.5,                         // 풀고 나서 뜨기까지: 자물쇠가 열리는 모습을 보고 종이가 내려가는 사이
  MIN_S: 5, MAX_S: 8,                  // 한 장이 머무는 시간 ★ = 3초 + 열 글자에 1초, 이 사이(shared/story.ts readS)
  LIST_S: 8,                           // 열쇠 셋이 모인 뒤의 명단: 조원 이름 하나하나에 표가 되고 한 줄만 남는 것까지
  CALM_S: 3,                           // 다 보고 나서 이만큼은 교무부장님이 그대로 서 계신다 ★
  CUT_S: 3.5,                          // 조원이 막 잡혔으면 그 장면이 끝나도록 이만큼 기다렸다 띄운다
} as const;
// 멋 부리기와 단속(GDD 4-2, T4-7). 판정은 server/src/style.ts
export const STYLE = {
  SIGHT: { TINT: 3, HOOD: 0, EARRING: 2 },   // 멋마다 그 학생에 대한 교무부장님 시야 거리 +m ★ (T5-34, GDD 4-2 '다음 판 규칙' — 후드는 장식)
  WIPE_S: 3,                           // 틴트 닦기 ★: 교무실에서는 잡힌 순간 저절로 시작(T5-34), 그 자리 봐주기에서는 이동 불가로. 다 지워야 구출된다
  EARRING_OFF_S: 1,                    // 교무실에서 틴트 닦기 뒤 귀걸이를 빼서 접시에 내려놓는 시간 ★ (저절로, T5-34)
  MIRROR_S: 2,                         // 화장실 거울에서 틴트·귀걸이 다시 하기: 이 시간 그 자리에 묶이고(무방비) 끝나야 바뀐다 ★
  SPARE_MAX: 2,                        // 틴트 봐주기(그 자리에서 닦고 풀려남)는 한 판에 사람당 이만큼까지 ★ (처음 + 거울 한 번, 지표 미달이면 1)
  SPARE_PAUSE_S: 1.0,                  // 봐주기 때 교무부장님이 멈춰 물티슈를 건네는 시간 ★ (평소 잡힘은 CHASER.CATCH_PAUSE_S)
  SPARKLE: { RANGE: 40, PERIOD_S: 1.6, ON_S: 0.5, MIN_PX: 12 },   // 귀걸이 반짝임(클라만, 같은 조·같은 층·시야 트임). ON_S = 한 번 켜져 있는 시간, MIN_PX = 멀어도 별이 이보다 작아지지 않는다(px) ★
} as const;
