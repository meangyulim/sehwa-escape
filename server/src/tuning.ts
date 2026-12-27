// 서버 내부 조정값. 클라와 약속하는 값이 아니어서 shared/constants.ts 에 두지 않는다.
import type { FloorId } from '@sehwa/shared/types';

export const SRV = {
  SPEED_SLACK: 1.3,          // 최대속도(PLAYER.RUN) × 이 값까지 허용 (ARCHITECTURE 4절)
  MOVE_BURST_S: 1.0,         // 이동 예산 상한(초 분량). 늦게 몰려 온 pose 를 한꺼번에 받아도 되돌리지 않게
  MOVE_BURST_M: 0.5,         // 예산 여유(m)
  CORRECT_GRACE_MS: 600,     // correct 를 보낸 직후 날아오던 옛 pose 는 조용히 버린다(되돌림 연쇄 방지)
  STAIR_MARGIN: 0.3,         // 층 바꿈 판정: 계단실 사각형을 이만큼 넓혀 본다(벽 너머 옆방에서 바꾸지 못하게 작게, T2-5a)
  REACH_SLACK: 0.5,          // 사물 거리 판정 여유(pose 지연 최대 100ms × 달리기)
  REACH_INSET: 0.3,          // 벽에 붙은 사물(문·스위치·블라인드…)은 벽에서 dir 쪽으로 이만큼 나온 점까지 벽 가림을 본다
  ANCHOR_R: 1.0,             // 서버가 위치를 정한 뒤(spawn·caught·release) 이 거리 안의 pose 가 올 때까지 옛 pose 는 버린다
  ANCHOR_RESEND_MS: 1500,    // 그동안 맞는 pose 가 안 오면 correct 를 다시 보내는 간격
  EAT_DRIFT: 0.3,            // 간식 먹는 동안(PLAYER.EAT_S) 움직여도 되는 거리
  HIDE_TRAVEL: 3.0,          // 숨은 뒤 움직인 거리 합이 이만큼을 넘으면 나온 것으로 본다(은신처로 들어가는 움직임 포함)
  HEARTBEAT_MS: 10_000,      // ws ping 주기. 다음 ping 때까지 pong(또는 메시지)이 없으면 반쪽 끊김으로 보고 끊는다
  LOOK_MS: 1500,             // 대기실에서 모습을 고르는 동안 명단(roster)은 이 사이에 한 번만 보낸다(T5-118: 서른 명이 한꺼번에 고른다)
  SENT_OUT_MAX: 300,         // 내보낸 자리표를 기억하는 개수(T5-117): 화면이 꺼진 사이에 내보낸 학생이 다시 켰을 때 알려 주려고
  BAR_MS: 40 * 60_000,       // '다시 못 들어오게' 한 기기를 막아 두는 시간(T5-117). 그 수업과 이어지는 판까지. 같은 태블릿을 쓰는 다음 시간 학생은 막지 않게 끝이 있다
  PINGS_PER_TICK: 4,         // 한 틱에 보내는 ping 수 상한(나머지는 다음 틱으로 밀려 퍼진다)
  HARD_BUF: 1024 * 1024,     // 보내지 못한 데이터가 이만큼 쌓인 연결은 끊는다(클라는 token 으로 재접속)
  ENDED_KEEP_MS: 10 * 60_000, // 끝난 방은 연결이 남아 있어도 이 시간 뒤 정리한다(CLOSE.TIMEOUT)
  MAX_ROOMS: 20,             // 서버 전체 방 개수 상한(교사가 새 방을 만들 때)
  PIN_FAIL_MAX: 5,           // 한 기기(hello.device, 표시가 없으면 그 IP 의 표시 없는 기기끼리)의 교사 PIN 실패가 PIN_WINDOW_MS 안에 이만큼이면 PIN_LOCK_MS 동안 그 기기만 잠금
  // 학교는 모두 한 IP 다(T5-105): 주소가 하나가 되어 학생이 장난으로 PIN 을 눌러도 선생님까지 잠기지 않게 IP·전체 상한은 넉넉히. 대신 하루 상한으로 대입을 막는다
  PIN_IP_MAX: 30,            // 한 IP 전체가 창 안에 이만큼이면 그 IP 잠금(기기 표시를 바꿔 가며 대입하는 것 막기)
  PIN_GLOBAL_MAX: 60,        // 서버 전체가 창 안에 이만큼이면 모두 잠금
  PIN_DAY_MAX: 2000, PIN_DAY_MS: 86_400_000,   // 한 IP 에서 하루에 이만큼 틀리면 그 IP 의 PIN 입장을 그날은 닫는다(6자리를 다 넣어 보려면 500일). 한 번 들어온 적 있는 기기와 기억한 기기는 IP·전체·하루 잠금과 상관없다
  PIN_WINDOW_MS: 60_000,
  PIN_LOCK_MS: 60_000,
  ASLEEP_MOVE_S: 30,         // 끊긴 사람(졸음)을 밤 시작 층으로 옮기는 시간 (ARCHITECTURE 4절)
  HELLO_TIMEOUT_MS: 10_000,  // 접속 후 이 안에 hello 가 없으면 끊는다
  NAME_PROBE_MS: 2_000,      // 같은 별명이 들어왔는데 그 자리가 접속 중이면 옛 연결에 ping 하고 이만큼 기다린다. pong·메시지가 없으면 옛 연결을 끊고 새 연결이 자리를 잇는다(T5-9)
  MSG_RATE: 40, MSG_BURST: 80, // 연결당 메시지 초당 허용량 / 순간 허용량
  MSG_ABUSE: 200,            // 버린 메시지가 이만큼 쌓이면 연결을 끊는다
  MAX_PAYLOAD: 4096,         // 메시지 최대 바이트
  ROOM_IDLE_MS: 30 * 60_000, // 연결이 하나도 없는 방을 지우는 시간
  TEAMS_DEFAULT: 6,          // 방(조) 수 기본값. 교사가 대기 화면에서 1~RULES.MAX_TEAMS 로 정한다(T5-105)
  TEAMS_MIN: 1,
  SEATS_FULL: 5,             // 시작 때 방을 안 고른 학생을 넣을 때 한 방에 이만큼까지(넘으면 방을 더 연다, T5-105). 스스로 들어가는 정원은 RULES.MAX_PER_TEAM
  // 자유롭게 하는 수업(T5-143, hall.ts)
  HALL_AWAY_MS: 4 * 60_000,  // 대기실에서 이만큼 끊겨 있는 학생은 명단에서 뺀다(그 학생뿐이던 방도 사라진다). 다시 오면 별명 그대로 새로 들어온다
  GAME_AWAY_MS: 4 * 60_000,  // 판 안의 학생이 모두 이만큼 끊겨 있으면 그 판을 접는다
  JOIN_WAIT_MS: 2500,        // 하던 방에 들어가려는 기기가 3D 준비를 알리지 않으면(봇·옛 화면) 이만큼 뒤에 그냥 넣는다. 알리면 다 될 때까지 대기실에 있는다
  KLASS_GAP_MS: 1000,        // 대기실·교사·앞 화면에 방 상태·명단·열쇠를 다시 보내는 최소 간격
  SAVE_GAP_MS: 2000,         // 반의 기록을 파일에 쓰는 최소 간격
  FOUND_REACH: 1.5,          // 숨은 선생님을 찾았다고 알린 학생이 그 방에서 이만큼 밖(문턱)에 있어도 받는다
  HEAD_AWAY_MS: 20_000,      // 방장이 이만큼 끊겨 있으면 다른 조원이 방장(T5-105)
  TEAM_ROOMS: ['2-1', '2-2', '2-3', '2-4', '2-5', '2-6'], // 대기(lobby) 중 welcome.pos 자리 표시용 복도 범위(3층 2-n반 앞). 대기 화면은 3D 가 없어 의미 없음(T3-20)
  LOBBY_FLOOR: '3F' as FloorId,  // 대기(lobby) 중 welcome.pos 자리 표시 층
  NIGHT_FLOOR: '5F' as FloorId,  // 밤 시작
  NIGHT_ROOMS: ['3-1', '3-2', '3-3', '3-4', '3-5', '3-6', '3-7', '3-8', '3-9', '3-10'], // n조 시작 교실 = 5층 3-n반 (GDD 3-2·6절, P-26). 좌석 = classroomSeats 의 조 안 순번째
  LATE_OUT: 0.8,             // 밤 중 첫 입장(T3-20): 시작 교실 앞문에서 복도 쪽으로
  LATE_SPREAD: 0.3,          // 밤 중 첫 입장 자리 x 퍼짐
  SPAWN_EDGE: 3,             // 시작 위치를 복도 양 끝에서 떨어뜨리는 거리
  SPAWN_Z: 0.9,              // 시작 위치 z 퍼짐(복도 중심선 ± 이 값 안)
  BOARD_S: 5,                // 순위표 주기
  STATS_S: 30,               // 서버 틱 통계 로그 주기
  SLOW_BUF: 256 * 1024,      // 보내지 못한 데이터가 이만큼 쌓인 연결에는 snap·team 을 건너뛴다(HARD_BUF 넘으면 끊음)
  MAX_DT_S: 0.5,             // 추격자 한 틱 dt 상한(서버가 멈칫해도 순간이동하지 않게)
  HOLD_SPREAD: 0.7,          // 대기 방 안에서 잡힌 사람끼리 떨어뜨리는 간격
  HOLD_MARGIN: 0.5,          // 대기 방 벽에서 떨어진 거리
  RELEASE_OUT: 0.8,          // 풀려난 자리: 대기 방 문에서 복도 쪽으로
  RELEASE_SPREAD: 0.3,       // 풀려난 자리 x 퍼짐
  HINT_GAP_MS: 500,          // chaserHint 의 near 만 바뀔 때 최소 간격(시야 경계에서 깜빡이지 않게). 층이 바뀌면 바로
  SOLO_SNAP_EVERY: 5,        // 혼자인 층(교무부장님도 안 보임)의 snap 은 이 틱마다 한 번(2Hz, 시계 맞춤용)
  PUZZLE_TRY_MS: 800,        // 한 학생의 puzzleTry 최소 간격(번호 찍기 막기, T4-1a). 더 잦으면 error cooldown
  EXIT_ASK_MS: 30_000,       // 현관에서 '여기 있어요'를 묻는 동안 현관 안 조원은 잡히지 않는다(T5-102)
  SYNC_WINDOW_MS: 3000,      // sync 퍼즐: 서로 다른 두 방의 스위치를 이 시간 안에 둘 다 누르면 풀림(ARCHITECTURE 7절 '3초', T4-1)
} as const;
