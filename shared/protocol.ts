// 클라이언트 <-> 서버 메시지. 모든 메시지는 JSON 객체이고 t 필드로 구분한다.
import type { ClueCard, FloorId, ObjAction, ObjState } from './types';
import type { LootKind, NoiseKind } from './interactables';
import type { Difficulty } from './constants';
import type { MemoStep } from './memo';

export type { Difficulty } from './constants';

export type Role = 'student' | 'teacher';
export type PState = 'free' | 'hidden' | 'caught' | 'escaped' | 'asleep';
// 스냅샷의 한 사람: [id, x, z, yaw, state코드(STATE_CODE), 자세코드(POSTURE_CODE, 잡힌 학생은 물티슈 WIPE_CODE)]  (층은 snap.f 로 공통)
export type PoseTuple = [number, number, number, number, number, number];
/** 스냅샷의 추격자: [x, z, yaw, 상태코드(CHASER_STATE), 추격 대상 플레이어 id(CHASE 아닐 때 NO_TARGET)]. 교무부장님의 층은 snap.cf */
export type ChaserTuple = [number, number, number, number, number];
/** 교사 평면도(overview)의 한 사람: [id, 층, x, z, state코드] — team.mates 와 같은 모양 */
export type OverviewPlayer = [number, FloorId, number, number, number];
/** 교사 평면도의 추격자: [층, 세계(0 = 공용, separate 모드 밤은 조 번호), x, z, yaw, 상태코드(CHASER_STATE), 추격 대상 id(NO_TARGET)] */
export type OverviewChaser = [FloorId, number, number, number, number, number, number];
export type RoomMode = 'shared' | 'separate';
/** 판 단계(T3-20, P-26): lobby = 2D 대기 화면(위치·snap 없음, 조 카드만) → intro = 낮 한 컷 RULES.INTRO_S(입력 무시·타이머 정지·교무부장님 교무실 정지·일시정지 거부)
 *  → playing(밤, B0부터 RULES.GAME_MIN 분) ⇄ paused → ended */
export type Phase = 'lobby' | 'intro' | 'playing' | 'paused' | 'ended';
/** 서버가 정한 위치(층·좌표·바라보는 방향). 강제 이동과 재접속 복구에 쓴다 */
/** yaw(플레이어·Spot·correct·PoseTuple): 앞 = (−sin yaw, −cos yaw) — 0 = −z(북), π/2 = −x(서, 교실 칠판), π = +z(남). 추격자 yaw 는 atan2(dz, dx)(0 = +x)로 다르다(T3-21b) */
export interface Spot { f: FloorId; x: number; z: number; yaw: number }
/** 강제 이동 이유: speed=속도·벽 관통 되돌림, spawn=시작 때 자기 조 5층 3-N반 좌석(T3-20)·졸음 이동, caught=잡혀서 대기 방(BuildingDef.holdRoomId),
 *  release=풀려남(구출 또는 코코아 다 마시고 standUp) — 대기 방 문 앞, 이후 CHASER.RESCUE_GRACE_S 무적 */
export type MoveWhy = 'speed' | 'spawn' | 'caught' | 'release';
/** 교사 관전(T3-16) 대상: { p: 플레이어 id } 또는 { c: 세계 } (그 세계의 교무부장님. 0 = 공용, separate 모드 밤은 조 번호) */
export type WatchTarget = { p: number } | { c: number };

// ---------- 클라 -> 서버 ----------
// 한 수업 = 한 방(T3-17): 서버에는 '지금 수업' 방이 하나뿐이고 방 코드는 없다. room 은 옛 클라 호환으로 받기만 하고 무시한다(8자 이하 문자열).
// 교사(T1-6b): hello role 'teacher' 는 pin 이 서버 환경변수 TEACHER_PIN 과 같아야 한다(없거나 다르면 error badPin 후 연결 종료,
//   서버에 TEACHER_PIN 이 없으면 교사 접속 전부 거부). 끝나지 않은 지금 수업이 있으면 거기에 붙고, 없으면(없거나 끝난 판) 새로 연다(mode, 기본 shared).
//   교사 token 으로 재접속하면 pin 은 다시 묻지 않는다. admin·setTeam 은 교사로 확인된 연결에서만 받고, 그 밖에서는 error notAllowed.
//   teams: 새 수업의 조 수(4~RULES.MAX_TEAMS, 기본 RULES.MAX_TEAMS, 범위 밖은 가까운 값으로). 교사가 새 수업을 열 때만 쓰고 나머지는 무시.
// 학생: 지금 수업에 들어간다. 수업이 없거나 끝난 판이면 error noClass(연결은 그대로) — 클라 net 이 CLASS_RETRY_MS 마다 같은 hello 를 다시 보낸다.
// 대기(lobby)·낮 컷(intro) 동안 서버가 받는 학생 메시지는 team·style(lobby 만)뿐이다. pose·interact·hide 등은 조용히 버린다(T3-20).
/** 대기 화면의 방 하나 = 조 하나(T5-105, 12/24 선생님: "조들이 선택할 수 있게 하고 자기 조 이름도 … 방을 직접 만들 수 있게"). 번호(team)는 색·시작 교실·칠판 순서를 정하고,
 *  이름과 난이도는 그 조의 것이다. name '' = 'N조'. head = 방장(만든 학생) id, 0 = 없음(교사가 만든 방). level 은 separate 에서만 그 조의 교무부장님·체력에 쓰인다 */
