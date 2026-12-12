# 작업 목록 (TASKS)

읽는 법: 각 항목 = 에이전트 1회 위임 단위. `읽기`에 적힌 것만 읽는다. `완료 기준`을 전부 만족하면 [x]로 바꾸고 결과 한 줄을 적는다.
총괄은 단계가 끝날 때마다 선생님에게 직접 플레이 확인을 받고 다음 단계로 간다. **단계를 건너뛰지 않는다.**

## 0단계 — 뼈대 (반나절)
- [x] **T0-0 환경 점검·설치** · 총괄이 직접 (터미널만 사용)
  결과(12/12): 기존 node v26.13.1·git 2.55.0·codex-cli 0.169.0 / winget 설치 gh 2.106.1·cloudflared 2026.12.0·Antigravity CLI(agy) 1.5.27. UAC 없음. gh는 미로그인.
  할 일: `node -v`, `git --version`, `gh --version`, `codex --version`, `cloudflared --version`으로 설치 여부 확인. 없는 것은 터미널에서 설치한다 (Windows: winget — `OpenJS.NodeJS.LTS`, `Git.Git`, `GitHub.cli`, `Cloudflare.cloudflared` / npm 전역 패키지는 npm으로). 설치 후 새 셸에서 버전 재확인.
  규칙: 공식 배포처(winget, npm 공식 레지스트리)만 사용. 출처 불명의 설치 스크립트를 내려받아 실행하지 않는다. 관리자 권한 창(UAC)이 뜨면 선생님이 승인. winget에 없는 것은 설치하지 말고 보고. cloudflared는 2단계 전까지 없어도 진행 가능.
  완료 기준: 위 명령이 모두 버전을 출력(cloudflared 제외 가능). 설치한 것과 버전을 이 항목에 한 줄 기록.
- [x] **T0-1 프로젝트 초기화** · integrator(opus)
  결과(12/12): workspaces shared·server·client, TS strict(tsconfig.base.json), Vite 8 + three, ws + tsx, vitest(루트 vitest.config.ts), eslint flat. `npm run dev`/`test`/`typecheck`/`lint`/`build` 확인. 로컬 git 첫 커밋 `ee1224e`(저장소 로컬 user.name/email 설정 후).
  총괄 확인(12/12): "listening 8787"·Vite ready, `npm test` 2개 통과. 첫 위임 에이전트가 claude-opus-5-5 / effort high로 실행됨(정의와 일치).
  읽기: CLAUDE.md, ARCHITECTURE 1·8절
  할 일: npm workspaces(client, server, shared), TypeScript strict, Vite, vitest, eslint. `npm run dev`(클라+서버 동시), `npm test`. git init, 첫 커밋(로컬만). GitHub 설정은 하지 않는다 → 끝나면 총괄이 Codex에 HANDOFF H-0을 넘긴다.
  완료 기준: `npm run dev`로 빈 Three.js 화면과 서버 "listening 8787" 로그. `npm test` 통과(더미 1개).
- [x] **T0-2 건물 레이아웃 생성기** · world-builder(sonnet)
  결과(12/12): shared/layout.ts(buildLayout·segmentsBlock·findPath·findNodePath·nearestNode·floorExtent), shared/layout.test.ts 12개 통과, `npx tsx tools/layout-svg.ts` → tools/out/index.html. 6F는 부분 층이라 길이≈30.5m(마지막 연결 계단+3m)로 가정, 북쪽 방은 계단실과 겹치면 동쪽으로 밀리고 끝에서 넘치면 서쪽으로 되밀림. 선생님 SVG 확인 대기.
  총괄 확인(12/12): `npx vitest run` 14개 통과, layout-svg로 7개 층 SVG 생성 확인. 6F만 길이 130 미충족(부분 층 가정) → 선생님 확인 항목.
  읽기: ARCHITECTURE 2·3절, shared/types.ts, data/building.json
  할 일: `shared/layout.ts` — buildLayout, segmentsBlock, findPath(A*). 단위 테스트.
  완료 기준: 7개 층 모두 방이 겹치지 않고 길이 130을 채움 / 모든 방 중심에서 중앙현관까지 경로 존재 / `tools/layout-svg.ts`가 층별 평면도 SVG를 `tools/out/`에 출력(선생님 확인용).
  ⚠ 선생님 확인: SVG를 보여드리고 계단 위치·3층 이름 없는 방 2개·6층 구조를 실제와 맞춘다 → building.json 수정.
