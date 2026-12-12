# 모듈 계약 (CONTRACTS)

모듈끼리의 약속은 이 문서와 `shared/` 뿐이다. 남의 모듈 내부를 읽거나 고치지 않는다.

## 1. 소유권
| 경로 | 소유 에이전트 | 남이 써도 되는 것 |
|---|---|---|
| `shared/*` | integrator (변경은 총괄 승인) | 전부 import 가능 |
| `shared/layout.ts` | world-builder가 구현, 이후 integrator 소유 | `buildLayout(def): Layout`, `segmentsBlock(a,b,walls): boolean`, `findPath(nav, from, to): Vec2[]` |
| `server/*` | server-dev | 없음 (protocol로만 대화) |
| `client/src/world/*` | world-builder | `createWorld(layout): World` , `world.setFloor(id)`, `world.root`(THREE.Group), `world.getInteractables(): Interactable[]` |
| `client/src/net/*` | server-dev | `net.connect(url)`, `net.send(msg: C2S)`, `net.on(type, handler)`, `net.getInterpolated(ts): 원격 pose 목록` |
| `client/src/player/*`, `ui/*`, `puzzle/*`, `chaser/*`, `audio/*` | client-dev | `ui.toast(text)`, `ui.showNote(id)`, `puzzleUI.open(msg)`, `audio.play(name, pos?)` |
| `docs/ART.md`, `docs/STYLE.md`, `client/src/art/*`(조명 프리셋·후처리·재질·캐릭터 모델), `client/public/models/*` | art-director | world·client는 `art.applyRoomPreset(roomType)`, `art.materials`, `art.createCharacter(kind)`만 호출 |
| `data/*.json` (building 제외) | content-writer | — |
| `data/building.json` | 총괄 (선생님 확인 사항 반영) | — |
| `tests/*`, `tools/*` | qa-runner | — |

## 2. 공용 타입·메시지
- 타입: `shared/types.ts` / 메시지: `shared/protocol.ts` / 조정값: `shared/constants.ts`. 이 세 파일이 원본이고 이 문서보다 우선한다.
- import 경로: client·server는 `@sehwa/shared/<파일명>` (예: `import { NET } from '@sehwa/shared/constants'`). shared는 npm workspace 패키지이고 `.ts` 원본을 그대로 export한다(빌드 단계 없음). shared 안에서는 상대 경로(`./types`).
- 메시지를 추가·변경하려면: protocol.ts 수정 → 이 문서 3절에 한 줄 추가 → TASKS.md '계약 변경 기록'에 적는다.

## 3. 메시지 흐름 요약
1. 접속: C `hello` → S `welcome`(+`roster`). 조 선택 C `team` → S `roster`.
2. 시작: 교사 C `admin start` → S `phase playing` + `announce story`(프롤로그).
3. 이동: C `pose` 10Hz → S `snap` 10Hz(같은 층) + `team` 2Hz + `chaserHint` 1Hz.
4. 숨기: C `hide spot` → 서버가 상태 hidden으로. 추격자가 CHASE 중 시야 안이었다면 무효(곧 잡힘).
5. 퍼즐: C `puzzleOpen` → S `puzzle`(조별 변형의 prompt/clue/options/quiz) → C `puzzleTry` → S `puzzleResult` (+ 성공 시 조 전체에 `teamStatus`, 열쇠면 방 전체 `board`).
6. 잡힘: S `caught`(방 전체) → 해당 클라는 대기석으로 이동 연출. 구출: C `rescue hold=true` 5초 유지 → S `rescued`.
7. 방송: C `broadcast floor` → S `announce broadcast`(방 전체) 또는 `error cooldown`.
8. 탈출: C `useExit` → 조건 충족 시 S `announce escape` + `board`. 종료 시 S `end`.

## 4. 서버 판정 규칙 (클라는 믿지 않는다)
- 퍼즐 정답·조별 변형 배정·requires 충족·아이템 보유는 서버가 판정. 클라는 정답을 받지 않는다(틀리면 ok:false만).
- `puzzleOpen`은 플레이어가 그 퍼즐의 roomId 방 안에 있을 때만 허용. clue는 clueRoomId 방 안에서 `puzzleOpen`(또는 소품 상호작용)했을 때만 내려준다.
- `roomId: "@start"`는 그 조의 시작 교실(puzzles.json startRooms[team-1])을 뜻한다.
- 닉네임: 1~8자, 공백 제거, 금칙어 목록(server/src/badwords.ts) 통과.

## 5. 데이터 파일 규칙
- `building.json`: BuildingDef. `puzzles.json`: PuzzleDef[] + specials. `quiz.json`: QuizItem[]. `notes.json`, `lines.json`: 문자열. 스키마는 shared/types.ts.
- 서버와 클라 모두 빌드 시 data/를 번들에 포함(클라는 puzzles의 answer/variants를 제외한 공개본 `client/public/data/`를 `tools/export-public-data.ts`로 생성).

## 6. 성능·품질 계약
- 클라(고품질): 태블릿 30fps, 드로콜 ≤250, 한 층 삼각형 ≤300k, 초기 다운로드 ≤8MB + 층별 지연 로딩 각 ≤4MB, 메모리 ≤400MB. 저품질: 드로콜 ≤150. (ART.md 10절과 동일)
- 서버: 30명 1방에서 틱 처리 ≤5ms, snap 1개 ≤2KB.
- 모든 모듈: TypeScript strict, 외부 의존성은 three(및 three/examples의 로더·후처리), ws, vite, vitest, playwright 외 추가 시 총괄 승인. 외부 모델·서체·소리는 CC0만, docs/LICENSES.md 기록 필수.