export interface TeamRoom { team: number; name: string; level: Difficulty; head: number;
  /** 자유롭게 하는 수업(T5-143): 이 방이 지금 하는 판. phase lobby = 시작을 눌러 준비 중인 기기를 기다린다. at = 밤 시계 0초(서버 ms), leftMs = 멈춘 동안 남은 시간 */
  live?: { phase: Phase; at: number | null; endsAt: number | null; leftMs?: number };
  /** 이 방이 이 수업(과 같은 반의 지난 시간)에 찾은 것: s = 장면 id(shared/story.ts SCENES), t = 숨은 선생님 id, moon = 현관에서 대답했다 */
  found?: { s: string[]; t: string[]; moon?: true };
  /** 지금은 아무도 없지만 찾은 것이 남아 있는 방: 누르면 그 방을 이어서 연다 */
  kept?: true }
/** 자유롭게 하는 수업의 상태: closed = 교사가 들어왔지만 아직 열지 않음(T5-146: 학생은 noClass 로 기다린다), open = 언제든 시작, held = 선생님이 새로 시작하는 것을 막아 둠,
 *  done = 닫음(찾은 장면이 또렷해지고, 새로 들어오는 학생은 noClass). open·held 는 교사가 닫을 때까지 아무도 없어도, 서버가 다시 켜져도 그대로다 */