- [x] **T0-3 평면도 1차 수정 (선생님 확인 반영)** · world-builder(sonnet)
  읽기: 이 항목, data/building.json, shared/layout.ts·layout.test.ts(T0-2 결과), shared/types.ts
  선생님 확인 내용(12/12):
  1. 서쪽 끝은 본관과 다른 '회색 건물'(좁고 높은 별동)이다. 모든 층에서 이 구역에는 복도가 없고, 방들이 문으로 서로 연결되며 본관 복도의 서쪽 끝과도 문으로 연결된다. 서쪽 끝 계단(현재 xRatio 0.08)은 이 건물 안에 있다.
  2. 이 구역의 방: B1 매점 / 1층 회의실·현관(서)·행정실(행정실은 복도 폭까지 차지) / 5층·6층 자기주도학습실. 즉 본관 복도는 서쪽 끝에서 이 방들로 이어진다. 2~4층은 각 층 서쪽 끝 방을 같은 방식으로 두되 verified=false.
  3. 1층 도서관 옆 현관(1f-door-w2)에서 북쪽으로 복도를 건너면 바로 계단이다 → 그 계단 x를 이 현관 위치에 맞춘다.
  할 일: building.json에 회색 건물 구역 표현 추가(타입이 부족하면 types.ts를 고치고 아래 '계약 변경 기록'에 적음) → layout.ts 반영 → 테스트 갱신 → SVG 재출력 → 로컬 커밋.
  결과(12/12): building.json에 `annex`(폭 14m 추정)·방별 `zone:"annex"`·`stairs.alignToRoom` 추가. 별동 방은 서쪽 [0,14]를 w 비율로 채우고 복도 없이 서로 문으로 연결, 가장 동쪽 방(1F 행정실 등)이 복도 폭까지 차지해 본관 복도 서쪽 끝(x=14,z=0)과 문으로 이어짐. 서쪽 계단(10.4)은 그 방 북쪽에 붙음. 2번째 계단은 1f-door-w2 중심(≈15.7)에 정렬. 본관 복도·북쪽 방은 x≥14부터. 6층은 별동 방+짧은 복도(약 24m)로 유지(미확인). 테스트 15→17 통과.
  완료 기준: 1~3이 SVG에 보임 / 방 겹침 없음 / 모든 방 중심에서 중앙현관까지 경로 존재(회색 건물 방 포함, 문 경유) / 테스트 통과.
  아직 미확인(손대지 않음): 3층 이름 없는 방 2개, 6층 길이, 나머지 계단 위치.
  결과·총괄 확인(12/12): 커밋 `f7edd21`, 테스트 17개 통과. 1F SVG에서 별동(회의실·현관(서)·행정실, 행정실이 복도 폭 차지)·서쪽 계단 x=10.4·현관 북쪽 계단 x=15.7 확인. 별동 폭 14m·2~4층 별동 방(이사장실·3층 무명실 1·음악실)·6층 복도 약 24m는 추정.
- [x] **T0-4 평면도 2차 수정 (선생님 확인 반영)** · world-builder(sonnet)
  읽기: 이 항목, T0-3 항목, data/building.json
  선생님 확인 내용(12/12): 행정실을 지나서 나오는 1층 현관(1f-door-w2) **안에** 계단이 있다. T0-3처럼 복도 건너 북쪽에 두지 않는다. / 추가: B1 매점(별동)에는 계단이 없다 → 서쪽 별동 계단은 B1까지 내려가지 않는다(1층~위층만).
  추가2: '복도 없는 별동'은 1층만이다. 2층부터는 별동 구역에도 복도가 그대로 이어진다. 2층 이사장실은 교장실 옆 일반 남쪽 방이고 앞에 복도가 있다 → 2~4층 별동 방(이사장실·3층 무명실·음악실)의 zone:"annex"(복도 없음) 처리를 되돌린다. 5·6층 자기주도학습실은 복도 서쪽 끝 막다른 방(복도가 그 방으로 이어짐)으로 둔다. B1 매점도 복도 서쪽 끝 방으로 유지. 서쪽 계단은 별동(회색 건물) 위치에 그대로.
  추가3: 3층 서쪽 끝 이름 없는 방도 앞에 복도가 있고, 지금처럼 큰 방이 아니다 → 일반 교실보다 작게(소형실 크기) 줄인다.
  추가4: 서쪽 끝(별동) 계단은 남고 쪽 계단이라 1층↔2층만 구현한다. 3층 이상·B1에는 이 계단이 없다.
  할 일: 이 계단을 현관 공간(복도 남쪽) 안으로 옮긴다. 현관 폭은 계단이 들어가게 넓혀도 된다. 2층 이상은 같은 x의 남쪽 줄에 계단실을 둔다(verified=false). 북쪽에 있던 계단 자리는 비우고 북쪽 방 밀림 규칙대로 정리. 테스트 갱신 → SVG 재출력 → 로컬 커밋.
  완료 기준: 1F SVG에서 현관 안에 계단이 보임 / 방 겹침 없음 / 모든 방 중심에서 중앙현관까지 경로 존재 / 테스트 통과.
  결과(12/12): 별동(복도 없음)은 1층만(zone annex). B1 매점·5·6층 자기주도학습실은 zone end = 복도 서쪽 끝 막다른 방. 2~4층 서쪽 방은 일반 남쪽 방(3층 무명실 w 0.7→0.35로 소형). 2번째 계단은 1층 현관 칸 동쪽 끝(현관 w 0.3→0.6, 홀 3.7m+계단 3m, 홀↔계단 문 있음)이고 다른 층은 같은 x(17.7~20.7)의 남쪽 줄 계단실(z 1.5~9, 입구는 복도 쪽). 서쪽 별동 계단(x≈10.4)은 1F↔2F만. 6층은 부분 층이라 가장 서쪽 계단 1개(남쪽 줄 계단)만 연결하도록 규칙 변경, 길이≈23.7m. 테스트 19개 통과.
  총괄 확인(12/12): 커밋 `afed56e`, 테스트 19개 통과. 1F SVG에서 현관 안 계단(x=17.7)·행정실 북쪽 서쪽 계단(x=10.4), 2F SVG에서 이사장실-교장실 앞 복도·서쪽 계단 확인.
