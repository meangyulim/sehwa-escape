# 넘김 목록 (HANDOFF)
점유: (없음)

## H-0 [Codex] GitHub 설정 — 상태: 완료
읽기: CLAUDE.md '절대 금지', docs/ARCHITECTURE.md 8절
할 일: gh 로그인 상태 확인 → 공개 저장소 생성(이름은 선생님께 확인, 기본 sehwa-escape) → origin 연결·첫 push → GitHub Pages를 Actions 배포로 설정 → `.github/workflows/pages.yml`(client를 vite build 해서 배포, base 경로 = 저장소 이름) 작성.
주의: .gitignore의 private 폴더·참고 사진·PDF가 올라가지 않았는지 push 전에 `git ls-files`로 확인. 토큰·비밀값을 파일에 쓰지 않는다. gh 로그인이 안 돼 있으면 멈추고 보고(로그인은 선생님이 직접).
브라우저가 필요한 단계(gh 로그인 승인, 웹에서만 되는 설정)는 Codex가 하지 말고 '결과'에 적어 총괄에게 돌려준다 → 총괄이 Chrome 브라우저 스킬/컴퓨터 유즈로 처리. 명령줄(gh)로 되는 것은 브라우저로 하지 않는다(스크린샷이 토큰을 많이 씀). 비밀번호·인증 코드 입력은 선생님이 직접.
완료 기준: 저장소 URL, Pages URL에서 빈 화면이 열림, Actions 1회 성공.
결과: [공개 저장소](https://github.com/meangyulim/sehwa-escape) 생성, `origin` 연결 및 첫 푸시 완료. 초기 배포를 위해 `codex/github-pages`의 워크플로 커밋을 `main`에 fast-forward로 반영함(`b9132f2`).
[Pages](https://meangyulim.github.io/sehwa-escape/) 초기 HTML과 JS, 설정 파일 HTTP 200 확인. [Actions 배포 성공](https://github.com/meangyulim/sehwa-escape/actions/runs/48945102884). 푸시 전 `git ls-files`에서 비공개 폴더·참고 사진·PDF가 추적되지 않음을 확인.
총괄 확인(12/12): 저장소 PUBLIC, Pages build_type=workflow·HTTP 200, Actions 2회 success, 로컬 main = origin/main(`b9132f2`).

## H-1 [Codex] 이미지 생성 방법 확인 — 상태: 완료
읽기: docs/ASSETS.md
할 일: 설치된 Codex CLI에서 이미지 생성 실행 방법을 확인해 ASSETS.md '실행 방법'에 기록. 시험 삼아 note-paper.webp 1장 생성.
완료 기준: 실행 방법 기록 + client/public/img/note-paper.webp
결과: Codex CLI 0.169.0의 비대화형 옵션을 확인하고 `docs/ASSETS.md`에 내장 이미지 생성 절차를 기록했다. `client/public/img/note-paper.webp`가 800×1000 WebP(19,190바이트)로 열리는 것을 확인했다.

## H-2 [Codex] T1-0 텍스처 5장 생성 — 상태: 완료
읽기: docs/ASSETS.md '원칙'·'텍스처' 표·'실행 방법'
선행: H-1이 아직 대기면 H-1(실행 방법 기록 + note-paper.webp)부터 처리하고 H-1 '결과'도 적는다.
할 일: 텍스처 표의 5장을 각 프롬프트 요지 + '텍스처 공통' 문구로 생성 → `client/public/img/`에 표의 파일명 그대로 저장(512×512 webp). 마음에 안 들면 프롬프트를 고쳐 한 번만 재생성. **커밋하지 않는다**(작업 트리에 다른 도구의 미커밋 변경이 있음 — 총괄이 T1-0과 함께 커밋).
완료 기준: 파일 5개, 각 512×512 webp, 2×2로 이어 붙였을 때 이음매가 안 보임, ASSETS.md 원칙의 용량 기준 이내.
결과: `client/public/img/`에 지정한 512×512 WebP 5장을 저장했다. 2×2 반복에서 재질의 줄눈 외에 두드러지는 경계가 없음을 확인했다.
`ASSETS.md`에 파일별 용량 상한이 없어 `COLLAB.md` 예시의 500KB와 대조했다. 최대 69,656바이트, 합계 149,562바이트이며 커밋하지 않았다.
총괄 확인(12/12): tex-* 5장 모두 512×512 WebP(3~70KB), note-paper.webp 800×1000 확인.

## H-3 [Antigravity] T1-0 기준 장면 화면 검수 1회차 (최대 3회) — 상태: 완료
이력: 이전 두 시도는 캡처 명령 실행이 막혀 실패 → 선생님 결정으로 캡처는 Claude 쪽이 하고 Antigravity는 이미지만 본다(COLLAB 4-1절).
읽기: docs/ART.md 2절(세 기둥)·8절, docs/ART_SIGNATURE.md 전체, docs/COLLAB.md 4-1절
볼 이미지: `tools/out/lookdev/view1-high.png` ~ `view5-high.png`, `view1-low.png` ~ `view5-low.png` (텍스처 적용 상태, 이미 캡처돼 있음)
할 일: **명령을 실행하지 않는다**(서버·캡처·빌드·git 모두 금지). 위 10장을 파일로 읽고 ART.md 2절 세 기둥과 ART_SIGNATURE.md 기준으로 **문제 목록만** `docs/reviews/2026-12-12-lookdev-r1.md`에 작성: 표(시점 번호·품질 단계 | 증상 | 기준(기둥 또는 ART_SIGNATURE 절) | 제안 한 줄). 코드·다른 문서는 고치지 않는다.
완료 기준: 리뷰 파일 1개, 10장 모두 언급(문제 없으면 "없음"), 문제마다 시점·품질 단계와 근거 절 표시.
결과: 명령 실행 없이 10장(`view1~5` high·low)을 검수해 `docs/reviews/2026-12-12-lookdev-r1.md`에 표 형식 문제 목록을 작성함(10장 전체 및 공통 UI 항목 포함, 총 33건).
주요 지적: 고품질 암부 필름 그레인·블룸 과다(단서 책상·유도등·랜턴 바닥 날림), 저품질 유도등 초록 소실·달빛 데칼 과포화·접지 그림자 부재, 비다이제틱 `♪` 배지 및 캐릭터 외곽선/포즈 결함.
총괄 확인(12/12): 리뷰 파일 표 35줄, view1~5 모두 언급, 명령 실행 없이 완료(코드·문서 변경 없음). → art-director T1-0b로 반영.

## H-4 [Antigravity] T1-0 기준 장면 화면 검수 2회차 (최대 3회) — 상태: 완료
읽기: docs/ART.md 2절(세 기둥)·3절·8절, docs/ART_SIGNATURE.md 전체, docs/PLANNING_INBOX.md의 P-6·P-7(이번 회차에 고친 지시), docs/reviews/2026-12-12-lookdev-r1.md(1회차 지적)
볼 이미지: `tools/out/lookdev/view1-high.png` ~ `view6-high.png`, `view1-low.png` ~ `view6-low.png`(총괄이 T1-0e 후 새로 캡처, 시점 6 = 화장실) + 보조 4장 `chaser-close-high.png`(교무부장님 근접), `wc-walkin-high.png`(화장실 안), `portrait-overlay.png`(세로 화면 안내), `phone-landscape-hud.png`(가로 폰 HUD)
할 일: **명령을 실행하지 않는다**(서버·캡처·빌드·git 모두 금지). 16장을 파일로 읽고 (1) P-6 1~6·P-7 1~3이 화면에서 고쳐졌는지 항목별로 '해결/남음' (2) ART.md 2절 세 기둥·ART_SIGNATURE 기준의 새 문제를 **문제 목록만** `docs/reviews/2026-12-12-lookdev-r2.md`에 표로 작성(시점 번호·품질 단계 | 증상 | 근거 절 | 제안 한 줄). 코드·다른 문서는 고치지 않는다.
완료 기준: 리뷰 파일 1개, P-6·P-7 항목별 판정, 16장 모두 언급(문제 없으면 "없음").
결과: 명령 실행 없이 16장 전체를 검수해 `docs/reviews/2026-12-12-lookdev-r2.md`에 P-6(1~6)·P-7(1~3) 항목별 판정(8건 해결, P-6 3 달 부재·운동장 배경 1건 남음)과 16장별 문제 목록(24행, `portrait-overlay` 없음 포함)을 작성함.
주요 신규 지적: 화장실 벽걸이 수납장 z-fighting 및 안내문 창틀 겹침, 교무부장님 근접 라펠 조각 뭉침·턱 백화, `view5` 숨은 학생 복도 한가운데 착석·앞머리 돌출, `view1·chaser-close` 복도 끝 안개 미적용 밝은 사각형.
총괄 확인(12/12): 리뷰 표 37줄, P-6·P-7 판정 9건(해결 8·남음 1), view1~6 모두 언급, 명령 실행 없이 완료. → art-director T1-0f로 반영. 검수 2/3회 사용.

## H-5 [Codex Astra 6.3] T1-5 추격 시뮬레이션 `tools/sim-chase.ts` — 상태: 완료
읽기: docs/TASKS.md T1-5, docs/AUTOPILOT.md 3절 '재미', shared/layout.ts·types.ts·constants.ts·interactables.ts, server/src/chaser.ts(`stepChaser` 순수 함수), docs/CONTRACTS.md 1·3절
구역: `tools/`만 쓴다(필요하면 `tools/sim/` 하위 폴더). shared·server·client 코드는 고치지 않는다(값 조정은 integrator 몫).
할 일: 3층 레이아웃에서 도망 봇 5명(시야에 들면 가장 가까운 문·코너로 달림, 숨기 지점이 6m 안이면 숨음, 평소엔 방을 돌아다니며 걷기)과 추격자 1명을 5분씩 200판 돌리는 헤드리스 시뮬레이션. 지표: 추격 시작 후 따돌림 성공률, 봇 1명당 한 판 잡힘 횟수, 추격자가 벽·문에 끼어 있던 시간, 판별 평균. 시드 고정 옵션과 `npx tsx tools/sim-chase.ts --games 200 --seed 1` 실행법. 결과를 `tools/out/sim-chase.json`과 마지막 출력의 요약 표로 낸다. 목표 범위(따돌림 40~60%, 잡힘 1~3회, 끼임 0)를 벗어나면 어느 상수(CHASER·PLAYER)를 어느 쪽으로 바꾸면 좋을지 제안만 한다.
완료 기준: 200판 실행 결과 파일 / 요약 표 / `npm run typecheck`·`npm test` 통과(새 파일 포함) / 구역 밖 변경 없음.
결과: 시드 1부터 200판 완료(`tools/out/sim-chase.json`, 콘솔 표). 따돌림 16.60%(1,006/6,059, 미결 84건 제외), 봇 1명당 판별 잡힘 5.053회, 끼임 0초. CHASER.CHASE 감소 또는 PLAYER.RUN 증가, CHASER.SIGHT 감소 제안(상수 미변경).
8초 내 재추격은 같은 건으로 집계하고 잡힌 봇은 5초 뒤 임의의 방에 복귀. 전체·도구 타입 검사, 테스트 61개(`npm test -- --config tools/sim/vitest.config.ts`), 빌드 통과.
총괄 확인(12/12): 구역 밖 변경 없음(tools/sim-chase.ts, tools/sim/, HANDOFF만). 결과 파일 확인. 지표가 목표 밖이라 T1-5b(integrator)로 값 조정.

## H-6 [Codex Astra 6.3] 시뮬레이션 도망 봇 고치기 (T1-5b 진단 결과) — 상태: 진행 (12/12)
읽기: docs/TASKS.md T1-5b 결과 줄, docs/REVIEW_QUEUE.md R-1, tools/sim/bots.ts(`escapeRoute`)·game.ts, server/src/chaser.ts(입력 형식만)
구역: `tools/`만. shared·server·client는 고치지 않는다.
문제(integrator 진단, 기준값 40판): 잡힘 963건 중 847건(88%)이 봇이 스스로 추격자 쪽으로 가다 잡힘, 61%가 추격 시작 1초 안. 도망 경로가 추격자 위치를 보지 않고 가장 가까운 문·구석을 고르고, 평소 걷는 봇도 추격자를 피하지 않는다.
할 일: ① 도망 목표는 '봇이 추격자보다 먼저 닿는' 문·코너·숨기 지점만 고른다(경로 거리 비교, 추격자 쪽 방향 제외). ② 보이거나 들리는 추격자에게 걸어 들어가지 않는다(평소 걷기 목표가 추격자 시야 안이면 다른 목표). ③ 사람다운 실수는 남긴다: 반응 지연 0.3~0.6초 무작위, 가끔(10%) 덜 좋은 출구 선택 — 너무 똑똑한 봇이 되면 지표가 반대로 왜곡된다. ④ 봇 동작을 확인하는 테스트 몇 개(추격자 반대편 출구를 고르는지 등). 끝나면 기준값으로 `npx tsx tools/sim-chase.ts --games 200 --seed 1`을 돌려 결과를 적는다. 상수는 바꾸지 않는다.
완료 기준: 봇 테스트 통과 / 200판 결과 / typecheck·test·build 통과 / 구역 밖 변경 없음.
결과: 도망 경로에 방향·경로 거리·남은 체력을 반영하고, 걷는 중 시야·소리 회피와 0.3~0.6초 반응 지연·10% 차선 선택을 적용함. 전체·도구 타입 검사, 봇 포함 테스트 71개, 빌드 통과.
상수 변경 없이 시드 1부터 200판(`tools/out/sim-chase.json`)에서 따돌림 54.19%(2,356/4,348, 미결 132건 제외), 봇 1명당 판별 잡힘 1.992회, 끼임 0초로 모두 목표 충족.

## H-7 [Antigravity Neon] 1단계 끝 화면 검수 (AUTOPILOT 3절, 단계당 1회) — 상태: 완료
읽기: docs/STYLE.md 전체, docs/ART.md 2절(세 기둥)·10절, docs/ART_SIGNATURE.md, docs/GDD.md 0절(재현 원칙·특징점), docs/SPACES.md 교무부장님 캐릭터 v0.3
볼 이미지(총괄이 캡처, 콘솔 에러 0): `tools/out/world/world-view1~9-high.png`·`world-view1~9-low.png`(실제 게임 3층, 밤), `tools/out/lookdev-day/view1~5-high.png`(낮 프리셋), `tools/out/lookdev/chaser-close-high.png`·`chaser-10m-high.png`(교무부장님)
할 일: **명령을 실행하지 않는다**(서버·캡처·빌드·git 모두 금지). 이미지만 읽고 `docs/reviews/2026-12-12-stage1.md`에 표로: 이미지 | 증상 | 근거(STYLE/ART/ART_SIGNATURE/GDD 0절 절 번호) | 제안 한 줄 | 중요도(높음·중간·낮음). 맨 위에 '지금 고칠 것' 최대 3개, 나머지는 '5단계 아트 패스(T5-2a)로'. 게임 화면(world)이 STYLE의 밤 기준 장면과 다르게 보이는 곳을 특히 본다. 코드·다른 문서는 고치지 않는다.
완료 기준: 리뷰 파일 1개, 이미지 모두 언급(문제 없으면 "없음"), '지금 고칠 것' ≤3.
결과: 명령 실행 없이 25장 전체(`world-view1~9` high·low, `lookdev-day/view1~5`, `chaser-close/10m`)를 검수해 `docs/reviews/2026-12-12-stage1.md`에 작성함(25장 모두 언급, 표 39행, `world-view8-low`·`chaser-10m-high` 문제 없음).
지금 고칠 것 3건: ① 복도 끝 청크 절단으로 안개 미적용 하늘·운동장 노출(`world-view1·6·7·9` high/low) ② 계단실 하행 계단 붉은 벽돌 관통 및 저품질 `3F` 표지판 암전(`world-view5`) ③ 교실 남쪽 창밖 붉은 벽면 가림·과채도(`world-view2`). 나머지는 T5-2a로 분류.
총괄 확인(12/12): 리뷰 파일 1개(25장 전체 언급, 지금 고칠 것 3건). 코드 변경 없음. 3건은 T1-1c(world-builder), 나머지는 T5-2a 목록으로.

## H-8 [Antigravity Carbon] 1단계 서버·계약 코드 독립 리뷰 (단계당 1회, 진단만) — 상태: 완료
읽기: docs/CONTRACTS.md 전체, docs/GDD.md 4·4-1·5절, shared/types.ts·protocol.ts·constants.ts·layout.ts·interactables.ts, server/src/chaser.ts, 각 `*.test.ts`
할 일: **명령을 실행하지 않고 코드를 고치지 않는다.** 파일을 읽고 `docs/reviews/2026-12-12-stage1-code.md`에 표로: 파일:줄 | 문제(버그·계약 불일치·2단계 멀티에서 터질 부분·성능) | 근거 | 재현 시나리오 한 줄 | 중요도. 특히 ① chaser의 상태 전이·시야·소리·닫힌 문 처리가 GDD 5절·CONTRACTS와 맞는지 ② protocol 메시지가 30명 동시 접속에서 서버 권한(위치 검증, 사물 상태 소유)을 지키는지 ③ 테스트가 놓친 경계 조건. 맨 위에 '2단계 전에 고칠 것' 최대 5개.
완료 기준: 리뷰 파일 1개, 위 ①②③ 각각 판정, '고칠 것' ≤5.
결과: 명령 실행·코드 수정 없이 서버·공용 계약·테스트 파일을 검토해 `docs/reviews/2026-12-12-stage1-code.md`에 ①②③ 항목별 판정과 상세 문제 표(18행)를 작성함.
2단계 전 고칠 것 5건: ① 벽·창·닫힌 문 너머 잡힘(`chaser.ts:447`) ② 순찰·추격 중 연 문 `s.own` 영구 개방(`chaser.ts:209,338`) ③ 교사 `role`/`admin` 인증·관전자 분리 계약 부재(`protocol.ts:12,25`) ④ `correct.f`·강제 이동/재접속 좌표·`PoseTuple` `자세코드` 누락(`protocol.ts:8,32,38`) ⑤ `properCross` 문설주 꼭짓점 누수 및 시야 내 `hide` 판정 구멍(`layout.ts:26`, `chaser.ts:175-185`).
총괄 확인(12/12): 리뷰 파일 1개, ①②③ 판정, 고칠 것 5개. 코드 변경 없음. chaser 쪽은 T1-6a(server-dev), 계약 쪽은 T1-6b(integrator).

## H-9 [Codex Astra 6.3] T2-2 화면 쪽: 낮 대기실 흐름·교사 화면 (ui/) — 상태: 완료
읽기: docs/TASKS.md T2-2 전체, docs/CONTRACTS.md 1절(`client/src/net/*` 인터페이스)·3절, shared/protocol.ts, docs/GDD.md 2·3·3-1·6-1절, docs/STORY.md 4-1절, docs/STYLE.md 6절(UI), data/lines.json `ui`
구역: `client/src/ui/`(새 파일 자유), `client/src/main.ts`의 모드 연결 몇 줄, `data/lines.json`의 `ui` 키 추가만. `client/src/net/`은 server-dev(T2-1·T2-2 net)가 만든다 → 너는 CONTRACTS 1절 인터페이스대로 쓰고, 개발용 가짜 net(`client/src/ui/fakeNet.ts`)으로 화면을 돌린다. server/·shared/·client/src/art·world·chaser·player는 고치지 않는다(필요하면 HANDOFF 결과에 적기).
할 일: ① 낮 대기실 화면 흐름(GDD 3-1절): 조 팻말(1조~6조) 표시, 교실 자리에 앉으면 `team` 전송, 정원 차면 안내 한 줄, 교사 '시작' 수신 → 종례 종·대사 → `art.playDusk(10)` → 암전 → B0 시작 신호. ② 교사 화면(`?teacher=1`): PIN 입력(값을 저장하지 않음), 시작·일시정지·종료 버튼, 조별 순위표, 3층 평면도에 학생 점과 교무부장님 상태 아이콘(교사 화면은 아이콘 허용 — P-23). ③ 태블릿 터치: 버튼 52px 이상, STYLE 6절 색·글꼴. ④ 한국어 문구는 data/lines.json `ui`에서 읽는다.
완료 기준: `?mode=lobby&fake=1`과 `?teacher=1&fake=1`이 콘솔 에러 0으로 열림(Playwright 확인 + 캡처 `tools/out/ui-stage2/`), typecheck·test·build 통과, 구역 밖 변경 없음.
결과: 낮 대기실·교사 화면 구현. Playwright 가짜 네트워크 2탭에서 착석·정원·조 유지, 시작→종례·노을·암전→`sehwa:B0`, 일시정지·재개·종료 확인(콘솔 오류 0, 캡처 `tools/out/ui-stage2/`). 타입 검사·테스트 132개·빌드 통과.
실서버 연동은 `client/src/net/index.ts`의 `net` 내보내기가 필요함. 현 계약은 교사에게 위치를 보내지 않고 조 수 설정·교사의 조 이동 메시지가 없어 이 세 기능은 가짜 네트워크에서만 검증함.
총괄 확인(12/12): 구역 밖 변경 없음(ui/, main.ts 3줄, lines.json ui 키, HANDOFF). lobby·teacher 캡처 확인. 계약 부족 3건(교사 위치 수신·조 수 설정·교사 조 이동)은 T2-2n(server-dev)으로.

## H-10 [Codex Astra 6.3] 교사 화면 비상용 서버 주소 칸 (T2-3 남은 일) — 상태: 완료
읽기: docs/DEPLOY.md, client/public/config.json(형식만), client/src/ui/entry.ts·teacher.ts·session.ts, docs/STYLE.md 6절(T2-6 새 UI 규칙)
구역: `client/src/ui/`(entry.ts·teacher.ts만), `data/lines.json` `ui` 키 추가. net·chaser·player·server는 고치지 않는다(T2-3c 진행 중).
할 일: 교사 입장 회신서 맨 아래에 접힌 '서버 주소 직접 입력(비상용)' 줄. 펼치면 wss 주소 입력칸, 입력값은 이 기기 localStorage에만 저장하고 config.json보다 우선, '기본값으로' 버튼. 학생 입장에도 같은 접힌 줄(교사가 불러 주는 주소를 칠 수 있게). 형식이 wss:// 또는 ws://localhost가 아니면 안내 한 줄. T2-6 종이 회신서 스타일을 그대로 따른다.
완료 기준: `?teacher=1&fake=1` 캡처(접힘·펼침) `tools/out/ui-stage2/`, 콘솔 에러 0, typecheck·test·build·lint 통과, 구역 밖 변경 없음.
결과: 교사·학생 입장 회신서에 비상용 서버 주소 칸 추가. 주소 검증·기기 저장·config.json보다 우선 적용·기본값 복원을 Chrome과 모의 WebSocket으로 확인.
typecheck·test 176개·build·lint 통과. `tools/out/ui-stage2/server-*.png` 태블릿·폰 접힘/펼침 4장, 콘솔 오류 0건. 글꼴은 구역 밖이라 총괄이 문구 병합 후 `npx tsx tools/fonts.ts` 재실행 필요.
총괄 확인(12/13): 구역 밖 변경 없음(entry.ts, lines.json ui 키). 태블릿 펼침 캡처 확인. 글꼴은 총괄이 `npx tsx tools/fonts.ts`로 다시 만듦.

## H-11 [Antigravity Neon] 한국어 대사 검수: 낮 교무부장님 대사·멋 부리기 대사 — 상태: 완료
읽기: docs/STORY.md 0절(주제)·4-1절(낮·밤·아침), docs/GDD.md 4-2절, docs/SPACES.md '교무부장님 캐릭터', data/lines.json `chaser.dayRun`·`chaser.dayBow`·`style` 전체
할 일: **명령을 실행하지 않는다.** 위 대사를 STORY 톤(교무부장님은 끝까지 품위 있고 다정, 학생을 창피 주지 않음, 희화화 금지)으로 다듬어 data/lines.json의 해당 키만 고친다. dayRun·dayBow는 각 5~6줄로 늘리고, 한 줄 18자 이내(자막 2초). 바꾼 줄은 `docs/reviews/2026-12-13-lines.md`에 전·후 표로.
완료 기준: JSON 문법 유지, 해당 키 밖 변경 없음, 표 1개.
결과: 명령 실행 없이 `data/lines.json`의 `chaser.dayRun`(6줄)·`chaser.dayBow`(6줄)·`style`만 STORY 톤과 18자 이내 기준에 맞춰 다듬고(JSON 문법 유지, 타 키 미변경), 수정·추가 12건의 전·후 표를 `docs/reviews/2026-12-13-lines.md`에 작성함.
주요 반영: 감시·하대 어감(`다 보고 있어~`, `옳지`) 및 18자 초과 줄(`spotDay[0]`·`spotNight[0]`) 정리, `dayRun`·`dayBow` 각 3줄 추가, `spotNight`에 귀걸이 대사 1줄 보완.
총괄 확인(12/13): dayRun·dayBow 6줄씩, style 대사 톤 확인. JSON 정상, 해당 키 밖 변경 없음.

## H-12 [Codex Astra 6.3] T2-4 멀티 검증 도구와 30분 부하 시험 — 상태: 완료
읽기: docs/TASKS.md T2-1·T2-3·T2-3c 결과 줄과 T2-4, tools/bots.ts, tools/night-stage2.ts, docs/DEPLOY.md, CONTRACTS 3절
구역: `tools/`만(새 파일 자유). server·shared·client는 고치지 않는다(버그는 결과에 재현 절차로).
할 일: ① `tools/bots.ts`를 밤 게임까지 쓰도록 확장(낮 착석→교사 시작→밤에 돌아다니기·숨기·잡힘·구출·일어나기 무작위)해서 봇 30개로 30분: 틱 평균·최대(30초 구간별), 오류 0, 메모리(heap·RSS) 시작 대비 증가율, 끊김·재접속 횟수 표. 교사 PIN은 실행 때 환경변수로만 준다(임시값, 파일에 쓰지 않음). ② `tools/multi-check.ts --base <주소> --server <wss 주소>`: Playwright로 학생 2탭 + 교사 1탭을 지정한 주소로 열어 낮→밤→잡힘→구출까지 확인(night-stage2.ts 재사용 가능). 기본값은 로컬. 터널·Pages 쪽 실행은 총괄이 이 도구로 한다.
완료 기준: ① 결과 표(틱 평균 ≤2ms·최대 ≤5ms 목표, 오류 0, 메모리 증가 10% 이하) `tools/out/multi/`와 HANDOFF 결과에 ② 로컬에서 multi-check 통과 / typecheck·test·build·lint 통과 / 구역 밖 변경 없음.
결과: `TEACHER_PIN` 환경변수 설정 후 `npx tsx tools/bots.ts --local --count 30 --minutes 30 --start-after 180` → `tools/out/multi/report.md` 60구간. 틱 평균 1.980ms·최대 12.792ms(22분, 5ms 초과 11구간으로 목표 미달), 힙 −0.7%·RSS +2.2%, 오류·끊김·재접속 0건, 위치 보정 10회.
로컬 multi-check 교사 1·학생 2탭 낮→밤→잡힘→구출 및 typecheck·test 181개·build·lint 통과. `tools/out/multi/browser/result.txt`에 기록, Pages·터널은 총괄 실행.
총괄 확인(12/13): 구역 밖 변경 없음(tools/만). 30분 30명: 평균 1.98ms, 최대 12.8ms(60구간 중 11구간 5ms 초과), 메모리 평탄, 오류·끊김 0. 틱 튐은 T2-5a에서 원인 찾기.

## H-13 [Antigravity Carbon] 2단계 서버·통신 독립 리뷰 (T2-5, 진단만) — 상태: 완료
읽기: docs/CONTRACTS.md 1·3·4절, docs/GDD.md 4·5절, docs/ARCHITECTURE.md 4·5·8절, shared/protocol.ts, server/src/(hub·room·validate·world·index·chaser), client/src/net/(index·interp), docs/DEPLOY.md, server/scripts/*.ps1, 직전 리뷰 docs/reviews/2026-12-12-stage1-code.md
할 일: **명령을 실행하지 않고 코드를 고치지 않는다.** `docs/reviews/2026-12-13-stage2-code.md`에 표로: 파일:줄 | 문제 | 근거 | 재현 시나리오 한 줄 | 중요도. 특히 ① 30명 학교 와이파이에서 터질 부분(재접속 폭주, 느린 클라 백프레셔, 방 정리·메모리 누수) ② 서버 권한 구멍(위치·속도 검증, 교사 PIN 시도 제한, 남의 사물·구출 조작) ③ 잡힘·구출·스스로 일어나기·숨기 판정이 GDD 4절과 맞는지 ④ 배포 스크립트의 위험(PIN이 로그에 남는지, 자동 push가 다른 파일까지 올리는지). 맨 위에 '3단계 전에 고칠 것' 최대 5개. 1단계 리뷰에서 지적한 것이 고쳐졌는지도 한 줄씩.
완료 기준: 리뷰 파일 1개, ①~④ 각각 판정, '고칠 것' ≤5.
결과: 명령 실행·코드 수정 없이 서버·클라 네트워크·배포 스크립트를 검토해 `docs/reviews/2026-12-13-stage2-code.md`에 1단계 지적 18건 반영 확인, ①~④ 항목별 판정, 상세 문제 표(18행)를 작성함(PIN 로그 노출·타 파일 오커밋은 없음 확인).
3단계 전 고칠 것 5건: ① WS `ping`/`pong` 하트비트·`ended` 방 정리 부재 및 `attach`/`detach` 동기 `roster` 재접속 폭주(`index.ts:23`, `room.ts:148,161,376`, `hub.ts:60`) ② 교사 PIN 시도 제한·`MAX_ROOMS` 상한(`while` 무한 루프) 부재(`hub.ts:77,109`) ③ 밤 진행 중 입장/폴백 `team:0` 고착 및 재접속 `chalk`·교사 만료 토큰 처리(`hub.ts:68,98`, `room.ts:126,145`, `net/index.ts:90,125`) ④ 강제 이동 후 옛 `pose` 역덮어쓰기·무음 질주·`eatingUntil` 미검증·벽 너머 조작/은신/투척/층 전환(`room.ts:198,236,594`, `validate.ts:104,115,175`) ⑤ `start-tunnel.ps1` 선커밋-후리베이스 충돌 마비 및 숨은 창 git 대기(`start-tunnel.ps1:35-38`).
총괄 확인(12/13): 리뷰 파일 1개, 고칠 것 5개. 코드 변경 없음. → T2-5a(server-dev).

## H-14 [Codex Astra 6.3] T3-3 미니맵·층 표시·조원 위치 (ui/) — 상태: 완료
읽기: docs/GDD.md 6-1절(HUD)·3절, docs/STYLE.md 6절(T2-6 UI 규칙: 종이·명찰·도장, 글꼴), docs/CONTRACTS.md 1절(World `groundAt`·`stairLink`, net)·3절(snap, overview), shared/layout.ts(내보내는 평면 정보만), client/src/ui/night.ts·remote.ts(연결 지점만), client/src/ui/teacher.ts(교사 평면도 그리는 방식 참고)
구역: `client/src/ui/`(새 파일 자유, night.ts는 HUD 붙이는 몇 줄만), `data/lines.json` `ui` 키 추가. server·shared·world·player·chaser·art는 고치지 않는다(server-dev T2-5a 진행 중).
할 일: ① 현재 층 표시(명찰 옆 작은 층 팻말, 층이 바뀌면 살짝 넘어가는 연출, 반층 방은 '2.5층 급식실'처럼) ② 접는 미니맵: 지금 층 평면(layout에서 그림, 교사 평면도와 같은 종이 스타일), 내 위치·방향, 같은 조원 점(조 색, 다른 층이면 가장자리에 '↑3층' 표시), 교무부장님은 표시하지 않는다(GDD: 소리와 빛으로만). 태블릿에서 화면을 가리지 않게 오른쪽 위 작은 종이, 탭하면 크게. ③ 저품질 모드에서도 60fps 영향 없게(캔버스 2D, 층 바뀔 때만 다시 그림, 점은 초당 10회).
완료 기준: `?mode=player&world=1`(오프라인)과 로컬 서버 2탭에서 캡처 `tools/out/minimap/`(층 이동 전후, 조원 다른 층), 콘솔 에러 0, typecheck·test·build·lint 통과, 구역 밖 변경 없음. 글꼴에 없는 글자가 생기면 결과에 적기(총괄이 `npx tsx tools/fonts.ts`).
결과: 층·반층 팻말과 접이식 미니맵(내 방향·조원 점·다른 층 화살표) 구현. 오프라인 3층→2층→2.5층 및 로컬 2탭 4층↔5층 캡처 `tools/out/minimap/`, 콘솔 오류 0, typecheck·test(183개)·build·lint 통과.
저품질 비교에서 지도 끔 55.4~56.3fps, 켬 55.9~56.4fps. 두 글꼴에 `펼 강 당 ↑ ↓` 누락(ui에 추가함), 총괄이 `npx tsx tools/fonts.ts` 실행 필요.
총괄 확인(12/13): 구역 밖 변경 없음(ui/ minimap·offlineMap·lobby·touchControls 몇 줄, lines.json ui). offline-3F 캡처 확인. 글꼴 다시 만듦.

## H-15 [Codex Astra 6.3] 교사 화면 지도를 건물 단면도로 (P-24 ③) — 상태: 완료
읽기: docs/PLANNING_INBOX.md P-24 ③, docs/GDD.md 8절, docs/STYLE.md 6절, docs/CONTRACTS.md 3절(overview), client/src/ui/teacher.ts, data/lines.json `ui.section`
구역: `client/src/ui/teacher.ts`(+ 새 파일), `client/src/ui/stage.css`·`theme.css`의 교사 화면 부분, `data/lines.json` `ui` 키. server·shared·net은 고치지 않는다(T3-2 진행 중). overview에 층별 정보가 모자라면 결과에 적기.
할 일: 6F~B1 일곱 줄 단면도(줄마다 층 이름·인원 수·조 색 점·반층 칸), 교무부장님은 호박색 점 + 상태 글자, 줄을 누르면 그 층 평면도가 펼쳐짐(지금 3층 평면도 부품 재사용, 층마다 layout에서 그림). 제목 `ui.section`. T2-6 종이 스타일 유지.
완료 기준: 1280×800에서 스크롤 없이 단면도 + 순위표, 펼침 캡처(`?teacher=1&fake=1`, fakeNet에 여러 층 학생) `tools/out/ui-stage3/`, 콘솔 에러 0, typecheck·test·build·lint 통과, 구역 밖 변경 없음. 새 글자는 결과에 적기.
결과: 6F~B1 단면도·반층 인원·조 색 점·교무부장님 위치와 상태·층별 평면도 구현(낮 3F 자동 펼침). 기존 overview로 충분함. 새 문구는 ui.planTitle “{floor} 평면도”, ui.alerts[4] “낮 순찰”.
1280×800 가상 학생 30명·6조에서 전 층 펼침과 순위표 무스크롤 확인(`tools/out/ui-stage3/`), 콘솔 오류 0. typecheck·test(231개)·build·lint 통과.
총괄 확인(12/13): 구역 밖 변경 없음(teacher·teacherMap·teacherPreview·stage.css, lines.json ui 2키). 단면도 캡처 확인(반층 방은 아래층 줄). 글꼴 다시 만듦.

## H-16 [Antigravity Carbon] 3단계 서버·층간 추격 독립 리뷰 (진단만) — 상태: 완료
읽기: docs/CONTRACTS.md 1·3절, docs/GDD.md 4·4-1·5절('층 이동'), docs/PLANNING_INBOX.md P-24, shared/(protocol·constants·layout·types).ts, server/src/(chaser·room·hub·validate·world·simFloors·tuning).ts, client/src/net/(index·interp).ts, 직전 리뷰 docs/reviews/2026-12-13-stage2-code.md
할 일: **명령을 실행하지 않고 코드를 고치지 않는다.** `docs/reviews/2026-12-13-stage3-code.md`에 표로: 파일:줄 | 문제 | 근거 | 재현 시나리오 한 줄 | 중요도. 특히 ① 층을 넘는 추격의 끼임·순간이동(계단·반층·엘리베이터, 층 선택 가중치, 시작 60초 5층 금지) ② 은신처 정원·대기석 순서의 경쟁 조건(두 사람이 같은 틱에 숨기·구출) ③ 계단실 위·아래층 snap.c 싣기와 층 바뀐 뒤 snap 버리기의 어긋남 ④ 30명 틱 비용(소켓 쓰기 2.3ms가 대부분이라는 측정, 줄일 곳) ⑤ 직전 리뷰 '고칠 것' 5건 반영 여부.
완료 기준: 리뷰 파일 1개, ①~⑤ 각각 판정, '4단계 전 고칠 것' ≤5.
결과: 명령 실행·코드 수정 없이 3단계 서버·공용 레이아웃·클라 보간을 검토해 `docs/reviews/2026-12-13-stage3-code.md`에 직전 리뷰 5건 전부 반영 확인, ①~⑤ 항목별 판정, 상세 문제 표(17행)를 작성함(같은 틱 은신·구출 원자성은 정상).
4단계 전 고칠 것 5건: ① 계단 예고 `snap.c`의 추격자 층 누락(±3.6m 오배치) 및 층 전환 시 `buf.length=0` 100ms 보간 정지(`room.ts:98,676`, `interp.ts:37`) ② `1f-admin` 양쪽 문 닫기 무한 왕복 및 `simFloors` 끼임 미탐지(`chaser.ts:472`, `simFloors.ts:131`) ③ `PATROL` 체류 만료 시 `s.leaving` 누락 혼잡 층 고착·경유 층 `lastOn` 소거·반층 계단실 재경로 +3.6m 튐(`chaser.ts:388,588`, `layout.ts:681,752`) ④ 반층 방 문턱 층 전환 되돌림·강당 은신처 미생성·교무실/방송실 벽 너머 판정(`validate.ts:134`, `layout.ts:382`, `room.ts:348,379`) ⑤ `setNoDelay`·사전 프레이밍·활성 소켓 동시 `ping` 생략·`structuredClone`/사물 탐색 감축(`index.ts:52,66`, `hub.ts:80`, `chaser.ts:593`).
총괄 확인(12/13): 리뷰 파일 1개, 고칠 것 5개, 코드 변경 없음. → T3-10(server-dev), T3-9 측정 뒤.

## H-17 [Antigravity Neon] 3단계 끝 화면 검수 (AUTOPILOT 3절, 단계당 1회) — 상태: 완료
읽기: docs/STYLE.md 전체(6절 UI 포함), docs/ART_SIGNATURE.md, docs/GDD.md 0절·8절, docs/SPACES.md 맨 위 '대지와 건물 배치'와 office·cafeteria·hall·'B1 공통', 직전 검수 docs/reviews/2026-12-12-stage1.md
볼 이미지(총괄이 고름, 콘솔 에러 0):
- 전 층 월드: `tools/out/world-all/high/` 중 1F-*, 2F-cafe-a·2F-cafe-d·2F-computer, 3F-*, 4F-*, 5F-*, 6F-*(B1-*와 2F-office는 옛 캡처라 제외)
- 지하 1층 새 캡처: `tools/out/world-all/B1-earth-strip.png`, `B1-corridor-nowin.png`
- 교무실(대기 방): `tools/out/office-final/*.png`(low/ 제외)
- 계단·층간 추격: `tools/out/stairs/*.png`, `tools/out/stairs-chaser/*.png`
- UI: `tools/out/ui-stage3/teacher-section.png`·`teacher-plan-4F.png`, `tools/out/minimap/night-pair.png`·`offline-3F.png`·`phone-large.png`
할 일: **명령을 실행하지 않는다**(서버·캡처·빌드·git 모두 금지). 이미지만 읽고 `docs/reviews/2026-12-13-stage3.md`에 표로: 이미지 | 증상 | 근거(STYLE/ART_SIGNATURE/GDD 절 번호) | 제안 한 줄 | 중요도. 맨 위에 '지금 고칠 것' 최대 3개, 나머지는 '5단계 아트 패스(T5-2a)로'. 특히 ① 층마다 다른 얼굴이 있는지(같은 복도 반복으로 길을 잃는지) ② 교무실이 '가장 따뜻한 방'으로 읽히는지 ③ 교사 단면도와 미니맵이 T2-6 종이 스타일과 한 벌로 보이는지. 코드·다른 문서는 고치지 않는다.
완료 기준: 리뷰 파일 1개, 이미지 모두 언급(문제 없으면 "없음"), '지금 고칠 것' ≤3.
결과: 명령 실행·코드 수정 없이 49장 전체(`world-all/high` 14장, B1 2장, `office-final` 7장, `stairs` 10장, `stairs-chaser` 11장, `ui-stage3` 2장, `minimap` 3장)를 검수해 `docs/reviews/2026-12-13-stage3.md`에 ①~③ 판정과 49장 전체 표를 작성함(`05-back-up-landing` 없음 포함).
지금 고칠 것 3건: ① 계단실 층간 예고 시 교무부장님 높이 오배치·중앙 벽 관통(`stairs-chaser/*`) ② 밤 자막·알림의 금지된 어두운 알약 카드 및 타이머/열쇠고리 누락·스태미나 막대·밤 미니맵 과노출(`stairs-chaser/*`, `minimap/*`) ③ B1 지구과학실 띠창 밖 지상 운동장 노출 및 5·6F 자습실·계단실(`07-out-to-landing`) 메쉬 누광. 교무실 따뜻한 연출과 교사 단면도 종이 스타일은 매우 우수.
총괄 확인(12/13): 리뷰 파일 1개, 49장 언급, 지금 고칠 것 3개 → ① T3-10(server-dev, 계단 예고 층) ② H-18(Astra, 밤 자막·알림·HUD) ③ T3-11(world-builder, B1 띠창 밖·틈새). 나머지는 T5-2a.

## H-18 [Codex Astra 6.3] 밤 게임 자막·알림·HUD를 T2-6 종이 스타일로 (Neon 3단계 검수 ②) — 상태: 완료
읽기: docs/reviews/2026-12-13-stage3.md '지금 고칠 것' 2번과 해당 이미지 행, docs/STYLE.md 6절, docs/ART_SIGNATURE.md 4절, client/src/ui/(night·remote·minimap·stage·theme).ts/css, data/lines.json 맨 위 _note
구역: `client/src/ui/`(css 포함), `data/lines.json`의 문장 다듬기(키 추가·삭제 없이). server·shared·net·chaser·world는 고치지 않는다(T3-10·T3-11 진행 중).
할 일: ① 밤 자막(교무부장님 대사·혼잣말)은 판 없는 명조, 알림(잡힘·숨기 가득·구출 등)은 테이프 붙인 쪽지로 통일 — 어두운 반투명 알약 박스 없애기 ② 이름이 들어가는 문장의 `(이)가`·`(으)로` 같은 기계적 조사를 받침에 맞춰 고르는 작은 함수(테스트 포함) ③ 밤 화면에서 타이머·명찰 열쇠고리가 미니맵을 펼쳐도 빠지지 않게 배치 정리, 미니맵 밤 명도 ④ 스태미나 노란 막대: ART_SIGNATURE 4절이 금하면 숨 쉬는 몸짓·소리 등 문서가 말하는 방식으로 바꾸고, 문서가 애매하면 그대로 두고 결과에 적기.
완료 기준: 캡처 `tools/out/ui-stage3b/`(밤 자막, 잡힘 알림, 미니맵 펼침, 폰 크기) 직접 확인, 콘솔 에러 0, typecheck·test·build·lint 통과, 구역 밖 변경 없음. 새 글자는 결과에 적기.
결과: 판 없는 명조 자막·테이프 쪽지, 조사 자동 선택(6건), 시계·열쇠고리·밤 지도(밝기 0.78), 체력 40% 미만 숨소리·가장자리 흐림 적용. 방송은 ‘{floor} 쪽으로’로 수정, 새 글자 없음.
  모의 통신 캡처 `tools/out/ui-stage3b/` 3개 크기 직접 확인, 콘솔 오류 0. typecheck·test(239/239)·build·UI lint 통과. 전체 lint는 범위 밖 `tools/stage3-check.ts:34`(미사용 hold), `tools/tmp/rects.ts:3`(any) 2건 실패, 해당 파일 미수정.
총괄 확인(12/13): 구역 안 변경(ui/·lines.json 1줄). 캡처 night-subtitle·team-caught 확인(판 없는 명조 자막, 테이프 쪽지 알림; ?는 ?debug=1 촬영). 전체 lint 2건은 tools/(T3-10·T3-11 쪽)에서 정리.

## H-19 [Codex Astra 6.3] 3단계 끝 '다른 눈' 기획 검토 (AUTOPILOT 1절) — 상태: 완료
역할: 기획 검토자. "무엇을 만들지"만 본다(구현 방법·버그는 보지 않는다). 기획 문서·코드는 고치지 않는다.
읽기: docs/GDD.md 0·4·4-1·5·8절, docs/STORY.md 4-1·6절, docs/ART_SIGNATURE.md 1·2·4절, docs/PLANNING_INBOX.md P-23·P-24와 Q-9
자료: 지표 = 5F→B1 걷기 끼임 0, 교무부장님 층 넘어 추격 3/3(1.6~6.5초), 여러 층 시뮬 20판 1인당 잡힘 2.46·긴장 공백 중앙값 82.5초, 3층 시뮬 따돌림 56.4%·봇당 잡힘 1.94, 봇 30+2탭 15분 끊김 0(틱은 T3-10에서 손보는 중). 캡처 3장 = `tools/out/office-final/2b-rescue.png`(교무실 대기 방), `tools/out/ui-stage3/teacher-section.png`(교사 단면도), `tools/out/ui-stage3b/night-subtitle.png`(밤 복도·자막). 리뷰 = docs/reviews/2026-12-13-stage3.md·2026-12-13-stage3-code.md의 맨 위 요약만.
할 일: `docs/reviews/2026-12-13-stage3-plan-astra.md`에 ① 4단계(퍼즐·스토리)로 넘어가기 전 지시 최대 3개(각각 근거 문서 절, 완료 기준 한 줄) ② Q-9에 대한 의견 한 단락(결정은 planner). 수업 50분·30명·태블릿이라는 조건에서 재미와 읽힘을 본다.
완료 기준: 파일 1개, 지시 ≤3, 다른 파일 변경 없음.
결과: `docs/reviews/2026-12-13-stage3-plan-astra.md`에 낮 단서 활용·두 급식실 구별·무음 퍼즐 중 위험 신호 3건의 근거와 완료 기준 기록. Q-9는 ‘딩’ 같은 층 20m·방송 현행 유지 권고(최종 결정은 planner).
총괄 확인(12/13): 파일 1개, 지시안 3개, 다른 파일 변경 없음 → T3-12 planner가 채택 여부 결정.

## H-20 [Codex Astra 6.3] 교사 화면 관전 (T3-16 ②, 선생님 직접 요청) — 상태: 완료
읽기: docs/TASKS.md T3-16(① 결과 줄 포함), docs/CONTRACTS.md 1절(world·art·chaser 인터페이스)과 3절 1번의 교사·관전 줄, docs/STYLE.md 6절, docs/ART.md 6절, client/src/ui/(teacher·teacherMap·teacherPreview·remote).ts, data/lines.json 맨 위 _note
구역: `client/src/ui/`(css 포함), `data/lines.json`의 `ui.*` 새 키, 폰트 다시 만들기(`npx tsx tools/fonts.ts`). 관전 화면을 띄우려고 `client/src/main.ts`의 모드 연결이 꼭 필요하면 최소한으로만 고치고 결과에 적는다. server·shared·net·world·chaser·art는 고치지 않는다(인터페이스로만 쓴다).
할 일: ① 교사 단면도·펼친 층 평면도에서 학생 점이나 이름, 교무부장님 점을 누르면 3D 관전 화면으로: 대상의 층을 학생 화면과 같은 월드·조명으로 그리고, 대상 뒤 위쪽에서 부드럽게 따라가는 3인칭 카메라(벽이 사이에 끼면 카메라를 당겨 벽을 뚫지 않게). 대상이 계단으로 층을 옮기면 화면도 따라간다. ② 위쪽 띠: 대상 이름·조·층·상태(숨음·잡힘 등), ◀ ▶로 다른 학생, '교무부장님' 버튼(separate 밤이면 조 세계 고르기), '지도로'(PC는 Esc). 구석에 작은 단면도를 남겨 다른 점을 누르면 바로 바꾼다. ③ 학생의 퍼즐 종이·HUD는 띄우지 않는다(교실 TV에 띄워도 답이 새지 않게). 잡힌 학생은 지금처럼 앉아서 머그. 상태 아이콘(♪?!)은 교사 화면 평면도 규칙대로 관전 화면에서도 대상 위에 작게 보여도 된다. ④ 지도 화면일 때는 3D 그리기를 멈춰 교사 기기 부담을 없앤다. 관전 중 중급 태블릿 30fps.
완료 기준: 로컬 서버 + 교사 탭 + 학생 2탭(또는 봇)으로 캡처 `tools/out/spectate/` — 3층 학생 따라가기, 계단으로 다른 층 따라가기, 교무부장님 따라가기, 지도로 돌아온 화면, 태블릿 크기 1장. 콘솔 에러 0, typecheck·test·build·lint 통과, 구역 밖 변경 없음(main.ts를 고쳤으면 결과에 적기). 새 글자는 결과에 적기. 임시 TEACHER_PIN은 환경변수로만, 띄운 프로세스는 끝나면 끈다(8787은 상시 서버가 쓰므로 다른 포트로).
결과: 학생·조별 교무부장님 3D 관전, 벽 회피·층 추적·작은 단면도·지도 복귀 구현(main.ts 변경 없음). 새 문구 ‘관전·지도로·이전 학생·다음 학생·활동 중·숨음·잡힘·탈출·졸음’, 폰트 재생성(활·힘·졸).
교사+봇 2명(19674, 종료) 3F·5F→4F·조 전환·지도 복귀 캡처 `tools/out/spectate/`, 콘솔 오류·지도 그리기 호출 0, PC Chrome 1280×800 56.6fps(실기기 미측정), 대기석·머그는 모의 상태로 확인. typecheck·test 277·build·lint 통과.
총괄 확인(12/13): 구역 안 변경(ui/·lines.json·fonts, main.ts 없음). 캡처 night-student·chaser-night·down5(계단 내려가며 따라감)·map 직접 봄. typecheck 0·test 277·lint 통과.

## H-21 [Codex Astra 6.3] 방 코드 칸 없애기 + 손글씨 글꼴 (T3-17 ②, T3-19) — 상태: 완료
읽기: docs/TASKS.md T3-17(① 결과 줄 포함)·T3-19, docs/CONTRACTS.md 3절 1번, docs/STYLE.md 6절(글꼴 줄 94), docs/ART_SIGNATURE.md 4절, docs/LICENSES.md, tools/fonts.ts 머리 주석
구역: `client/src/ui/`(css 포함), `data/lines.json` ui 새 키, `tools/fonts.ts`, `client/src/ui/fonts/`, `docs/LICENSES.md`. server·shared·net은 고치지 않는다.
할 일: ① 입장 화면의 방 코드 칸을 없애고 이름만으로 들어오게(net의 바뀐 hello 사용). 수업이 아직 안 열렸으면 대기 문구를 보여 주고 몇 초마다 다시 시도. 교사 화면의 방 코드 표시는 없애거나 작게. 비상용 서버 주소 칸은 그대로. ② 손글씨 글꼴 2종: 원본은 `C:\Users\LIM\sehwa-fonts\`(NanumPenScript-Regular.ttf, Gaegu-Regular.ttf, Gaegu-Bold.ttf, OFL-nanumpenscript.txt, OFL-gaegu.txt; 저장소에 원본 ttf를 넣지 않는다). tools/fonts.ts가 이 폴더도 읽게(환경변수로 바꿀 수 있게) 해서 쓰는 글자만 woff2로. **나눔펜은 OFL 예약 이름(Nanum 등)이 있으므로 부분 글꼴의 name 표 글꼴 이름(1·4·6·16·17번)을 예약 이름이 없는 이름으로 바꾸고 저작권·라이선스(0·13·14번)는 남긴다.** 개구는 예약 이름 없음(OFL 파일로 확인). LICENSES.md에 두 줄. ③ STYLE·ART_SIGNATURE가 손글씨라고 한 자리(쪽지·테이프 알림·칠판 글씨·체크리스트·입장 화면 제목 등)에 손글씨를 적용하고, URL `&hand=pen|gaegu`로 바꿔 볼 수 있게. 기본값은 결과에 추천 하나.
완료 기준: 비교 캡처 `tools/out/hand-fonts/`(같은 화면 3개 × 글꼴 2종: 입장 화면, 밤 테이프 쪽지 알림, 교사 화면), 첫 로딩 늘어난 크기, 콘솔 에러 0, typecheck·test·build·lint, 구역 밖 변경 없음. 새 글자를 넣었으면 fonts 다시 만들기.
결과: 방 코드 제거, 별명 입장·교사 PIN·비상 주소 유지, 수업 대기 중 3초 재시도와 새 판 양쪽 복귀 확인(모의 WebSocket). 밤 쪽지가 잘 읽히는 개구 기본 추천(`&hand=gaegu|pen`), 입장 첫 로딩 220,307→230,158 B(+9,851 B), `tools/out/hand-fonts/` 6장·콘솔 오류 0. typecheck·test 285개·build·lint 통과.
나눔펜은 Sehwa Pen으로 변경, 3종 모두 name 0·13·14 원본 일치. 쪽지·체크리스트·칠판용 `--hand`와 CSS 준비(3D 칠판은 담당 모듈에서 연결 필요). 구역 밖 `tools/ui-capture.ts`의 [name=room] 입력 두 곳은 후속 수정 필요.
총괄 확인(12/13): 구역 안 변경(ui/·lines.json·tools/fonts.ts·LICENSES·fonts). 비교 캡처 entry·night 두 글꼴 직접 봄 — 태블릿 글씨 크기에서 개구가 더 읽혀 기본값 개구 채택. client typecheck 0·client test 45 통과. 남은 것: tools/ui-capture.ts [name=room] 두 곳(H-23 도구 고치기에 포함), 3D 칠판 손글씨 연결(T3-21 낮 컷 때 client-dev).

## H-22 [Codex Astra 6.3] 입장 화면 그림 (T3-19, 원래 T5-0 타이틀 당겨 옴) — 상태: 완료
읽기: docs/ASSETS.md(절차·목록의 타이틀 항목), docs/ART_SIGNATURE.md 1·2절, docs/STYLE.md, CLAUDE.md '절대 금지'
구역: `client/public/img/`, `client/src/ui/`(입장 화면에 붙이기), `docs/ASSETS.md` 결과 줄.
주의(12/13 총괄): 지금 client-dev가 T3-21로 `client/src/ui/`의 lobby·night·transition·game·chalk를 고치는 중이다. **ui 폴더에서는 입장 화면 파일(entry.ts와 입장 화면 CSS)만** 고친다. 공용 CSS(theme.css·stage.css)를 바꿔야 하면 고치지 말고 결과에 적는다.
할 일: ASSETS.md 절차대로 밤 학교 타이틀 그림을 만들어 입장 화면(교사·학생)에 넣는다. 실존 인물·학생 얼굴·교무부장님 캐릭터 이미지 금지, 참고 사진 쓰지 않음. webp, 첫 로딩 5MB 안. 
완료 기준: 캡처 `tools/out/entry-art/`(태블릿·폰·PC), 파일 크기, 콘솔 에러 0, typecheck·build·lint, 구역 밖 변경 없음.
결과: 교사·학생 입장 화면에 `client/public/img/title.webp`(1920×1080, 246,054바이트) 적용. 공용 CSS 변경 없이 가로로 긴 화면에서도 달과 불 켜진 창이 보이도록 조정했다.
총괄 확인(12/13): 태블릿 학생·폰 교사 캡처 직접 봄 — 실존 인물·참고 사진 없음, 밤 학교 분위기 맞음, 입장 쪽지와 겹침 없음. 구역 안 변경(entry.ts·title.webp·ASSETS 한 줄).
태블릿·폰·PC 6장과 `console.json`은 `tools/out/entry-art/`에 저장. 첫 로딩 전송량 478,547바이트, 콘솔 오류 0건, typecheck·test 288개·build·lint 통과.

## H-23 [→ Claude client-dev(UI)·qa-runner(도구), 12/13 Astra 한도 절약] 대기 화면 UI + 도구 고치기 (P-26) — 상태: 대기(T3-20 server-dev·H-21 뒤)
구역: client/src/ui/(css 포함), data/lines.json ui 키, tools/(bots·multi-check·stage3-check), 폰트 다시 만들기. server·shared·net·world·player는 고치지 않는다.
① 대기 화면: Codex Astra(ui/, H-21 뒤 — 입장 화면을 같이 만지므로 H-21에 합쳐도 됨). 읽기: GDD 3-1절·8절 첫 줄과 '교사 관전' 줄, T3-20 결과 줄, STYLE 6절. 할 일: 학생 대기 화면(조 카드·맨 위 한 줄 `ui.pickTeam`/`ui.waitStart`·접속 인원, 3D 캔버스 없음), 교사 대기 화면(같은 카드 판·조 미정 N명·조 수/모드·이름 눌러 옮기기·시작), `ui.phase.lobby` 글자를 '대기 중'으로·컷 구간 글자 '낮' 추가, 새 글자가 있으니 fonts 다시 만들기. 완료 기준: 태블릿·폰·PC 캡처(학생 30명 가짜 데이터로 6조 카드, 가득 찬 카드, 교사 화면), 처음 보는 사람이 설명 없이 조에 들어감, 대기 중 렌더 루프가 돌지 않음(프레임 콜백 0 확인), 콘솔 에러 0.
② 도구: Codex Astra(tools/, T3-20 뒤): bots·multi-check·stage3-check가 '낮 대기실에서 앉아 조 정하기'를 가정한 곳을 조 카드 메시지와 20초 컷 대기로 바꾼다. 추가(12/13 총괄): H-20 뒤 교사 화면에서 이름을 누르면 관전이 되고, 조 옮기기는 '조 옮기기' 버튼을 켠 뒤 이름을 누른다 → multi-check.ts 170줄 부근(.unassigned button → dialog 1조)이 그래서 멈춘다(Pages+터널 시험 tools/out/pages-tunnel2, 학생 입장까지 PASS).

## H-24b [→ Claude client-dev(audio), 끝에 Astra 짧은 청취 검수만, 12/13 Astra 한도 절약] 소리를 게임에 넣기 (T3-22 ③, 선생님 직접 요청) — 상태: 구현 완료, Astra 청취 검수 대기(12/13 client-dev)
읽기: docs/ART_SIGNATURE.md 7절(소리 연출)·1·3절, docs/STORY.md 0·3·4-1·5절(뒤집히는 것들, A0·B0~B7), docs/GDD.md 3-2·4·4-1·5·8절(소리가 규칙인 곳: 발소리·착지·문·수도꼭지·피아노·딩·방송), docs/CONTRACTS.md 1절 audio, client/src/audio/gameAudio.ts·client/src/ui/hudAudio.ts 머리 주석, docs/REVIEW_QUEUE.md R-3(수업 때 소리: 이어폰/작은 스피커/끔 — 선생님 답 대기)
구역: `client/src/audio/`, `client/src/ui/`(소리 연결·설정), `client/public/audio/`(승인된 파일을 변환해 넣는 곳), 새 문서 `docs/SOUND.md`. player·chaser·world에는 `audio.play(...)` 호출 한 줄씩 넣는 것만 허용하고 고친 곳을 결과에 모두 적는다. server·shared·net은 고치지 않는다. **선생님 방향: 승인된 무료 소리 파일(docs/SOUND_ASSETS.md, 원본 위치는 T3-22 ② 결과 줄)을 먼저 쓰고, 맞는 파일이 없는 것만 WebAudio 합성.** 목록 밖 파일은 새로 받지 않는다. 파일은 짧게 자르고 음량을 맞춰 mp3(또는 iOS에서 재생되는 형식)로 변환, 첫 로딩에 넣지 않고 시작 뒤에 받는다(첫 로딩 5MB 기준).
할 일: ① `docs/SOUND.md` — 소리 목록 전체(이름·언제·어디서·거리 감쇠·우선순위·길이·합성 방법 요지), 장면별 배경음(입장·대기 화면·낮 20초 컷·밤 1·2·3막·교무실·5분 전·탈출·결과 체크리스트·에필로그·아침), 믹싱 규칙(동시에 몇 개, 교무부장님 소리는 늘 들림). 주제 '같은 소리가 두 번 읽힌다': 구두 소리·콧노래(자작 4마디 한 곡조)·"찾았다~"는 무서울 때와 알고 난 뒤 같은 소리여야 한다(바꾸는 것은 주변 공기뿐). 엔딩 체크리스트는 음악 없이 펜 소리와 멀리 귀뚜라미. ② **교실 조건**: 태블릿 30대가 한 교실에서 동시에 울린다 — 같은 배경 음악이 30대에서 어긋나 울리지 않게, 배경 음악·차임처럼 모두가 같이 듣는 소리는 교사 화면(교실 스피커·TV)에서 내고 학생 기기는 자기 주변 소리 위주로 하는 안을 기본으로 검토하고, 이어폰/스피커/끔 세 경우 모두 되게(끔이어도 게임이 되는 규칙은 이미 있음). 학생 기기 음량·끄기 설정, 교사 화면 소리 켜기/끄기. ③ 구현(파일 우선, 없는 것만 합성): 발소리(바닥 재질별·걷기/달리기/웅크림), 착지, 교무부장님 구두(재질별)·콧노래·랜턴 흔들림, 문(조용히/드르륵 쾅)·전등·블라인드·수도꼭지·피아노 음·엘리베이터 딩·방송 차임, 사물함 숨기, 잡힘·구출·코코아, 숨소리(스태미나), 종이 UI(`data-sfx="paper"`), 낮 컷의 종례 종·교실 소리, 밤 건물 공기(바람·형광등·먼 차 소리), 5분 전, 탈출, 체크리스트 펜. 중급 태블릿에서 소리 때문에 프레임이 떨어지지 않게(동시 발음 수 제한).
추가(12/13, T3-21b·T3-21 결과): ① 클라의 시작 좌석 yaw 덮어쓰기를 지운다(서버가 이제 칠판을 보는 π/2를 보냄, 방향 규약은 CONTRACTS 1절). ② 밤에 늦게 들어온 학생에게 `welcome.clue`(그 조 주번 글자)를 칠판 구석처럼 보여 준다. ③ lobby.ts는 T3-21이 만든 임시 2D 대기 화면이니 이것을 P-26 대기 화면으로 새로 짠다. ④ fakeNet·tools는 옛 낮 대기실 가정이라 새 흐름(intro 20초)에 맞춘다.
완료 기준: SOUND.md, 소리 시험장 페이지 또는 URL(`?mode=sound` 같은)로 목록의 소리를 하나씩 눌러 들을 수 있음, 장면 4개(대기 화면·밤 복도에 교무부장님 접근·잡힘→교무실·결과 체크리스트)에서 실제로 소리가 나는지 브라우저 확인, 콘솔 에러 0, typecheck·test·build·lint, 구역 밖 변경은 play 호출 줄만(목록). 첫 로딩 크기 변화 적기.

## H-24a [Codex Astra 6.3] 무료 소리 찾기·받기·듣고 고르기 (T3-22 ①, 선생님 직접 요청) — 상태: 완료
선생님 말(12/13): "생성보다 무료 에셋을 받아 수준 높은 사운드를 먼저", "이 작업은 6.3 Astra에게 — 아스트라는 소리를 들을 수 있다". 코드는 고치지 않는다(H-24b에서).
읽기: docs/GDD.md 3-2·4·4-1·5·8절, docs/ART_SIGNATURE.md 1·7절, docs/STORY.md 0·3·4-1·5절, docs/LICENSES.md 맨 위 규칙, docs/TASKS.md T3-22, client/src/audio/gameAudio.ts 머리 주석(지금 합성 중인 소리 이름)
구역: 새 문서 `docs/SOUND.md`·`docs/SOUND_ASSETS.md`, `docs/LICENSES.md`에 줄 추가. 받은 원본과 시험 변환본은 **저장소 밖** `C:\Users\LIM\sehwa-sound-src\` 아래에만(묶음마다 새 빈 폴더, 압축은 그 폴더 안에서만 풀기). 저장소 안 파일은 위 세 문서 말고 고치지 않는다.
받기 조건: 공식 배포처(Kenney.nl, OpenGameArt.org, Freesound의 CC0 등)에서 **라이선스를 그 페이지 원문으로 확인한 것만**: CC0 우선, CC-BY는 표기 문구를 기록하면 가능. 재배포 금지·AI 학습 금지·상업 금지 같은 조건이 붙은 것, 로그인·결제가 필요한 것, 유명 곡·다른 게임 음악은 받지 않는다(저장소가 공개라 파일이 그대로 공개됨). 소리 파일(wav·ogg·mp3·flac)과 그것만 든 zip만 받고 실행 파일은 받지 않는다. 받은 것 전부(파일·출처 URL·라이선스·크기)를 SOUND_ASSETS.md에 적는다. 전체 50MB 안팎에서 멈추고, 넘으면 결과에 적고 묻는다.
할 일: ① `docs/SOUND.md` — 소리 목록 전체(이름·언제·어디서·거리 감쇠·우선순위·길이), 장면별 배경음(입장·대기 화면·낮 20초 컷·밤 1·2·3막·교무실·5분 전·탈출·에필로그·아침; 결과 체크리스트는 음악 없이 펜 소리와 먼 귀뚜라미), 믹싱 규칙. 주제 '같은 소리가 두 번 읽힌다': 구두 소리·콧노래·"찾았다~"는 무서울 때와 알고 난 뒤 같은 소리(바뀌는 것은 주변 공기). 교실 조건: 태블릿 30대 — 모두가 같이 듣는 음악·차임은 교사 화면(교실 스피커)에서, 학생 기기는 자기 주변 소리 위주인 안을 기본으로(R-3 선생님 답 대기, 이어폰/스피커/끔 셋 다 되게). ② 소리마다 후보를 받아 **직접 들어 보고** 하나씩 고른다: 이 게임(밤 학교, 따뜻한 반전, 과한 공포 금지 — ART_SIGNATURE 7·금지 목록)에 맞는지, 음질·잡음·길이·반복 이음새. 고른 이유를 한 줄씩. 맞는 것이 없으면 '합성' 또는 '없음'으로 둔다(콧노래 자작 4마디는 합성). ③ 고른 것을 시험 변환(짧게 자르기·음량 맞추기·iOS 재생되는 형식)해 저장소 밖 폴더에 두고 예상 총 크기를 적는다.
완료 기준: SOUND.md, SOUND_ASSETS.md(표: 소리 이름 → 고른 파일·출처 URL·라이선스·원본 크기·변환 크기·고른 이유, 받았지만 버린 것 목록), LICENSES.md 줄, 저장소 안 변경은 이 세 문서뿐.
결과(12/13, Codex → 총괄 확인): 후보 57개를 직접 듣고 39개 채택·18개 제외, 시험본 WAV 45개 4.74MB(원본 포함 24MB, 저장소 밖 `sehwa-sound-src`). 모두 로그인 없이 받은 공개 HQ MP3(Freesound 55·OpenGameArt 2), CC0. 총괄이 음악 3곡·복도 구두 페이지를 직접 확인: 모두 CC0, 추가 제한 없음. 저장소 안 변경은 세 문서뿐. 넣기는 H-24b(배포용은 mp3/m4a로 다시 줄일 것).

## H-25 [→ Claude client-dev, 12/13 Astra 한도 절약] 전체화면 버튼 + 주소창에 잘리는 화면 고치기 (T3-23, 선생님 직접 요청) — 상태: 대기(H-24a·T3-21 뒤, H-23보다 먼저)
선생님 말(12/13): "전체화면 키를 만들어야 할 듯, 주소창 때문에 엄청 잘리네". 태블릿·폰 브라우저에서 주소창·툴바가 화면을 가린다.
읽기: docs/STYLE.md(UI 절), docs/ART.md 6절, client/src/ui/game.ts 크기 맞추는 부분, client/index.html
구역: `client/src/ui/`, `client/index.html`, 새 파일 `client/public/manifest.webmanifest`(+필요하면 `client/public/img/` 아이콘), `data/lines.json`의 ui 줄 추가, 캡처 `tools/out/fullscreen/`
할 일:
① 전체화면 켜기: '입장하기'(학생)·'교사 입장'을 누를 때 같은 손짓으로 전체화면을 시도한다(`requestFullscreen`, iPad는 `webkitRequestFullscreen`). 실패하거나 지원하지 않으면 조용히 그냥 진행. 안드로이드는 전체화면이 된 뒤 가로 고정 시도(`screen.orientation.lock('landscape')`, 실패 무시).
② 전체화면 버튼: 입장·대기·밤 HUD·교사 화면 구석에 작은 토글 버튼(STYLE에 맞는 아이콘, 누르기 쉬운 크기 44px 이상, 다른 HUD 버튼·미니맵과 겹치지 않게). `fullscreenchange`로 아이콘 상태를 맞춘다. 이미 홈 화면 앱(standalone)으로 열렸으면 숨긴다.
③ 웹 페이지 전체화면을 못 하는 기기(아이폰 사파리 등): 버튼을 누르면 "공유 → 홈 화면에 추가로 열면 주소창 없이 볼 수 있어요" 안내 쪽지. 이를 위해 `manifest.webmanifest`(display fullscreen, 가로, 짧은 이름 '세하 탈출', 배경·테마색은 STYLE 밤색)와 index.html meta(`apple-mobile-web-app-capable`, `viewport-fit=cover`, theme-color, manifest 링크)를 넣는다. GitHub Pages 하위 경로(/sehwa-escape/)에서 start_url·scope가 맞아야 한다.
④ 주소창에 잘리는 배치 고치기: 화면 높이를 `100vh`로 잡은 곳을 `100dvh`(미지원 시 visualViewport 높이)로 바꾸고, 노치·홈바 안전 영역(`env(safe-area-inset-*)`) 안에 HUD 버튼을 둔다. 3D 캔버스 크기는 `visualViewport` resize·회전 때 다시 맞춘다(game.ts, spectatorScene.ts).
⑤ 문구는 lines.json `ui.fullscreen`·`ui.exitFullscreen`·`ui.addToHome`에.
완료 기준: playwright 모바일 흉내(안드로이드 가로 812×375, 아이패드 1024×768, 아이폰 가로)로 입장·밤 HUD·교사 화면 캡처 — 아래쪽 버튼이 잘리지 않고 전체화면 버튼이 보임, 아이폰 흉내에서는 안내 쪽지가 뜸. 콘솔 오류 0, typecheck·test·build·lint 통과, 첫 로딩 증가량 적기.

## H-26 [Codex Astra 6.3] 넣은 소리 짧은 청취 검수 (T3-22 마지막, Astra 한도 절약판) — 상태: 완료
Astra는 소재 전용(COLLAB 12/13). 이번은 **듣기만** 한다. 음량·피크는 총괄이 ffmpeg로 이미 쟀다(최대 피크 −2.2 dBFS, 깨짐 없음) — 다시 재지 않는다.
읽기: docs/SOUND.md 구현 절, client/src/audio/manifest.ts(어느 파일이 반복(loop)인지)
구역: `docs/SOUND_ASSETS.md`에 'H-26 청취 결과' 절만 추가. 코드·소리 파일은 고치지 않는다.
할 일: `client/public/audio/`의 mp3 중 ① 반복 파일(음악·환경음) 전부를 두 번 이어 붙여 들어 이음새에서 딸깍·끊김·음량 튐이 있는지, ② 교무부장님 구두 소리 3개와 잡힘·풀림·5분 전 차임을 한 번씩 들어 이 게임(밤 학교, 따뜻한 반전, 과한 공포 금지)에 어울리는지만 본다. 나머지 효과음은 듣지 않는다(한도 절약).
완료 기준: 표(파일 → 문제 없음 / 고칠 것 한 줄: 몇 초에 무엇, 어떻게 고치면 되는지). 저장소 안 변경은 SOUND_ASSETS.md 한 절뿐.
결과(12/13, Astra → 총괄 확인): 반복 파일 7개(wait·school·wind·crickets·fluor·kettle·tap) 이음새에서 약 22ms 끊김 — mp3 인코더 앞 여백(529샘플)이 원인. 구두 3종·잡힘·풀림·5분 전 차임은 문제없음. 구역 안 변경(SOUND_ASSETS 한 절). 고치기는 T3-22b(client-dev).

## H-27 [Antigravity Neon] 전 층 화면 결함 검수 (T3-31 캡처) — 상태: 진행(캡처 12/13 T3-30 커밋 39a3033 뒤 60장)
명령은 실행하지 않는다. 캡처 파일만 읽는다.
읽기: `tools/out/floor-review/` 의 png 전부와 manifest.json(층·장소·좌표), docs/SPACES.md에서 해당 층 절만(실제 학교 모습 기준).
화면 구석의 조이스틱·버튼·조 표시·시계는 게임 HUD라 결함이 아니다(무시).
볼 것(화면 결함만, 화풍 취향은 보지 않는다): ① 떠 있거나 바닥·벽에 파묻힌 물건 ② 물건끼리 겹쳐 파고든 곳 ③ 깜빡일 듯 겹친 면·찢어진 그림자·검은 구멍 ④ 창밖이나 복도에 걸린 이상한 막·띠·벽 ⑤ 문·창·계단이 막혀 보이거나 길이 끊긴 곳 ⑥ 글자 깨짐·어색한 한국어 표지 ⑦ SPACES.md와 크게 다른 배치.
구역: `docs/reviews/2026-12-13-floor-review.md` 새 파일 하나만.
완료 기준: 표(파일 → 문제 → 화면 속 위치(왼쪽 위/가운데 등) → 심각도 상·중·하 → 고칠 방향 한 줄). 문제 없는 장은 '문제 없음' 한 줄. 끝에 층별 상 개수 요약. 확실하지 않으면 '확인 필요'로 적고 추측해서 상으로 올리지 않는다.
결과: 명령 실행 없이 60장 전체를 검수해 `docs/reviews/2026-12-13-floor-review.md`에 표와 층별 `상` 요약을 작성함(총 60장 중 `상` 21건/19장, 중·하만 25장, 문제 없음 16장).
주요 `상` 결함: 2~5F 서쪽 복도 북창 외벽 막힘, 3·5F 낮 복도 끝 흰 공간 절단, 2.5·3.5F 급식실 직각 구조물-식탁 관통, 1F→B1 하행 계단 누락, 4F 음악실 피아노 뚜껑 부유, 5·6F 자습실·B1 지구과학실·4.5F 강당 벽 누광 틈, 1F 생물실 천장 구멍, 1F 도서관·B1 `b1-recycle` 가구 막힘, 3F `3f-rights` 실내 붉은 벽돌, 6F 자습실 문틀 없는 가벽.

## H-28 [Codex Astra 6.3] 빠진 소리 8개 찾기·듣고 고르기 (T3-39 결과) — 상태: 완료
선생님(12/13): "발걸음 소리들도… 이런 거 전부 다 구현해야 해, 지금 아스트라 한도 돌아와 있어". Astra는 소재만(COLLAB 12/13) — 코드는 고치지 않는다(연결은 T3-40 client-dev).
읽기: `docs/SOUND_COVERAGE.md` 8절(N1 door-locked, N2 jump-off, N3 chalk-pickup, N4 chalk-throw, N5 dial-tick 변형 3개, N6 lock-open, N9 wipe, N10 mic-click — 길이·느낌·참고 단어), `docs/SOUND_ASSETS.md`(기존 고른 기준과 음색 맞추기), `docs/LICENSES.md` 맨 위 규칙.
받기 조건은 H-24a와 같다: 공식 배포처, 라이선스를 그 페이지 원문으로 확인(CC0 우선, CC-BY는 표기 문구 기록), 로그인 필요한 것·재배포 금지·AI 학습 금지 조건 제외, 합계 10MB 이하.
구역: `docs/SOUND_ASSETS.md`에 'H-28' 절, `docs/LICENSES.md` 줄 추가. 받은 원본과 시험본은 **저장소 밖** `C:\Users\LIM\sehwa-sound-src\h28\` 새 빈 폴더 아래에만(압축은 그 폴더 안에서만 풀기). 시험본은 manifest 규격(모노 24 kHz, 앞뒤 무음 잘라 길이 맞춤, 피크 −3 dBFS 이하) WAV, 파일명은 8절의 파일명 그대로.
할 일: 소리마다 후보 2~3개를 직접 듣고 하나 고르기 — 기존 45개(특히 slide·rail·chalk-hit·key·paper)와 같은 방 안에서 나는 소리처럼 어울리는지, 밤 학교·따뜻한 반전(과한 공포 금지). N5는 음높이 조금 다른 3개(dial-tick-1·2·3).
완료 기준: SOUND_ASSETS.md 표(이름 → 고른 파일·출처 URL·라이선스·길이·고른 이유, 버린 후보), LICENSES 줄, `sehwa-sound-src\h28\trial\`에 WAV 10개. 저장소 안 변경은 문서 두 개뿐.
결과(12/13, Astra → 총괄 확인): Freesound CC0 후보 19개 청취, 9개 채택해 WAV 10개(모노 24 kHz, 최대 피크 −5.32 dBFS) 저장소 밖 sehwa-sound-src\h28\trial. 문서 두 개만 변경. 연결은 T3-40b.

## H-30 [Antigravity Neon] 자동 순회 캡처 눈 검수 (T3-50 결과) — 상태: 완료(총괄 확인: 1f-door-main·1f-health 캡처로 상 2건 직접 봄 → T3-73·T3-74)
명령은 실행하지 않는다. 캡처 파일만 읽는다.
읽기: `docs/SWEEP.md`(도구가 이미 찾은 것 — 같은 것은 다시 적지 않는다), `tools/out/sweep/<층>/` 의 jpg(파일 이름 = `<방 id>-<c=방 가운데|d=문 앞>-<N|W|S|E 바라보는 쪽>.jpg`), 방 이름은 `tools/out/sweep/result.json`. 실제 학교 모습은 docs/SPACES.md 해당 층 절만.
보는 순서: 층마다 `-c-` 캡처(방 가운데 4방향)를 먼저 전부 보고, 문제가 보인 방만 `-d-`(문 앞) 캡처를 더 본다. 화면 구석 조이스틱·버튼·조 표시·시계·미니맵은 HUD라 결함이 아니다. 밤 장면이라 어두운 것 자체는 결함이 아니다(어두워서 판단이 안 되면 '확인 필요').
볼 것(화면 결함만, 화풍 취향 제외): ① 떠 있거나 바닥·벽에 파묻힌 물건 ② 물건끼리 겹쳐 파고든 곳 ③ 깜빡일 듯 겹친 면·찢어진 그림자·검은 구멍·하얗게 타는 면 ④ 방 쓰임과 안 맞는 물건(예: 화장실에 책상) ⑤ 문짝이 없는 문, 문틀만 있는 구멍 ⑥ 글자가 거꾸로·잘려 보이는 표지.
구역: `docs/reviews/2026-12-13-sweep-review.md` 새 파일 하나만.
완료 기준: 표(파일 → 문제 → 화면 속 위치 → 심각도 상·중·하 → 고칠 방향 한 줄). 문제 없는 방은 표에 넣지 않고 끝에 '문제 없는 방 수'만. 층별 상 개수 요약. 확실하지 않으면 '확인 필요'.
결과: 명령 실행 없이 전 층 122개 방 `-c-` 488장 전수 확인 및 이상·의심 방 `-d-` 교차 확인을 마쳐 `docs/reviews/2026-12-13-sweep-review.md`에 표·층별 `상` 요약·문제 없는 방 수(80개)를 작성함(`SWEEP.md` 기보고·`ROOM_BRIEFS.md` 의도 연출 제외).
주요 `상` 결함 6건(1F 4·5F 1·6F 1): `1f-health` 커튼 공중 부유, `1f-door-w2`·`1f-door-main`·`1f-door-e` 남쪽 유리 양문-외벽 창문 겹침, `5f-study` 서쪽 기둥-열람 책상 관통, `6f-cafe` 가로 상부 구조물-메뉴판 관통. 공용 결함으로 1~5F 화장실 19곳 거울 원판·안내문 겹침 및 2~4F 서쪽 화장실 6곳 북벽 창문 막힘, 5·6F 자습실 기둥 상단 미연결 확인.

## H-31 [Codex Astra 6.3] 심장 한 박·은신처 걸쇠 소리 2개 (T3-70 결과) — 상태: 완료(WAV 2개, 연결은 T3-70b)
Q-15(보는 앞 숨기 → 교무부장님이 은신처를 연다)로 새 소리 둘이 필요하다. 지금 심장은 합성음, 은신처 열림은 자물쇠 소리(lock-open)를 빌려 쓴다. Astra는 소재만 — 코드는 고치지 않는다(연결은 T3-70b client-dev).
읽기: `docs/SOUND_ASSETS.md`(기존 고른 기준·음색, H-28 절), `docs/LICENSES.md` 맨 위 규칙, `docs/GDD.md` 4-3절, `docs/STORY.md` 5절 B1a(열리는 1.5초의 느낌).
받기 조건은 H-28과 같다: 공식 배포처, 라이선스를 그 페이지 원문으로 확인(CC0 우선, CC-BY는 표기 문구 기록), 로그인 필요한 것·재배포 금지·AI 학습 금지 조건 제외, 합계 2MB 이하.
구역: `docs/SOUND_ASSETS.md`에 'H-31' 절, `docs/LICENSES.md` 줄 추가. 받은 원본과 시험본은 **저장소 밖** `C:\Users\LIM\sehwa-sound-src\h31\` 새 빈 폴더 아래에만(압축은 그 폴더 안에서만 풀기). 시험본은 manifest 규격(모노 24 kHz, 앞뒤 무음 잘라 길이 맞춤, 피크 −3 dBFS 이하) WAV.
소리: ① `heart-beat` — 심장 한 박(쿵-쿵 두 박이 한 묶음, 0.4~0.6초). 코드가 분당 60~120회로 되풀이하고 음량 0.3~1.0으로 바꾼다 → 되풀이해도 거슬리지 않게 낮고 둥근 소리, 꼬리 짧게. 의학 녹음·전자음 금지. ② `hide-latch` — 철제 청소도구함·화장실 칸 문 걸쇠가 '달칵' 풀리고 문이 조금 열리는 소리(0.4~0.8초). 기존 slide·rail·lock-open과 같은 방에서 나는 소리처럼, 과한 공포(삐걱 길게·비명) 금지.
할 일: 소리마다 후보 2~3개를 직접 듣고 하나 고르기(밤 학교·따뜻한 반전 톤).
완료 기준: SOUND_ASSETS.md 표(이름 → 고른 파일·출처 URL·라이선스·길이·고른 이유, 버린 후보), LICENSES 줄, `sehwa-sound-src\h31\trial\`에 WAV 2개. 저장소 안 변경은 문서 두 개뿐.

## H-32 [Antigravity Neon] 4단계 한국어 문장 검수 (T4-5) — 상태: 완료(총괄: 대사 제안 9줄 모두 채택 — STORY 3절 '노골적으로 착한 말 금지'·이중 해석 근거가 맞음)
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/COLLAB.md` 4-2절(검수 기준), `docs/STORY.md` 3절(교무부장님 말투·따뜻한 반전), `docs/GDD.md` 7절 '첫 5분'.
검수 대상: ① `data/quiz.json` 120문항(문제·보기 문장, 정답이 하나뿐인지, 고등학생 수준) ② `data/puzzles.json` 각 퍼즐의 prompt·clue 문장(변형 6개씩 — 단서와 답이 맞는지도) ③ `data/lines.json`의 `ui.puzzle` 블록(퍼즐 종이 버튼·안내, client-dev가 새로 씀)과 `ui.memo` ④ `data/lines.json`의 `chaser` 5개 배열(patrolHum·suspect·chaseStart·lost·caught) 4~9번째 줄(새로 쓴 대사 30줄).
구역: ①②③은 **직접 고친다**(id·answer·choices 순서·키 이름은 바꾸지 않는다 — 정답 인덱스가 틀렸으면 고치지 말고 표에 적는다). ④ 교무부장님 대사는 **고치지 말고 제안 표만**. 결과 파일 `docs/reviews/2026-12-13-t45-korean.md` 하나.
완료 기준: 결과 파일에 (가) 직접 고친 것 표(파일·id·전→후·이유) (나) 정답이 의심되는 퀴즈 표 (다) 대사 제안 표(배열·번호·지금→제안·이유) (라) 문제 없음 개수. JSON이 깨지지 않게 쉼표·따옴표 주의.
결과: 명령 실행 없이 4개 대상(총 222항목)을 검수해 `data/quiz.json`(21문항)·`data/puzzles.json`(3문장)·`data/lines.json` `ui.puzzle`(3문구, 새 한글 글자 없음)만 직접 수정하고, `docs/reviews/2026-12-13-t45-korean.md`에 (가)~(라) 표를 작성함(문제 없음 186항목, 퀴즈 정답 인덱스 오류 0건).
교무부장님 신규 대사 30줄은 미수정 상태로 9줄 제안(특히 `caught` 4·5·6·8의 노골적 선의 표현 및 `patrolHum` 7·`suspect` 8·`chaseStart` 9 부자연스러움), 퍼즐 `p-1f-indicator` v3·`p-6f-cafe` `710` vs `22:00`·`p-3f-switch` 서술 불일치 참고 메모 포함.

## H-33 [Codex Astra 6.3] 잡힘 컷 cocoa.webp·엔딩 컷 ending.webp (T5-0 앞당김, T4-3 전) — 상태: 완료(총괄 확인: 두 장 직접 봄, 얼굴 없음·글자 없음)
Astra는 소재만 — 코드는 고치지 않는다(연결은 T4-3).
읽기: `docs/ASSETS.md` 목록의 cocoa·ending 줄, 공통 스타일, '실행 방법'(H-22 title.webp와 같은 절차), `docs/ART_SIGNATURE.md` 4·5절(종이·빛·따뜻한 반전), `client/public/img/title.webp`(같은 그림체로 맞출 것).
만들 것: ① `client/public/img/cocoa.webp` 1024×768 — 교무실 책상 위 김 나는 코코아 머그와 접힌 담요, 따뜻한 스탠드 불빛. ② `client/public/img/ending.webp` 1920×1080 — 열린 현관 유리문, 밤공기, 뒤에서 합장하고 배웅하는 선생님 **뒷모습 실루엣**.
금지: 실제 인물·얼굴을 닮게 하지 않는다(선생님은 뒷모습 실루엣만, 얼굴 없음), 글자·로고·학교 이름 넣지 않음, 참고 사진 쓰지 않음.
완료 기준: 두 파일 각 300KB 이하 webp, ASSETS.md 해당 줄에 '결과' 한 줄(크기·바이트·프롬프트 요지). 저장소 안 변경은 그 두 이미지와 ASSETS.md뿐.

## H-34 [Antigravity Neon] 4단계 끝 이미지·배치 검수 (AUTOPILOT '화면' 단계 끝 1회) — 상태: 완료(총괄: 이미 고친 것 — 코코아 초 숫자·폰 엔딩 버튼·줄바꿈 keep-all; ♪는 debug=1 전용 표시. 나머지는 T4-9)
명령은 실행하지 않는다. 파일 읽기와 결과 파일 쓰기만.
읽기: `docs/ART_SIGNATURE.md` 4·5절(종이·숫자 없음·따뜻한 반전), `docs/STYLE.md` 6절, 그리고 아래 캡처(이미지 파일을 직접 연다).
- 퍼즐 종이: `tools/out/puzzle/` 의 phone-*·tablet-* (locker-open, locker-wrong, locker-reward, sequence, quiz, sync-wait, notes, lostbox, calendar, board-clue)
- 할 일 메모: `tools/out/memo/`
- 엔딩: `tools/out/finale-art/` (b5-door, b6-sheet, b7-lit, b7-check, phone/b6-sheet), `tools/out/morning-seat/A-morning-b.png`·`C-morning-b.png`
- 멋 부리기: `tools/out/finale-art/style/lobby.png`, `tools/out/style2/wipe.png`
볼 것: ① 폰(844×390)·태블릿에서 글자가 잘리거나 겹치거나 단어 중간에서 줄이 바뀌는 곳 ② 버튼이 손가락으로 누르기 작은 곳(44px 미만으로 보이는 것) ③ 화면에 숫자가 드러나 ART_SIGNATURE 5절과 어긋나는 곳 ④ 한국어 문장이 어색한 곳 ⑤ 같은 종류 종이끼리 모양이 따로 노는 곳.
결과: `docs/reviews/2026-12-13-stage4-screens.md` 하나 — 표(사진 파일·어디·문제·제안·중요도 상/중/하). 고치지 말고 표만.
결과(12/13, Neon): 명령 실행 없이 36장 전수 검수(`puzzle/phone-calendar.png` 미존재, `finale-art/b7-lit.png` 문제 없음)를 마쳐 `docs/reviews/2026-12-13-stage4-screens.md`에 총 26건(상 9·중 10·하 7) 표를 작성함.
주요 `상` 지적: `puzzle/*-lostbox·tablet-calendar` 코코아 초 숫자 노출 및 갈색 둥근 카드(`phone-lostbox` 미니맵 겹침), `morning-seat` 교무부장님 머리 위 `♪` 아이콘, `memo/*-keys` 첫 줄 말줄임표 잘림 및 `쪽지 4/7` 버튼 소형화, `finale-art/phone/b6-sheet` 상단 HUD 버튼 겹침, `style2/wipe` `담요까/지?` 단어 중간 줄바꿈 및 메모 띠 `번...` 잘림.

## H-35 [Antigravity Neon] 교사용 운영 안내 1쪽 (T5-4) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기와 `docs/TEACHER_GUIDE.md` 쓰기만.
읽기: `docs/GDD.md` 3-1·3-2절(시작 흐름)·5절(난이도)·8절(교사 화면·소리), `docs/STATUS.md` '선생님 답 대기'의 R-5 줄(집 서버·터널), `server/scripts/check.ps1`의 맨 위 설명 주석(수업 전 점검이 무엇을 보는지).
쓸 것: A4 한 장 분량. ① 수업 전날·10분 전 할 일(점검 명령 한 줄 실행 후 'OK — …' 확인) ② 접속 주소 2개(학생 `https://meangyulim.github.io/sehwa-escape/?mode=lobby`, 교사 `?teacher=1`) — PIN·서버 주소·터널 주소는 절대 적지 않는다(PIN은 '선생님이 정한 6자리') ③ 진행 순서(조 정하기 → 난이도 → 시작 → 낮 20초 → 밤 27분 → 결과 체크리스트) ④ 교사 화면 버튼 설명(시작·일시정지·종료·전체화면·교실 스피커·관전) ⑤ 문제가 생기면(학생이 못 들어옴 / 화면이 멈춤 / 서버 OK가 안 나옴) 각각 한두 줄 ⑥ 학생에게 미리 할 말 세 줄(이어폰·밝기·새로고침).
완료 기준: 표·목록 위주, 한 장. 실명·사진·서버 주소·토큰 없음.
결과(12/14, Neon): 명령 실행 없이 A4 1쪽 분량의 교사용 운영 안내를 `docs/TEACHER_GUIDE.md`에 표·목록 위주로 작성함(① 전날·10분 전 점검 ② 학생·교사 접속 주소 ③ 6단계 진행 순서 ④ 교사 화면 버튼 6종 ⑤ 문제 대처 3건 ⑥ 학생 사전 안내 3줄).
실명·사진·PIN·서버/터널 주소·토큰 미포함 확인.

## H-36 [Antigravity Neon] T5-2a 아트 패스 1차 화면 검수 — 상태: 완료(♪는 debug=1 전용 — 학생 화면엔 없음. 나머지는 art-director 2차로)
명령은 실행하지 않는다. 파일 읽기와 결과 파일 쓰기만.
읽기: `docs/ART.md` 2절(세 기둥), `docs/STYLE.md` 9절, 그리고 아래 캡처(이미지 파일을 직접 연다).
- 아침 컷: `tools/out/morning-light/r5/high-arrive.png`·`low-arrive.png`
- 3층 복도·교실·화장실 전후: `tools/out/t52a/cmp-world.jpg`(1·3줄 = 전, 2·4줄 = 후, 위 둘 고품질), `tools/out/t52a/world3/world-view4-high.png`
- 실험실 전후: `tools/out/t52a/sheet-before-high.jpg` ↔ `tools/out/t52a/r4-sheet.jpg`, B1 띠창 `tools/out/t52a/r3-sheet.jpg`
- 급식실 사인: `tools/out/t52a/cafe-sign/c35b.png` · 교무부장님 근접 전후 `tools/out/t52a/cmp-chaser.png`
볼 것: ① 아침 컷이 '아침 햇빛'으로 읽히는지(책상 윗면·바닥 창틀 모양, 교무부장님 발치) ② 아직 '기술 데모'처럼 보이는 화면(빈 단색 면, 빛 없는 덩어리) ③ 너무 어두워 무엇인지 안 읽히는 곳 ④ 글자 사인이 잘리거나 흐린 곳.
결과: `docs/reviews/2026-12-14-t52a.md` 하나 — 표(사진 파일·어디·문제·제안·중요도 상/중/하). 고치지 말고 표만.
결과(12/14, Neon): 명령 실행 없이 9장 전체를 검수해 `docs/reviews/2026-12-14-t52a.md`에 ①~④ 판정과 문제 표(총 22건: 상 7·중 9·하 6)를 작성함(급식실 사인 글자 자체는 선명, 실험대·포스터·허리판·B1 띠창·고품질 아침 햇빛 개선 확인).
주요 `상` 지적: `low-arrive` 책상 백화·노랑 번짐 및 바닥 과포화-상부 무음영 괴리, `high-arrive` `♪` 아이콘, `world-view4-high` 화장실 칸 문 암전·몰딩 미식별, `r3-sheet` 4F 음악실 피아노·악보대 암전, `c35b` 사인 뒤 벽면 수평 광원 단절, `cmp-chaser` 앞머리 가닥 검은 빗금 2줄 잔존.

## H-37 [Codex Astra 6.3] 5단계 끝 '다른 눈' 기획 검토 (AUTOPILOT 1절) — 상태: 완료(지시안 3·Q-17 의견 → planner)
역할: 기획 검토자. "무엇을 만들지"만 본다(구현 방법·버그는 보지 않는다). 기획 문서·코드는 고치지 않는다.
읽기: docs/GDD.md 0·4·5·7절, docs/STORY.md 4-1·5·6절(B5~B7·아침), docs/ART_SIGNATURE.md 1·2·5절, docs/PLANNING_INBOX.md P-27과 Q-17, docs/TEACHER_GUIDE.md
자료: 지표 = 여러 층 시뮬(숨는 자리 서기 포함) 1인당 잡힘 쉬움 1.13·보통 1.98·어려움 2.22, 긴장 공백 중앙값 86초, 끼임 0 / 4명 완주 시험 10퍼즐·쪽지 7장·탈출·결과까지 멈춤 0 / 걸어서 완주 첫 조 탈출 중앙값 3.7분(퍼즐 푸는 시간 0초 가정, 퍼즐당 60초면 9.9분, 밤 27분) / 봇 30명 30분 틱 평균 0.25ms·끊김 0 / 저사양(CPU 4배 느리게) 저화질 최저 36fps / 첫 로딩 4.2MB / 새로고침·잠자기 복귀 자동 재접속. 캡처 3장 = `tools/out/morning-light/r5/high-arrive.png`(아침 컷), `tools/out/t56/phone/wipe-hold.png`(잡힌 학생 폰 화면), `tools/out/finale-art/b6-sheet.png`(귀가 명단). 리뷰 = docs/reviews/2026-12-14-t52a.md 맨 위 요약만.
할 일: `docs/reviews/2026-12-14-stage5-plan-astra.md`에 ① 실제 한 반 리허설 전에 고칠 지시 최대 3개(각각 근거 문서 절, 완료 기준 한 줄) ② Q-17(첫 조가 너무 일찍 나감)에 대한 의견 한 단락(결정은 planner). 수업 50분·30명·태블릿이라는 조건에서 재미와 읽힘을 본다.
완료 기준: 파일 1개, 지시 ≤3, 다른 파일 변경 없음.

## H-38 [Antigravity Neon] 한국어 문장 최종 검수 (T5-3a) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/COLLAB.md` 4-2절(검수 기준), `docs/STORY.md` 3절(교무부장님 말투), `docs/reviews/2026-12-13-t45-korean.md`(지난 검수 — 이미 본 퀴즈 120문항·퍼즐 문장은 다시 보지 않는다).
검수 대상: ① `data/lines.json`의 `ui` 블록 전체와 `ending` 블록(멋 부리기·탈출한 뒤·결과 종이·코코아·버튼·안내 — 학생과 교사가 화면에서 읽는 말) ② `data/notes.json`(쪽지 7장) ③ `docs/TEACHER_GUIDE.md`(교사가 수업 중 읽는 한 장) ④ `data/lines.json`의 `chaser`·`style` 대사.
구역: ①②③은 **직접 고친다**(키 이름·`{n}` 같은 자리 표시·순서는 바꾸지 않는다, TEACHER_GUIDE의 주소·PIN 문장·표 구조는 그대로). ④ 교무부장님 대사는 **고치지 말고 제안 표만**. 맞춤법·띄어쓰기·같은 것을 다르게 부르는 말(예: 물티슈/티슈, 교무실/교무 실)·고등학생에게 어색한 말투·폰 한 줄에 안 들어갈 만큼 긴 버튼 문구를 본다.
결과 파일 `docs/reviews/2026-12-14-t53a-korean.md` 하나: (가) 직접 고친 것 표(파일·키·전→후·이유) (나) 대사 제안 표 (다) 문제 없음 개수. JSON이 깨지지 않게 쉼표·따옴표 주의.
결과(12/14, Neon): 명령 실행 없이 4개 대상 총 301항목을 검수해 `data/lines.json` `ui`(7건)·`data/notes.json` `n5`(1건)·`docs/TEACHER_GUIDE.md`(6건)를 직접 수정하고 `docs/reviews/2026-12-14-t53a-korean.md`에 (가)~(다) 표를 작성함(`ending` 전원 및 총 284항목 문제 없음, `chaser`·`style`은 미수정 제안 3줄).
`ui.style.mirror`(`다시 바르기` → `다시 꾸미기`) 수정으로 새 한글 글자 `꾸`가 추가되어 총괄에서 `npx tsx tools/fonts.ts` 재실행 필요.

## H-39 [Antigravity Neon] 3차 묶음 글 받아 적기 (T5-26·T5-27·T5-32, PLANNING_INBOX P-29 ③) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/PLANNING_INBOX.md` P-29의 ③(글자가 그대로 적혀 있다), `docs/COLLAB.md` 4-2절.
고칠 것(글자는 P-29 그대로 — 내용은 바꾸지 않고 맞춤법만 본다):
① `data/puzzles.json` p-5f-locker의 `lead` → "손전등이다. 이제 나가자 — 칠판의 화살표 순서대로."
② `data/notes.json` n1의 `text` → P-29 ③ T5-26 줄의 네 줄(줄바꿈은 `\n`).
③ `data/lines.json` `ui.puzzle.lostbox` → "분실물 상자 열어 보기"
④ `data/lines.json` `ui`에 새 키 둘(`cocoaLeave` 옆): `cocoaWait` = "{s}초 뒤 일어날 수 있어요. 친구가 데리러 오면 바로!", `cocoaReady` = "이제 일어날 수 있어요." (`{s}` 자리 표시 그대로)
다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts`).
결과(12/14, Neon): 명령 실행 없이 `data/puzzles.json`(p-5f-locker `lead`), `data/notes.json`(n1 `text`), `data/lines.json`(`ui.puzzle.lostbox` 수정 및 `ui.cocoaWait`·`ui.cocoaReady` 추가) 4건을 P-29 ③ 원문 그대로 반영하고 맞춤법·JSON 문법을 확인함. 새 한글 글자 없음(모든 글자가 기존 `lines.json`·`puzzles.json`·`quiz.json`·`notes.json`에 존재).

## H-40 [Antigravity Neon] 패치 가 글 묶음 받아 적기 (T5-43·T5-44·T5-46, PLANNING_INBOX P-30) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/PLANNING_INBOX.md` P-30의 **글 묶음** 부분(글자가 그대로 적혀 있다), `docs/COLLAB.md` 4-2절.
고칠 것(글자는 P-30 그대로 — 내용은 바꾸지 않고 맞춤법만 본다): ① `data/lines.json` `prologue` 4줄 ② `ui.nightHints` 4줄(`_note`의 3줄 → 4줄) ③ 새 키 `ui.memo.noteNew`·`ui.puzzle.needFirst` ④ `data/puzzles.json` 표의 title·goal·prompt(그대로라고 적힌 칸은 손대지 않음, `_note` 문장도 P-30대로).
다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts`).
결과: 명령 실행 없이 `data/lines.json`(`prologue` 4줄, `ui.nightHints` 4줄 및 `_note`, 새 키 `ui.memo.noteNew`·`ui.puzzle.needFirst`)과 `data/puzzles.json`(`_note` 및 표의 8개 퍼즐 `title`·`goal`·`prompt`)을 P-30 원문대로 반영하고 맞춤법·JSON 문법을 확인함(타 키·순서 및 `startBoard.routes` 미변경).
새 한글 글자: `키`, `뭔`(전체 글꼴 신규), `봐`(`notes.json`에만 있어 산스·세리프 UI 글꼴 신규) — 총괄에서 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts` 실행 필요.

## H-41 [Antigravity Neon] 5→6층 계단 응원 문구 다시 쓰기 (T5-38, PLANNING_INBOX P-30) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `data/lines.json`의 `stairCheer_note`·`stairCheer`, `docs/STORY.md` 1절(말투), `docs/COLLAB.md` 4-2절.
고칠 것: `data/lines.json` `stairCheer` 6줄을 학생회가 3학년 선배에게 계단 앞판에 써 붙인 응원 말투로 다시 쓴다. 한 줄 14자 이내, 6줄. 교무부장님·코코아·걱정·실명·실제 학교 이름은 넣지 않는다. `stairCheer_note`는 그대로.
다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`).
결과: 명령 실행 없이 `data/lines.json`의 `stairCheer` 6줄만 학생회가 3학년 선배에게 쓴 응원 말투(공백·부호 포함 각 11~14자, 금지어·실명·학교명 없음, `stairCheer_note` 및 타 키·순서 미변경)로 교체하고 JSON 문법을 확인함.
새 한글 글자: `될`, `셨`, `충` — 총괄에서 `npx tsx tools/fonts.ts` 실행 필요.

## H-42 [Antigravity Neon] 리허설 캡처 검수 (T5-53) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/TASKS.md`의 T5-53 항목과 그 결과 줄, `tools/out/t553/` 의 캡처 이미지 전부, `docs/STYLE.md`(화면 기준), `docs/COLLAB.md` 4-2절.
할 일: 캡처를 한 장씩 보고 ① 화면 버그(겹친 글·잘린 글·엉뚱한 자리에 뜬 손 버튼이나 이름표·벽 속이나 공중에 뜬 물건·시야를 막는 물체·깨진 색이나 검은 화면) ② 한국어 문장 어색함을 찾는다. qa가 이미 적은 것과 겹치면 "같음"으로만 적는다.
쓸 곳: 새 파일 `docs/reviews/2026-12-20-t553-rehearsal.md` 하나만. 발견마다 한 줄: 캡처 파일 이름 · 무엇이 이상한지 · 심각도(높음/보통/낮음). 코드·data는 고치지 않는다.
결과: 명령 실행 없이 `tools/out/t553/` 캡처 39장 전체를 검수해 `docs/reviews/2026-12-20-t553-rehearsal.md`에 신규 13건(높음 2·보통 5·낮음 6)과 QA 겹침 2건(`같음`)을 기록함.
주요 높음 발견: `a-locker-3-2.png` 교실 뒤 사물함 벽 너머 옆 반 `분필 줍기` 꼬리표·손 버튼 관통, `h-hall-m45-hall-m45-hall-h1-1hidden.png` `무대 커튼 뒤` 은신 시야 70% 이상 차단. 그 외 구출 직후 `교무실 1명` 잔류(`m1-after-rescue-B`), 3-1 자물쇠 꼬리표 미표시, `0before` 9장 암막 중 입력 통과, 5층 3학년 교실 `2학년 시간표` 오표기 등 확인.

## H-43 [Antigravity Neon] 패치 라 글 (T5-54·T5-55) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/TASKS.md`의 T5-54·T5-55 항목과 결과 줄(지울 키·새 키 목록), `docs/STORY.md` 1절(말투), `docs/COLLAB.md` 4-2절.
할 일: ① 결과 줄에 적힌 안 쓰게 된 키만 `data/lines.json`에서 지운다. ② 새 키를 결과 줄의 이름 그대로 만들고 글을 쓴다(혼자하기에서 잡혔을 때 줄 — 친구가 없으니 구하러 온다는 말 없이 코코아를 다 마시면 일어난다는 뜻, 그래픽 안내 줄 — 짧게). ③ 혼자하기 잡힘 쪽지 안에서 안내 존댓말과 학생 속마음 반말이 이어 붙어 어색한 곳을 다듬는다(검수 docs/reviews/2026-12-20-t553-rehearsal.md 의 s-solo 줄).
다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts`).
결과: 명령 실행 없이 `data/lines.json`에서 안 쓰게 된 6키(`ui.jump`, `ui.act.blind.lower/raise`, `ui.act.smartBoard.on/off`, `ui.act.chair.push`)만 삭제하고, 새 3키(`ui.cocoaWaitSolo`는 존댓말·반말 혼용을 피해 명사형 `"코코아 다 마시면 일어나기 ({s}초)"`, `ui.perf.software`·`ui.perf.integrated`는 짧은 그래픽 안내 1줄)를 추가함(타 키·순서 미변경, JSON 문법 확인).
새 한글 글자: `픽`, `브`, `꿔` — 총괄에서 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts` 실행 필요.

## H-44 [Antigravity Neon] 패치 마 글 1 (멋 부리기 종이·피아노 단서) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/TASKS.md`의 H-44·T5-61·T5-62 항목, `docs/GDD.md` 4-2절 '다음 판 규칙'의 대기 화면 종이 글, `docs/STORY.md` 1절(말투), `docs/COLLAB.md` 4-2절, `data/lines.json`의 `ui.style`, `data/puzzles.json`의 `p-4f-piano`.
할 일: ① `data/lines.json` `ui.style`에 꼬리표 3키 `tintTag`·`earringTag`·`hoodTag`를 만들고 GDD 4-2 글 그대로 쓴다. `ui.style.gain`을 GDD 4-2의 새 글로 바꾼다(`{score}` 자리 유지). `ui.style.cost`는 지운다. ② `data/puzzles.json` `p-4f-piano` 변형 6개의 clue 글에 '음악실 피아노'를 넣어, 어느 물건에 쓰는 단서인지 글만 봐도 알게 한다(예: "학생회 메모: '음악실 피아노로 칠 시작종 = 미 도 레 솔'"). 쌍점 앞 낱말(학생회 메모)과 답(음 순서)은 바꾸지 않는다.
다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts`).
결과: 명령 실행 없이 `data/lines.json` `ui.style`에 꼬리표 3키(`tintTag`·`earringTag`·`hoodTag`) 추가·`gain` 교체(`{score}` 유지)·`cost` 삭제(GDD 4-2 원문 그대로) 및 `data/puzzles.json` `p-4f-piano` 변형 6개 `clue`에 `'음악실 피아노로 칠 …'` 반영(쌍점 앞 낱말·답·타 키 및 순서 미변경, JSON 문법 확인).
새 한글 글자: `줘`, `냥` — 총괄에서 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts` 실행 필요.

## H-45 [Antigravity Neon] 단서·이야기 연결 검수 (패치 마) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/TASKS.md`의 '선생님 실기 제보 5차 → 패치 마' 절(제보 ①·④·⑤와 H-45 항목), `docs/GDD.md` 7절(퍼즐·단서 규칙), `docs/STORY.md` 1·3절, `data/puzzles.json`(10개 퍼즐의 title·clue·clueRoom·lead), `data/notes.json`(쪽지 7장), `data/lines.json`의 startBoard·memo·lead 관련 키, `tools/out/t560/report.json`(손 버튼 글자·꼬리표). 캡처 그림 검수는 H-47(GPT)이 따로 한다 — 여기서는 글과 이야기만.
할 일: 퍼즐마다 ② clue 글만 읽고 어느 물건(어느 방의 무엇)에 쓰는 단서인지 알 수 있는가 ③ 손 버튼 글자·메모 띠·lead·칠판이 한 곳을 가리키는가(서로 다른 이름으로 부르는 곳). 쪽지 7장의 이야기 흐름이 자연스러운가, □ 줄이 '할 일'로 오해되는 곳(n1 '가방이 그대로 있는 반' 등). 결과를 `docs/reviews/2026-12-21-h45-clue-story.md` 한 장에 쓴다: 퍼즐별 표(②·③ 판정과 근거) + 고칠 목록을 '글'(Neon이 다음에 고칠 data 글)·'이야기 바꿈'(기획실 질문 거리)으로 나눔. data 파일은 고치지 않는다.
결과: 명령 실행·data 수정 없이 퍼즐 10개와 쪽지 7장(+분실물 상자), `t560/report.json`을 검수해 `docs/reviews/2026-12-21-h45-clue-story.md`에 퍼즐별 ②·③ 판정표와 고칠 목록을 글(H-46, 11건)·이야기 바꿈(Q-20, 4건)·소품 자리 참고(T5-63/67, 4건)로 정리함.
핵심 지적: `clue` 대상 물건 누락 4곳(`p-2f-keybox`·`p-1f-library`·`p-1f-indicator`·`p-b1-circuit`), 이름·안내 불일치(`p-3f-switch`·`p-2f-pc`·`p-2f-keybox`·`p-b1-earth`), 쪽지 `n1`·`n2` `□` 할 일 오해 및 `n2`~`n5` `☑` 부재, `n6` `(6/7)` 단절·획득처(매점 vs 지구과학실) 불일치, `n5` 선택 방 배치.

## H-47 [Codex GPT] 단서 소품 그림 검수 (패치 마, 이미지 분석) — 상태: 완료
구역: `docs/reviews/` 에 새 파일 하나만 쓴다. 코드·data·다른 문서는 고치지 않는다. 명령은 파일 읽기만.
읽기: `docs/TASKS.md`의 '선생님 실기 제보 5차 → 패치 마' 절, `data/puzzles.json`(퍼즐 10개의 title·clue), `tools/out/t560/report.json`, 그리고 첨부 이미지(`tools/out/t560/prop-*.png` = 퍼즐 물건 앞, `clue-*.png` = 단서 소품 앞, 한 장에 방향 4장 2x2, `startBoard.png` = 시작 칠판).
할 일: 퍼즐마다 ① 단서 소품 그림만 보고(글 없이) 무엇에 쓰는지 짐작되는가 — 예: 학생회 메모가 까만 줄뿐이라 피아노 단서로 안 보임 ② 손 버튼 글자·꼬리표가 화면에서 보이고 읽히는가 ③ 퍼즐 물건과 단서 소품이 그림으로 서로 이어지는가(같은 색·모양·기호). 정답이 되는 내용을 그림에 그리라는 제안은 하지 않는다(여러 조가 같이 본다). 결과를 `docs/reviews/2026-12-21-h47-clue-images.md`에: 퍼즐별 표(①②③ 판정·근거 이미지 파일명) + 고칠 목록(무엇을 어떻게 그리면 되는지 한 줄씩, 우선순위 순).
결과: 명령 실행 없이 tools/out/t560 캡처 22장 + report.json 을 분석해 `docs/reviews/2026-12-21-h47-clue-images.md`에 퍼즐별 ①②③ 판정표와 T5-63 그림 고칠 순서 11건(학생회 메모 오선·건반 → 회로판 전구 기호 → 단서 자리·꼬리표 → 칠판 자물쇠 그림 …)을 씀. 주의: 캡처가 1조 첫 단계 상태라 뒤 단계 단서 자리의 손 버튼 판정(②)은 잠김 때문.

## H-46 [Antigravity Neon] 패치 마 글 2 (단서가 가리키는 물건·이름 맞추기) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기·쓰기만.
읽기: `docs/reviews/2026-12-21-h45-clue-story.md` 3-1절 표(11건), `docs/STORY.md` 1절(말투), `docs/COLLAB.md` 4-2절, `data/puzzles.json`, `data/lines.json`의 `ui.puzzle.noteGot`·`ui.memo.exitNow`.
할 일: 3-1절 표 11건을 그대로 고친다. 표에서 고를 거리가 있던 곳은 이렇게 정했다(총괄 12/21):
① `p-b1-earth`: `title` "암석 표본 상자"는 그대로. `goal` = "지하 지구과학실 암석 표본 상자 — 세 문제 풀기", `p-b1-circuit` `lead` = "옆 지구과학실 암석 표본 상자에 불이 들어왔다."
② `p-2f-pc` `goal` = "2층 실습실 컴퓨터 — 세 문제 풀기".
③ `p-3f-switch` `prompt` 끝에 " (혼자라면 한 번만 눌러도 된다)"를 붙인다 — 서버가 혼자 남은 조는 한 번 누름으로 풀어 준다(확인함).
④ clue 글은 쌍점 앞 낱말(물건 이름 — 손 버튼 글자가 된다)과 답(숫자·순서·색)을 바꾸지 않는다. 단 `p-b1-circuit`만 쌍점 앞을 "물리실 칠판"으로 바꾼다. 변형 6개 모두 같은 틀로.
Q-20(쪽지 ☑·n1 □·n5·n6)은 기획실 답이 아직 없으니 이번에 건드리지 않는다. 다른 키·순서는 바꾸지 않는다. JSON이 깨지지 않게. 새 한글 글자가 생기면 결과 줄에 적는다(총괄이 `npx tsx tools/fonts.ts`·`npx tsx tools/validate-data.ts`).
결과: 명령 실행 없이 `docs/reviews/2026-12-21-h45-clue-story.md` 3-1절 11건과 총괄 확정 사항 ①~④를 `data/puzzles.json`(`p-2f-keybox`·`p-1f-library`·`p-1f-indicator`·`p-b1-circuit` 변형 각 6개 `clue` 및 `p-3f-switch`·`p-2f-pc`·`p-2f-keybox`·`p-b1-circuit`·`p-b1-earth`의 `prompt`·`goal`·`lead`)과 `data/lines.json`(`ui.puzzle.noteGot`·`ui.memo.exitNow`)에 반영하고 JSON 문법을 확인함(`data/notes.json` 등 Q-20 및 타 키·순서·답 미변경).
새 한글 글자 없음(수정·추가된 모든 글자가 기존 `data/lines.json`·`data/puzzles.json`에 존재).

## H-48 [Codex GPT] 엔딩 그림 ending.webp 다시 그리기 — 실제 교무부장님 모습에 가깝게 (T5-71, 12/22 선생님 제보) — 상태: 완료(총괄 확인: 갈색 짧은 머리·안경·진주 귀걸이·차콜 정장·합장, 글자 없음. 치마는 조금 긺)
구역: `client/public/img/ending.webp` 한 파일 바꾸기 + `docs/ASSETS.md`의 ending 줄 '결과' 고치기. 코드·data·다른 문서는 고치지 않는다.
까닭: 선생님 제보 — "마지막 일러스트 실제 교무부장님과 모습이 너무 다름". 지금 그림은 검은 단발·남색 치마 정장·뒷모습이라 게임 속 교무부장님(짙은 갈색 짧은 머리·안경·회색 정장)과도 다르다.
읽기: `docs/ASSETS.md` 원칙·공통 스타일·ending 줄, 지금 그림 `client/public/img/ending.webp`(우리가 만든 그림 — 구도를 그대로 살리기 위해 편집 입력으로 써도 된다), 같은 그림체 `client/public/img/title.webp`.
참고 사진·일러스트 파일은 쓰지 않는다(`client/public/private/`는 열지 말 것). 인물 모습은 아래 글로만 정한다.
인물(글 설명): 50대 초반 한국 여자 선생님, 부드럽고 따뜻한 인상, 입꼬리가 살짝 올라간 미소.
- 머리: 짙은 갈색(검정 아님) 짧은 층진 커트, 귀가 반쯤 덮이는 길이, 정수리에 볼륨, 옆 가르마로 앞머리가 이마 한쪽으로 넘어감.
- 가는 검은 테 안경(둥근 사각), 작은 진주 귀걸이.
- 차콜 그레이 테일러드 재킷 + 흰 이너, 짙은 회색 무릎길이 치마, 검은 낮은 구두.
- 두 손을 가슴 앞에서 모아 합장(손바닥을 붙임).
장면: 지금 그림의 구도(열린 유리 현관 두 짝, 달밤, 소나무, 길, 벽돌 건물, 왼쪽 1/3에 선생님)는 그대로. 바뀌는 것은 선생님뿐 — 문 옆에서 밖으로 나가는 학생들 쪽을 보며 배웅하되, 보는 사람에게 **3/4 옆모습**(얼굴 반쯤)이 보이게 돌려 세워 안경·귀걸이·미소가 읽히게 한다. 얼굴은 그림체에 맞는 단순한 셀 셰이딩(사진처럼 그리지 않음). 아래 1/4(바닥)은 자막이 얹히니 조용하게.
금지: 글자·로고·학교 이름, 학생 얼굴, 사진 같은 질감.
완료 기준: 1920×1080 WebP 300KB 이하로 같은 이름에 덮어씀. ASSETS.md ending 줄의 '결과'를 '(H-48) 3/4 옆모습·갈색 짧은 머리·안경·진주 귀걸이·차콜 정장, 크기·바이트'로 고침. 저장소 안 변경은 그 두 파일뿐.

## H-49 [Antigravity Neon] 첫 쪽지 '가방' 줄 바꾸기 + 새 글 검수 (Q-20 ① 선생님 직접 답, T5-72·T5-70 글) — 상태: 완료
명령은 실행하지 않는다. 파일 읽기와 아래 구역 쓰기만.
구역: `data/notes.json`의 n1 `text` 한 줄, `data/lines.json`의 `ui.puzzle.special`·`ui.sound.ask` **값만**(키·{n}·{max}는 그대로). 다른 파일·키는 고치지 않는다.
읽기: `docs/PLANNING_INBOX.md`의 Q-20 ①, `docs/STORY.md` 7절(체크리스트 쪽지), `data/notes.json` n1~n7(말투 맞추기).
① n1 셋째 줄 '□ 가방이 그대로 있는 반이 있음. 누구지?' — 선생님이 이 줄을 '가방이 그대로인 반을 찾는 할 일'로 읽고 찾아다녔다. 선생님 답(12/22): "아직 집 안 간 아이들 찾기"처럼 **조금 중의적인 말** — 교무부장님의 퇴근 전 할 일이면서, 읽는 학생에게는 '우리를 찾는다'로도 읽히게. 특정 반·물건을 찾으라는 말로 읽히면 안 된다. □는 남겨도 된다(체크리스트 항목). 앞뒤 줄(☑ 둘, 마지막 '…오늘은 유난히 조용하네.')과 이어지게, 20자 안팎.
② 새 글 검수·다듬기(폰 가로 844px 종이에 들어가게 짧게, 반말 혼잣말 말투는 다른 종이 글과 같게):
- `ui.puzzle.special.exit` — title '중앙현관 문', ready(열쇠 셋 다 모음, 조원 절반 넘게 모이면 열림), need('열쇠 조각 {n}/{max}…'), open(버튼 '문 열기').
- `ui.puzzle.special.broadcast` — title '방송실 마이크', locked(방송실 열쇠가 없을 때), pick(층을 고르면 교무부장님이 그 층으로 감, 남은 방송 {n}번), none(방송을 다 씀).
- `ui.puzzle.special.floors` — 층 버튼 이름(6층~1층, 지하). 버튼이 작으니 3글자 안.
- `ui.sound.ask` — 학생 화면 위의 소리 버튼 글자 '소리 켜기'(누르면 소리가 켜짐). 4~5글자.
결과: 이 항목 아래 '결과(날짜, Neon):' 한 줄 — 바꾼 n1 줄 그대로와 ② 바꾼 키 목록.
결과(12/22, Neon): ① `data/notes.json` n1 셋째 줄 → `"□ 아직 집에 안 간 아이들 찾기"` ② `data/lines.json` 다듬은 키 3건(`ui.puzzle.special.exit.ready`, `ui.puzzle.special.broadcast.locked`, `ui.puzzle.special.broadcast.pick`), 나머지(`exit.title/need/open`, `broadcast.title/none`, `floors`, `ui.sound.ask`)는 검수 후 문제 없어 유지. JSON 문법 확인, 새 한글 글자 없음.

## H-50 [Codex GPT] 엔딩 그림의 교무부장님을 일러스트 모습 그대로 (T5-71 2차, 12/22 선생님 제보) — 상태: 완료(후보 b, 총괄 확인. 커밋은 공개 허락 확인 뒤 — TASKS T5-71 2차)
구역: `client/public/img/ending.webp` 덮어쓰기, `docs/ASSETS.md`의 ending 줄 '결과', 후보 파일 `tools/out/ending-h50-a.webp`·`-b.webp`(gitignore). 그 밖의 파일은 고치지 않는다.
까닭: 선생님 — "너무 나이가 있어 보이시고 머리가 저렇진 않아. 일러스트 모습 그대로." H-48은 글 설명만으로 그려서 얼굴·머리·나이가 다르게 나왔다.
**이번에는 참고 그림을 쓴다**: `client/public/private/chaser-ref-crop.png`(선생님이 준 일러스트, 본인 허락 P-15, ASSETS 원칙 7줄). 이 그림을 직접 열어 보고 `image_gen` 편집 모드에 **인물 참고 이미지**로, `client/public/img/ending.webp`를 **장면 참고 이미지**로 함께 넣는다. 일러스트를 오려 붙이는 합성은 하지 않고(P-16) 장면과 같은 그림체로 새로 그린다. 일러스트 원본·잘라 낸 것은 private 밖으로 복사하지 않는다.
인물 — 일러스트와 **같은 사람으로 알아보여야 한다**:
- 나이: 일러스트 그대로(H-48보다 확실히 젊게). 팔자 주름·눈가 주름·볼 처짐 없음, 매끈한 볼.
- 머리: 일러스트 그대로 — 거의 검정에 가까운 짙은 갈색에 가는 갈색 가닥, 정수리가 둥글게 부푼 **짧은 커트**, 가르마는 보는 쪽에서 오른쪽, 앞머리가 이마를 비스듬히 덮고 옆머리는 귀 위쪽만 덮으며 뒷목은 짧다. 단발·바깥으로 뻗친 웨이브·밝은 밤색은 틀린 것.
- 얼굴: 둥근 달걀형, 크고 또렷한 검은 눈(웃느라 감지 않음), 옅은 눈썹, 장밋빛 입술을 다문 작은 미소, 고개를 살짝 기울임.
- 가로로 긴 타원형 얇은 검은 테 안경, 진주 귀걸이, 푸른 기가 도는 차콜 재킷, 가슴 앞 합장.
장면: 지금 구도(열린 유리문·달밤·소나무·길·벽돌 건물)는 유지. 얼굴이 읽히도록 인물을 **더 크게**(허벅지 위까지, 머리 높이가 화면 높이의 20% 안팎) 왼쪽에 세운다. 얼굴은 가로 15~35%·세로 14~45% 안, 몸은 가로 38%를 넘지 않게(가운데 아래는 자막, 오른쪽 위는 체크리스트 자리). 얼굴은 정면에 가까운 3/4로 보는 사람을 본다.
금지: 글자·로고·하트 그림, 사진 같은 질감.
할 일: 후보 2장(a, b)을 만들고, 둘 다 일러스트와 나란히 놓고 나이·머리 모양·안경·눈·입을 하나씩 견줘 본 뒤 더 닮은 것을 ending.webp(1920×1080 WebP, 300KB 이하)로. 둘 다 안 닮았으면 한 번 더 그린다.
결과: 이 항목은 고치지 말고 마지막 답에 고른 후보와 다른 점을 솔직하게 적는다.

## H-51 [Codex GPT] 엔딩 그림의 교무부장님 머리와 몸 비율 바로잡기 (T5-71 3차, 12/22 선생님 제보) — 상태: 완료(D안 2.03배, 총괄이 보니 지나쳐서 H-52로 이어 감)
구역: `client/public/img/ending.webp` 덮어쓰기, `docs/ASSETS.md`의 ending 줄 '결과'(H-50 결과를 H-51 결과로 바꿔 쓴다), 후보 파일 `tools/out/ending-h51-a.webp`·`-b.webp`·`-c.webp`(gitignore). 그 밖의 파일은 고치지 않는다. 커밋하지 않는다.
까닭: 선생님 — "얼굴 크기랑 몸 크기랑 너무 안 맞지 않아?" H-50 그림(`tools/out/ending-h50-b.webp`)을 재 보면 머리(머리카락 포함) 폭 약 242px에 어깨 폭 약 290px로 1.2배뿐이다. 일러스트의 큰 머리를 가늘고 긴 몸에 얹어서 인형처럼 보인다. **얼굴·머리 모양·안경·나이는 H-50이 맞으니 그대로 두고, 몸과의 비율만 바로잡는다.**
참고 그림: 인물은 `client/public/private/chaser-ref-crop.png`(선생님이 준 일러스트, 본인 허락 P-15), 장면은 `tools/out/ending-h50-b.webp`. 둘 다 직접 열어 보고 `image_gen` 편집 모드에 함께 넣는다. 오려 붙이는 합성은 하지 않는다(P-16). 일러스트를 private 밖으로 복사하지 않는다.
비율 — 만화풍이 아니라 **보통 어른의 자연스러운 7등신**:
- 어깨 폭(재킷 바깥선) = 머리카락 포함 머리 폭의 **1.9~2.2배**. 몸은 거의 정면(아주 살짝만 3/4)으로 서서 두 어깨가 다 보인다. 좁고 처진 어깨는 틀린 것.
- 머리 높이(정수리~턱)는 화면 높이의 17~20%(약 185~215px). 턱에서 재킷 밑단까지는 머리 높이의 2.3~2.7배.
- 목은 머리를 받칠 만큼 굵고 짧게(길고 가는 목 금지). 합장한 손의 길이(손목~손끝)는 머리 높이의 0.7~0.8배, 팔 굵기도 몸에 맞게.
- 몸통은 보통 체격. 허리가 잘록한 모델 몸매나 가는 몸은 틀린 것.
자리: 허벅지까지 보이게 화면 왼쪽에 선다. 얼굴은 가로 15~35%·세로 14~42% 안, 몸은 어느 높이에서도 가로 38%(730px)를 넘지 않는다(가운데 아래는 자막, 오른쪽 위는 체크리스트 자리). 장면(열린 유리문·달밤·소나무·길·벽돌 건물)과 그림체는 H-50 그대로.
인물 지킬 것: 짙은 갈색 짧은 커트(정수리가 둥글고 가르마는 보는 쪽 오른쪽), 가로로 긴 얇은 검은 테 안경, 크고 또렷한 검은 눈, 다문 입의 작은 미소, 매끈한 볼, 진주 귀걸이, 푸른 기 도는 차콜 재킷, 가슴 앞 합장, 고개를 살짝 기울임.
금지: 글자·로고·하트 그림, 사진 같은 질감, 손가락 개수 틀림.
할 일: 후보 3장(a, b, c)을 만들고 **장마다 픽셀로 잰다**(머리 폭, 어깨 폭, 머리 높이, 턱~재킷 밑단, 인물의 오른쪽 끝). 위 숫자에 드는 것 가운데 일러스트와 가장 닮은 것을 `ending.webp`(1920×1080 WebP, 300KB 이하)로. 드는 것이 없으면 프롬프트를 고쳐 더 그린다(모두 6장까지).
결과: 이 항목은 고치지 말고 마지막 답에 고른 후보, 장마다 잰 숫자, 아쉬운 점을 솔직하게 적는다.

## H-52 [Codex GPT] 엔딩 그림 비율 마무리 — C안과 D안의 중간 (T5-71 3차) — 상태: 완료(d안 1.68배, 총괄이 태블릿·폰 엔딩 화면 확인. 12/22 공개 허락 확인, 커밋함)
구역: `client/public/img/ending.webp` 덮어쓰기, `docs/ASSETS.md`의 ending 줄 '결과', 후보 `tools/out/ending-h52-a.webp`·`-b.webp`·`-c.webp`(gitignore). 그 밖의 파일은 고치지 않는다. 커밋하지 않는다.
총괄이 H-51을 본 결과: D안(`tools/out/ending-h51-d.webp`, 2.03배)은 숫자는 맞지만 어깨가 각지고 소매·몸통이 커서 이번엔 머리가 작아 보인다(총괄이 준 숫자가 지나쳤다). C안(`tools/out/ending-h51-c.webp`, 1.55배)은 체형과 얼굴이 가장 자연스럽지만 머리가 아직 조금 크고 치마가 짧아 다리가 보인다.
만들 것: **C안의 체형·얼굴·어깨선을 바탕으로** 머리만 조금 줄이고, 치마는 **D안의 긴 주름치마**(화면 아래 끝까지 이어져 다리가 안 보임).
- 머리 폭 180~190px, 머리 높이 200~212px, 어깨 폭 = 머리 폭의 1.68~1.80배.
- 어깨는 둥글고 부드럽게 내려온다(두꺼운 어깨 패드·각진 남자 정장 어깨 금지). 소매는 팔에 맞게, 두 팔꿈치 사이 바깥 폭은 머리 폭의 2.0배 이하. 몸통은 보통 체격, 허리는 살짝만 들어간다.
- 턱에서 재킷 밑단까지 머리 높이의 2.1~2.3배, 목은 짧고 자연스럽게, 합장한 손은 머리 높이의 0.65~0.75배.
- 얼굴은 C안·일러스트처럼 또렷하게(눈·안경·작은 미소·진주 귀걸이가 읽힌다), 고개는 살짝 기울인다.
참고 그림: 인물 `client/public/private/chaser-ref-crop.png`, 체형·장면 C안, 치마 D안. 자리(얼굴 가로 15~35%·세로 14~42%, 몸 오른쪽 끝 730px 이내)·장면·그림체·금지 사항·합성 금지는 H-51과 같다.
할 일: 후보 3장을 만들고 장마다 같은 자리에서 잰다. 숫자에 드는 것 가운데 **눈으로 봐서 체형이 가장 자연스러운 것**을 고른다(숫자만 맞고 어색하면 버린다. 모두 6장까지). `ending.webp`는 1920×1080 WebP, 300KB 이하.
결과: 이 항목은 고치지 말고 마지막 답에 고른 후보, 잰 숫자, 아쉬운 점을 솔직하게 적는다.

## H-53 [Antigravity Neon] 단서 도움말·그림 속 글 검수 (T5-74, 12/22) — 상태: 완료(모두 반영)
구역: 읽기만. 결과는 `docs/reviews/H-53.md` 한 파일에 쓴다. data·코드는 고치지 않는다.
까닭: 선생님 — "6일과 14일에 동그라미 이런 식으로 써 있는 건 답을 너무 알려 주는 게 아닌가 … 단서들도 더 재밌게." 이제 학생에게 `clue` 문장은 보이지 않는다. 단서 소품을 조사하면 그림 한 장(card)과 `ui.clue.use` 한 줄만 보이고, 자물쇠 종이에는 `prompt`만, 그 조가 세 번 틀리면 `hint` 한 줄이 더 보인다.
읽기: `data/puzzles.json`(prompt·hint·variants[].card·variants[].hint), `data/lines.json`의 `ui.clue`, `docs/STORY.md` 3절(말투).
볼 것: ① hint가 답을 말하지 않으면서 막힌 학생(중2~고1)에게 실제로 도움이 되는가 ② 물리실 `card.lines` 두 줄이 answer 순서와 정확히 맞고, 글만 보고 오해할 여지가 없는가(S1 = 전체, S2 = 위 가지, S3 = 아래 가지) ③ prompt가 "어디를 보라"까지만 말하는가 ④ 맞춤법·말투·과학 사실(BTB·메틸 오렌지·자색 양배추의 색) ⑤ 그림만 보고 풀 수 있는가 — 특히 오선(왼쪽에 연필로 '도' 자리 하나가 적혀 있다)과 시약(지시약 색을 모르는 학생).
결과: 고칠 것은 '파일 · 자리 · 지금 글 → 제안 글 · 까닭' 표로, 고칠 것이 없으면 없다고 적는다.
결과(12/22, Neon): 명령 실행·data/코드 수정 없이 검수해 `docs/reviews/H-53.md`에 고칠 것 10건 표와 ①~⑤ 항목별 판정을 작성함. 주요 지적: `p-5f-locker`·`p-2f-keybox` 힌트 예시(`07`·`09`)가 실제 변형 정답 앞 두 자리와 겹침, `p-6f-cafe` 힌트 24시간제 누락(`710` 고착), `p-1f-indicator` v2 힌트만으로 `BTB 중성=초록` 도출 불가 및 지시약 색 방 안 참고 수단 부재, `p-4f-piano` 힌트 줄·칸 규칙 보강 필요(물리실 `card.lines` 6종 순서와 `ui.clue`·`prompt`는 전반적으로 양호).

## H-54 [Codex GPT] 단서 그림·손 버튼 자리 코드 리뷰 (T5-74·T5-75, 12/22) — 상태: 완료(모두 반영)
구역: 읽기만. 결과는 `docs/reviews/H-54.md` 한 파일에 쓴다. 코드는 고치지 않는다.
볼 것: `git diff HEAD`(커밋 전 변경)와 새 파일 `client/src/art/clueArt.ts`·`server/src/clueCard.test.ts`. 뜻은 docs/TASKS.md T5-74·T5-75.
특히 ① `client/src/ui/puzzle.ts`의 stepHere(가장 똑바로 보는 소품 고르기)·peek(조용한 물음) — 버튼이 안 뜨거나 엉뚱한 것을 고르거나, 물음이 되풀이되거나, 조용한 답이 종이를 여는 경우 ② 서버 `onPuzzlePeek`이 다른 조·다른 방의 단서를 흘리지 않는가 ③ 조 바꿈·재접속·잡힘·층을 버렸다 다시 지을 때 단서 그림이 남거나 사라지는가 ④ 층을 버릴 때 새 캔버스 텍스처가 풀리는가, 늦게 온 글꼴 콜백이 버린 텍스처를 건드리는가 ⑤ 도움말(hint)이 세 번 전에 나가지 않는가.
결과: 실제로 문제가 되는 것만 심각도 순으로 '파일:줄 · 무엇이 · 어떤 상황에서 · 고치는 법'. 취향·이름 짓기는 적지 않는다.
결과(12/22, Codex): `docs/reviews/H-54.md`에 9건(높음 2·중간 5·낮음 2)을 기록함. 코드 변경 없이 타입 검사·전체 테스트 537개·메모리 내 클라이언트 번들 빌드 통과.

## H-59 [Codex GPT] 엔딩 그림의 교무부장님 머리와 얼굴을 일러스트대로 (T5-87, 12/23 선생님) — 상태: 완료(D안. 머리 밖은 원본과 같은 화소라 이음새 없이 넣음, 선생님 승인)
구역: 후보 `tools/out/h-face/bust-a.png`·`-b.png`·`-c.png`·`-d.png`(gitignore)만 만든다. `client/public/img/ending.webp`와 다른 파일은 고치지 않는다(총괄이 고른 뒤 넣는다). 커밋하지 않는다.
까닭: 선생님 — "그냥 기존 일러스트대로 변경해줘", "머리뿐만 아니라 얼굴도". 지금까지의 엔딩 그림은 볼이 홀쭉하고 턱이 뾰족하고 입술이 작아 일러스트와 다른 사람으로 보인다. **같은 분으로 보이는 것**이 이번 일의 전부다.
참고 그림: **인물** `client/public/private/chaser-ref-crop.png`(선생님이 준 일러스트, 본인 허락 P-15), **장면** `tools/out/h-face/bust.png`(엔딩 그림에서 머리와 어깨만 크게 자른 것, 1536×1536). 둘 다 직접 열어 보고 `image_gen` 편집 모드에 함께 넣는다. 일러스트를 오려 붙이는 합성은 하지 않는다(P-16). 일러스트를 private 밖으로 복사하지 않는다.
만들 것: `bust.png`와 같은 구도의 정사각 그림(1536×1536 또는 1024×1024). 정장·목·손·배경·빛은 그대로 두고 **머리카락과 얼굴만** 일러스트의 인물로 다시 그린다.
- 얼굴형: 갸름하지 않다. 볼이 통통하고 넓은 둥근 얼굴, 짧고 둥근 턱. 얼굴 가로가 세로(머리선~턱)의 약 0.85배.
- 눈: 일러스트만 한 크기(만화처럼 키우지 않는다). 짙은 갈색의 큰 눈동자, 얇은 쌍꺼풀, 다정하게 이쪽을 본다. 눈 사이 간격은 얼굴 가로의 0.44배.
- 눈썹: 옅은 회갈색, 부드럽고 완만한 호. 진하거나 각지지 않는다.
- 코: 둥글고 낮은 코끝, 콧방울 폭이 얼굴 가로의 약 0.26배. 음영은 부드럽게.
- 입: 차분한 장밋빛(#B5606A쯤), 도톰한 아랫입술, 입꼬리만 살짝 올린 다문 미소. 가로가 얼굴 가로의 약 0.35배.
- 안경: 가는 검은 테, 모서리가 둥근 납작한 타원. 얼굴 폭을 거의 채운다.
- 머리: 짙은 갈색(밝은 갈색 윤기 몇 줄), 정수리에 볼륨, 가르마 6:4(보는 쪽에서 오른쪽), 이마를 드러내고 양옆으로 쓸어 넘긴 짧은 커트. 앞머리 없음. 옆은 귀 윗부분만 덮고 끝이 부드럽게 감긴다. 보는 쪽 오른쪽 귀가 보이고 귀 뒤로 목덜미 머리가 조금 보인다.
- 귀걸이: 작은 진주 아래 큰 진주가 달린 드롭.
- 나이: 일러스트 그대로. 더 어리게도 더 나이 들게도 그리지 않는다. 주름을 새로 그리지 않는다.
- 고개 기울기와 머리 크기·자리: `bust.png`와 같게(정수리·턱·어깨 위치가 맞아야 총괄이 장면에 다시 넣을 수 있다). 볼이 넓어지는 만큼 얼굴 윤곽은 넓어져도 된다.
- 빛: 왼쪽에서 오는 따뜻한 테두리 빛과 밤의 남색. 피부는 복숭아빛 그대로 읽히게.
금지: 글자, 실제 학교 이름, 다른 사람, 갸름한 만화 얼굴, 검은 머리, 앞머리.
할 일: 후보 4장. 장마다 일러스트와 나란히 놓고 얼굴형·눈·코·입·머리를 견주어 보고, 다른 사람으로 보이면 버리고 다시 그린다(모두 8장까지).
결과: 이 항목은 고치지 말고 마지막 답에 후보별로 일러스트와 닮은 점·다른 점을 솔직하게 적는다.

## H-58 [Codex GPT] 엔딩 그림의 교무부장님 머리카락만 바꾸기 (T5-86, 12/23 선생님) — 상태: 완료(A안. 셋 다 얼굴 픽셀은 원본 그대로, 끝이 안으로 감기는 A를 총괄이 골라 넣음)
구역: 후보 `tools/out/h-hair/ending-a.png`·`-b.png`·`-c.png`(gitignore)만 만든다. `client/public/img/ending.webp`와 다른 파일은 고치지 않는다(총괄이 고른 뒤 넣는다). 커밋하지 않는다.
까닭: 선생님 — "이제 부장님 검은 머리시고 은근히 아주아주 살짝 시스루한 머리, 조금 더 긴 머리고". 게임 속 모델은 이미 바꿨고(`tools/out/h-hair/new-hair-in-game.png`) 엔딩 그림만 갈색 짧은 머리로 남아 있다.
만들 것: 지금 그림 `client/public/img/ending.webp`(1920×1080)를 고쳐 그린다. **머리카락만** 바꾸고 얼굴(눈·안경·미소·진주 귀걸이)·고개 각도·몸·손·옷·배경·빛·그림체는 그대로 둔다.
- 색: 갈색 기운이 없는 검은 머리. 밤빛에 맞는 차가운 윤기 몇 줄로 결이 읽히게(통짜 검정 금지).
- 앞머리: 6:4 가르마(본인 왼쪽)에서 이마로 내려오는 가는 가닥들. 눈썹 바로 위에서 끝나고, 가닥 사이로 이마가 **아주 조금** 비친다. 이마가 훤히 보이거나 빽빽한 일자 앞머리가 되면 안 된다.
- 길이: 지금보다 조금 더 길게 — 옆은 귀를 덮고 턱선에 닿을 만큼, 끝은 안쪽으로 둥글게 감긴다. 뻗치는 끝 금지. 진주 귀걸이는 머리 밑으로 보인다.
- 크기·자리: 머리 높이와 얼굴 자리는 지금과 같게(얼굴 자리에 총괄이 덧대어 넣는다). 어깨까지 내려오지 않는다.
할 일: 내장 `image_gen`으로 지금 그림을 입력으로 넣어 후보 3장. 장마다 크기는 1920×1080에 맞추고, 얼굴이 달라졌으면 솔직하게 적는다.
결과: 이 항목은 고치지 말고 마지막 답에 후보별로 잘된 점·어긋난 점(얼굴·몸이 원본과 다른 곳)을 적는다.