export type ClassState = 'closed' | 'open' | 'held' | 'done';
/** 앞 화면의 소식 한 줄. scene·teacher 는 그 방이 처음 찾았을 때만. s = home 의 걸린 시간(초) */
export interface News { kind: 'start' | 'scene' | 'teacher' | 'moon' | 'home'; team: number; name: string; id?: string; s?: number; at: number }
export type C2S =
  | { t: 'hello'; room?: string; name: string; role: Role; token?: string; pin?: string; mode?: RoomMode | 'free'; teams?: number;
      // mode free(T5-143): 방마다 따로 시작하고 끝나는 수업(server/src/hall.ts). shared·separate = 모두 함께 시작하는 옛 방식(혼자 하기·시험 도구). screen = 교실 앞에 띄우는 화면(교사와 같은 PIN·표, 조작은 못 한다)
      screen?: true;
      // device = 이 기기의 무작위 표시(교사: PIN 잠금은 기기마다 T5-105 / 학생: 교사가 다시 못 들어오게 한 기기인가 T5-117). 교사: keep = 이 기기를 기억해 달라, pass = 전에 받은 기억 표(PIN 대신)
      device?: string; keep?: true; pass?: string }  // token 있으면 재접속
  // 방 만들기·고치기(T5-105, 대기 중): makeTeam = 빈 방 하나를 열고 들어간다(team = 누른 자리, 찼으면 다른 빈 자리). name 은 TEAM_NAME_MAX 글자, 비우면 'N조'.
  //   editTeam = 방장이 자기 방을, 교사는 아무 방이나 언제든(이름은 판이 끝나기 전까지, level 은 separate 에서 밤에도). 이름이 겹치면 error nameTaken, 금칙어·길이는 badTeamName
  | { t: 'makeTeam'; name: string; level: Difficulty; team?: number }
  | { t: 'editTeam'; team: number; name?: string; level?: Difficulty }
  // 자유롭게 하는 수업(T5-143, 그 밖의 수업에서는 버린다): go = 방장이 우리 방을 시작한다(기다리는 중에 한 번 더 누르면 바로). 막혀 있으면 error held
  //   back = 판에서 대기실로(끝난 뒤, 또는 도중에 나가기). stay = 같은 방에 남아 한 판 더. 새 판 번호(welcome.room)의 welcome 이 온다. 대기실에서 stay false = 방에서 나와 다시 고르기
  //   found = 숨은 선생님을 찾았다(그 방 안에 있을 때만 받는다)
  | { t: 'go' }
  | { t: 'back'; stay: boolean }
  | { t: 'found'; who: string }
  | { t: 'team'; team: number }                                                    // 대기 화면 조 카드 누르기(lobby 만, 1~조 수, 정원 검사만 — 자리 무관, T3-20). 다시 누르면 옮김
  // 화면 준비(T5-85): 대기 화면에서 3D 를 미리 짓는 정도(0~100 정수). 0 = 짓기 시작, 100 = 다 됐다. 한 번이라도 보낸 기기만 '시작' 때 기다린다
  //   (RULES.READY_WAIT_S 까지) — 안 보내는 옛 클라·봇은 기다리지 않는다. 대기(lobby) 밖에서는 버린다
  | { t: 'load'; pct: number }
  // 손전등 켜고 끄기(T5-89): 조가 손전등을 얻은 뒤 사람마다 따로. 끄면 교무부장님이 알아보는 거리가 CHASER.DARK_SIGHT 만큼 짧다. 언제 보내도 받는다
  | { t: 'flash'; on: boolean }
  // 내 모습(T5-118): 대기(lobby) 중에만, 그 밖에는 버린다. look = shared/look.ts packLook. 바뀌면 S roster(PlayerInfo.look)로 알린다 — 여럿이 한꺼번에 고르므로 SRV.LOOK_MS 에 한 번만
  | { t: 'look'; look: number }
  | { t: 'pose'; f: FloorId; x: number; z: number; yaw: number; run: 0 | 1; crouch: 0 | 1 }
  | { t: 'hide'; spot: string | null }                                             // 숨기/나오기
  // peek(T5-74): 단서 방에 들어서면 클라가 조용히 묻는다 — 3D 소품에 단서 그림을 그리려고. 순서(requires)·풀었는지·잡혔는지와 무관하게 card(그림 없는 시작 교실 주번은 clue)만. 그 방이 아니면 아무 답도 없음
  // clue(T5-106): 단서 소품 앞에서 폈다 → 그 조의 TeamStatus.clues 에 올라 조원 모두가 어디서나 그 그림을 물어볼 수 있다
  | { t: 'puzzleOpen'; id: string; peek?: boolean; clue?: true }
  | { t: 'puzzleTry'; id: string; answer: string | string[] | number[] }           // quiz는 선택 번호 배열
  | { t: 'syncPress'; id: string; roomId: string; down: boolean }
  | { t: 'rescue'; target: number; hold: boolean }
  | { t: 'standUp' }                                                               // 잡힌 본인이 '일어나기'(caught.releaseAt 이후만, 아니면 error notAllowed)
  | { t: 'broadcast'; floor: FloorId }
  // answer(T5-102): 초승달의 흔적을 하나라도 찾은 조(shared/story.ts canAnswer)가 S exitAsk 를 받은 뒤의 대답. true = '여기 있어요'. 없이 보내면 그런 조에게는 먼저 exitAsk 가 온다
  | { t: 'useExit'; answer?: boolean }
  | { t: 'interact'; id: string; action: ObjAction }                               // 사물 조작 (은신처는 hide). 소리 크기는 서버가 최근 pose 의 run/crouch 로 정한다
  | { t: 'throw'; x: number; z: number }                                           // 들고 있는 분필을 그 지점에 던짐 (PLAYER.THROW_RANGE 안, 같은 층)
  | { t: 'land' }                                                                  // 옛 점프 착지(T5-54에서 점프를 뺐다). 옛 클라 호환으로 받기만 하고 무시한다
  // teams·mode(T3-20) = 대기(lobby) 중에만: teams arg = 조 수(4~RULES.MAX_TEAMS, 범위 밖은 가까운 값) — 없어진 조의 학생은 미정(0)으로,
  //   mode arg = 'shared'|'separate'. 바뀌면 모두에게 S setup + roster. lobby 밖이거나 arg 가 틀리면 error notAllowed.
  // difficulty(T3-28) = 대기(lobby) 중에만: arg = 'easy'|'normal'|'hard'(constants DIFFICULTY). 바뀌면 모두에게 S setup. 일시정지 중에도 안 된다
  //   (판 도중에 교무부장님·체력 값이 바뀌면 공정하지 않다). lobby 밖이거나 arg 가 틀리면 error notAllowed. 새 수업은 DIFFICULTY_DEFAULT, 새 판(new)은 그대로.
  // difficulty(T5-105): separate 에서는 열린 방 모두와 앞으로 열릴 방의 난이도. rooms = 대기 중 빈 방을 미리 연다(arg = 자리 번호, 없으면 전부). 교사가 연 방은 비어도 남는다
  // kick·bar 의 arg = 플레이어 id(T5-117). 본인에게 S kicked 를 보내고 CLOSE.KICKED 로 끊는다. bar 는 그 기기(hello.device)를 SRV.BAR_MS 동안 받지 않는다(다시 들어오면 error barred).
  //   unbar = 막아 둔 기기를 모두 푼다. 막은 목록이 바뀌면 교사에게 S barred
  // new = 끝난 판 다음 새 판(T3-17): 판이 ended 일 때만(아니면 error notAllowed). arg = 새 판 조 수(없으면 지금과 같게), mode 는 그대로.
  //   새 수업 방을 열고 지금 연결된 교사·학생을 모두 옮긴다(각자 새 token 의 welcome, phase lobby, 학생 조는 미정 0). 끊겨 있던 학생은 옛 token 이 사라져 다음 hello 때 새로 들어온다
  // 자유롭게 하는 수업(T5-143): start·pause·resume·end 의 arg = 방 번호(없으면 모든 방). hold = 새로 시작하는 것을 막음, open = 다시 열기, finish = 모든 판을 끝내고 오늘은 마침.
  //   rooms = 빈 방 하나 열기, class = 반 이름(arg): 이름이 없던 수업이면 그 반의 기록을 이어 붙이고, 다른 반이면 지금 반을 접고 그 반을 연다. new = 다음 수업(arg = 반 이름, 없어도 된다): 지금 수업에 남은 학생은 첫 화면으로 돌아간다. clear = 이 반의 기록을 지운다. teams·mode 는 없다
  | { t: 'admin'; cmd: 'start' | 'pause' | 'resume' | 'end' | 'kick' | 'bar' | 'unbar' | 'new' | 'teams' | 'mode' | 'difficulty' | 'rooms' | 'hold' | 'open' | 'finish' | 'class' | 'clear'; arg?: string | number }
  | { t: 'setTeam'; id: number; team: number }                                     // 교사가 학생 조 옮기기: 판이 끝나기 전까지(밤에도, T2-5a), 1~조 수, 정원 무시(T3-20 — 실제 수업의 조에 맞추는 용도)
  // 관전 시작·바꾸기(target), 그만두기(null) (T3-16). 교사, 또는 탈출한 학생(T4-10, P-27 '돌아보는 학교' — shared 밤·일시정지만,
  //   대상 = { c: 0 } 또는 탈출하지도 끊기지도 않은 학생 { p }, 그 밖의 대상은 { c: 0 } 으로 바꿔 답함). 그 밖은 error notAllowed
  | { t: 'watch'; target: WatchTarget | null }
  // 멋 부리기(GDD 4-2, T4-7). style = 원하는 STYLE_BIT 합. 대기(lobby): 대기 화면 토글 — style & STYLE_MASK 그대로(다른 비트 무시).
  //   밤(playing): 화장실 거울 — at = 화장실(wc) 수도꼭지 사물 id, free·손 닿는 거리(PLAYER.REACH)·벽 너머 아님. TINT·EARRING 만 바뀌고 HOOD·GYM 은 그대로(사복은 다시 못 입음).
  //   STYLE.MIRROR_S 동안 그 자리에 묶였다가(간식처럼 무방비, 잡히면 취소) 바뀐다 → S roster. 그 밖(낮 컷·일시정지·조건 틀림)은 error notAllowed
  | { t: 'style'; style: number; at?: string }
  // 잡힌 뒤 물티슈로 지우기(GDD 4-2, T4-7): 옛 클라가 화면을 문지르는 동안 hold true, 손 떼면 false 를 보냈다.
  //   T5-34부터 서버는 이 메시지를 받기만 하고 무시한다(옛 클라 호환) — 지우기는 잡힌 순간 저절로 시작한다(S caught·spared 참고)
  | { t: 'wipe'; hold: boolean }
  | { t: 'greet' };                                                                // 옛 낮 대기실의 합장 인사. T3-20부터 낮 순찰 교무부장님이 없어 서버는 무시한다(옛 클라 호환으로 타입만 남김)