- [x] **T0-5 현관 계단 되돌리기 (총괄 해석 오류 수정)** · world-builder(sonnet)
  읽기: 이 항목, T0-3·T0-4 항목
  사유(12/12): T0-4의 '현관 안 계단'은 총괄이 선생님 말을 잘못 해석한 것. 실제는 T0-3대로 도서관 옆 현관(1f-door-w2)에서 북쪽으로 복도를 건너면 바로 계단(복도 북쪽).
  할 일: 이 계단을 모든 층에서 T0-3 위치(복도 북쪽, x=현관 중심)로 되돌리고 현관 폭도 0.3으로 되돌린다. T0-4의 나머지(1층만 별동, 막다른 방, 이사장실·3층 소형실, 서쪽 계단 1↔2층만, B1 매점 계단 없음)는 유지. 테스트 갱신 → SVG 재출력 → 로컬 커밋.
  추가(12/12 선생님): 서쪽 끝(별동) 계단은 아예 없앤다(1·2층 포함 모든 층). T0-4 추가4는 취소.
  완료 기준: 1F SVG에서 현관 바로 북쪽(복도 건너) 계단 / 서쪽 끝 계단 없음 / T0-4 나머지 유지 / 방 겹침 없음 / 모든 방 중심에서 중앙현관까지 경로 / 테스트 통과.
  결과(12/12): 첫 계단을 1f-door-w2 중심 x(≈15.7)의 복도 북쪽으로 복귀, 현관 w 0.3 복귀. 서쪽 별동 계단은 모든 층에서 삭제(xRatio 3개: 현관 정면·0.52·0.97, 6F는 현관 정면 계단 1개만). 남쪽 줄 계단 코드는 일반 기능으로 남기되 data의 south는 비움. T0-4 나머지 유지. 테스트 19개 통과.
  총괄 확인(12/12): 커밋 `49cc73d`, 테스트 19개 통과. 1F SVG에서 현관 맞은편 북쪽 계단(x=15.7)·서쪽 계단 없음, B1 SVG에서 매점(복도 끝 방)에 계단 없음 확인. 층별 계단 x: 15.7·67.6·126.1(6F는 15.7만).

## 1단계 — 혼자 하는 시제품: 3층 한 층 (재미 검증)
- [ ] **T1-0 기준 장면 (look-dev)** · art-director(opus, high)
  읽기: docs/ART.md 전체, SPACES 공통 팔레트·복도·classroom·교무부장님·학생 캐릭터, CONTRACTS 1·6절
  할 일: ART.md 8절의 범위를 고품질·저품질 두 단계로 구현. 필요한 텍스처는 ASSETS.md에 추가하고 총괄이 Codex(HANDOFF)로 생성. 검수는 총괄이 Antigravity에 캡처·문제 목록을 맡기고(최대 3회) art-director가 반영.
  완료 기준: `npm run dev`에서 기준 장면을 걸어 다닐 수 있음 / 스크린샷 5장(tools/out/lookdev/) / 태블릿 고품질 30fps / docs/LICENSES.md 기록.
  ⛳ 선생님 승인: 화면을 직접 보고 "이 느낌으로 간다" → art-director가 docs/STYLE.md 작성(신식 리모델링 공간의 그레이지 톤 재질 프리셋 — 자습실·화장실 — 한 벌 포함, PLANNING_INBOX P-8). **승인 전에는 T1-1 이하를 시작하지 않는다.**
  결과 1차(12/12, art-director): `client/src/art/*` + `lookdev/` 구현, 고·저품질 각 5시점 `tools/out/lookdev/view1~5-{high,low}.png`(캡처 `npx tsx tools/lookdev-shots.ts`). PC 헤드리스 1280×800: 고품질 드로콜 68~166·렌더 삼각형 27~41만(달빛·랜턴 그림자 패스 포함, 장면 자체 약 17만), 저품질 31~91콜, gzip 222KB, 외부 에셋 0. ART_SIGNATURE 1절(교무부장님 호박색 랜턴, 반경 7m, 학생·벽 그림자) 반영 → 기본 자세는 합장 대신 랜턴(합장은 'pray' 상태로 남김). 남은 것: 태블릿 실기 30fps, 텍스처 5장 Codex 생성(ASSETS 텍스처 표, 넣으면 자동 적용), Antigravity 검수, 선생님 승인. 가구는 CC0 모델 대신 코드 저폴리(내려받기 승인 전).
