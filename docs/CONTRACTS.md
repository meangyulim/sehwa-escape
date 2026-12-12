# 모듈 계약 (CONTRACTS)

모듈끼리의 약속은 이 문서와 `shared/` 뿐이다. 남의 모듈 내부를 읽거나 고치지 않는다.

## 1. 소유권
| 경로 | 소유 에이전트 | 남이 써도 되는 것 |
|---|---|---|
| `shared/*` | integrator (변경은 총괄 승인) | 전부 import 가능 |
| `shared/layout.ts` | world-builder가 구현, 이후 integrator 소유 | `buildLayout(def): Layout`(층마다 `objects: InteractableDef[]` 포함), `segmentsBlock(walls, a, b): boolean`, `findPath(layout, from, to): PathPoint[] \| null`(T3-10: `PathPoint.dy?`·`NavNode.dy?` = 그 층 바닥에서 잰 높이 — 계단 U +MEZZ_DY/2·D −MEZZ_DY/2·층참 ±MEZZ_DY·반층 방 +MEZZ_DY. 계단실 안에서 같은 평면 자리의 위·아래 층참을 가른다. 계단 입구 노드는 가운데 하나 대신 양쪽(xUp·xDown) 둘), `stairZone(rect,p)`·`stairFootRel`·`stairAt`·`pointLevel(layout,floor,p,hint?)`·`stairFootCandidates(layout,floor,p)`(계단실 안 발 높이 후보, 월드 절대 y), `classroomSeats(rect): Seat[]`(교실 책상·의자 위치 — 월드는 이 결과대로 책상을 놓는다) |
| `shared/interactables.ts` | integrator | `OBJ`(kind별 효과표), `NOISE_RADIUS`, `nextState`, `actionNoise`, `isTrace`, `panelSegment`, `sightWalls(floor, stateOf)` |
| `server/*` | server-dev | 없음 (protocol로만 대화) |
| `client/src/world/*` | world-builder | `createWorld(layout, art, startFloor?): World` — `root`, `setFloor(id)`, `update(dt,time,camera)`, `getInteractables()`, `setObjectState(id,state)`, `walls()`, `colliders()`, `roomAt(x,z)`, `groundAt(x,z,nearY?)`(월드 절대 y), `stairLink(x,z,y)`(계단실에서 옮길 층, 없으면 null), `debug()` (client/src/world/types.ts) |
| `client/src/net/*` | server-dev | `net`(client/src/net/index.ts `GameNet`): `connect(url): Promise`(열리면 resolve, 그다음 hello), `send(msg: C2S)`(hello는 pin 빼고 기억, 같은 탭 sessionStorage token 자동 첨부), `on(type, handler): 구독해제 함수`, `getInterpolated(now?=performance.now()): {f, ts, p: PoseTuple[], c: ChaserTuple\|null} \| null`(최신 snap 층, 서버 시각 − `NET.INTERP_MS`로 보간, 3m 넘게 뛴 사람은 순간이동), `count`(welcome.teams), `move(id, team)`(교사 setTeam), `connected`, `close()`. 끊기면 token으로 자동 재접속(0.5s×2ⁿ, 최대 5s, 매번 ×0.5~1 무작위 지터 — T2-5a), close 코드 ≥4000(`CLOSE`)이면 재접속 안 함. KICKED·BAD_PIN·TIMEOUT으로 닫히거나 welcome 전에 `error roomNotFound|badPin`을 받으면 저장한 token을 지운다 |
| `client/src/player/*`, `ui/*`, `puzzle/*`, `chaser/*`, `audio/*` | client-dev | `ui.toast(text)`, `ui.showNote(id)`, `puzzleUI.open(msg)`, `audio.play(name, pos?)` |
| `docs/ART.md`, `docs/STYLE.md`, `client/src/art/*`(조명 프리셋·후처리·재질·캐릭터 모델), `client/public/models/*` | art-director | world·client는 `art.applyRoomPreset(roomType)`, `art.materials`, `art.createCharacter(kind, {style})`(교무부장님 상태 자세 `ch.setAlert('patrol'|'suspect'|'chase'|'lost')` = 서버 PATROL/SUSPECT/CHASE/SEARCH, `setState`와 별개 층·매 프레임 호출 가능, T1-8a, 학생 멋 부리기 `ch.setStyle(STYLE_BIT 비트)`·`ch.setTintAmount(0~1)`, T1-0m, 잡혀서 대기석에 앉은 학생 `ch.setState('sit')`+`ch.setCarry('mug')`(원점 = 대기석 좌표, `root.rotation.y = atan2(fx, fz)`로 낮은 탁자 쪽을 봄, 일어나면 `setState('idle')`+`setCarry('none')`, T3-5), 시간대 `art.setTimeOfDay('day'|'morning'|'night')`·`art.playDusk(10, onDone)`(T1-0j, STYLE 1-1절)만 호출 |
| `data/*.json` (building 제외) | content-writer | — |
| `data/building.json` | 총괄 (선생님 확인 사항 반영) | — |
| `tests/*`, `tools/*` | qa-runner | — |

## 2. 공용 타입·메시지
- 타입: `shared/types.ts` / 메시지: `shared/protocol.ts` / 조정값: `shared/constants.ts`. 이 세 파일이 원본이고 이 문서보다 우선한다.
- import 경로: client·server는 `@sehwa/shared/<파일명>` (예: `import { NET } from '@sehwa/shared/constants'`). shared는 npm workspace 패키지이고 `.ts` 원본을 그대로 export한다(빌드 단계 없음). shared 안에서는 상대 경로(`./types`).
- 메시지를 추가·변경하려면: protocol.ts 수정 → 이 문서 3절에 한 줄 추가 → TASKS.md '계약 변경 기록'에 적는다.
- 건물 레이아웃 규칙(T3-0, `buildLayout` 결과):
  - 반층 방(P-10, 2.5층·3.5층 급식실, 4.5층 강당): `RoomLayout.dy`가 있는 방. **아래층** `FloorLayout.rooms`에 들어 있고 바닥 높이 = `FloorLayout.y + dy`(`LAYOUT.MEZZ_DY` 1.8). 서쪽 계단(`stairIndex`) 계단실 뒷벽(z=−7.5) 북쪽에 있고 문 2개는 그 뒷벽의 계단참 구간에 있다. 문 자리는 아래층 `walls`에서만 뚫려 있다(위층 뒷벽은 막힘). nav: 아래층 소속 계단참 노드 L이 아래층 U·위층 D·반층 방 문과 이어진다(아래 '계단실').
  - **관심 영역 결정**: 반층 방 안의 플레이어·추격자는 아래층(f = 아래층)이다. 서버의 같은 층 판정(`snap`·`noise`·추격자 층)은 반층을 따로 다루지 않는다. 위층에서 내려와 들어가는 사람은 클라가 계단참(계단실 안)에서 f를 아래층으로 바꾼다(서버의 층 전환 검증 '두 위치 모두 계단실 안'으로 허용됨). 월드 `groundAt`은 반층 방 안에서 y + dy(T3-1).
  - 엘리베이터(Q-2): type `elevator` 방 `<층 소문자>-elev`, 부분 층이 아닌 모든 층의 같은 x(`BuildingDef.elevator`, 4층 2-8·2-7 사이). 문은 `doors`에 있지만 복도 벽은 막혀 있고 nav 노드가 없다(못 들어감). 사물은 복도 쪽 호출 버튼뿐.
  - 계단실(T3-1c): 안쪽 구역은 `stairGeom(rect)`(layout.ts)가 원본이고 치수는 `LAYOUT.STAIR_ENTRY_D·STAIR_STEPS·STAIR_TREAD`(월드 stairs.ts·dims.ts도 이 값을 쓴다). 복도 쪽 입구 구역 → 계단 구역(중앙 벽 x=cx, 서쪽 `xUp` 올라가는 계단·동쪽 `xDown` 내려가는 계단) → 층참 구역. 중앙 벽은 `FloorLayout.walls`에 있어 서버 이동 검증·시야·길찾기·클라 충돌이 모두 막힌다(난간은 벽에 붙어 선분 없음). nav: 층마다 out·S(입구), 두 층 f·f+1 사이에 U(f, 올라가는 계단)·L(층참)·D(f+1, 내려가는 계단). L의 floor = 반층 방이 붙었으면 f, 아니면 f+1 — 월드 `stairLink`가 층을 바꾸는 자리와 같다(client/src/world/stairs.test.ts).
  - 편복도: 복도 북쪽 벽(z=−1.5) 중 북쪽 방·계단실이 붙지 않은 구간은 창이 있는 외벽이다(창은 월드가 단다). 북쪽 방은 data의 x 위치에만 돌출.
  - 서쪽 연결문(세화고 쪽): 사물 `<층 소문자>-westlink`(door, state `locked`, 동작 없음)이 서쪽 벽 x=0에 있고 벽은 막혀 있다. `roomId`는 서쪽 끝 방 id, 서쪽 끝이 복도면 `'corridor'`.

## 3. 메시지 흐름 요약
1. 접속: C `hello` → S `welcome`(다른 사람들의 `roster`는 다음 틱에 — 여럿이 한꺼번에 다시 붙어도 틱당 한 번, T2-5a). 조 선택 C `team` → S `roster`. `welcome.pos`(Spot: f·x·z·yaw)가 서버가 정한 현재 위치이고, token 재접속이면 끊기기 전 위치·상태를 돌려준다. 재접속하면 `objs`에 이어 들고 있던 분필(S `loot {id, item:'chalk'}`), 판이 시작됐으면 `board`, 잡혀 있으면 `caught`를 다시 받는다.
   - 밤(시작 뒤)에 처음 들어온 학생은 인원이 가장 적은 조(같으면 번호 작은 조)에 자동으로 들어가고 밤 시작 층에서 시작한다(GDD 3-1과 같은 원칙, T2-5a). 밤 시작 자리(T3-2, P-24) = n조는 5층 3-n반 교실 앞(칠판과 첫 줄 책상 사이) — 시작·늦은 입장·졸음 이동 모두.
   - 서버는 `SRV.HEARTBEAT_MS`(10초)마다 ws ping을 보내 다음 ping 때까지 응답이 없거나 송신 버퍼가 1MB를 넘은 연결을 코드 없이 끊는다 → 그 학생은 졸음(asleep), 클라는 token으로 재접속.
   - 교사(T1-6b): 먼저 C `hello {role:'teacher', room:'', pin, mode?}` → 서버가 pin을 환경변수 `TEACHER_PIN`과 비교(틀리거나 없으면 S `error badPin` 후 연결 종료, 서버에 `TEACHER_PIN`이 없으면 교사 접속 전부 거부) → 새 방을 만들고 S `welcome {you: TEACHER_ID(0), role:'teacher', room: 새 코드, pos: null}`. 이미 있는 방 코드를 주면 그 방에 교사로 붙는다. 교사 token 재접속은 pin을 다시 묻지 않는다. 학생은 그 뒤 방 코드로 `hello`(없으면 `error roomNotFound`).
   - 교사는 플레이어가 아니다: `players`·`roster`·`snap`·추격 대상·현관 과반 모수에 들지 않고, `snap`·`team`·`chaserHint`·`noise`를 받지 않는다(받는 것: `roster`·`phase`·`board`·`announce`·`caught`·`rescued`·`end`·`overview`). 플레이어 id는 1부터.
   - 조 수(T2-2n): 교사 `hello.teams`(4~`RULES.MAX_TEAMS`, 범위 밖은 가까운 값, 기본 6)로 새 방을 만들 때 정하고 판 동안 바뀌지 않는다. 모두 `welcome.teams`로 받는다. 조 선택·정원·시작 자동 배정은 1~teams 조만.
   - 교사 평면도(T2-2n): S `overview {ts, p: [id,층,x,z,state코드][], c: [층,세계,x,z,yaw,CHASER_STATE,대상][]}`를 교사에게만 `NET.TEAM_HZ`로(모든 층·모든 세계, 끊긴 사람 포함). `c`는 T2-3이 채운다(세계 0 = 공용, separate 밤은 조 번호).
   - 교사 조 옮기기(T2-2n): C `setTeam {id, team}` — 교사 연결에서, 판이 끝나기 전까지(밤에도, T2-5a), 1~teams, 교실 위치 무관, 정원은 지킴(넘으면 `error full`, 그 밖 `error notAllowed`) → S `roster`. 밤에 옮기면 그 학생의 구출은 취소되고, separate 모드면 새 조 세계로 가며 달라진 사물을 본인에게 S `obj`로 맞춰 준다.
   - 교사 PIN 시도 제한(T2-5a): 한 IP가 1분에 5번, 서버 전체가 1분에 20번 틀리면 1분 동안 모든 PIN 입장을 `error badPin` + BAD_PIN으로 거부(교사 token 재접속은 상관없음). IP는 터널(localhost)로 들어온 연결이면 `CF-Connecting-IP`. 새 방은 서버 전체 20개까지(넘으면 `error full`).
   - 일부러 끊기(T2-2n): 서버는 `CLOSE` 코드로 닫는다 — KICKED 4001(token도 잊음)·REPLACED 4002(같은 token의 새 연결)·BAD_PIN 4003·TIMEOUT 4004(hello 없음, 또는 끝난 방을 10분 뒤 정리)·ABUSE 4005. 클라 net은 이 코드면 재접속하지 않는다.
2. 시작: 교사 C `admin start` → S `phase playing` + `announce story`(프롤로그) + 각 플레이어에게 S `correct {why:'spawn'}`(5층 밤 시작 위치). `admin`은 교사로 확인된 연결에서만 받고 그 밖은 `error notAllowed`.
3. 이동: C `pose` 10Hz → S `snap` 10Hz(같은 층) + `team` 2Hz + `chaserHint` 1Hz. `PoseTuple`의 자세코드는 `POSTURE_CODE`(서버가 최근 pose의 run/crouch로 정함). 서버가 위치를 덮어쓸 때는 S `correct {f,x,z,yaw,why}`: speed(속도·벽 관통 되돌림, yaw null=방향 유지)·spawn·caught(대기 방)·release(풀려남, 대기 방 문 앞). spawn·caught·release 뒤에는 새 자리 `SRV.ANCHOR_R`(1m) 안의 pose가 올 때까지 그 전에 보낸 pose를 버리고, 1.5초마다 `correct speed`(같은 자리)를 다시 보낸다(T2-5a). 서버가 보는 자세: `run 0`·`crouch 1`이라고 보내도 걷기·웅크림 속도(×1.3 여유, 1초분 예산)보다 빠르면 서버는 그 pose를 달리기(웅크림이 걷기 속도면 서기)로 본다 — 발소리·`POSTURE_CODE`·사물 소리 모두. `snap.c`는 `ChaserTuple` [x,z,yaw,`CHASER_STATE`,추격 대상 id] — 대상 id는 CHASE일 때만 채우고 그 밖은 `NO_TARGET`(0). 클라는 이 값이 자기 id일 때만 화면 가장자리 조임을 켠다(T1-8b). 낮(lobby)에는 상태코드 `CHASER_STATE.DAY`(4): 랜턴 없이 순찰만, 잡지 않음(T2-3). `chaserHint {floor, near}`: 내 세계의 교무부장님 층, near = 같은 층 `CHASER.SIGHT` 안. 교무부장님은 세계(0 = 공용, separate 밤은 조 번호)마다 하나이고 밤 시작 때 대기 방(`holdRoomId`)에서 나온다. 층 고르기(T3-2, GDD 5절 P-24): 한 층에 `CHASER.FLOOR_STAY_S`(추격·수색 중이면 최대 +`FLOOR_STAY_EXTRA_S`, 순찰 중 그 층에 학생이 없으면 바로) 머문 뒤 학생(free·hidden) 있는 다른 층을 가중 무작위로 계단을 따라 간다. 밤 첫 `CHASER.OPENING_S` 동안 밤 시작 층은 후보에서 뺀다. 놓친 학생이 계단으로 바로 위·아래층(반층 방 포함)에 갔으면 계단을 따라간다. **계단의 예고**: 교무부장님이 계단실 사각형 안이면 그 계단이 이어진 바로 위·아래층 `snap.c`에도 실린다 — 그 층에서 보이는 면만(T3-10): 위층에는 올라가는 계단(xUp 쪽)·위 층참, 아래층에는 내려가는 계단·아래 층참. 입구 구역은 싣지 않는다. 그때 `snap.cf` = 교무부장님 층 − `snap.f`(±1, 같은 층이면 생략). 클라는 `stairFootCandidates`로 그 층 기준 높이를 잡는다(chaser/view `stairY`). 클라 net은 계단으로 바로 위·아래층에 가면 버퍼를 지우지 않고 새 층으로 고쳐 달아(사람은 빼고 교무부장님은 `cf` 재계산) 보간을 이어 간다. `chaserHint`는 바뀔 때만: 교무부장님 층이 바뀌면 바로, near만 바뀌면 `SRV.HINT_GAP_MS`에 한 번까지, 새 연결은 첫 틱(T3-10). 그 층에 나 혼자이고 교무부장님도 안 보이면 `snap`은 `SRV.SOLO_SNAP_EVERY` 틱(2Hz)에 한 번.
4. 숨기: C `hide spot` → 서버가 상태 hidden으로. 어느 상태(순찰·의심·추격·수색)든 그 순간 교무부장님이 보고 있으면 무효(곧 잡힘). 서버 판정은 `canHide`(server/src/chaser.ts `chaserSees`, T1-6a). `spot`은 `hideSpot` 사물 id, 같은 층·`PLAYER.REACH` 안·벽과 닫힌 문 너머가 아닐 때만, 은신처 정원(데이터: `HideSpot.capacity` = building.json `hideCapacity`[방 종류], 없으면 `HIDE_CAPACITY_DEFAULT` 1 — 화장실 칸 2, 강당 무대 커튼 4, GDD 4절 Q-8. 조가 달라도 같이 숨는다. 조회는 `hideCapacity(floor, spot)`)까지(가득 차면 `error notAllowed`, 클라는 '숨기' 대신 `ui.hideFull`). 들킴 무효는 보는 앞에서 들어가려던 사람만이고 먼저 숨은 사람은 그대로 안전하다. 숨은 사람의 pose가 은신처에서 손 닿는 거리 밖·벽 너머이거나 숨은 뒤 움직인 거리 합이 `SRV.HIDE_TRAVEL`(3m)을 넘으면 서버가 free로 돌린다. 숨기·나오기는 다음 틱 `roster`에 반영. `hide null` = 나오기.
5. 퍼즐: C `puzzleOpen` → S `puzzle`(조별 변형의 prompt/clue/options/quiz) → C `puzzleTry` → S `puzzleResult` (+ 성공 시 조 전체에 `teamStatus`, 열쇠면 방 전체 `board`).
6. 잡힘·풀려남(GDD 4절, P-23): S `caught {id, line, releaseAt}`(방 전체) + 본인에게 S `correct {why:'caught'}` → 대기 방으로 이동 연출. 대기 방 = `BuildingDef.holdRoomId`(data/building.json, 3단계부터 `2f-main-office`, P-24). 상수로 박지 않는다. 대기석 8자리 = `holdSeats(layout, def)`(building.json `holdSeats`의 u·v 비율 → 월드 좌표), 잡힌 순서대로 빈 자리에 앉힌다. `releaseAt` = 잡힌 시각 + `RULES.SELF_RELEASE_S`(60, 서버 시각 ms, `endsAt`과 같은 시계) — 클라는 이걸로 코코아 머그가 줄어드는 연출을 하고, 지나면 '일어나기'를 띄운다. 일시정지 동안은 흐르지 않는다(재개 때 서버가 늦춘 `releaseAt`으로 `caught`를 다시 보낸다). 재접속한 사람이 잡혀 있으면 서버가 본인에게 `caught`를 다시 보낸다.
   - 풀려나는 길은 둘: ① 구출 — 같은 조원이 C `rescue hold=true` `RULES.RESCUE_HOLD_S` 유지 → S `rescued {by: 구출자}` ② 스스로 — 잡힌 본인이 `releaseAt` 이후 C `standUp` → S `rescued {by:null}`(이전이면 `error notAllowed`). 둘 다 본인에게 S `correct {why:'release'}`(대기 방 문 앞) + `CHASER.RESCUE_GRACE_S` 무적. 조 전멸 자동 복귀는 없다.
   - 서버 판정(T2-3): 구출자는 free·같은 조·대기 방 안(밤만, 사각형 안 — 여유 없음, T3-10: 벽 너머 금지), `hold=false`면 취소, 조건이 깨지면 처음부터. 잡힌 사람의 pose는 무시한다(대기 방 자리에 앉아 있음). 잡힘 −50(`SCORE.CAUGHT`)·구출자 조 +30(`SCORE.RESCUE`)은 `board.score`에. 잡힘·풀려남 뒤 `roster`·`board`는 다음 틱에 온다(한 틱 방송 분산). 끊긴(asleep) 사람은 잡히지 않는다.
   - `lines.teamCaught`의 `{name}` = 잡힌 사람 `PlayerInfo.name`, `{room}` = `holdRoomId` 방의 `RoomLayout.name`(buildLayout 결과, 원본은 building.json의 name). 채우는 쪽은 클라.
7. 방송(T3-2): C `broadcast floor` → 밤(playing)·free·방송실(puzzles.json specials kind 'broadcast'의 roomId) 안(여유 없음, T3-10)·`requiresItem`(broadcastKey, 서버 `Player.items` — T4-1이 채운다) 보유·있는 층일 때만(아니면 `error notAllowed`), 쿨다운 `RULES.BROADCAST_COOLDOWN_S`는 세계(공용 = 방 전체, separate = 그 조)마다(`error cooldown`). 성공하면 S `announce {kind:'broadcast', text: lines.broadcast의 {floor}을 층 이름으로, floor}`를 그 세계 플레이어 + 교사에게, 그 세계 교무부장님은 다음 틱 그 층 복도 가운데로 추격 속도로 간다(SUSPECT, 가는 동안 소리 무시·눈앞 학생은 쫓음, 도착 후 그 층에 `FLOOR_STAY_S`).
8. 탈출: C `useExit` → 조건 충족 시 S `announce escape` + `board`. 종료 시 S `end`.
9. 사물(GDD 4-1, T1-1a): 사물 목록·처음 상태는 `buildLayout()`의 `FloorLayout.objects`(클라·서버가 같은 결과를 만든다, 메시지로 보내지 않음). 접속·재접속 시 S `objs`(처음과 달라진 상태만). C `interact {id, action}` → 서버가 `nextState`로 판정 → S `obj {id, state}`(방 전체) + 소리가 있으면 S `noise`(그 층) + 획득이면 본인에게 S `loot`. 불가능한 동작·쿨다운·거리 밖은 S `error notAllowed|cooldown`. 은신처는 `interact`가 아니라 기존 `hide`. 저절로 돌아가는 사물(수도꼭지 20초·의자 30초)과 교무부장님이 되돌린 사물도 S `obj`로 알린다. 계속 나는 소리(물·전자칠판)는 서버가 `NOISE_LOOP_S`마다 `noise`를 다시 보낸다.
10. 던지기: C `throw {x,z}` → 분필을 들고 있으면 S `noise chalk`(그 지점) + 분필 소모. 
11. 점프: 점프는 클라 연출만, 서버 위치 검증은 2D 그대로. 착지 때 C `land` → S `noise land`(최근 pose 위치). 웅크림·은신 중이거나 `PLAYER.JUMP_MIN_S`보다 잦으면 버린다.
12. 소리: `noise {f,x,z,kind}`는 그 층 플레이어 전원에게(소리 재생용) 가고, 같은 값이 추격자 청각 입력이 된다. 반경은 `NOISE_RADIUS[kind]`. 달리기 발소리(run)·퍼즐 실패음(puzzleFail)도 같은 종류 이름을 쓴다.
14. 낮의 교무부장님(P-14, T2-3): 순찰 혼잣말(T3-2) — 같은 층 `CHASER.SIGHT` 안에 학생이 있으면 `CHASER.HUM_GAP_S`+0~`HUM_JITTER_S`초에 한 번 S `chaserSay {key:'dayHum', to: NO_TARGET}`(lines.chaser.dayHum). 같은 층에서 `CHASER.DAY_SCOLD_DIST` 안(벽 가림 없음)에 달리는 학생이 있으면 S `chaserSay {f, key:'dayRun', line, to}`(그 층 플레이어 전원, `CHASER.LINE_GAP_S`에 한 번). 학생이 교무부장님 앞에서 '조사'하면 C `greet` → `CHASER.GREET_DIST` 안이면 `CHASER.DAY_BOW_S` 동안 멈춰 그 학생을 보고 S `chaserSay {key:'dayBow'}` — 클라는 합장 인사 동작 + 자막. `line`은 서버가 `lines.chaser[key]`에서 고른다. 밤의 상태 대사(suspect·chaseStart·lost)는 지금처럼 클라가 `snap.c` 상태 변화로 고른다.
13. 멋 부리기(GDD 4-2, T1-1b 자리만): `PlayerInfo.style`은 `STYLE_BIT`(틴트 1·후드 2·귀걸이 4) 비트 합, 0 = 교복. 원본은 서버, 바뀌면(바르기·잡혀서 지우기) S `roster`. 켜고 끄는 C 메시지·시야 보정·점수는 T4-7에서 정한다.

## 4. 서버 판정 규칙 (클라는 믿지 않는다)
- 퍼즐 정답·조별 변형 배정·requires 충족·아이템 보유는 서버가 판정. 클라는 정답을 받지 않는다(틀리면 ok:false만).
- `puzzleOpen`은 플레이어가 그 퍼즐의 roomId 방 안에 있을 때만 허용. clue는 clueRoomId 방 안에서 `puzzleOpen`(또는 소품 상호작용)했을 때만 내려준다.
- `roomId: "@start"`는 그 조의 시작 교실(puzzles.json startRooms[team-1])을 뜻한다.
- 닉네임: 1~8자, 공백 제거, 금칙어 목록(server/src/badwords.ts) 통과.
- 사물: `interact`는 같은 층, 사물과 `PLAYER.REACH` 안, 벽·닫힌 문 너머가 아니고(T2-5a: 벽 사물은 dir 쪽, 문은 양쪽에서), `nextState(kind, 현재 상태, action)`가 null이 아니고 쿨다운(`OBJ[kind].cooldownS`, scope floor면 층 단위)이 끝났을 때만. 소리 크기는 클라가 정하지 않고 서버가 최근 pose의 run/crouch로 `actionNoise`를 부른다. 분필은 1개만 소지, `throw`는 `PLAYER.THROW_RANGE` 안이고 벽·닫힌 문을 넘지 않을 때만. 간식은 먹는 `PLAYER.EAT_S` 동안 무방비: 그 자리(0.3m)에서 못 움직이고(`correct speed`) 숨기·조작·던지기 불가. 층 전환은 두 위치가 계단실 사각형(+0.3m) 안이고 두 층 벽 어느 것도 가로지르지 않을 때만. 낮 `greet`는 교무부장님과 사이에 벽이 없고 한 사람당 2초에 한 번. 엘리베이터 호출은 문이 열리지 않는다(상태 idle 유지, 소리만).
- 교사 권한: `TEACHER_PIN`은 서버 환경변수로만 둔다(코드·config.json 금지). 교사 여부는 연결 단위로 서버가 기억하고, 클라가 보낸 `role`만으로 믿지 않는다.
- 시야: 추격자 시야는 `segmentsBlock(sightWalls(floor, stateOf), 눈, 대상)`. `segmentsBlock`은 끝점 접촉·공선 겹침도 막힘으로 본다(T1-6b, 문짝과 벽이 맞닿는 문설주 꼭짓점으로 새지 않게). 닫힌·잠긴 문이 선분으로 막는다. 교무부장님은 닫힌 문을 `CHASER.DOOR_OPEN_S` 걸려 연다. 흔적(`isTrace`: 열린 문·켜진 불·틀어진 물·켜진 전자칠판)은 `CHASER.TRACE_*` 값으로 순찰 우선순위에 쓴다. 플레이어 이동 충돌에 닫힌 문을 넣을지는 클라 몫(같은 `panelSegment` 사용 가능).

## 5. 데이터 파일 규칙
- `building.json`: BuildingDef. `puzzles.json`: PuzzleDef[] + specials. `quiz.json`: QuizItem[]. `notes.json`, `lines.json`: 문자열. 스키마는 shared/types.ts.
- 서버와 클라 모두 빌드 시 data/를 번들에 포함(클라는 puzzles의 answer/variants를 제외한 공개본 `client/public/data/`를 `tools/export-public-data.ts`로 생성).

## 6. 성능·품질 계약
- 클라(고품질): 태블릿 30fps, 드로콜 ≤250, 한 층 삼각형 ≤300k, 초기 다운로드 ≤8MB + 층별 지연 로딩 각 ≤4MB, 메모리 ≤400MB. 저품질: 드로콜 ≤150. (ART.md 10절과 동일)
- 서버: 30명 1방에서 틱 처리 ≤5ms, snap 1개 ≤2KB.
- 모든 모듈: TypeScript strict, 외부 의존성은 three(및 three/examples의 로더·후처리), ws, vite, vitest, playwright 외 추가 시 총괄 승인. 외부 모델·서체·소리는 CC0만, docs/LICENSES.md 기록 필수.