// ---------- 서버 -> 클라 ----------
// style: 멋 부리기 비트(GDD 4-2, STYLE_BIT) + STYLE_GYM·STYLE_WIPED. 0 = 교복 그대로. 바뀌면(C style, 잡혀서 지움) S `roster` 로 다시 알린다(T4-7).
//  멋을 유지한 채 탈출 = 조 탈출 때 escaped 이고 style & STYLE_SCORED(틴트·귀걸이, T5-34) 비트 하나당 SCORE.STYLE(점수는 그때 조 점수에 더함). 결과 이름 옆 별·조 전원 칭호 lines.style.titleAllStyled 는 클라가 끝난 roster 로 STYLE_SCORED 를 센다
// load(T5-85): 대기(lobby) 중 아직 3D 를 준비하는 기기의 정도 0~99. 다 됐거나(100) 알리지 않는 기기, 대기가 끝난 뒤에는 없다
// look(T5-118): 거울 앞에서 고른 모습(shared/look.ts packLook). 없으면 고르지 않은 학생 — 모든 화면이 lookOfId 로 같게 그린다
export interface PlayerInfo { id: number; name: string; team: number; state: PState; style: number; load?: number; look?: number; /** 끝난 판의 결과·크레딧을 아직 보고 있다(자유롭게 하는 수업의 대기실 명단, T5-143) */ after?: true }
// broadcastsLeft: 그 조의 남은 전교 방송 횟수(RULES.BROADCASTS_PER_TEAM 에서 줄어듦, T3-13 Q-9) — 마이크 버튼 표시용. 없으면 옛 서버
// items(T4-0 ⑧): 조가 가진 퍼즐 보상 아이템(PuzzleDef.reward.item — flashlight·officePass·safeHint·broadcastKey 등). **조 공동 소지**:
//   조원 누가 풀어도 조원 모두가 쓴다(손전등도 조원 모두 켜짐, 방송 requiresItem 도 조 기준, GDD 8절). 주운 물건(분필·간식)은 개인이라 여기 없다.
// notes(T4-0 ⑦): 조가 모은 쪽지 id(notes.json 키, 모은 순서) — 할 일 메모의 '쪽지 n/7'과 쪽지 뷰어(T4-2)가 쓴다.
//   items·notes 는 T4-1a 부터 서버가 늘 싣는다(없으면 옛 서버 — 클라는 빈 배열로 본다)
// answered(T5-102): 현관에서 '여기 있어요'라고 대답하고 나간 조 — 결과 종이의 초승달 줄에 이 조가 ✓를 그어 준다
export interface TeamStatus { team: number; keys: string[]; solved: string[]; score: number; escapedRank: number | null; broadcastsLeft?: number; items?: string[]; notes?: string[]; /** 조원 누군가 눈으로 본 단서의 퍼즐 id(T5-106): 그 뒤로 조원 모두가 어디서나 그 그림을 물어볼 수 있다(puzzleOpen peek) */ clues?: string[]; answered?: true; /** 나간 조의 별(T5-105, constants.STARS) */ stars?: 1 | 2; /** 나간 조가 밤을 보낸 시간(초, 멈춘 시간 빼고, T5-143) */ outS?: number }
export type S2C =
  // you: 플레이어 id(1부터). 교사는 0 이고 players·snap·추격 대상·현관 과반 모수에 들지 않는다. pos: 서버가 정한 현재 위치(재접속이면 끊기기 전 위치), 교사는 null
  // teams·mode: 이 방의 조 수·모드(대기 중에만 교사가 바꿀 수 있다 — 바뀌면 S setup, 시작 뒤로는 고정). room: 서버 안쪽의 판 번호(4자리, T3-17부터 화면에 보일 필요 없음 — 새 판이면 바뀐다)
  // lobby 의 학생 pos 는 자리 표시일 뿐 의미 없다(대기 화면은 3D 를 그리지 않는다, T3-20). late: 밤(playing·paused)에 처음 들어온 학생 — 컷·B0 없이 시작 교실 문 앞, CHASER.RESCUE_GRACE_S 무적, 클라는 lines.lateJoin
  // difficulty: 이 판의 난이도(T3-28). 서버는 늘 싣는다(없으면 옛 서버 = 'normal'). 학생 클라는 DIFFICULTY[difficulty] 의 STAMINA_S·STAMINA_REGEN_S 를 체력에 쓴다
  // clue: 밤(playing·paused) 학생 welcome 에 늘 — 자기 조 주번 clue(S intro.clue 와 같은 값, T3-21b). 컷을 못 본 late·새로고침 재접속용. 없으면 생략