- [x] **T1-0a 기준 장면 캡처 스크립트 (Playwright)** · qa-runner(sonnet) — 선생님 지시로 이 스크립트는 Codex 대신 qa-runner가 작성
  읽기: 이 항목, COLLAB 4-1절, tools/lookdev-shots.ts(시점 정의·접속 방법만)
  할 일: `tools/lookdev-capture.ts`를 Playwright로 작성. dev 서버가 없으면 스스로 띄우고 끝나면 끈다. 고품질·저품질 각 5개 **고정** 시점(lookdev-shots.ts와 같은 위치·각도)을 1280×800으로 찍어 `view{1..5}-{high,low}.png`, 콘솔 에러·드로콜·fps를 `stats.json`에 저장. 출력 폴더 기본값 `tools/out/lookdev/`, `--out <폴더>`로 바꿀 수 있게. 브라우저는 설치된 Chrome(`channel: 'chrome'`)을 써서 브라우저를 따로 내려받지 않는다. playwright는 npm 공식 레지스트리에서 루트 devDependency로. 동작이 확인되면 lookdev-shots.ts를 지운다.
  주의: Antigravity가 H-3에서 `tools/out/lookdev/`의 기존 10장을 읽는 중이다 → **시험 실행은 `--out tools/out/lookdev-test`로만**, 기존 이미지를 덮어쓰지 않는다. 커밋하지 않는다(T1-0 묶음으로 나중에).
  완료 기준: 명령 한 번으로 10장+stats.json 생성 / 두 번 돌려도 같은 시점(카메라 값 동일) / 콘솔 에러 기록 / 끝난 뒤 5173·8787 포트에 남는 프로세스 없음.
  결과·총괄 확인(12/12): `npx tsx tools/lookdev-capture.ts [--out 폴더] [--url] [--tiers] [--views]`(약 50초, `?view=N&q=tier&shot=1` 고정 시점, Chrome channel, 클라만 띄우고 끔). 2회 카메라 값 일치, 기존 10장 보존, 포트 정리 확인. playwright ^1.66.0 devDependency, lookdev-shots.ts 삭제. 콘솔 에러 1건 = favicon 404(T1-0b에서 처리).
- [x] **T1-0b 검수 1회차·바뀐 문서 반영** · art-director(opus, high)
  읽기: docs/reviews/2026-12-12-lookdev-r1.md, docs/ART_SIGNATURE.md 전체, STORY 3·5절(v0.2), data/lines.json·notes.json(기준 장면에 쓰는 부분만), COLLAB 4-1·4-2절, TASKS T4-5·T5-3a
  할 일: ① 리뷰 문제 반영 ② ART_SIGNATURE.md를 기준 장면에 반영하고 ART.md에 통합(ART_SIGNATURE.md 맨 위에 통합된 ART.md 절 번호 표시). 특히 1절(교무부장님의 호박색 랜턴, 모퉁이에서 빛이 먼저 오는 연출)이 5개 고정 시점 중 하나에서 보이게 ③ 캐릭터 연출은 STORY v0.2 3·5절을 따른다 ④ 장면에 대사·쪽지 글이 나오면 바뀐 lines.json·notes.json을 쓴다(문장은 고치지 않음, 한국어 문장 검수는 COLLAB 4-2) ⑤ 시점을 바꾸면 `tools/lookdev-capture.ts`가 그대로 찍을 수 있게 시점 정의를 맞춘다. ⑥ (선생님 12/12) 교실의 복도 반대편 벽에는 창문이 있어야 한다. 창밖으로는 반포동의 재건축된 고층 아파트 단지들이 보인다(밤: 불 켜진 창이 점점이 있는 실루엣, 실제 단지명·브랜드 로고 금지). 창밖 배경 그림이 필요하면 ASSETS.md에 추가 → 총괄이 Codex로 생성. ⑦ favicon 404(콘솔 에러 0을 위해 client에 favicon 추가), ART.md의 옛 캡처 명령 `lookdev-shots.ts` → `lookdev-capture.ts`로 고침.
  완료 기준: 리뷰 파일 아래에 문제마다 반영/보류(이유) 표시 / ART_SIGNATURE 1절이 보이는 고정 시점 있음 / ART.md 통합 / `npm test`·typecheck 통과 / 커밋하지 않음.
  결과(12/12, art-director): 리뷰 33건 모두 반영(리뷰 파일 아래 표). 시점 4 = 모퉁이에서 빛이 먼저 오는 장면(ART 3-1절), 시점 5 = 랜턴 들고 교실 들여다보기 + 입 막고 숨은 학생. ART_SIGNATURE → ART 3-1~3-6·7·9절 통합. 창밖 반포 고층 아파트(코드, 그림 불필요), favicon.svg, 콘솔 에러 0. 고품질 116~184콜, 저품질 54~95콜. typecheck·test 19개·build 통과, 커밋 안 함. 남은 것: ART 3-3절(달 이동)은 T1-1 이후.
  총괄 확인(12/12): `npx tsx tools/lookdev-capture.ts`로 다시 찍음 → 10장, 콘솔 에러 0, 저품질 드로콜 54~95(한계 150 이내), 헤드리스 PC 59.9~60fps. view4-high에서 계단실 입구로 호박색 빛이 먼저 번지는 장면, view5-high에서 랜턴 든 교무부장님·숨은 학생·교실 창 확인. 태블릿 실기 30fps 미확인, 커밋 안 함. 검수 1/3회 사용.
