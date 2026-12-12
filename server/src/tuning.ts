// 서버 내부 조정값. 클라와 약속하는 값이 아니어서 shared/constants.ts 에 두지 않는다.
import type { FloorId } from '@sehwa/shared/types';

export const SRV = {
  SPEED_SLACK: 1.3,          // 최대속도(PLAYER.RUN) × 이 값까지 허용 (ARCHITECTURE 4절)
  MOVE_BURST_S: 1.0,         // 이동 예산 상한(초 분량). 늦게 몰려 온 pose 를 한꺼번에 받아도 되돌리지 않게
  MOVE_BURST_M: 0.5,         // 예산 여유(m)
  CORRECT_GRACE_MS: 600,     // correct 를 보낸 직후 날아오던 옛 pose 는 조용히 버린다(되돌림 연쇄 방지)
  STAIR_MARGIN: 1.0,         // 층 바꿈 판정: 계단실 사각형을 이만큼 넓혀 본다
  REACH_SLACK: 0.5,          // 사물 거리 판정 여유(pose 지연 최대 100ms × 달리기)
  TEAM_ROOM_SLACK: 0.3,      // 조 교실 안 판정 여유
  ASLEEP_MOVE_S: 30,         // 끊긴 사람(졸음)을 밤 시작 층으로 옮기는 시간 (ARCHITECTURE 4절)
  HELLO_TIMEOUT_MS: 10_000,  // 접속 후 이 안에 hello 가 없으면 끊는다
  MSG_RATE: 40, MSG_BURST: 80, // 연결당 메시지 초당 허용량 / 순간 허용량
  MSG_ABUSE: 200,            // 버린 메시지가 이만큼 쌓이면 연결을 끊는다
  MAX_PAYLOAD: 4096,         // 메시지 최대 바이트
  ROOM_IDLE_MS: 30 * 60_000, // 연결이 하나도 없는 방을 지우는 시간
  TEAMS_DEFAULT: 6,          // 조 수 기본값 (GDD 3-1: 4~6, 교사가 방을 만들 때 정함)
  TEAMS_MIN: 4,
  TEAM_CAP_MIN: 4,           // 조 정원 = max(이 값, 올림(인원 ÷ 조 수)) (GDD 3-1)
  TEAM_ROOMS: ['2-1', '2-2', '2-3', '2-4', '2-5', '2-6'], // n조 교실 = 3층 2-n반 (GDD 3-1)
  LOBBY_FLOOR: '3F' as FloorId,  // 낮 대기실
  NIGHT_FLOOR: '5F' as FloorId,  // 밤 시작
  SPAWN_EDGE: 3,             // 시작 위치를 복도 양 끝에서 떨어뜨리는 거리
  SPAWN_Z: 0.9,              // 시작 위치 z 퍼짐(복도 중심선 ± 이 값 안)
  BOARD_S: 5,                // 순위표 주기
  STATS_S: 30,               // 서버 틱 통계 로그 주기
  SLOW_BUF: 256 * 1024,      // 보내지 못한 데이터가 이만큼 쌓인 연결에는 snap·team 을 건너뛴다
  MAX_DT_S: 0.5,             // 추격자 한 틱 dt 상한(서버가 멈칫해도 순간이동하지 않게)
  HOLD_SPREAD: 0.7,          // 대기 방 안에서 잡힌 사람끼리 떨어뜨리는 간격
  HOLD_MARGIN: 0.5,          // 대기 방 벽에서 떨어진 거리
  RELEASE_OUT: 0.8,          // 풀려난 자리: 대기 방 문에서 복도 쪽으로
  RELEASE_SPREAD: 0.3,       // 풀려난 자리 x 퍼짐
} as const;