// memo(T4-0 ⑥): 할 일 메모 뼈대 = memoSkeleton(puzzles.json) — 학생 welcome 에 늘(단계 무관, 판 내내 같은 값, 정답·단서 없음). 교사에게도(T5-104: 교사 화면의 조별 '지금 할 일').
//   클라는 이것과 자기 조 TeamStatus 로 shared/memo.ts memoView 를 부른다(클라는 puzzles.json 을 싣지 않는다)
  // ts(T5-85): 보낸 서버 시각(ms). 대기 중에는 snap 이 없어 이것으로 시계를 맞춘다(교실 전체의 음악을 같은 박자로). 없으면 옛 서버
  | { t: 'welcome'; you: number; role: Role; token: string; room: string; phase: Phase; ts?: number; players: PlayerInfo[]; endsAt: number | null; pos: Spot | null; teams: number; mode?: RoomMode; difficulty?: Difficulty; rooms?: TeamRoom[]; pass?: string; /** 자유롭게 하는 수업(T5-143). 이때 room 은 이 학생의 판 번호: 대기실에서 시작해 끝날 때까지 같고, 대기실로 돌아오면 바뀐다 */ free?: true; late?: true; clue?: string; memo?: MemoStep[]; flash?: false }
  | { t: 'roster'; players: PlayerInfo[] }
  // 자유롭게 하는 수업의 상태(T5-143): 대기실의 학생·교사·앞 화면에게, 들어왔을 때와 바뀔 때. names = 기록이 있는 반 이름(교사에게만)
  | { t: 'klass'; name: string; state: ClassState; names?: string[] }
  // 앞 화면과 교사에게: 방금 누가 무엇을 찾았나. 들어왔을 때 마지막 한 줄도 온다
  | { t: 'news'; news: News }
  // 교사가 내보냈다(T5-117): 본인에게만, 바로 뒤에 CLOSE.KICKED 로 끊긴다. barred = 이 기기로는 한동안 다시 들어올 수 없다
  | { t: 'kicked'; barred?: true; /** 내보낸 것이 아니라 다음 수업이 열렸다(T5-143): 첫 화면으로 돌아가 별명부터 다시 */ over?: true }
  // 다시 못 들어오게 막아 둔 학생들의 별명(T5-117): 교사에게만. 교사가 들어왔을 때(있으면)와 목록이 바뀔 때마다
  | { t: 'barred'; names: string[] }
  | { t: 'phase'; phase: Phase; endsAt: number | null }                            // intro 동안 endsAt null(밤 시계는 intro.nightAt 부터)
  // 곧 시작(T5-85): 교사가 시작을 눌렀는데 아직 준비 중인 기기가 있어 잠깐 기다리는 중. left = 준비 중인 기기 수, until = 기다림이 끝나는 서버 시각(ms).
  //  left 가 바뀔 때마다 모두에게. 다 되면(또는 until 이 지나면) 평소처럼 S phase intro 가 온다. 교사가 다시 시작을 누르면 바로 시작
  | { t: 'starting'; left: number; until: number }
  // rooms(T5-105): 지금 열려 있는 방(조) 전부, 번호 순. 방이 생기거나 이름·난이도·방장이 바뀔 때마다 모두에게. 밤에 교사가 바꿀 때도 온다. teams = 열 수 있는 방 수
  | { t: 'setup'; teams: number; mode: RoomMode; difficulty: Difficulty; rooms?: TeamRoom[] }           // 대기 중 교사가 조 수·모드·난이도를 바꿨을 때 모두에게(T3-20, T3-28)
  // 낮 한 컷 시작 신호(T3-20, P-26). 시작 때 모두에게, 컷 도중 들어오거나 다시 붙은 사람에게는 welcome 다음에. ts = 이 메시지를 보낸 서버 시각(ms, 대기 중에는 snap 이 없어 시계 맞춤용),
  //  at = 컷 시작 서버 시각, nightAt = at + RULES.INTRO_S×1000 = 밤 시계 0초(그때 S phase playing + announce story). clue = 그 조의 시작 교실 사물함 퍼즐 clue 한 줄(학생만, 칠판 구석 주번 — 컷 첫 2초).
  //  클라: 받은 순간 ts − at 가 RULES.INTRO_LATE_S 를 넘으면 컷을 틀지 않고 대기 화면 그대로 있다가 밤부터(GDD 3-2)
  | { t: 'intro'; ts: number; at: number; nightAt: number; clue?: string }
  // c: 추격자 (이 층에 없으면 null). cf: 교무부장님 층 − f (T3-10). 계단의 예고로 바로 위·아래층 계단실에 보일 때만 ±1, 같은 층이면 생략(0)
  | { t: 'snap'; f: FloorId; ts: number; p: PoseTuple[]; c: ChaserTuple | null; cf?: number }
  | { t: 'team'; mates: [number, FloorId, number, number, number][] }              // [id, 층, x, z, state코드]
  | { t: 'chaserHint'; floor: FloorId; near: boolean }                             // 추격자가 있는 층, 가까움 여부(소리용). 바뀔 때만(층은 바로, near 는 HINT_GAP_MS 에 한 번까지) + 접속 직후 한 번(T3-10)
  | { t: 'overview'; ts: number; p: OverviewPlayer[]; c: OverviewChaser[] }        // 교사에게만, NET.TEAM_HZ: 모든 층의 플레이어 전원 + 추격자 전부(교사 평면도)
  // 교사 관전 상태(T3-16): watch 받을 때, 따라가는 학생의 세계가 바뀔 때(world 새 값), 대상이 사라질 때(target null, gone true — 강퇴, 그 세계 교무부장님이 없어짐).
  //  관전 중에는 대상의 세계·층 snap(그 층 학생과 같은 빈도, 층 바뀌면 따라감)과 그 세계의 objs(시작·세계 바뀔 때)·obj 를 받는다
  //  탈출한 학생의 관전(T4-10): 층에 딸린 메시지(snap·noise·chaserSay·hideOpen)를 자기 몸 층 대신 따라가는 층으로 받는다. objs 는 안 옴(이미 그 세계 플레이어).
  //  따라가던 학생이 탈출하거나 끊기거나(asleep) 강퇴되면 서버가 교무부장님으로 바꿔 { target: { c: 0 }, world: 0 } 을 보낸다(gone 없음)
  | { t: 'watching'; target: WatchTarget | null; world: number | null; gone?: true }
  | { t: 'correct'; f: FloorId; x: number; z: number; yaw: number | null; why: MoveWhy }  // 본인 위치를 서버 값으로 덮어씀. yaw null = 방향 유지(speed)
  // releaseAt: 잡힌 사람이 standUp 할 수 있게 되는 서버 시각(ms, endsAt 과 같은 시계) = 잡힌 시각 + RULES.SELF_RELEASE_S. 코코아 머그 연출용
  // clue(T4-0 ③): 대기석 벽 달력에 보이는 그 조의 교무실 열쇠함 clue(대기 방의 code 퍼즐 — p-2f-keybox 변형의 clue). **잡힌 본인에게 가는 caught 에만**
  //   싣는다(잡힐 때·재접속·재개 때 다시 보낼 때 모두). 다른 사람에게 가는 같은 caught 에는 없다. puzzleOpen 없이 보이는 유일한 clue(CONTRACTS 4절 예외)
  | { t: 'caught'; id: number; line: string; releaseAt: number; clue?: string }
  | { t: 'rescued'; id: number; by: number | null }                                // by null = 코코아 다 마시고 스스로 일어남(standUp). 본인에게는 correct release 가 따로 간다
  // 틴트 봐주기(T5-34, GDD 4-2 '다음 판 규칙'): 틴트를 바른 채 잡혔고 봐주기가 남았으면(STYLE.SPARE_MAX) 교무실 대신 이것(방 전체, 교사 포함).
  //  state 는 free 그대로(숨어 있었으면 free 로 — 그 자리에서 나옴), 위치 그대로. until = 다 닦는 서버 시각(지금 + STYLE.WIPE_S). 그때까지 이동 불가(pose 는 제자리로 되돌림)·
  //  다른 조작 notAllowed, 무적은 until + CHASER.RESCUE_GRACE_S 까지. until 에 서버가 TINT 를 끄고 STYLE_WIPED 를 켠다 → S roster. 잡힘 −50·코코아·correct 없음.
  //  line = lines.style.spotDay[0](교무부장님이 STYLE.SPARE_PAUSE_S 멈춰 건넴). 남에게는 snap 의 WIPE_CODE(state free) 로 닦는 모습이 보인다.
  //  재접속·일시정지 재개 때(늦춘 until) 본인에게 다시 보낸다
  | { t: 'spared'; id: number; line: string; until: number }
  //  card(T5-74) = 단서 그림 — 그림이 있는 단서는 clue(넣는 법까지 풀어 쓴 글) 대신 이것만 싣는다. hint = 그 조가 RULES.HINT_AFTER_FAILS 번 넘게 틀렸으면 넣는 법 한 줄. peek = 조용한 물음의 답(종이를 펴지 않는다). len = code 자물쇠의 자릿수(퍼즐 방 안일 때)
  | { t: 'puzzle'; id: string; prompt: string; clue?: string; card?: ClueCard; hint?: string; peek?: boolean; len?: number; options?: string[]; quiz?: { q: string; choices: string[] }[] }
  // reward.lead(T4-0 ①, P-25): 보상 종이 맨 아래 '다음 갈 곳' 한 줄 = PuzzleDef.lead(있을 때만). ok 일 때 푼 본인에게
  | { t: 'puzzleResult'; id: string; ok: boolean; hint?: string; reward?: { key?: string; item?: string; note?: string; lead?: string } }
  // 동시 스위치 기다림(T4-1b): sync 퍼즐 누름이 풀리지 않았을 때 누른 학생의 같은 조(본인 포함)에게. room = 누른 방(syncRoomIds 중 하나), until = 누른 서버 시각 + SRV.SYNC_WINDOW_MS.
  //  더 누르면 새 값으로 덮어씀. 풀리면 평소 puzzleResult·teamStatus 가 대기를 끝내고, 마감이 지나면 취소 {room:'', until:0} 한 번. 클라는 남은 시간만 그린다
  | { t: 'syncWait'; puzzle: string; room: string; until: number }
  // 현관에서의 물음(T5-102): 열쇠·과반이 다 맞고 초승달의 흔적을 하나라도 찾은 조에게. 받은 조는 useExit {answer} 로 대답한다. until 까지 현관 안 조원은 잡히지 않는다(서버 ms)
  | { t: 'exitAsk'; until: number }
  // 스토리 시간(T5-125): 이 조 모두에게 같은 때 화면 가득 그림 한 장을 띄운다. id = 푼 퍼즐, 또는 shared/story.ts LIST(열쇠 셋이 모인 뒤의 명단). 글과 그림은 클라가 data/story.json 에서 고른다.
  //  ts = 보낸 서버 시각, at 에 떠서 until 에 저절로 닫힌다(서버 ms; 클라는 ts 와의 차이만 쓰므로 시계가 안 맞아도 된다). 그동안 클라는 조작을 쉬고, until + STORY.CALM_S 까지 교무부장님은 그 조를 건드리지 않는다
  //  (separate = 그 세계의 교무부장님이 멈춘다, shared = 그 조가 무적). 강당은 교무부장님이 다녀간 뒤에 온다. 일시정지 재개 때 늦춘 시각으로, 도중에 다시 붙은 사람에게는 남은 만큼 다시 온다
  | { t: 'story'; id: string; ts: number; at: number; until: number }
  | { t: 'teamStatus'; status: TeamStatus }
  | { t: 'board'; teams: TeamStatus[] }                                            // 순위표 (5초마다 + 변동 시)
  | { t: 'announce'; kind: 'broadcast' | 'escape' | 'timeWarn' | 'story' | 'rush'; text: string; floor?: FloorId }   // rush(T5-96): 열쇠 셋이 모인 조원에게만, floor = 교무부장님이 지금 있는 층
  | { t: 'end'; teams: TeamStatus[] }
  | { t: 'obj'; id: string; state: ObjState }                                      // 사물 상태 변화 (방 전체)
  | { t: 'objs'; s: [string, ObjState][] }                                         // 배치 때와 다른 사물 상태 전부 (welcome 직후·재접속 시 1회)
  | { t: 'loot'; id: string; item: LootKind }                                      // 조작한 본인에게만: 분필 획득 / 간식(스태미나 회복)
  | { t: 'noise'; f: FloorId; x: number; z: number; kind: NoiseKind }              // 소리 (그 층 전체). 반경은 NOISE_RADIUS[kind]
  // 교무부장님 대사 중 상태 변화(snap.c)로 알 수 없는 것. 교무부장님이 있는 층(같은 세계)의 플레이어에게. line 은 서버가 lines.chaser[key] 에서 고른 것,
  //  to = 대사를 들은 학생 id(dayRun: 달린 학생, dayBow: 인사한 학생 — 클라는 dayBow 에서 합장 인사 동작)
  | { t: 'chaserSay'; f: FloorId; key: ChaserSayKey; line: string; to: number }
  // 교무부장님이 은신처를 연다(T3-68, GDD 4-3 ①②). 받는 사람: 그 세계·그 층의 플레이어(숨은 사람 포함) + 그 세계·층을 관전 중인 교사. 클라는 문 열림·'달칵'·빛·컷을 이것에 맞춘다.
  //  step 'start' = 은신처 앞(CHASER.STAND_OFF)에 서서 열기 시작, doneAt = 다 열리는 서버 시각(ms, endsAt 과 같은 시계, 보통 + HIDE_OPEN_S×1000).
  //   why 'seen' = 숨는 걸 본 은신처(①, 대상은 그 학생 — 이미 추격 대상이라 snap.c 대상 id 로 안다), 'search' = 수색 중 한 곳(②).
  //  step 'end' = 다 열림. found = 데려가는 학생 id(그 뒤 평소처럼 S caught, line = lines.chaser.foundHide), 비었으면 NO_TARGET(chaserSay emptyHide 가 따로 감).
  //  start 뒤에는 같은 spot 의 end 가 반드시 온다 — 도중에 그만두면(방송·포기) found NO_TARGET. 일시정지면 열기도 멈추고 재개 때 늦춘 doneAt 으로 start 를 다시 보낸다.
  //  여는 도중 들어오거나 다시 붙은 사람에게는 다시 보내지 않는다(1.5초 연출). 은신처 사물 상태(obj)는 바뀌지 않는다(늘 idle)
  | { t: 'hideOpen'; f: FloorId; spot: string; why: HideOpenWhy; step: 'start'; doneAt: number }
  | { t: 'hideOpen'; f: FloorId; spot: string; why: HideOpenWhy; step: 'end'; found: number }
  // noClass(T3-17): 학생 hello 때 지금 수업이 없거나 끝난 판 — 기다리기(클라 net 이 다시 시도). roomNotFound 는 더 쓰지 않는다(옛 클라 호환으로 남김)
  | { t: 'error'; code: 'roomNotFound' | 'noClass' | 'full' | 'badName' | 'nameTaken' | 'badTeamName' | 'badPin' | 'pinLocked' | 'pinClosed' | 'roomsInUse' | 'notAllowed' | 'cooldown' | 'barred' | 'held'; msg: string };