- [x] **T1-0c 브라우저 확대·축소 막기 (선생님 실기 테스트에서 발견)** · client-dev(sonnet)
  읽기: 이 항목, client/index.html, client/src/art/lookdev/controls.ts·hud.css(입력·HUD 부분만)
  증상(12/12): 웹으로 접속해 조작하면 페이지 자체가 확대·축소된다. viewport의 user-scalable=no와 canvas touch-action:none은 이미 있음 → iPad Safari는 user-scalable=no를 무시하고, 핀치·두 번 탭·트랙패드 핀치(ctrl+wheel)는 HUD·body 위에서 여전히 확대된다.
  할 일: html·body·HUD(조이스틱 포함)에 touch-action:none·overscroll-behavior:none, iOS gesturestart/gesturechange/gestureend preventDefault, ctrl+wheel과 dblclick 확대 막기(passive:false), Ctrl +/-/0 키 확대 막기. 게임 조작(조이스틱·드래그 시점·버튼·포인터 잠금)은 그대로 동작해야 한다. 커밋하지 않는다(다음 검수 회차 커밋에 포함).
  완료 기준: Playwright(hasTouch, 1280×800)에서 두 번 탭·ctrl+wheel 후 `visualViewport.scale`이 1 그대로 / 조이스틱·드래그로 카메라가 움직임 / typecheck·테스트 통과 / 콘솔 에러 0.
  결과(12/12, client-dev): client/src/ui/noZoom.ts 신설(gesture*·dblclick·ctrl+wheel·Ctrl+/-/0·다중터치 touchmove 차단, passive:false), main.ts에서 import, index.html에 html·body·* touch-action:none·overscroll-behavior:none. Playwright(hasTouch 1280×800): 두 번 탭·ctrl+wheel·Ctrl+= 후 scale=1, 터치 드래그로 화면 변화, 콘솔 에러 0, typecheck·test 19개 통과. 커밋 안 함.
  총괄 확인(12/12): main.ts에서 ui/noZoom 불러옴, typecheck·테스트 19개 통과. 실기기(iPad Safari)는 선생님 확인 필요. 커밋은 다음 검수 회차에.
- [x] **T1-0d 창밖 풍경 바로잡기 (선생님 확인 12/12)** · art-director(opus, high)
  읽기: 이 항목, T1-0b ⑥, SPACES의 classroom·복도 절
  사실(선생님이 지도·거리 사진으로 설명. 사진은 저장소에 넣지 않음):
  - 교실 창(복도 반대편 벽) 밖 = 학교 인조잔디 운동장(녹색 인조잔디, 흰 라인, 가장자리 펜스). T1-0b ⑥의 '교실 창밖 아파트'는 총괄이 잘못 전달한 것 → 운동장으로 바꾼다.
  - 복도 쪽 창 밖 = 도로 건너편의 재건축 고층 아파트 단지와 반포중학교. 아파트는 30층 넘는 가는 타워 여러 동, 짙은 회색·검정 외벽에 구리·청동색 가로 발코니 띠, 평평한 옥상, 높이가 들쭉날쭉. 반포중은 4~5층 낮은 크림색 학교 건물에 큰 유리창, 앞에 펜스. 밤 장면이라 아파트는 불 켜진 창이 점점이 있는 실루엣. 단지명·브랜드 로고·학교 간판 글자는 넣지 않는다.
  할 일: 기준 장면에 반영(복도 창밖이 5개 고정 시점 중 하나에서 보이게), SPACES.md의 해당 공간 설명에 창밖 사실을 적는다. ART 10절 성능 한계 유지. 커밋하지 않는다.
  완료 기준: `npx tsx tools/lookdev-capture.ts` 10장에서 교실 창밖 운동장, 복도 창밖 아파트·학교 확인 / 콘솔 에러 0 / 드로콜 한계 이내 / typecheck·테스트 통과.
  결과(12/12, art-director): 창밖을 `client/src/art/lookdev/exterior.ts`로 분리. 교실 창(남) = 인조잔디 운동장(흰 라인·골대·철망 펜스·스탠드), 복도 창(북: 계단실 옆 큰 창 + 사물함 위 띠창) = 도로 건너 반포중(크림색 5층·큰 유리창·펜스) + 고층 아파트(짙은 외벽·청동 발코니 띠·불 켜진 창). 시점 4를 계단실 서쪽으로 옮겨 빛 + 복도 창밖이 한 화면에. 창밖 6드로콜·2.3만 삼각형, 장면 21.5만. 고품질 89~163콜, 저품질 39~73콜, 콘솔 에러 0, typecheck·test 19개 통과, 커밋 안 함. SPACES 복도·classroom·외부 절, ART 8절 고침. 참고: SPACES v0.2의 '복도에 사물함 없음·흰 벽·돌출 팻말·복도 쪽 미닫이 창'은 아직 기준 장면에 반영 전.
  총괄 확인(12/12): `npx tsx tools/lookdev-capture.ts` 재캡처 10장, 콘솔 에러 0, 드로콜 고품질 89~162·저품질 39~73. view3-high 교실 창밖 인조잔디 운동장·펜스, view4-high 복도 창밖 불 켜진 아파트 실루엣 확인. T1-0c와 함께 커밋.
- [x] **T1-0e 기준 장면 2회차 (PLANNING_INBOX P-6·P-7)** · art-director(opus, high)
  읽기: docs/PLANNING_INBOX.md의 P-6·P-7 전문, SPACES v0.2의 복도·wc·classroom(사물함) 절, ART.md의 따뜻한 빛 규칙(ART_SIGNATURE 1절 통합분)
  할 일: P-6 1~6을 적힌 우선순위대로 고치고 P-7 1~4를 함께 반영한다. 팻말·문·창·화장실은 각각 독립 부품(프리팹)으로 만든다. 복도 사물함이 빠지면서 바뀌는 복도 창은 P-7 3의 복도 쪽 미닫이 창으로 다시 잡는다(창밖은 T1-0d 그대로, 여유 있으면 P-10의 주차장·도로를 아파트 앞에). 시점이 바뀌면 `tools/lookdev-capture.ts` 시점 정의도 맞춘다. 커밋하지 않는다. P-6 '잘된 점'은 유지한다.
  완료 기준: 어떤 시점에서도 톱니 그림자 없음(랜턴 근접 포함) / 손전등 차가운 흰색 / 어두운 곳도 순수 검정 없이 형태가 읽히고 바닥에 창틀 달빛 / 교무부장님 외형 P-6 4 / 1.2m 안으로 카메라 접근 불가 / 세로 화면 안내·HUD 겹침 해결 / 화장실 안으로 들어갈 수 있음 / 콘솔 에러 0 / ART 10절 성능 한계 / typecheck·테스트 통과.
  이후 순서: 총괄 캡처 → Antigravity H-4(검수 2회차) → art-director 반영 → 캡처 → 커밋 → 선생님께 보이고 멈춤.
  결과(12/12, art-director): P-6 1 랜턴 점광 그림자 제거(바닥 번짐·접지 그림자로 대체), 2 손전등 #DCE6FF·penumbra 1.0, 3 남색 반구광·바닥광·암부 들어올림으로 고품질 6시점 검정(<8) 0%·저품질 ≤2.2%, 교실 바닥 창틀 달빛, 창밖에 주차장·가까운 소나무·벽돌 돌출부 층 추가, 4 상투 제거·옆 가르마 머리·진회색 재킷·흰 이너·합장, 캐릭터 직접광 상한, 5 얼굴을 머리 표면에 감음 + 1.2m 접근 불가, 6 세로 화면 안내·타이머 오른쪽. P-7: 돌출 팻말·복도 쪽 미닫이 창·엘리베이터 주황 벽·교실 뒷벽 나무 사물함·신식 화장실(들어갈 수 있음)을 `client/src/art/prefabs.ts` 부품으로. 시점 6(화장실) 추가, 캡처 기본 6시점 12장. 장면 24.1만 삼각형(창밖 3.1만), 고품질 69~135콜·저품질 31~81콜, 콘솔 에러 0, typecheck·eslint·test 19개 통과, 커밋 안 함. ART 3-1·4·6·8절 고침.
  총괄 확인(12/12): 재캡처 12장 콘솔 에러 0, 드로콜 고품질 69~135·저품질 31~81, typecheck·테스트 19 통과. Antigravity H-4 판정 P-6·P-7 9건 중 8 해결.
- [x] **T1-0f 검수 2회차 반영** · art-director(opus, high)
  읽기: docs/reviews/2026-12-12-lookdev-r2.md
  할 일: r2의 '남음'(P-6 3: 창밖 달, view3 운동장 뒤 납작한 띠)과 새 문제 24행을 반영한다(화장실 수납장 z-fighting·안내문 창틀 겹침, 교무부장님 근접 라펠·턱 하얗게 타는 문제, view5 숨은 학생 자세·앞머리, 복도 끝 안개가 안 먹은 밝은 사각형 등). 리뷰 파일 아래에 행마다 반영/보류(이유)를 적는다. 시점이 바뀌면 lookdev-capture.ts도 맞춘다. 커밋하지 않는다.
  완료 기준: r2 모든 행 반영/보류 표시 / 콘솔 에러 0 / ART 10절 성능 한계 / typecheck·테스트 통과.
  결과(12/12, art-director): r2 24행 중 23행 반영·1행 일부 보류(view2 달: 달은 하나라 view3 창에 둠), 리뷰 파일 3절에 행별 기록. 달·동남쪽 주택가·지평선 안개, 복도 끝 막음, 화장실 선반·조명·거울·칸 문·소품, 교무부장님 라펠·빛 상한, 숨기 자세·앞머리, 창밖 반포중·가로등 번짐, 저품질 분필·접지 그림자. 고품질 70~136콜·저품질 32~82콜, 장면 25.2만 삼각형, 콘솔 에러 0, typecheck·eslint·test 19개 통과, 커밋 안 함.
  총괄 확인(12/12): 재캡처 12장 콘솔 에러 0, 드로콜 고품질 70~136·저품질 32~82, typecheck·테스트 19 통과. view1·3·5·6 직접 확인(창밖 달·운동장, 돌출 팻말, 교무부장님 새 외형, 화장실). r2 24행 중 23 반영·1 보류.
- [ ] **T1-1 3층 월드** · world-builder(sonnet) — 읽기에 docs/STYLE.md 추가, 화면 표현은 STYLE.md를 그대로 복제(새 화풍 금지)
  읽기: SPACES 공통 팔레트·복도·classroom·wc, CONTRACTS 1절(world 인터페이스)
  완료 기준: 3층 복도+교실 15개+화장실이 밤 조명으로 보임. 교실 가구 InstancedMesh. 드로콜 ≤150.
- [ ] **T1-2 플레이어 조작** · client-dev(sonnet)
  읽기: GDD 4·8절, constants PLAYER, CONTRACTS 1절
  완료 기준: 터치(조이스틱+드래그)와 키보드(WASD+마우스) 이동, 벽 충돌(layout.walls), 문 통과, 달리기 스태미나, 웅크리기, 숨기 지점 상호작용. 벽 끼임 없음.