export const STATE_CODE: Record<PState, number> = { free: 0, hidden: 1, caught: 2, escaped: 3, asleep: 4 };
/** PoseTuple 6번째 값. 서버가 그 사람의 최근 pose 의 run/crouch 로 정한다(crouch 가 run 보다 우선). 걷기·멈춤은 클라가 보간 속도로 구분 */
export const POSTURE_CODE = { STAND: 0, RUN: 1, CROUCH: 2 } as const;
/** PoseTuple 6번째 값의 물티슈(T5-5a, T5-34): 지우는 동안은 자세 대신 같은 칸에 싣는다(대역폭 그대로).
 *  ① 잡힌(caught) 학생: 지울 멋이 있으면 잡힌 순간부터 저절로 — k = 지난 시간 / (틴트면 STYLE.WIPE_S + 귀걸이면 STYLE.EARRING_OFF_S),
 *     순서는 틴트 닦기 → 귀걸이 빼기(둘 다면 k < WIPE_S / 합 동안 틴트). 후드만이면 지울 것 없이 잡힌 순간 반납(물티슈 없음).
 *  ② 봐주기 중인 학생(S spared, state free): k = 지난 시간 / STYLE.WIPE_S(틴트만).
 *  값 = BASE + 2 × 단계 + (누르는 중 ? 1 : 0), 단계 = round(k × STEPS) 0~STEPS. T5-34부터 서버는 늘 hold 1 로 싣는다.
 *  아니면 평소 POSTURE_CODE. 읽기는 readWipe — BASE 미만이면 null(물티슈 아님) */
export const WIPE_CODE = { BASE: 8, STEPS: 10 } as const;
/** k = 닦은 정도 0~1(누적 / WIPE_S), hold = 지금 누르는 중 */
export function wipeCode(k: number, hold: boolean): number {
  const step = Math.round(Math.max(0, Math.min(1, k)) * WIPE_CODE.STEPS);
  return WIPE_CODE.BASE + 2 * step + (hold ? 1 : 0);
}
export function readWipe(code: number): { k: number; hold: boolean } | null {
  if (code < WIPE_CODE.BASE) return null;
  const v = code - WIPE_CODE.BASE;
  return { k: Math.min(1, (v >> 1) / WIPE_CODE.STEPS), hold: (v & 1) === 1 };
}
/** 서버가 일부러 끊을 때의 WebSocket close 코드. 클라 net 은 4000 이상이면 다시 접속하지 않는다(그 밖의 끊김은 token 으로 재접속).
 *  TIMEOUT = hello 없음, 또는 끝난 방 정리(판이 끝나고 서버 SRV.ENDED_KEEP_MS 뒤, T2-5a). 하트비트·버퍼 초과로 끊을 때는 코드 없이 끊는다(재접속) */
export const CLOSE = { KICKED: 4001, REPLACED: 4002, BAD_PIN: 4003, TIMEOUT: 4004, ABUSE: 4005 } as const;
/** 교사 연결의 welcome.you. 플레이어 id 는 1부터 */
export const TEACHER_ID = 0;
/** DAY = 옛 낮 대기실의 교무부장님(P-14). T3-20부터 서버는 보내지 않는다(낮 순찰 없음 — 낮 컷의 교무부장님은 클라 연출). 값은 옛 클라 호환으로 남김 */
export const CHASER_STATE = { PATROL: 0, SUSPECT: 1, CHASE: 2, SEARCH: 3, DAY: 4 } as const;
/** S chaserSay 의 key (lines.chaser 의 묶음 이름). dayRun·dayBow·dayHum 은 옛 낮 대기실 것이라 T3-20부터 서버는 보내지 않는다(타입만 남김).
 *  은신처(T3-68, GDD 4-3): sawHide = 숨는 걸 본 순간(to = 그 학생), checkHide = 수색 중 은신처 앞에 서며(to = NO_TARGET), emptyHide = 열었는데 빔(to = NO_TARGET).
 *  foundHide 는 chaserSay 로 가지 않고 그 잡힘의 S caught.line 이 된다 */