- [ ] **T1-3 추격자 두뇌 (로컬)** · server-dev(opus)
  읽기: GDD 5절, constants CHASER, ARCHITECTURE 3절(nav)·5절, STORY '왜 이 구조인가'
  할 일: `server/src/chaser.ts`를 순수 함수형(입력: layout, 플레이어들, dt → 출력: 새 상태)으로 작성. 1단계에서는 클라가 같은 코드를 로컬로 돌린다(서버 없이).
  완료 기준: 4개 상태 전이 단위 테스트 / 벽 뒤는 못 봄 / 달리기 소리에 반응 / 같은 대상 20초 추격 후 포기 / 시뮬 1000틱 동안 벽에 끼지 않음.
- [ ] **T1-4 추격자 표시·소리·잡힘 연출** · client-dev(sonnet) — 캐릭터 모델·애니메이션은 T1-0 결과를 사용, 읽기에 docs/STYLE.md 추가
  읽기: SPACES 교무부장님, STORY B1·B2, data/lines.json
  완료 기준: 캐릭터 모델+상태 아이콘, 구두 소리 거리 감쇠, 잡힘 컷(코코아) 후 재시작.
- [ ] **T1-5 1단계 점검** · qa-runner(sonnet) → 문제는 integrator(opus)
  완료 기준: Playwright로 60초 자동 이동 중 콘솔 에러 0, 평균 fps 기록. 태블릿 실기 테스트 체크리스트를 선생님께 전달.
  ⛳ 선생님 확인: "쫓기는 게 재미있는가? 따돌릴 수 있는가? 속도·시야 값 조정" → constants 수정 후 다음 단계.

## 2단계 — 멀티플레이 (미니PC 서버)
- [ ] **T2-1 서버 방·접속·로비** · server-dev(opus)
  읽기: ARCHITECTURE 4·5절, protocol.ts 전체, CONTRACTS 3·4절
  완료 기준: 방 생성/입장/조 선택/재접속(token) / 봇 30개(tools/bots.ts)가 접속해 10분간 pose 전송 시 틱 ≤5ms, 메모리 안정.
- [ ] **T2-2 클라 네트워크·보간·로비 UI·교사 화면** · server-dev(net/) + client-dev(ui/)
  읽기: CONTRACTS 1·3절, GDD 2·3절
  완료 기준: 탭 2개로 서로 보이고 부드럽게 움직임. 교사 화면에서 시작/일시정지/종료, 순위표.
- [ ] **T2-3 서버 추격자·잡힘·구출 + 배포** · server-dev(opus)
  읽기: GDD 4·5절, ARCHITECTURE 8절
  할 일: T1-3 코드를 서버 루프에 연결, 잡힘/구출/졸음 판정. 미니PC 자동 시작 스크립트와 터널 설정 문서(docs/DEPLOY.md), GitHub Pages 배포 워크플로.
  완료 기준: 외부망(휴대폰 데이터)에서 Pages 주소로 접속해 2명이 함께 쫓김. 
  ⛳ 선생님 확인: 학교 와이파이 + 학교 태블릿 3대로 접속 테스트. 막히면 대안(교실 노트북 서버) 전환.

## 3단계 — 건물 전체
- [ ] **T3-0 반층 공간·편복도 구조 (PLANNING_INBOX P-10, 설계 변경)** · integrator(opus) — T3-1 전에
  읽기: docs/PLANNING_INBOX.md P-10 전문, SPACES 맨 위 '대지와 건물 배치', shared/types.ts, data/building.json, shared/layout.ts, CONTRACTS(관심 영역 부분)
  할 일: ① 반층 방 표현을 types.ts에 추가(예: `FloorDef.mezzanines`) ② building.json에 2.5층 급식실·3.5층 급식실·4.5층 강당(각 31×20m, 본관 북쪽 별도 건물, 층계참 쪽 남벽에 문 2개) — P-9의 '건물 데이터에 넣지 않음'은 P-10이 대체 ③ layout.ts가 층계참 높이(아래층 + 1.8m)에 방을 만들고 nav 그래프를 계단 중간 노드에 연결 ④ 편복도: 복도 북쪽 벽 = 창이 있는 외벽, 북쪽 방은 지정된 위치에만 돌출 ⑤ 본관 서쪽 끝(세화고 쪽)은 잠긴 연결문 ⑥ 서버 '같은 층' 관심 영역에서 반층 처리 결정(제안: 아래층 소속) → CONTRACTS에 기록 ⑦ 평면도 SVG에 반층 표시, 계약 변경 기록.
  해석(총괄): P-10의 '서쪽 계단'은 T0-5에서 별동 계단을 없앤 뒤 남은 가장 서쪽 계단(1층 도서관 옆 현관 맞은편, x≈15.7)으로 본다. 다르면 선생님 확인.
  완료 기준: 반층 세 방이 SVG에 보임 / 모든 방(반층 포함) 중심에서 중앙현관까지 경로 / 북쪽 벽 창 처리 / 기존 테스트 + 반층 테스트 통과 / 계약 변경 기록.
- [ ] **T3-1 전 층 월드 + 계단** · world-builder(sonnet) — 읽기: SPACES 전체(v0.2: study A형=6층·B형, av, cafeteria, hall — P-8·P-9), ARCHITECTURE 3절 4항, T3-0 결과
- [ ] **T3-2 층간 추격·방송 유인·보조 순찰자** · server-dev(opus) — 읽기: GDD 5절
- [ ] **T3-3 미니맵·층 표시·조원 위치** · client-dev(sonnet)
  완료 기준(단계): 5층에서 지하까지 걸어 내려갈 수 있고, 추격자가 층을 넘어 쫓아옴. 봇 30 + 사람 2로 15분 무사고.

## 4단계 — 퍼즐과 스토리
- [ ] **T4-1 서버 퍼즐 엔진 4종 + 열쇠·점수·탈출** · server-dev(opus) — 읽기: ARCHITECTURE 7절, CONTRACTS 4절, types PuzzleDef, data/puzzles.json
- [ ] **T4-2 퍼즐 UI 4종 + 쪽지 뷰어 + 소품 상호작용** · client-dev(sonnet) — 읽기: CONTRACTS 3절 5번, SPACES 해당 방
- [ ] **T4-3 스토리 연출 B0~B7, 체크리스트 결과 화면, 에필로그, 엔딩 분기** · client-dev(sonnet) + art-director(opus) — 읽기: STORY 전체, ART_SIGNATURE 4·5절
- [ ] **T4-4 콘텐츠 확장** · content-writer(sonnet) — 읽기: data/*.json의 _note, STORY 쪽지 절
  할 일: 퍼즐 variants 6개씩, quiz 120문항, lines 배열 8~10개씩. 
  완료 기준: `tools/validate-data.ts` 통과(스키마, 정답 인덱스 범위, 중복 id 없음). 퀴즈 정답은 integrator가 무작위 20문항 검수.
  ⛳ 선생님 확인: 한 조(4명)로 처음부터 끝까지 플레이. 소요 시간·난이도·퀴즈 내용 검수.

- [ ] **T4-5 한국어 문장 검수** · Antigravity (COLLAB 4-2절, T4-4 직후) — 퀴즈·퍼즐 문구는 직접 수정, 대사·쪽지는 제안 표만. 총괄이 제안을 STORY 3절 기준으로 채택 여부 결정.

## 5단계 — 마감
- [ ] **T5-0 이미지 에셋 생성** (Codex CLI, docs/ASSETS.md 목록) · client-dev — 4단계 T4-3 전에 title·cocoa·ending·note-paper 먼저
- [ ] **T5-1 소리 전체**(발소리, 방송 차임, 배경음) · client-dev
- [ ] **T5-2a 전 층 아트 패스** · art-director(opus) — 읽기에 SPACES v0.2 study·av·cafeteria·hall 포함(P-8·P-9) — 퍼즐 무대 10곳을 기준 장면 수준으로 끌어올림, 방마다 이야기 소품, Antigravity 화면 검수 1회
- [ ] **T5-2 연출 다듬기**(전환, 파티클, 손전등, 튜토리얼 힌트) · client-dev
- [ ] **T5-3 성능·안정화**(저사양 태블릿 프로파일, 재접속, 30명 30분 부하) · integrator(opus) + qa-runner
- [ ] **T5-3a 한국어 문장 최종 검수** (UI 문구·교사용 안내 포함) · Antigravity
- [ ] **T5-4 교사용 운영 안내 1쪽**(docs/TEACHER_GUIDE.md) · content-writer
  ⛳ 최종: 실제 한 반 리허설.

## 선생님이 해 주실 일 (코드 밖)
- [ ] 교무부장님께 캐릭터·얼굴 그림 사용 허락 받기 (공개 저장소에 올라간다는 점 포함) → 허락 후 `client/public/private/chaser-face.png` 처리 방식 결정
- [ ] 계단·복도·지하 실험실·현관 사진 직접 촬영 (SPACES의 (확인) 항목)
- [ ] T0-2 평면도 SVG 확인, 실제와 다른 점 알려주기
- [ ] 설치 중 관리자 권한 창이 뜨면 승인, `gh auth login`의 브라우저 로그인 1회 (설치 자체는 T0-0에서 총괄이 터미널로 함)

## 계약 변경 기록
(날짜 · 무엇을 · 왜)
- 12/12 · shared/package.json 추가(`@sehwa/shared`, exports `./*` → `./*.ts`), shared/constants.test.ts 추가 · client·server가 같은 경로로 shared를 import하도록 (CONTRACTS 2절)
- 12/12 · shared/constants.ts에 `LAYOUT` 추가(문·계단·길찾기 노드 치수), eslint에 tools/**/*.ts node 전역 허용 · layout.ts 숫자를 상수 파일에 두기 위해
- 12/12 · shared/types.ts: RoomDef.zone, BuildingDef.annex·stairs.alignToRoom, RoomLayout.annex 추가(모두 optional) · 서쪽 별동 표현. layout.ts에 annexEdge() 추가, floorExtent()는 벽 기준으로 변경
- 12/12 · shared/types.ts: RoomDef.zone에 'end', stairs.south·floors, RoomLayout.deadEnd 추가(optional). FloorLayout.stairs의 Rect는 z0>0이면 남쪽 줄 계단(입구 z0 쪽=복도 쪽 벽), z1<0이면 북쪽 줄(입구 z1 쪽). constants LAYOUT.ROOM_UNIT_W 추가. 6F 부분 층 연결 계단 2개→1개
- 12/12 · 화면 캡처 담당을 Antigravity → 총괄/qa-runner(Playwright `tools/lookdev-capture.ts`)로 옮기고, Antigravity는 명령 없이 이미지만 읽고 검수(COLLAB 4-1·5절) · agy 비대화형 실행이 명령 권한을 받을 수 없어서(선생님 결정)