export type ChaserSayKey = 'dayRun' | 'dayBow' | 'dayHum' | 'sawHide' | 'checkHide' | 'emptyHide';
/** S hideOpen 의 why: 숨는 걸 본 은신처(GDD 4-3 ①) / 수색 중 한 곳 열어 보기(②) */
export type HideOpenWhy = 'seen' | 'search';
/** ChaserTuple 5번째 값: 쫓는 사람이 없음. 플레이어 id 는 1부터라 겹치지 않는다 */
export const NO_TARGET = 0;
/** PlayerInfo.style 비트(GDD 4-2): 틴트·사복 후드·귀걸이. 교무부장님 시야 보정은 비트마다 STYLE.SIGHT(T5-34: 틴트 +3·귀걸이 +2·후드 0) */
export const STYLE_BIT = { TINT: 1, HOOD: 2, EARRING: 4 } as const;
export const STYLE_MASK = 7;
/** 점수·별·메모 별 줄·'완전 범죄'에 세는 멋(T5-34): 틴트·귀걸이만. 후드는 장식(시야 0·점수 0). 셀 때는 style & STYLE_SCORED */
export const STYLE_SCORED = 5;
/** PlayerInfo.style 의 8 비트(T4-0, 동작 T4-7): 사복 후드 압수 → 회색 체육복 윗도리 차림(art ch.setGym(true), 후드보다 우선).
 *  잡혀서 후드를 지울 때 서버가 HOOD 를 끄고 이것을 켠다. 판 끝까지 꺼지지 않는다(사복은 다시 못 입음, GDD 4-2).
 *  STYLE_MASK 밖이라 멋 부리기 개수(시야 보정·점수·별)에 들지 않는다 — 셀 때는 style & STYLE_MASK */
export const STYLE_GYM = 8;
/** PlayerInfo.style 의 16 비트(T4-7): 잡혀서(교무실·봐주기) 틴트·귀걸이를 지운 적이 있다. 판 끝까지 꺼지지 않는다(STYLE_MASK 밖). 후드만 반납한 것은 켜지 않는다(T5-34).
 *  할 일 메모의 별 줄 ui.memo.style: (style & STYLE_SCORED) 또는 이 비트가 있으면 보이고, style & STYLE_SCORED 가 0 이면 줄을 긋는다 */
export const STYLE_WIPED = 16;
