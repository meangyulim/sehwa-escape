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
- [x] **T1-0 기준 장면 (look-dev)** · art-director(opus, high)
  읽기: docs/ART.md 전체, SPACES 공통 팔레트·복도·classroom·교무부장님·학생 캐릭터, CONTRACTS 1·6절
  할 일: ART.md 8절의 범위를 고품질·저품질 두 단계로 구현. 필요한 텍스처는 ASSETS.md에 추가하고 총괄이 Codex(HANDOFF)로 생성. 검수는 총괄이 Antigravity에 캡처·문제 목록을 맡기고(최대 3회) art-director가 반영.
  완료 기준: `npm run dev`에서 기준 장면을 걸어 다닐 수 있음 / 스크린샷 5장(tools/out/lookdev/) / 태블릿 고품질 30fps / docs/LICENSES.md 기록.
  ⛳ 선생님 승인: 화면을 직접 보고 "이 느낌으로 간다" → art-director가 docs/STYLE.md 작성(신식 리모델링 공간의 그레이지 톤 재질 프리셋 — 자습실·화장실 — 한 벌 포함, PLANNING_INBOX P-8; 편복도 북쪽 창으로 들어오는 도로·아파트 불빛을 조명 프리셋에 포함, P-11 ④). **승인 전에는 T1-1 이하를 시작하지 않는다.**
  ✅ 선생님 승인(12/12, P-17): 밤의 조명·색·재질·UI 모양을 승인(2회차 캡처 기준, 커밋 9edcc0e). 남은 것은 작은 작업으로 떼어 낸다: 얼굴 T1-0i, 화장실·학생 얼굴 T1-0k, 낮 프리셋 T1-0j. Antigravity 화면 검수는 이후 단계 끝에 1회만.
- [x] **T1-0s STYLE.md 작성 (P-17 ①)** · art-director(opus, high) — 지금 기준 장면 상태 그대로 docs/STYLE.md 1쪽: 수치와 프리셋 이름만(조명 프리셋, 팔레트, 재질, 후처리, 품질 단계, UI 모양, 성능 한계와 측정 방식). 위 ⛳ 줄의 그레이지 재질 프리셋(P-8)과 편복도 북쪽 창 불빛(P-11 ④) 포함. docs/STYLE.md만 쓰고 코드·다른 문서는 고치지 않는다. 커밋하지 않는다.
  결과(12/12): docs/STYLE.md — 조명 프리셋 7개·막 전환, 랜턴·손전등, 팔레트, 재질 키(greige 포함), 후처리, 품질 2단계, UI, 성능 한계·측정 방식. 북쪽 창 바닥 반사 `northWindow`는 값만, T1-1에서 배치. 주의: 고품질 삼각형 31만~42만(한계 30만 초과, T1-1에서 줄임), 태블릿 30fps 실측 전. 총괄 확인: 파일 존재·코드 외 변경 없음.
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
- [x] **T1-0i 교무부장님 얼굴 캐릭터화 (PLANNING_INBOX P-16, 최우선)** · art-director(opus, high)
  읽기: docs/SPACES.md '교무부장님 캐릭터' v0.3 전체, PLANNING_INBOX P-16, `client/public/private/chaser-ref.png`(특징 읽기용으로만)
  할 일: ① characters.ts에서 `img/chaser-face.webp` 사용을 없앤다(파일은 총괄이 private로 옮김. 코드 어디에서도 private 이미지를 불러오지 않는다). ② SPACES v0.3의 특징 다섯 가지(옆 가르마 볼륨 커트 — 덩어리 3~4개, 가로로 긴 타원형 얇은 검은 테 안경 — 실제 3D 테, 부드럽게 처진 작은 눈·가는 눈썹·잔잔한 장밋빛 미소·옅은 홍조, 둥근 달걀형, 차림)를 학생 캐릭터와 같은 화풍으로 다시 만든다. 눈·눈썹·입·홍조는 얼굴 앞면에 감기는 단순한 평면 그림(캔버스·SVG)으로, 사진풍·그라디언트 음영은 쓰지 않는다. 표정 3종(기본 미소 / 살짝 놀람 / 눈웃음)과 전환 방법. ③ 캡처 두 장: 1.5m 근접 정면(`chaser-close-high.png`)과 10m 거리 복도(`chaser-10m-high.png`). capture 스크립트에 넣는다. 커밋하지 않는다.
  완료 기준: 10m 실루엣만으로 교무부장님임을 알 수 있음(머리 볼륨 + 안경 + 재킷 + 랜턴) / 1.5m 근접에서 경계가 깨지지 않음 / 번들에 private 이미지 없음(`npm run build` 결과 dist에 chaser-face·chaser-ref 없음) / 콘솔 에러 0 / typecheck·테스트 통과.
  결과(12/12): 이미지 불러오기 제거(코드에 private 경로 없음, vite 빌드가 dist/private를 지워 dist에 chaser 파일 없음). 머리 덩어리 4개+밝은 가닥 2줄, 가로 타원 얇은 3D 안경+렌즈, 달걀형 얼굴, 캔버스 평면 얼굴(표정 smile/surprised/eyesmile + 깜빡임, setState 자동·setExpression). view 7·8 추가, 캡처 chaser-close-high·chaser-10m-high. 콘솔 에러 0, 드로콜 high ≤139·low ≤84, 장면 삼각형 25.1만(교무부장님 4.1만), typecheck·lint·test 통과. 함께 남은 T1-0g 작업분: 교실 24석(짝 3줄×4행, 통로 0.91~0.93m, 의자 밀어 넣음, 자동 걷기 통과)과 사모님 차림.
  총괄 확인(12/12): chaser-close-high·chaser-10m-high 직접 확인(평면 그림 얼굴·가로 타원 안경·가르마 볼륨, 10m 실루엣 식별). `npm run build` 후 dist에 chaser·private 파일 없음(vite dropPrivate). 테스트 19 통과. typecheck는 동시 진행 중인 T1-1a의 shared 변경 때문에 그 작업 후 다시 확인. 교실 24석은 2인 짝 3줄×4행·통로 0.91m로 Q-5(4×6·1.0m)와 다름 → 실제 3층은 T1-1a·T1-1이 Q-5대로.
- [x] **T1-0g 선생님 피드백 3차 (12/12)** · art-director(opus, high) — 12/12 P-17로 기준 장면을 닫으며 해체: ① 교실 24석 → T1-1a·T1-1, ② 점프 → T1-2, ③ 교무부장님 → T1-0i, ④ 창밖(지도 기준 북·남 풍경) → T1-1(3층 창밖), ⑤ 엘리베이터 위치 → T1-1·T3-0. 작업 중이던 코드 변경은 T1-0i 결과와 함께 확인 후 커밋.
  읽기: 이 항목, SPACES의 classroom·외부 절, GDD 5절 외형 한 줄(바꾸지 않음), shared/constants.ts PLAYER
  ① 교실 책상 간격: 지금(5열×6행, 통로 0.6m)은 플레이어(반지름 0.3m)가 사이를 못 지나간다. 의자를 뺀 상태에서도 모든 세로 통로와 앞뒤 줄 사이를 걸어서 지나갈 수 있게, 통로 폭을 실제로 0.9m 이상 비게 한다. 교실에 안 들어가면 책상 수를 줄인다(24~30석). SPACES classroom 줄도 같이 고친다. (12/12 기획실 Q-5 확정: 24석 = 4열×6행, 통로 3개 각 1.0m 이상, GDD 0절. 다음 위임 T1-0h에서 맞춘다.)
  ② 점프(기준 장면 시험용): Space 키와 터치 버튼 '점프'. 높이는 약 0.45m로 바닥 물건은 넘지만 책상(0.75m) 위로는 못 올라간다. 착지는 부드럽게, 웅크리기 중에는 점프할 수 없다. 버튼이 캐릭터를 가리지 않게 기존 3버튼과 배치한다. 실제 게임 조작(T1-2)에 넣을지는 기획실 결정 사항이라 GDD는 고치지 않는다.
  ③ 교무부장님 (12/12 갱신: 참고 그림 도착). 그림은 `client/public/private/chaser-ref.png`에 있고, 폰 캡처라 위아래 검은 띠가 있다. 커밋 금지 폴더다.
   - 그림의 특징: 짙은 갈색 짧은 머리, 밝은 갈색 하이라이트. 가르마는 그림 오른쪽(본인 왼쪽)이고, 앞머리가 이마 위로 볼륨 있게 넘어가 반대편으로 흐른다. 옆머리는 귀를 반쯤 덮고 뒷목은 짧다. 얼굴은 동그랗고 부드럽게 웃는 입에 장밋빛 입술이다. 안경은 얇은 검정 테의 둥근 타원형이고, 진주 드롭 귀걸이를 했다. 옷은 노치드 라펠의 진회색(남색 기운) 테일러드 재킷, 흰 라운드넥 이너, 가슴 앞 합장이다.
   - (12/12 P-16으로 대체) 참고 그림을 잘라 얼굴에 붙이는 방식은 쓰지 않는다. 그림은 특징을 읽는 용도로만 쓰고, 원본과 잘라 낸 이미지(`chaser-ref.png`, `chaser-face.webp`)는 `client/public/private/`에만 둔다. 게임 번들과 저장소에는 넣지 않는다. 얼굴은 T1-0i에서 캐릭터화한다.
   - 할 일: (가) 머리 모양·가르마·안경 모양·얼굴 인상을 그림에 맞춘다. GDD 5절대로 얼굴을 이 그림에서 잘라 낸 일러스트로 쓸 수 있으면 쓴다. 잘라 낸 파일도 private 폴더에 두고, 파일이 없으면 지금의 절차 생성 얼굴로 돌아가게 해서 private 없이도 빌드·배포가 깨지지 않아야 한다. (나) 50대 사모님 느낌: 재킷은 그림처럼 노치드 라펠 테일러드로 두고, 몸에 부드럽게 맞는 선, 은은한 직물 질감, 진주 목걸이, 작은 브로치, 무릎 아래 A라인 치마, 살색 스타킹, 굽 낮은 구두를 더한다. 2.5등신의 귀여운 비례는 유지한다. (앞서 적은 '깃 없는 트위드' 예시는 그림과 달라 취소한다.)
  ④ 창밖 풍경을 지도 기준으로 다시 짠다. 총괄이 카카오맵 위성 사진과 2026년 6월 로드뷰로 확인한 사실이고, 글로만 옮겼으며 사진은 저장소에 넣지 않았다. 고유명사·간판·로고는 화면에 넣지 않는다.
   - 북쪽(복도 창): 바로 앞은 학교 담장(초록·흰 세로 줄무늬 높은 펜스와 가로수). 그 너머 6차선 도로(중앙분리대, 흰 LED 가로등, 둥근 수관의 가로수 한 줄, 철제 난간). 길 건너 서쪽 앞은 낮은 초등학교 건물과 작은 운동장. 북서쪽은 공사가 끝나 새로 지어진 반포중학교(4~5층 크림색 학교, 큰 유리창, 앞 펜스)와 새 단지(선생님 정정 12/12: 공사장·타워크레인은 없다. 로드뷰 사진이 공사 중일 때 찍힌 것). 북동쪽은 완공된 고층 아파트(30층 이상의 가는 탑 여러 동, 짙은 회색·연회색 세로 띠, 평평한 옥상, 높이가 들쭉날쭉, 불 켜진 창이 띄엄띄엄). 반포중은 지금 모양을 유지하되 위치는 북서쪽 길 건너로 맞춘다.
   - 남쪽(교실 창): 우리 학교 인조잔디 운동장(지금 것 유지). 그 너머 구립 종합운동장(붉은 400m 트랙과 초록 잔디, 동쪽에 테니스·배드민턴 코트, 큰 나무 줄). 더 멀리 작은 하천을 따라 나무 줄. 지평선은 낮은 주택가와 숲 덮인 낮은 언덕 능선. 남동쪽에 20~30층 아파트 몇 동, 남서쪽 멀리 새로 지은 고층 아파트 단지(공사장 아님).
   - 동쪽: 붙어 있는 여중 건물(낮은 학교 건물과 회색 지붕 체육관). 그 뒤 지하철역 주변 고층 아파트(밝은 색).
   - 서쪽: 붙어 있는 남고 건물(크림·베이지 5층, 평평한 옥상, 벽돌 기둥 정문과 검은 철문).
   - 색 규칙: 가로등과 창 불빛은 차가운 흰색·연노랑 점으로 둔다. 큰 따뜻한 빛은 쓰지 않는다(ART_SIGNATURE 1절).
  ⑤ 엘리베이터 위치(선생님 확인 12/12): 4층 2-8반과 2-7반 사이, 교실 줄에 끼어 복도로 문이 난다. 기준 장면의 주황 엘리베이터 벽도 두 교실 문 사이에 두고, 팻말이 보이면 2-8·2-7로 맞춘다.
  할 일: 반영하고 SPACES classroom·외부 절을 고친다. 시점이 바뀌면 lookdev-capture.ts도 맞춘다. 커밋하지 않는다.
  완료 기준: 교실 모든 통로를 걸어서 통과(직접 걸어 보고 확인) / 점프 동작(키·터치) / 교무부장님 근접 캡처 / 북·남 창밖이 각각 한 시점 이상에서 보임 / 콘솔 에러 0 / ART 10절 성능 한계 / typecheck·테스트 통과.
- [x] **T1-0h 전달함 반영 (Q-3·Q-5·P-13, T1-0g 다음)** · art-director(opus, high) — 12/12 P-17로 해체: ① 24석 → T1-1a·T1-1, ② 장신구 절제 → T1-0i, ③ 문 여닫기 → T1-2(실제 문), ④ 엘리베이터 안내문 → T1-1.
  읽기: GDD 0절(재현 원칙), GDD 5절 외형, ART_SIGNATURE 5절, PLANNING_INBOX Q-3·Q-5·P-13
  할 일: ① 교실 24석(4열×6행), 통로 3개 각 1.0m 이상, 앞문·뒷문이 순환 동선, 특징점 3개(연두 책상 / 뒷벽 나무무늬 사물함·파란 번호표 / 칠판·전자칠판) 유지. SPACES classroom 줄 맞춤. ② 교무부장님 장신구는 작고 절제되게(진주 귀걸이·가는 목걸이·작은 브로치), 과장·희화화 금지 — T1-0g 결과를 이 기준으로 점검. ③ 기준 장면에 교실 미닫이문 여닫기 연출 하나(조사 버튼, 웅크리면 조용히 — 연출만, 승인 조건 아님). ④ 엘리베이터 문 안내문 '야간 운행 정지 -교무부-'. 커밋하지 않는다.
  완료 기준: 교실 모든 통로를 직접 걸어 통과 / 문 여닫기 동작 / 콘솔 에러 0 / ART 10절 / typecheck·테스트 통과.
- [x] **T1-0j 낮·전환·아침 조명 프리셋 (PLANNING_INBOX P-14, P-17에 따라 T1-4 무렵)** · art-director(opus, high)
  읽기: ART_SIGNATURE 2-1절, STORY 4-1절, GDD 6-1절
  할 일: 새 모델·텍스처 없이 조명 프리셋 3개(낮 #FFE9C4 늦은 오후 남쪽 창 햇빛·복도 전등 켜짐 / 전환 10초 주황→보라→남색 / 아침 #FFF4E0 동쪽 햇빛·먼지). 낮의 교무부장님은 랜턴 대신 서류철. 같은 시점들을 낮 프리셋으로 캡처해 선생님께 한 번 보인다. STYLE.md에 낮·아침 수치. 밤 승인은 이것을 기다리지 않는다.
  결과(12/12, art-director): `art.setTimeOfDay`·`art.playDusk(10)` + lightPresets day·duskA·duskB·morning, 형광등 `lampTube`(하나씩 꺼짐), 창틀 빛 투영형(해 방향 따라 길어짐), 창밖 낮 색·하늘, 아침 먼지, 교무부장님 서류철(`setCarry`). 밤 화면 변화 없음 확인. 캡처 `tools/out/lookdev-day/view1~5-{high,low}.png` + chaser 2장, 아침 `lookdev-morning/`, 전환 `lookdev-dusk/{0.2,0.5,0.62}/`. STYLE 1-1절·CONTRACTS art 줄 추가. 남은 것: 선생님께 낮 캡처 보이기, world/decals.ts 투영형 전환(T2-2).
- [x] **T1-0k 화장실 디테일·학생 얼굴 (P-11 ①②, P-17 ②b)** · client-dev(sonnet) — **T1-0i가 끝난 뒤**(characters.ts를 같이 건드리지 않게)
  읽기: docs/STYLE.md, PLANNING_INBOX P-11 ①②
  할 일: ① 학생 캐릭터 얼굴의 검은 얼룩(앞머리가 얼굴을 파고듦) — 머리카락과 얼굴 면 분리. ② 화장실 부품(prefabs.ts): 세면기 3개의 볼·수전, 물비누, 칸 문 3~4개 구분선·손잡이, 거울에 방이 어렴풋이 비치는 가짜 반사. T1-1은 이 부품을 그대로 쓴다.
  완료 기준: lookdev 캡처에서 학생 얼굴 깨끗 / 화장실 시점 6 디테일 / 콘솔 에러 0 / typecheck·테스트 통과.
  결과(12/12): 학생 얼굴 얼룩 제거(characters.ts, 앞머리를 구면 모자로 교체) / prefabs.ts 화장실 — 세면기 볼 테두리·오목면·배수구, 주둥이 휘어진 수전+레버, 물비누 펌프 2개, 칸 문 구분선 3줄·킥플레이트·손잡이, 거울 가짜 반사(칸 문·틈·등 번짐). 근접 시점 `?view=9` 추가. 캡처 tools/out/lookdev-k/(view9 학생 얼굴, view6 화장실). typecheck·테스트 36개 통과, 콘솔 에러 0(HMR 재요청 중단 제외).
- [x] **T1-0m 학생 멋 부리기 부품 (P-22 ①)** · art-director(opus, medium 가능 — 작은 수정) — T1-0j 다음. 학생 캐릭터의 입술 색(틴트)·사복 후드·귀걸이를 켜고 끌 수 있는 부품으로(characters.ts API에 style 옵션). GDD 4-2절 톤: 애정 어린 재현, 희화화·창피 주기 금지. lookdev 근접 캡처 1장.
  결과(12/12, art-director): `CharOpts.style`/`hoodie` + `Character.setStyle(bits)`·`setTintAmount(k)`(T4-7 닦기용). 틴트 입술·연 지퍼 후드(소매·깃·끈·등 후드)·금 링 귀걸이, 형상 교체 방식이라 드로콜 그대로. lookdev `?view=10`(정면)·`11`(등)·`?style=`·`?tint=`. 캡처 `tools/out/lookdev-m/`(밤 고·저, day/, 닦기 tint0.5·0). STYLE 3절·CONTRACTS art 줄 추가. typecheck·테스트 59 통과, 콘솔 에러 0.
- [x] **T1-1 3층 월드** · world-builder(sonnet) — 읽기에 docs/STYLE.md 추가, 화면 표현은 STYLE.md를 그대로 복제(새 화풍 금지)
  읽기: SPACES 공통 팔레트·복도·classroom·wc, CONTRACTS 1절(world 인터페이스)
  추가 읽기: GDD 0절(재현 원칙, 교실 24석 4×6·통로 1.0m 이상·특징점 3개)
  후속(P-11): ② 화장실은 T1-0k가 고친 prefabs 부품을 그대로 쓴다 ③ 삼각형 수: 기준 장면 캡처에서 프레임당 약 42만(그림자 패스 포함)으로 ART 10절 한계 30만을 넘음 → 가구 InstancedMesh·LOD로 줄이고 측정 방식(그림자 패스 포함 여부)을 ART.md에 적는다. 엘리베이터 문 안내문 '야간 운행 정지 -교무부-'(Q-2). 교실 24석(4×6, 통로 1.0m 이상 — T1-1a 배치 사용). 창밖은 T1-0g ④의 지도 기준 북·남 풍경(기준 장면 exterior.ts 재사용).
  완료 기준: 3층 복도+교실 15개+화장실이 밤 조명으로 보임. 교실 가구 InstancedMesh. 드로콜 ≤150. 프레임당 삼각형 ≤30만.
  결과(12/12, world-builder): client/src/world(index·floor·floorWorld·rooms·objects·decals·exteriorWorld·dims·ctx·types·util·dev) — 방 단위 청크 15개(벽·소품 shell / 방 안 inner / 책상 hi·lo 인스턴스), 문짝·스위치·블라인드·전자칠판·수도꼭지·의자·분필 setter, 계단실, 창밖(exterior 재사용+동쪽 연장), 엘리베이터 안내문 코드(3층엔 엘리베이터 없음, T3-0). 시험장 `?mode=world&view=1..9`, 캡처 `npx tsx tools/world-capture.ts`. 실측(그림자 패스 포함, 1280x800): 고품질 80~140콜·15~27만 삼각형(최악 시점 8: 140콜·26.8만), 저품질 39~98콜·10~20만, 콘솔 에러 0. typecheck·build 통과, 커밋 안 함. 남은 것: layout 수도꼭지 pos(x0+1.8,-2.0)가 시각 세면기(z≈-4.8)와 어긋남, 화장실 문 사물은 문짝 없음(기준 장면대로 꺾인 입구), 태블릿 실측 전.
  총괄 확인(12/12): typecheck·test 57·build 통과, world-view1(복도)·view2(교실 24석) 캡처 확인. 실측 고품질 삼각형 최대 26.8만(한계 30만 안).
- [x] **T1-1b 수도꼭지 위치 + style 비트 (T1-1 발견, P-22 ②)** · integrator(opus) — ① layout의 수도꼭지 사물 위치(x0+1.8, z -2.0)를 화장실 부품 세면기(z≈-4.8)에 맞춘다. ② protocol 플레이어 상태에 style 비트 자리(틴트·후드·귀걸이, GDD 4-2절)를 잡고 CONTRACTS·계약 변경 기록. 동작 구현은 T4-7.
  결과(12/12): ① 북쪽 화장실 수도꼭지 = (x0+0.5, 복도 벽−3.3) 방향 +x(가운데 세면기 앞, 3층 z −4.8), LAYOUT.WC_SINK_DX·DZ. 실험실은 기존 규칙. ② `PlayerInfo.style`(필수 number)·`STYLE_BIT`{TINT 1,HOOD 2,EARRING 4}·`STYLE_MASK`, CONTRACTS 3절 13번. 테스트 57→59. shared·server typecheck 통과, client는 art/lighting.ts·lookdev/scene.ts 기존 오류(이번 변경과 무관)로 실패.
- [x] **T1-1c 1단계 화면 검수 반영 (H-7, 지금 고칠 것 3건)** · world-builder(sonnet)
  읽기: docs/reviews/2026-12-12-stage1.md '지금 고칠 것'과 해당 이미지 행만, docs/STYLE.md 1절(안개)
  ① 복도 끝 청크 절단 구멍(world-view1·6·7·9): 안개 너머 복도가 잘려 하늘·운동장이 밝게 보임 → 복도 셸은 안개 far 너머까지 유지하거나 끝을 안개색으로 닫는다. ② 계단실(world-view5): 2층으로 내려가는 계단이 없고 벽돌 경사면이 관통 → 아래층이 아직 없어도 계단 몇 단과 계단참을 만들고 안개/어둠으로 끝낸다. 저품질 '3F' 표지판 암전도. ③ 교실 남쪽 창밖(world-view2)을 가리는 채도 높은 붉은 벽 → 원인(외부 건물 배치·스케일 등)을 찾아 운동장이 보이게.
  완료 기준: `npx tsx tools/world-capture.ts` 재캡처로 세 장면 확인(직접 이미지 열어 볼 것), 콘솔 에러 0, 고품질 삼각형 30만 이하, typecheck·build 통과. client/src/art/는 고치지 않는다(T1-0m 진행 중).
  결과(12/12): ① floorWorld.ts 복도 양끝 안개색 차폐판(보이는 청크 범위 바깥쪽) ② rooms.ts 하행 계단 챌판·옆벽·아래 층참 + 3F 표지판 약한 자체발광 ③ 원인=기준 장면 붉은 벽돌 별동(x-20~-8)이 창에서 비스듬히 보임 → exteriorWorld.ts에서 그 덩어리 색만 어두운 회청색/낮 회갈색으로(art 미수정). 재캡처 view1·2·5·6·7·9 확인, 삼각형 최대 26.3만, 콘솔 에러 0.
  총괄 확인(12/12): world-view1-high에서 복도 끝 하늘 구멍 사라짐 확인. typecheck·test 59 통과.
- [x] **T1-1a 사물 상호작용·점프 소리 계약 (PLANNING_INBOX P-13, Q-1, Q-2, 설계 변경)** · integrator(opus) — T1-2 전에
  읽기: GDD 4절(점프)·4-1절(사물 상호작용)·5절(엘리베이터 호출), PLANNING_INBOX P-13 전문, shared/types.ts·protocol.ts·constants.ts·layout.ts, CONTRACTS 3절
  할 일: ① `shared/types.ts`에 `InteractableDef {id, kind, roomId, pos, state}` ② `shared/interactables.ts`에 kind별 효과표(noiseRadius, blocksSight, hide, loot, cooldown) — 문·전등 스위치·은신처·블라인드·수도꼭지·전자칠판·의자·분필·간식·엘리베이터 호출(반경 20m, 층별 쿨다운 30초)·착지 소리(반경 6m) ③ layout이 방 type별로 사물 자동 배치(문은 Door에서, 스위치는 문 옆, 의자는 좌석에서, 교실 24석) ④ protocol: C2S `interact {id, action}`·`throw {x,z}`·착지 이벤트, S2C `obj {id, state}`·`noise {x,z,kind}` ⑤ 닫힌 문을 segmentsBlock 시야 판정에 선분으로 ⑥ constants에 추격자 '문 열기 지연 1.5초'·'흔적 조사' 값 ⑦ CONTRACTS 3절 흐름과 계약 변경 기록. 서버는 점프를 위치 검증에 넣지 않는다(2D 유지).
  완료 기준: typecheck·기존 테스트 + 사물 배치·닫힌 문 시야 차단 테스트 통과 / CONTRACTS 기록.
  결과(12/12, integrator): types(InteractableDef·ObjState·ObjAction·Seat, FloorLayout.objects, RoomType elevator), interactables.ts(OBJ 효과표·NOISE_RADIUS·nextState·actionNoise·isTrace·sightWalls), layout.ts 자동 배치(문·스위치·블라인드·수도꼭지·전자칠판·분필·의자·간식·엘리베이터 호출·은신처)와 `classroomSeats`(4열×6행, 열 통로 1.05m — 짧은 방은 행 수를 줄임: 5f-lecture3 20석), protocol C2S interact·throw·land / S2C obj·objs·loot·noise, constants SEAT·PLAYER.JUMP_H 등·CHASER.DOOR_OPEN_S·TRACE_*. 3층 사물 443개(의자 312). typecheck·eslint·테스트 36개 통과(신규 17). 커밋 안 함. T1-1은 책상을 `classroomSeats` 결과대로 놓아야 한다(지금 lookdev는 6열×4행).
  총괄 확인(12/12): typecheck·test 36·build 통과. 3층 사물 443개(의자 312), classroomSeats 4×6·통로 1.05m. 기준 장면 교실(2인 짝 배치)은 T1-1에서 classroomSeats대로 다시 놓는다.
- [x] **T1-2 플레이어 조작** · client-dev(sonnet)
  읽기: GDD 4·4-1·8절, constants PLAYER, CONTRACTS 1절, T1-1a 결과
  완료 기준: 터치(조이스틱+드래그)와 키보드(WASD+마우스) 이동, 벽 충돌(layout.walls), 문 통과, 달리기 스태미나, 웅크리기, 숨기 지점 상호작용. 벽 끼임 없음. 낮은 점프(0.45m, 웅크림·은신 중 불가, 착지 소리 이벤트 — Q-1). 사물 1단계 로컬: 문 여닫기(조용히/쾅), 전등, 은신, 의자 넘어뜨리기, 수도꼭지(P-13).
  결과(12/12, client-dev): client/src/player(controller·physics·objects·input·tuning, 테스트 6개)와 ui/touchControls. 터치(떠 있는 조이스틱·한 손가락 시점·조사/점프/달리기·웅크리기 토글 버튼 44px↑)·키보드(WASD·Shift·C·Space·E)·마우스, 벽·닫힌 문·책상 충돌(끼임 6000스텝 시험 통과), 스태미나, 점프 0.45m(웅크림·은신 불가, land 소리·onLand 훅), 문·전등·수도꼭지·의자(달리다 부딪힘)·분필·간식·은신 로컬 사물(LocalObjects, 2단계에서 서버 어댑터로 교체). 시험장 `?mode=player`(월드 T1-1 전 임시). lines.json에 `ui` 절을 추가함(버튼·동작 이름 — content-writer 확인 요청). typecheck·lint·test 42 통과, 커밋 안 함.
- [x] **T1-3 추격자 두뇌 (로컬)** · server-dev(opus)
  읽기: GDD 5절, constants CHASER, ARCHITECTURE 3절(nav)·5절, STORY '왜 이 구조인가'
  할 일: `server/src/chaser.ts`를 순수 함수형(입력: layout, 플레이어들, dt → 출력: 새 상태)으로 작성. 1단계에서는 클라가 같은 코드를 로컬로 돌린다(서버 없이).
  추가(P-13·Q-1·Q-2): 닫힌 문은 시야를 막고 여는 데 1.5초, 열린 문 닫기·켜진 불 끄기·물 잠그기, 흔적(열린 문·켜진 불) 있는 방 먼저 살피기, 착지·엘리베이터 '딩'·사물 소리에 반응. 교무부장님은 점프하지 않는다.
  완료 기준: 4개 상태 전이 단위 테스트 / 벽 뒤는 못 봄 / 달리기 소리에 반응 / 같은 대상 20초 추격 후 포기 / 시뮬 1000틱 동안 벽에 끼지 않음 / 닫힌 문 지연·흔적 조사 테스트.
  결과(12/12): `server/src/chaser.ts` 순수 함수 `stepChaser(state,{layout,players,noises,objs,dt,speedMul}) → {state,events(obj·caught·say)}`, `createChaser`·`chaserCode`·`chaserSees`(hide 무효 판정용)·`pickChaserLine`. 닫힌 문 1.5초 열기, 흔적 방 우선 조사 후 불·물·전자칠판 끄고 문은 밖에서 닫기, 블라인드 올라간 창으로 서 있는 사람 엿보기(웅크리면 안 보임), 20초 포기 후 15초 무시. Node API 없음(클라 로컬 실행 가능). 테스트 15개(전체 57) 통과, 30명 틱 평균 0.16ms. 층간 이동·방송 유인은 T3-2.
- [x] **T1-4 추격자 표시·소리·잡힘 연출** · client-dev(sonnet) — 캐릭터 모델·애니메이션은 T1-0 결과를 사용, 읽기에 docs/STYLE.md 추가
  읽기: SPACES 교무부장님, STORY B1·B2, data/lines.json
  완료 기준: 캐릭터 모델+상태 아이콘, 구두 소리 거리 감쇠, 잡힘 컷(코코아) 후 재시작.
  결과(12/12, client-dev): client/src/chaser(view 모델+♪?! 아이콘·구두 걸음 소리, local = server stepChaser 20Hz 로컬 구동, overlay 자막·B1 가장자리 조임·B2 코코아 컷+다시 시작 버튼 52px)와 audio/gameAudio(WebAudio 합성 굽 소리, 제곱 감쇠 24m·먹먹함·좌우 패닝, 용량 0). ?mode=player 시험장에 art 연결(조명은 art.rig, ?chaser=0 으로 끔). lines.json ui.restart 추가. LocalObjects.changed()/setByChaser() 추가. Playwright 시험: 추격→잡힘→컷→재시작 동작, 콘솔 에러 0, typecheck·lint·test 57 통과. 주의: STYLE 6절 '머리 위 아이콘 금지'와 SPACES의 상태 아이콘 요구가 충돌 — 추격자에게만 작은 호박색 아이콘을 둠(art-director 확인 요청). 커밋 안 함.
- [ ] **T1-5 1단계 점검 + 추격 시뮬레이션** · Codex Astra 6.3 (HANDOFF, 예비 qa-runner) → 문제는 integrator(opus) — T1-3 다음
  AUTOPILOT 3절: `tools/sim-chase.ts` — 도망 봇 5명(시야에 들면 가장 가까운 문·코너로 달림, 숨기 지점 6m 안이면 숨음)과 추격자를 3층에서 5분씩 200판. 목표: 따돌림 성공률 40~60%, 봇 1명당 한 판 잡힘 1~3회, 추격자 끼임 0. 벗어나면 constants CHASER·PLAYER 조정 후 재실행(최대 5회, 조정은 integrator). 결과 표는 REVIEW_QUEUE에.
  완료 기준: Playwright로 60초 자동 이동 중 콘솔 에러 0, 평균 fps 기록. 태블릿 실기 테스트 체크리스트를 선생님께 전달.
  ⛳ 선생님 확인: "쫓기는 게 재미있는가? 따돌릴 수 있는가? 속도·시야 값 조정" → constants 수정 후 다음 단계. (AUTOPILOT: 멈추지 않고 sim-chase 지표로 대신, REVIEW_QUEUE에 남김. 단계 끝 planner 기획 검토 + Neon 화면 검수 1회.)

- [x] **T1-5b 추격 균형 조정 (AUTOPILOT 3절, 최대 5회)** · integrator(opus)
  읽기: docs/HANDOFF.md H-5 결과, tools/out/sim-chase.json, shared/constants.ts CHASER·PLAYER, GDD 4·5절(★ 값은 조정 대상)
  현재(200판, 시드 1): 따돌림 16.6%(목표 40~60%), 봇 1명당 판별 잡힘 5.05회(목표 1~3), 끼임 0초.
  할 일: CHASER·PLAYER 상수만 바꿔 `npx tsx tools/sim-chase.ts --games 200 --seed 1`을 다시 돌린다(최대 5회). 매 회 값과 지표를 표로 남기고, 목표에 들면 다른 시드(2·3)로도 확인. 시뮬 코드(tools/)는 고치지 않는다(버그가 보이면 적기만). 바꾼 값은 계약 변경 기록에, 지표 표는 REVIEW_QUEUE R-항목으로.
  완료 기준: 두 지표가 목표 범위(시드 3개 평균) / typecheck·test·build 통과. 5회 안에 못 맞추면 가장 가까운 값으로 두고 원인을 적는다.
  결과(12/12, 1회 시도 후 중단): 목표 미달, 상수 원래 값 유지(변경 기록 없음). 원인은 시뮬 봇 — 잡힘의 88%가 봇이 추격자 쪽으로 도망친 경우(`escapeRoute`가 추격자 위치 무시). CHASE 3.8·FOV 60도 16.9%·4.82회로 거의 그대로. 표·다음 할 일은 REVIEW_QUEUE R-1. 봇 수정(tools/, Codex 구역) 후 재조정 필요. typecheck·test·build 통과.
  총괄 확인(12/12): 원인은 상수가 아니라 시뮬 봇(H-6에서 수정). 기본 상수 그대로 시드 1·2·3 = 따돌림 54.2%·54.2%·54.1%, 봇당 판별 잡힘 1.99·1.99·2.00회, 끼임 0초 → 목표 범위. 상수 변경 없음.

- [x] **T1-6a 추격자 버그 수정 (H-8 Carbon 리뷰 1·2·5)** · server-dev(opus)
  읽기: docs/reviews/2026-12-12-stage1-code.md '2단계 전에 고칠 것' 1·2·5와 ① 판정, server/src/chaser.ts·chaser.test.ts, GDD 5절
  ① 잡기 판정에 벽·창·닫힌 문 차폐 검사(벽 너머 1.2m 잡힘 금지) ② 순찰·추격 중 교무부장님이 연 문이 영구 개방되는 문제: 지나간 뒤 닫거나 흔적 규칙(GDD 5절 '문을 열어 둔 흔적')과 맞게 ③ 숨기(hide) 판정 구멍: 시야 안에서 숨으면 들킴(GDD 4절) ④ 구출 직후 무적 학생의 소리를 듣고 따라오는 문제. 각 버그마다 실패하던 테스트를 먼저 만든다. `shared/`는 고치지 않는다(문설주 properCross는 T1-6b).
  완료 기준: 새 테스트 포함 전체 test 통과, typecheck, `npx tsx tools/sim-chase.ts --games 200 --seed 1` 지표가 목표 안(따돌림 40~60%, 봇당 잡힘 1~3, 끼임 0). 벗어나면 수치 표를 남기고 멈춘다.
  결과(12/12): 4건 수정, 실패 테스트 10개 먼저 작성 → 전체 test·typecheck 통과, 시뮬 시드 1 따돌림 57.1%·봇당 잡힘 1.99·끼임 0. ① 잡기에 `sightWalls` 차폐(이번 틱 문 이벤트 반영) ② PATROL 계획 때 직접 연 문(`own`)을 바깥에서 닫음(길 막히면 `ownStuck`로 포기) ③ `canHide()` 추가(서버 hide 판정: 상태 무관, free로 보이면 거부) + 창으로 쫓던 대상은 숨어도 보임 ④ `ChaserNoise.by` 추가, 무적·포기 대상의 발소리·소리 무시. 잠긴 문 테스트를 2F로 고쳐 실제 검증. 남은 일: CONTRACTS 3절 4번을 'CHASE 중'→'상태 무관, `canHide`'로 고칠 것(T1-6b와 겹쳐 손대지 않음). 리뷰 ①판정 중 SEARCH `fail` 시 arm 삭제, 잡은 뒤 3초 정지가 덮어써짐, peekWalls가 닫힌 문짝까지 투명하게 함, tidy가 닫힌 문을 새로 엶 — 이 4건은 미수정.
- [x] **T1-6b 통신 계약 보강 (H-8 Carbon 리뷰 3·4·5)** · integrator(opus) — 결과: 교사 PIN(`TEACHER_PIN`)·hello로 방 생성, correct/welcome에 층·좌표·이유, POSTURE_CODE, segmentsBlock 끝점 접촉=막힘. 계약 테스트 shared/protocol.test.ts·문설주 회귀 테스트 추가. shared·client typecheck·build 통과, 기존 chaser 테스트는 properCross 변경 후에도 통과(남은 실패 10건·server typecheck 2건은 T1-6a가 먼저 써 둔 빨간 테스트)
  읽기: docs/reviews/2026-12-12-stage1-code.md '2단계 전에 고칠 것' 3·4·5와 ② 판정, shared/protocol.ts·layout.ts, docs/CONTRACTS.md 3절, GDD 4·7절
  ① 교사 권한: hello role 'teacher'와 admin 명령에 서버 환경변수 비밀값(교사 PIN) 확인 자리, 방 생성 선후 정리 ② 위치 보정·강제 이동·재접속에 층(f)과 좌표, 자세 코드 상수 ③ properCross의 문설주 꼭짓점 누수(끝점 접촉을 막힘으로). CONTRACTS와 계약 변경 기록 갱신. `server/src/chaser.ts`는 고치지 않는다(T1-6a 진행 중). properCross 변경으로 chaser 테스트가 깨지면 원인만 적는다.
  완료 기준: 계약 테스트 추가, typecheck·test·build 통과, CONTRACTS 갱신.
- [x] **T1-7 1단계 끝 기획 검토 (AUTOPILOT 1절)** · planner(fable)
  보고 첫 줄에 지금 쓰는 모델 이름을 적는다(Fable 확인용, P-19).
  자료: 지표 docs/REVIEW_QUEUE.md R-1(추격 균형, 시드 1~3 따돌림 약 54%·봇당 잡힘 약 2회), 캡처 3장 `tools/out/world/world-view2-high.png`(3층 교실, 밤), `tools/out/lookdev-day/view3-high.png`(낮 교실), `tools/out/lookdev-m/view10-high.png`(학생 근접 + 멀리 교무부장님), 화면 검수 docs/reviews/2026-12-12-stage1.md 요약, PLANNING_INBOX '기획실에 묻기' Q-6.
  할 일: ① Q-6 답 ② 2단계 시작 전에 반영할 지시 최대 3개(기획 관점: 재현 원칙·주제·세 기둥) ③ 결정은 PLANNING_INBOX(새 P-번호)와 해당 기획 문서에. 코드는 고치지 않는다.
  결과(12/12, planner = Fable 5.2 확인): Q-6 답 (나) 머리 위 아이콘 없음(디버그·교사 평면도만). 지시 3개 = P-23(상태는 빛·몸·말로 / 낮 대기실 조 정하기 GDD 3-1절 / 잡힌 뒤 60초 스스로 일어남, 전멸 복귀 삭제). 추격 상수 유지. 선생님 질문 R-3.
- [x] **T1-8a 랜턴 높이로 상태 보이기 (P-23 ①, Q-6)** · art-director(opus)
  읽기: PLANNING_INBOX P-23, GDD 5절 상태 표, SPACES '교무부장님 캐릭터'
  교무부장님 모델에 상태별 자세 API: 순찰 = 랜턴 허리 높이, 의심 = 머리 위로 들어 비춤, 추격 = 앞으로 내밀어 일렁임(낮은 서류철 자세 유지). 전환은 부드럽게. ART 3-5절에 랜턴 높이 한 줄. lookdev 캡처 3장(세 상태, 소리 없이 구분되는지).
  완료 기준: 캡처 3장 직접 확인, typecheck·test 통과, CONTRACTS art 줄 갱신. client/src/chaser/는 고치지 않는다(T1-8b).
  결과(12/12): `ch.setAlert('patrol'|'suspect'|'chase'|'lost')`(characters.ts, setState와 별개 층, 0.35초 전환): 허리 0.45m / 머리 위 1.45m / 가슴 앞 0.7m·일렁임·세기 +15% / 늘어뜨림. 낮 서류철 유지 확인. lookdev view 12·13·14 캡처(고·저, `tools/out/lookdev-alert/`) 소리 없이 구분됨, 드로콜 변화 없음(101/55). ART 3-5·STYLE·CONTRACTS 갱신. typecheck·test 85 통과.
- [x] **T1-8b 머리 위 아이콘 제거, 상태를 빛·몸·말로 (P-23 ①, Q-6)** · client-dev(sonnet) — T1-8a 다음
  읽기: PLANNING_INBOX P-23, GDD 5절 상태 표, CONTRACTS art 줄(T1-8a 자세 API)
  client/src/chaser: ♪?! 아이콘은 `?debug=1`에서만. T1-8a 자세 API를 상태에 연결. 자막은 같은 층 14m 안에서만 2초. 화면 가장자리 남색 조임은 쫓기는 본인에게만.
  완료 기준: 소리를 끈 상태 캡처 3장(순찰·의심·추격)으로 상태 구분 확인, 콘솔 에러 0, typecheck·test·build 통과.
  결과(12/12): view.ts 아이콘은 `?debug=1`만, 모드→`setAlert`(순찰/의심/추격/수색) 연결 · local.ts 자막 14m(CHASER.SIGHT)·2초·같은 상태 8초 쿨다운, 가장자리 조임은 추격 대상일 때만(0.3초 in/1초 out, 남색 · 최초 목격 펄스 삭제) · typecheck·test 85·build 통과. 캡처 3장·콘솔 에러는 브라우저에서 못 돌려 미확인(T1-8a view 12~14가 자세 구분 증거) — qa-runner 확인 필요.
- [x] **T1-9 1단계 마감 스모크 (T1-8b 화면 확인 포함)** · qa-runner(sonnet)
  읽기: TASKS T1-4·T1-8a·T1-8b 결과 줄, CONTRACTS art 줄(setAlert), GDD 5절 상태 표
  ① `npm run typecheck`·`npm test`·`npm run build`·`npm run lint` ② Playwright로 `?mode=player`(추격자 켜짐)와 `?mode=world`를 열어 콘솔 에러 0 확인(요청 중단은 따로 셈) ③ 교무부장님 순찰·의심·추격 세 상태를 실제 게임 화면에서 캡처(디버그 파라미터나 스크립트로 상태를 만들 수 있으면 사용, 못 하면 그 사실과 이유를 보고) — 머리 위 아이콘이 없어야 하고 `?debug=1`에서는 보여야 한다 ④ 결과 캡처는 tools/out/smoke-stage1/.
  완료 기준: 위 ①~④ 결과 표. 실패는 재현 절차만 보고(코드 수정 금지).
  결과(12/12, qa-runner + 총괄 확인): typecheck·test 85·build 통과, mode=player·world 콘솔 에러 0, 순찰·의심·추격 실제 화면 캡처에서 아이콘 없이 구분(debug=1에서만 아이콘). lint 1건(art/lookdev/exterior.ts `_moonDir` 미사용)만 남음 → art-director 다음 작업 때. 재실행: `npx tsx tools/smoke-stage1.ts`.
- [x] **T1-6c 잡힌 뒤 60초 규칙 계약 반영 (P-23 ③)** · integrator(opus) — T1-6a 다음
  결과(12/12): `RULES.SELF_RELEASE_S` 60, C `standUp`, S `caught.releaseAt`, `MoveWhy` release, `snap.c` 5칸(추격 대상 id·`NO_TARGET`), `BuildingDef.holdRoomId`=`3f-rights`, CONTRACTS 3절 3·4·6번. shared 테스트 3개 추가(shared·client·tools 55 통과, typecheck 통과). build·lint 실패와 chaser 테스트 4개 실패는 진행 중인 T1-6d(server/src/chaser.ts)와 lookdev/exterior.ts 쪽이라 이 작업과 무관.
  읽기: PLANNING_INBOX P-23, GDD 4절(잡힘·구출), shared/constants.ts·protocol.ts, data/lines.json `teamCaught`
  `TEAM_WIPE_RESPAWN_S` → 개인용 `SELF_RELEASE_S: 60`(코코아가 다 줄면 스스로 일어남). 추격자 상태 메시지에 추격 대상 id가 있는지 확인하고 없으면 추가(T1-8b 가장자리 조임용). 임시 대기 방 `holdRoomId`(2단계는 `3f-rights`)를 데이터 자리로. `teamCaught`의 `{room}`을 채울 방 이름 출처를 계약에 적는다. CONTRACTS·계약 변경 기록.
  추가(T1-6a 발견): CONTRACTS 3절 4번 '숨기는 추격 중에만 무효' → '어느 상태든 교무부장님이 보고 있으면 무효(server canHide)'로 고친다.
  완료 기준: 계약 테스트, typecheck·test·build 통과.
- [x] **T1-6d 추격자 남은 버그 4건 (H-8 리뷰 나머지, T1-6a 발견)** · server-dev(opus) — 결과(12/12): 실패 테스트 4개 먼저 → 4건 수정. ① SEARCH에서 go+arm을 잃으면 그 자리에서 8초 수색 시작 ② `pauseS`로 잡은 뒤 3초 동안 보기·듣기·이동 정지 ③ peekWalls는 건물 벽만 잘라내고 닫힌 문짝은 유지 ④ 문 닫기 전에 그 방 안이면 그 문 안쪽으로 먼저 가서(`go.ifIn`) 그 문으로 나감. 기존 '추격 중 연 문' 테스트가 문짝 너머 시야(③ 버그)에 기대고 있어 시선이 창을 지나게 고침. test 85·typecheck 통과, 시뮬 시드 1 따돌림 57.09%·봇당 잡힘 1.86·끼임 0.
  읽기: docs/reviews/2026-12-12-stage1-code.md ① 판정, TASKS T1-6a 결과 줄, server/src/chaser.ts·chaser.test.ts, GDD 5절
  ① 놓친 지점에 못 가면 8초 수색이 0으로 끝남 ② 잡은 뒤 3초 멈춤이 덮어써짐 ③ 블라인드가 올라가 있을 때 닫힌 문(창이 아닌 문짝) 너머가 보임 ④ 방 정리할 때 닫혀 있던 문을 엶. 각각 실패 테스트 먼저. `shared/`는 고치지 않는다(T1-6c 진행 중).
  완료 기준: 전체 test·typecheck 통과, `npx tsx tools/sim-chase.ts --games 200 --seed 1` 목표 안.

## 2단계 — 멀티플레이 (미니PC 서버)
- [x] **T2-1 서버 방·접속·로비** · server-dev(opus) — 결과(12/12): server/src에 hub(hello·교사 PIN·token 재접속·속도 제한)·room(10Hz 루프, snap 층별·team 2Hz·board, 낮 대기실 조 정하기, start/pause/resume/end/kick, 끊김=졸음 30초 뒤 5층)·validate(이동 예산·벽·계단 층 바꿈, 닉네임, 조 교실 안·정원, 거리)·world(사물 상태·쿨다운(엘리베이터 층 단위)·저절로 복귀·계속 소리)·badwords·tuning, tools/bots.ts. test 132(새 서버 테스트 47개, 실제 ws로 '한 탭에서 연 문이 다른 탭에서 열림'·token 재접속 포함)·typecheck·lint 통과. 봇 30 10분(낮 2분 → start → 밤 8분): 조 배정 30/30, 되돌림 0, 틱 평균 1.5ms·30초 구간 최대 2.8~3.9ms(시작 직후 1회 7.8ms, 워밍업), heap 12~13MB·rss 81~83MB 평탄. 남은 것: 조 수 지정(hello `teams?`)과 교사의 조 옮기기(admin 새 cmd)는 protocol에 자리가 없어 변경안만 보고(지금은 6조 고정), snap.c·hide·rescue·puzzle은 T2-3 이후, 시작 위치는 5층 복도.
  읽기: ARCHITECTURE 4·5절, protocol.ts 전체, CONTRACTS 3·4절, GDD 3-1절(낮 대기실 조 정하기, P-23)
  추가(P-13): 사물 상태(obj)를 서버가 갖고 방 전체에 공유, noise 이벤트 중계, 엘리베이터 호출 층별 쿨다운.
  완료 기준: 방 생성/입장/조 선택/재접속(token) / 봇 30개(tools/bots.ts)가 접속해 10분간 pose 전송 시 틱 ≤5ms, 메모리 안정 / 한 탭에서 연 문이 다른 탭에도 열림.
  총괄 확인(12/12): typecheck·test 132 통과. 봇 30개 10분: 평균 틱 1.5ms, 구간 최대 2.8~3.9ms(초반 1회 7.8ms), 메모리 평탄. 교사 PIN은 환경변수만. 계약 2건(조 수·setTeam)은 T2-2n.
- [ ] **T2-2 클라 네트워크·보간·로비 UI·교사 화면** · server-dev(net/) + Codex Astra 6.3(ui/, 예비 client-dev)
  읽기: CONTRACTS 1·3절, GDD 2·3·6-1절, STORY 4-1절, GDD 3-1절(낮 대기실 조 정하기, P-23)
  변경(P-14): 로비 UI는 '낮의 3층'으로 대체 — 낮 대기실에서 걷기·사물 연습(T1-2 결과, 추격만 끔), 교실 문 팻말 1조~6조, 그 교실 자리에 앉으면 클라가 `team` 전송, 교사 '시작' → 종례 종·대사 → 10초 타임랩스(T1-0j 전환 프리셋) → 암전 → B0. protocol phase 변화 없음(lobby = 낮).
  완료 기준: 탭 2개로 서로 보이고 부드럽게 움직임. 교사 화면에서 시작/일시정지/종료, 순위표.
  ui 부분 결과(12/12, Codex Astra H-9): 낮 대기실·교사 화면·전환 연출, 가짜 net으로 2탭 검증, 콘솔 에러 0, 캡처 tools/out/ui-stage2/.
- [x] **T2-2n 클라 net 계층 + 교사 화면 계약 3건** · server-dev(opus) — T2-1 다음
  읽기: CONTRACTS 1·3절, HANDOFF H-9 결과 줄, client/src/ui/fakeNet.ts(가짜 net이 기대하는 모양), shared/protocol.ts
  ① `client/src/net/index.ts`에 CONTRACTS 1절 `net`(connect·send·on·getInterpolated) 구현, 스냅샷 보간(100ms 지연), 재접속 token ② 계약 보강: 교사에게 학생 위치·추격자 상태 보내기(교사 평면도), 조 수 설정, 교사가 학생 조 옮기기 — protocol·CONTRACTS·계약 변경 기록 ③ ui/의 fakeNet 대신 실제 net으로 바꿔 끼우는 한 줄 연결(`?fake=1`이면 가짜 유지).
  완료 기준: 로컬 서버 + 탭 2개(학생)·1개(교사)로 서로 보이고 부드럽게 움직임, 교사 시작/일시정지/종료·순위표, 콘솔 에러 0, typecheck·test·build 통과.
  결과(12/12): client/src/net(index·interp, 100ms 보간·시계 추정·token 재접속) + protocol hello.teams·welcome.teams·setTeam·overview·CLOSE, ui는 연결 몇 줄(entry 조 수·real net, teacher overview, lobby 보간)만. 실서버 3탭 Playwright: B가 본 A 보간 프레임당 ≤0.06m 고른 이동, setTeam·4조·시작/일시정지/재개/종료·순위표 4행, 콘솔 에러 0, 캡처 tools/out/net-stage2/. typecheck·test 155·build 통과(lint는 art/lookdev/exterior.ts `_moonDir` 1건, 남의 구역).
- [x] **T2-3 서버 추격자·잡힘·구출 + 배포** · server-dev(opus)
  읽기: GDD 4·5절, ARCHITECTURE 8절
  할 일: T1-3 코드를 서버 루프에 연결, 잡힘/구출/졸음 판정. 낮(lobby) 동안 chaser `mode: 'day'`(순찰만, 잡지 않음, 달리는 학생 근처에서 "뛰지 말고~!", 조사하면 합장 인사 — P-14). 미니PC 자동 시작 스크립트와 터널 설정 문서(docs/DEPLOY.md), GitHub Pages 배포 워크플로.
  완료 기준: 외부망(휴대폰 데이터)에서 Pages 주소로 접속해 2명이 함께 쫓김. 
  ⛳ 선생님 확인: 학교 와이파이 + 학교 태블릿 3대로 접속 테스트. 막히면 대안(교실 노트북 서버) 전환.
  결과(12/13): room.ts에 세계별 교무부장님(낮 DAY·밤은 대기 방에서 시작, 빈 층이면 학생 많은 층으로 이동, 시간 따라 순찰 ×1.3까지)·잡힘(대기 방, −50, caught/releaseAt)·구출(대기 방 안 5초 hold, +30)·standUp·숨기(canHide)·일시정지 코코아 지연·snap.c·overview.c·chaserHint 1Hz·낮 dayRun/dayBow(C greet, S chaserSay). docs/DEPLOY.md + server/scripts(자동 시작·터널 A 고정/B quick tunnel이 config.json 갱신·push), Pages 워크플로는 기존 것. 테스트 176 통과(신규 15), 봇 30개 약 2분: 틱 평균 1.6~1.9ms·최대 3.8~4.8ms. **외부망 실접속은 미확인**(실제 미니PC·터널 필요 → T2-4·⛳). 클라 몫: CHASER_STATE.DAY(4)·chaserSay·greet 처리, 교사 화면 serverUrl 직접 입력(DEPLOY 5절).
- [x] **T2-3c 밤 게임을 서버에 연결 (클라)** · client-dev(sonnet)
  읽기: CONTRACTS 1·3절(snap·caught·releaseAt·standUp·rescued·chaserSay·greet·CHASER_STATE.DAY·obj), TASKS T2-2n·T2-3 결과 줄, GDD 4절(잡힘·구출·60초)
  ① net 모드(`?fake=1` 아님)에서 밤 게임: 원격 학생은 `net.getInterpolated`로 표시(T1-0m 학생 모델, 조 색 스카프), 사물 상태는 서버 obj로, 교무부장님은 서버 snap으로(로컬 stepChaser 끔, `?mode=player` 단독 연습은 그대로) ② 상태 코드 4(DAY)는 낮 자세(서류철), `chaserSay`는 자막(14m·2초 규칙), 교무부장님 앞에서 조사하면 `greet` ③ 잡힘: 코코아 머그가 `releaseAt`까지 줄고 다 줄면 '일어나기' 버튼 → `standUp`, 조원이 5초 붙잡으면 구출 ④ 쫓기는 본인만 가장자리 조임(snap 5번째 칸).
  완료 기준: 로컬 서버(`TEACHER_PIN` 임시값) + 학생 탭 2개 + 교사 탭 1개로 낮→밤 전환, 서로 보임, 한 명이 잡히고 다른 한 명이 구출(Playwright 스크립트로 자동), 콘솔 에러 0, typecheck·test·build·lint 통과. ui/의 teacher.ts는 고치지 않는다(H-10 진행 중).
  결과(12/13): ui/night.ts·remote.ts 신설(lobby.ts 연결), 서버 snap 보간으로 원격 학생·교무부장님(낮 DAY 서류철·합장 'pray')·잡힘 코코아 머그(CocoaWait, releaseAt)·일어나기 standUp·구하기 5초 hold 버튼·가장자리 조임·chaserSay 자막·greet. lines.json ui.act에 `rescue.hold`·`greet` 2키 추가(content-writer 확인 요청). tools/night-stage2.ts 실서버 3탭: 낮→밤, 서로 보임, 잡힘, 구출(B가 숨었다가 구출), --standup 경로, 콘솔 에러 0. typecheck·test 176·build·lint 통과. 계단 걷기가 아직 없어(T3-1) 테스트는 nav 경로를 걷는 디버그 훅(?debug=1 `__sehwa`)을 씀.
  총괄 확인(12/13): typecheck·test 176 통과, night-stage2 캡처 확인. 잡힘 화면(코코아 머그)이 T2-6 종이·명찰 UI와 아직 안 맞음 → T5-2a 목록. 계단 실제 이동 검증은 T3-1 뒤.
- [x] **T2-4 멀티 검증 (AUTOPILOT 3절, 2단계 ⛳ 대체)** · Codex Astra 6.3 (tools/)
  `tools/bots.ts` 30개로 30분: 틱 ≤5ms·오류 0·메모리 증가 없음. 배포된 Pages + 터널 주소로 Playwright 2탭 접속. 학교 와이파이 시험은 REVIEW_QUEUE.
  결과(12/13, Codex Astra H-12): 30명 30분 평균 1.98ms·최대 12.8ms(→T2-5a ⑥), 메모리 평탄, 오류·끊김 0, 로컬 3탭 낮→밤→잡힘→구출 통과(`tools/multi-check.ts`). 터널·Pages 접속은 T2-5a 뒤 총괄이 같은 도구로, 학교 와이파이 시험은 REVIEW_QUEUE.
- [x] **T2-5 서버·계약 독립 리뷰** · Antigravity Carbon (docs/reviews/, 진단만) — 단계당 1회

- [x] **T2-6 UI 아트 패스: 'AI 같지 않은' 인디 게임 UI (선생님 요청 12/12)** · art-director(opus)
  선생님 말씀: "로비 배경 디자인은 좋은데, 폰트 같은 디테일과 UI적인 부분을 AI 같지 않고 비슷한 스팀 인디게임 스테디셀러처럼." → 배경 일러스트는 유지, 글꼴·패널·버튼·입력칸·안내 문구·HUD를 다시 디자인한다.
  읽기: docs/STYLE.md 6절, docs/ART.md 2절(세 기둥), docs/ART_SIGNATURE.md, GDD 0절, 캡처 `tools/out/ui-stage2/`(teacher·lobby·class·map·pause·end·sunset·b0, 폰 버전 포함), client/src/ui/stage.css·teacher.ts·lobby.ts·entry.ts, client/src/ui/touchControls.ts, client/src/art/lookdev/hud.css
  피할 것(지금 화면이 'AI 같아' 보이는 이유): 반투명 유리 카드 + 둥근 모서리 + 얇은 테두리, 노란 그라데이션 알약 버튼, 시스템 고딕 한 가지, 영문 자간 넓힌 부제('S E H W A'), 화면 오른쪽 가운데 떠 있는 폼, 아이콘 없는 균일한 버튼 줄. 특정 게임의 UI를 그대로 베끼지 않는다.
  방향: 이 게임만의 손맛 — 학교 물건에서 온 UI(예: 교무수첩·출석부·알림장 종이, 명찰, 도장, 분필, 마스킹테이프, 교실 팻말)처럼 세계 안에 있는 듯한 화면을 art-director가 STYLE 6절 기준으로 정한다. 제목·숫자·본문 글꼴 위계(예: 손글씨/명조 계열 제목 + 읽기 좋은 본문), 한글 글꼴은 무료 상업 이용 가능(OFL 등) + 쓰는 글자만 잘라(subset) woff2로, 합계 400KB 이하(첫 로딩 5MB 예산). 누르면 눌리는 느낌(살짝 내려앉음·종이 소리 자리), 52px 이상 터치, 태블릿·폰 둘 다.
  범위: 교사·학생 입장 화면, 교사 화면(조작·순위표·평면도), 낮 대기실 HUD(조 표시·안내 한 줄·정원), 종례→노을 자막, 게임 중 HUD(조·열쇠·시간)·터치 버튼. 동작·통신 코드는 건드리지 않는다(T2-2n이 ui/의 net 연결을 바꾸는 중 → session.ts·fakeNet.ts는 고치지 않고, 마크업·CSS·글꼴 파일만). 함께: lint 1건(art/lookdev/exterior.ts `_moonDir`).
  완료 기준: STYLE 6절 갱신(글꼴·색·재질·버튼 상태 규칙), 시안 캡처(teacher·lobby·class·pause·end·HUD, 태블릿 1280×800 + 폰 390×844)를 `tools/out/ui-art/`에 두고 직접 본다. `?teacher=1&fake=1`·`?mode=lobby&fake=1` 콘솔 에러 0, typecheck·test·build·lint 통과, 글꼴 용량 기록.
  결과(12/13): '학교 물건' UI(종이 회신서·테이프·명찰·도장·키캡, 밤 HUD는 판 없이 명찰·쪽지·아이콘 원판). 글꼴 Noto Serif KR(제목·숫자·자막)+Noto Sans KR(본문), OFL, 이 PC 글꼴에서 부분 글꼴로(`tools/fonts.ts`, 새 다운로드 없음) 합계 164KB. STYLE 6절·ART 6절·LICENSES 갱신, 캡처 `tools/out/ui-art` 35장(`tools/ui-capture.ts`), 콘솔 에러 0, typecheck·test 176·build·lint 통과. 동작 코드 변경 없음(teacher.ts 평면도 색·열쇠 아이콘·상태 글자의 ◆ 제거, lobby 팻말 글꼴, touchControls CSS만).

- [x] **T2-5a 2단계 리뷰 반영 (H-13 '3단계 전에 고칠 것' 5건)** · server-dev(opus) — H-12(30분 부하) 끝난 뒤
  읽기: docs/reviews/2026-12-13-stage2-code.md 맨 위 5건과 ①~④ 판정, server/src/(hub·room·validate·index), client/src/net/index.ts, server/scripts/*.ps1, docs/DEPLOY.md
  ① ping/pong 하트비트로 반쪽 끊김 감지 → asleep, 버리면 안 되는 메시지도 느린 소켓 상한(넘으면 끊고 재접속 유도), 끝난 방 정리(마지막 탭이 남아도 일정 시간 뒤), 재접속 지수 백오프+지터 ② 교사 PIN: IP·전역 시도 제한과 잠금(예: 5회 실패 1분), 방 개수 상한과 방 코드 생성 무한 루프 제거 ③ 밤 진행 중 늦게 들어온 학생은 인원이 가장 적은 조에 자동 배정(P-23 '시작 때 미정자 자동 배정'과 같은 원칙, 교사 setTeam도 진행 중 허용), 재접속 때 판서·점수·교사 토큰 상태 복구 ④ 강제 이동 직후 옛 pose 무시(이동 순번), 웅크림·걷기 속도 예산 분리, 벽 관통·숨기·던지기·층 전환 검증 ⑤ 터널 스크립트: pull --rebase 먼저 하고 config.json만 커밋, 충돌 시 원격 우선으로 되돌리고 로그, 중복 실행 잠금.
  ⑥ 추가(H-12 결과): 30명 30분 밤 게임에서 틱 최대 12.8ms(60구간 중 11구간 5ms 초과, 평균 1.98ms). `tools/out/multi/report.md`·`samples.jsonl`을 보고 튀는 원인(추격자 길찾기·잡힘 방송·사물 방송 등)을 프로파일로 찾아 고친다. 재측정은 `npx tsx tools/bots.ts`(H-12 확장판, 사용법은 HANDOFF H-12 결과).
  완료 기준: 각 건 테스트(실패 먼저), typecheck·test·build·lint 통과, `TEACHER_PIN=임시 npx tsx tools/bots.ts`(H-12 확장판)로 30개 10분 틱 최대 ≤5ms, DEPLOY.md 갱신.
  결과(12/13, server-dev): ① ws ping/pong 하트비트(10s, 무응답 → terminate → 졸음)·송신 버퍼 1MB 넘으면 끊음·끝난 방 10분 뒤 정리(CLOSE.TIMEOUT)·attach/detach roster 다음 틱 1회·클라 재접속 지터(×0.5~1) ② PIN 실패 IP 5회/전체 20회 → 1분 잠금(터널은 CF-Connecting-IP), 방 20개 상한·코드 생성 무한 루프 제거 ③ 밤 늦은 입장 → 인원 최소 조, 교사 setTeam 밤에도(separate는 사물 obj 재동기), 재접속 때 분필 loot·board, 클라는 죽은 token 지움 ④ 강제 이동 뒤 새 자리 1m 안 pose가 올 때까지 옛 pose 버림(프로토콜 변경 없이 '앵커'로), 걷기·웅크림 예산 분리(빠르면 서버가 달리기로 봄), 간식 2초 제자리·숨기/조작/던지기 불가, 벽·닫힌 문 너머 조작·은신·투척 금지, 층 전환 여유 1.0→0.3m+두 층 벽 검사, 은신처 1인·이동 3m 넘으면 나옴·roster 반영, 일시정지 때 구출 취소, 낮 greet 벽·2초 간격 ⑤ start-tunnel: GIT_TERMINAL_PROMPT=0, fetch·pull 먼저 → config.json만 커밋·push(경합 3회), 충돌 시 리베이스 취소·원격 우선(reset --keep)·로그, 뮤텍스 1개 실행, 남은 cloudflared 정리, `-SetUrl`; start-server: 뮤텍스·포트 사용 중이면 대기·PIN 매번 다시 읽기·14일 로그 정리, .gitignore `logs/` (임시 bare 저장소로 충돌 복구·중복 실행 확인) ⑥ 프로파일: 틱 시간의 80%가 소켓 쓰기(Windows writev ~40µs/회), 로직 ~0.3ms → 틱 동안 소켓 cork·끝에 uncork(소켓당 쓰기 1회), 같은 방송 버퍼 재사용, 시작 전 warmUp(첫 틱 4.8ms 일회성). bots 30개 10분 `tools/out/multi-t25a/`: 틱 최대 4.09ms(20구간 모두 ≤5ms), 평균 2.41ms. 평균이 시간 따라 오르는 것(1.8→3.2)은 전부 소켓 쓰기 몫(`tickIoAvgMs` 1.19→1.82, 로직은 평평 — 같은 PC 봇 부하 영향으로 봄, 30분 실측은 총괄 몫). 봇 오류 notAllowed 8건 = 새 '은신처 1인' 규칙에 걸린 봇의 hide. 테스트 hardening.test.ts 22건+net 2건(옛 코드에서 전부 실패 확인), typecheck·test 205·build·lint 통과. DEPLOY 2·3절 갱신. 남은 것: interp 층 전환 직후 옛 층 snap(리뷰 ① ④, client net 보간)은 범위 밖.
  총괄 확인(12/13): typecheck·test 205 통과. 봇 30개 10분 틱 최대 4.09ms(20구간 모두 5ms 이하), 평균 2.41ms(후반 소켓 쓰기 증가 → 30분 실측 때 다시 볼 것). '은신처 1인' 규칙은 기획 판단이라 Q-8로. 층 바뀐 직후 옛 층 snap 보간 문제는 남음(T3-2와 함께).

- [x] **T2-7 2단계 끝 기획 검토 (AUTOPILOT 1절)** · planner(fable)
  보고 첫 줄에 지금 쓰는 모델 이름.
  자료: 지표 = 봇 30개 10분 틱 최대 4.09ms·평균 2.41ms(T2-5a), 30분 오류·끊김 0(H-12), 추격 균형 따돌림 56.4%·봇당 잡힘 1.94(T3-1c). 캡처 3장 = `tools/out/ui-art/tablet-teacher-desk.png`(교사 화면), `tools/out/night-stage2/b-rescue-hold.png`(구출), `tools/out/minimap/offline-3F.png`(층 팻말·미니맵). 리뷰 = docs/reviews/2026-12-13-stage2-code.md 요약, docs/reviews/2026-12-13-lines.md. PLANNING_INBOX '기획실에 묻기' Q-7(B1 창)·Q-8(은신처 정원).
  할 일: ① Q-7·Q-8 답 ② 3단계로 넘어가기 전 지시 최대 3개 ③ 결정은 PLANNING_INBOX(새 P-번호)와 기획 문서에. 코드는 고치지 않는다.
  결과(12/13, planner = Fable 5.2): Q-7 B1 창 없음(지구과학실 높은 띠창 하나 예외), Q-8 은신처 정원 기본 1명(화장실 칸 2, 강당 무대 커튼 4). 지시 3개 = P-24. 상수 유지. 선생님 질문 R-6.

## 3단계 — 건물 전체
- [x] **T3-0 반층 공간·편복도 구조 (PLANNING_INBOX P-10, 설계 변경)** · integrator(opus) — T3-1 전에
  읽기: docs/PLANNING_INBOX.md P-10 전문, SPACES 맨 위 '대지와 건물 배치', shared/types.ts, data/building.json, shared/layout.ts, CONTRACTS(관심 영역 부분)
  할 일: ① 반층 방 표현을 types.ts에 추가(예: `FloorDef.mezzanines`) ② building.json에 2.5층 급식실·3.5층 급식실·4.5층 강당(각 31×20m, 본관 북쪽 별도 건물, 층계참 쪽 남벽에 문 2개) — P-9의 '건물 데이터에 넣지 않음'은 P-10이 대체 ③ layout.ts가 층계참 높이(아래층 + 1.8m)에 방을 만들고 nav 그래프를 계단 중간 노드에 연결 ④ 편복도: 복도 북쪽 벽 = 창이 있는 외벽, 북쪽 방은 지정된 위치에만 돌출 ⑤ 본관 서쪽 끝(세화고 쪽)은 잠긴 연결문 ⑥ 서버 '같은 층' 관심 영역에서 반층 처리 결정(제안: 아래층 소속) → CONTRACTS에 기록 ⑦ 평면도 SVG에 반층 표시, 계약 변경 기록.
  추가(선생님 확인 12/12): 엘리베이터는 4층 2-8·2-7반 사이 교실 줄에 있고 문은 복도로 난다. 다른 층도 같은 x에 있다고 가정한다(수직 통로, 층별 확인 필요). RoomType에 elevator를 추가하고, 게임에서 탈 수 있는지는 기획실 결정 전까지 '정지(못 탐)'로 둔다.
  해석(총괄): P-10의 '서쪽 계단'은 T0-5에서 별동 계단을 없앤 뒤 남은 가장 서쪽 계단(1층 도서관 옆 현관 맞은편, x≈15.7)으로 본다. → Q-4 기획실 답: 맞음. 계단은 데이터(stairIndex)로만 참조해 바꾸기 쉽게. Q-2: 엘리베이터는 못 타고 호출 버튼만 있는 소리 함정(사물은 T1-1a).
  완료 기준: 반층 세 방이 SVG에 보임 / 모든 방(반층 포함) 중심에서 중앙현관까지 경로 / 북쪽 벽 창 처리 / 기존 테스트 + 반층 테스트 통과 / 계약 변경 기록.
  결과(12/12, integrator): types `FloorDef.mezzanines`(MezzanineDef)·`RoomLayout.dy`·`BuildingDef.elevator`·`westLink`, RoomType `cafeteria`·`hall`, `LAYOUT.MEZZ_DY`. building.json: 2F m25-cafeteria·3F m35-cafeteria·4F m45-hall(31×20m, stairIndex 0, 문 2), 엘리베이터(4F 2-8 동쪽 끝 x=65, 폭 2.4, B1~5F 같은 x), westLink 전 층. layout: 반층 방은 아래층 소속·계단참 노드로 nav 연결, 엘리베이터는 남쪽 줄 칸(벽 막힘·nav 없음), 서쪽 잠긴 연결문 사물. 관심 영역 = 아래층(CONTRACTS 2절). SVG(`npx tsx tools/layout-svg.ts`)에 반층·엘리베이터·연결문 표시. 테스트 155→161, typecheck 통과. 엘리베이터 칸 때문에 각 층 남쪽 방이 칸 양쪽으로 다시 나뉘어 x가 1~2m씩 움직였다(3층 2-6·1-1 사이). T3-1 몫: 반층 방 메시·groundAt(y+dy)·위층에서 내려올 때 계단참에서 층 전환.
- [x] **T3-1 전 층 월드 + 계단** · world-builder(sonnet) — 읽기: SPACES 전체(v0.2: study A형=6층·B형, av, cafeteria, hall — P-8·P-9), ARCHITECTURE 3절 4항, T3-0 결과
  결과(12/13, world-builder): 계단실 4플라이트(올라가는 서쪽·내려가는 동쪽 + 층참 ±1.8m, 중앙 벽·경사 난간)와 반층 방(급식실 2·강당) 월드, 특별실 전 종류(special.ts)·급식실·강당 가구(InstancedMesh), 북쪽 별도 건물 껍데기(mezz.ts). World에 `groundAt(x,z,nearY?)`·`stairLink(x,z,y)` 추가. tools/world-tour.ts(임의 시점 캡처)·dev.ts `?x=&z=&yaw=&pitch=&y=&walk=1`. typecheck·test 176·lint·build 통과, 콘솔 에러 0, 55fps(캡처 환경). 남은 일: 플레이어(client-dev)가 카메라 높이에 `world.groundAt(x,z,y)`를, 이동 뒤 `world.stairLink`로 setFloor 전환을 연결해야 하고, 중앙 벽·난간 충돌은 shared(layout sightWalls)에 아직 없음(integrator). 급식실·강당 안은 창이 없어 달빛 밝기 조정 여지(art-director).
  총괄 확인(12/13): typecheck 통과, 계단 걸어 오르기·특별실 가구 화면은 미확인 → T3-1b·T3-1c·T3-1d.
- [x] **T3-1b 계단 걷기·층 전환 (플레이어)** · client-dev(sonnet)
  읽기: CONTRACTS World 줄(`groundAt(x,z,nearY?)`·`stairLink(x,z,y)`), TASKS T3-1 결과 줄, client/src/player/controller.ts
  카메라 높이를 `world.groundAt`으로(계단·층참·반층 방 1.8m), 이동 뒤 `world.stairLink`로 층이 바뀌면 `setFloor`, net 모드에선 pose의 f도 바뀜. 점프·웅크리기와 함께 동작.
  완료 기준: Playwright로 3층→2층→2.5층 급식실→3층을 걸어서 이동(스크립트 입력), 층 표시·캡처 `tools/out/stairs/`, 콘솔 에러 0, typecheck·test·build·lint 통과. 서버 쪽 검증(층 전환 허용)이 막으면 재현 절차만.
  결과(12/13, client-dev): PlayerController.setTerrain(world)·onFloorChange 추가(발 높이=groundAt, 이동 뒤 stairLink→setFloor, pose f 자동), lobby.ts 연결, demo `?mode=player&world=1&floor=&x=&z=&yaw=`, tools/stairs-walk.ts로 3F→2.5층 층참→2F→급식실→3F 걷기 통과(캡처 tools/out/stairs/, 콘솔 에러 0). 서버 이동 검증은 net 모드에서 미확인. layout.test·world/stairs.test 2건은 T3-1c 쪽 진행 중 실패(내 변경 아님).
- [x] **T3-1c 계단실 벽·난간 충돌과 시야 (shared)** · integrator(opus)
  읽기: TASKS T3-1 결과 줄, client/src/world/stairs.ts(치수만), shared/layout.ts(walls·sightWalls), server/src/validate.ts(이동 검증이 쓰는 벽)
  계단실 중앙 벽·난간·반층 방 벽을 layout의 충돌 벽과 시야 벽에 넣어 서버 이동 검증·추격자 시야·길찾기가 월드와 같게. 층 전환 판정(계단 노드)이 클라 stairLink와 같은 위치인지 테스트.
  완료 기준: 테스트, typecheck·test·build 통과, 시뮬 `npx tsx tools/sim-chase.ts --games 200 --seed 1` 목표 안. server/src/는 validate의 벽 출처만 바뀌는 정도로(T2-5a가 뒤이어 손댐).
  결과(12/13, integrator): 원인 = 중앙 벽이 클라 extraWalls에만 있고 layout walls에 없었음, 그리고 nav 계단 노드가 중앙 벽 선 위(x=cx)에 있었음. shared `stairGeom(rect)`·`LAYOUT.STAIR_ENTRY_D·STAIR_STEPS·STAIR_TREAD`(클라 dims·stairs.ts가 이 값을 씀), 중앙 벽을 `FloorLayout.walls`로 옮김(서버 validate·시야·길찾기·클라 충돌 공통, server/src 코드 변경 없음). nav 계단 = out·S + 층 사이 U·L·D, L 주인 = 반층이면 아래층 아니면 위층. 테스트 176→181: 중앙 벽·층 전환 간선(shared), 중앙 벽 관통 거부(validate), nav 경로를 월드 stairGroundRel/stairLinkRel로 걸어 층이 같은 자리에서 바뀌는지(client/src/world/stairs.test.ts). typecheck·test·lint·build 통과, 시뮬 시드1 따돌림 56.4%·잡힘 1.94·끼임 0(전 57.1%·1.99). 남은 것: 2D 시야라 같은 층 안 위·아래 층참(±1.8m)끼리는 서로 보인다(실제는 층참 슬래브가 가림, 영향 작음).
- [x] **T3-1d 전 층 화면 점검 (특별실·급식실·강당)** · art-director(opus) — T3-1b 뒤
  읽기: STYLE.md, SPACES 특별실 절, TASKS T3-1 결과 줄. `npx tsx tools/world-tour.ts`로 층마다 3~4장 캡처해 직접 보고, 급식실·강당 달빛(창 없음) 조정, 특별실 가구가 STYLE과 맞는지, 삼각형·드로콜 한도. 고친 뒤 캡처를 `tools/out/world-all/`에.
  결과(12/13, art-director): 급식실 = 동쪽 높은 띠창 달빛(바닥 창틀 빛 + 빛줄기, 데칼) + 유도등, 강당 = 프로젝터 '신호 없음' 대기 화면이 유일한 빛(무대·객석 앞 번짐) + 유도등, 프리셋 `cafeteria`·`hall`. 자습실·에듀테크실 바닥 회색 카펫(`carpet`), 매점 냉장고를 껍데기 + 빛나는 뒤판으로(병 실루엣). 강당 무대 시점 40만 삼각형(한도 초과) → 19만(반층 방 안에서 본관 방 안쪽 숨김 + 의자 각진 상자). 전 시점 고 56~136콜·25만 이하, 콘솔 에러 0, lint·test 181 통과. 캡처 `tools/out/world-all/{before,high,low}`. STYLE 1·2·3·7절 갱신. 남은 것(world-builder 몫, 작음): B1 창밖이 벽돌만 보이는데 바닥에 달빛 창틀이 듦(지하 채광창으로 볼지 결정 필요), 에듀테크실 곡선 모둠 테이블·시청각실 흰 격자벽은 단순화된 상태.
- [x] **T3-2 층간 추격·방송 유인·보조 순찰자** · server-dev(opus) — 읽기: GDD 5절
  추가(P-24 ②): GDD 5절 '층 이동' 하위 4줄 — 한 층 60초 → 학생 있는 층 중 가중 무작위(학생 수 + 안 간 시간÷30, 방금 층 제외), 방송·'딩' 우선, 시작 후 60초는 5층 금지, 밤 시작 자리는 조마다 5층 3-1~3-6반, 보조 순찰자는 만들지 않음. 완료 기준에 여러 층 시뮬 1인당 잡힘 1~3회·긴장 공백 중앙값 240초 이하. 또 서버: 은신처 정원(T3-4 데이터) 적용과 `ui.hideFull`, 낮 순찰 혼잣말 `chaser.dayHum`.
  추가(12/13): T2-3 결과(지금 층에 쫓을 학생이 없으면 학생이 가장 많은 층으로 계단 이동)에 이어서 — 계단으로 쫓아 올라가고 내려가기(T3-1c 계단 노드), 반층 방 포함. H-13 리뷰의 '층 바뀐 직후 옛 층 snap 보간'(client/src/net)도 함께. GDD 5절 방송 유인·보조 순찰자가 데이터·수치가 비어 있으면 Q 항목으로 적고 기본값으로 진행.
  완료 기준: 테스트, 시뮬을 여러 층으로 돌릴 수 있으면 지표 목표 안, `TEACHER_PIN=임시 npx tsx tools/bots.ts` 30개 10분 틱 최대 ≤5ms, typecheck·test·build·lint 통과.
  결과(12/13): chaser.ts 층 고르기(60초→가중 무작위, 첫 60초 5층 제외, 추격·수색 +30초 뒤 끊고 떠남)·계단 따라가기(반층 포함)·방송 유인·딩 시 체류 재시작·낮 dayHum, 보조 순찰자는 두뇌만(방에 0명). room.ts 방송 판정(방송실·broadcastKey·세계별 쿨다운)·밤 시작 5층 3-n반·대기석 holdSeats 순서·은신처 정원(hideCapacity, ui.hideFull)·계단 예고 snap.c. net: 층 바뀌면 옛 층 snap 버림. 여러 층 시뮬 `npx tsx server/scripts/sim-floors.ts --games 20`: 1인당 잡힘 2.46·긴장 공백 중앙값 82.5초·끼임 0. 3층 sim-chase 56.4%/1.94. typecheck·test 233·build·lint 통과. **bots 30×10분 틱 최대 5.23·5.51ms(20구간 중 1~3구간 5ms 초과; 평균 2.7~3.2ms 중 소켓 쓰기 ~2.3ms·계산 ~0.4ms, 다른 작업과 동시 실행) — 단계 끝 15분 시험 때 조용한 상태로 재측정 필요.** Q-9(딩 범위·방송 세부) 등록.
  총괄 확인(12/13): typecheck·test 233 통과. 여러 층 시뮬 20판 1인당 잡힘 2.46·긴장 공백 중앙값 82.5초·끼임 0. 봇 30개 10분 틱 최대 5.23·5.51ms(다른 작업과 동시 측정) → 3단계 끝에 조용한 상태로 다시. 방송은 T4-1 아이템 뒤에 실제 사용. Q-9 기획실.
- [x] **T3-2c 계단실의 교무부장님 보이기 + 숨기 가득 안내 (클라)** · client-dev(sonnet)
  읽기: CONTRACTS 3절(T3-2 변경: 계단실 안이면 위·아래층 snap.c에도 실림, chaserSay dayHum, ui.hideFull), TASKS T3-2 결과 줄, client/src/ui/night.ts·remote.ts
  위·아래층에 실린 교무부장님은 `world.groundAt`으로 높이를 잡아 계단 위에 정확히 서게, 다른 층 계단참에서 랜턴 빛이 보이게. 숨기 거부(정원 초과)는 `ui.hideFull` 한 줄. 낮 순찰 혼잣말 자막.
  완료 기준: 로컬 서버 2탭으로 계단실에서 위층·아래층 교무부장님 캡처 `tools/out/stairs-chaser/`, 콘솔 에러 0, typecheck·test·build·lint 통과.
  결과(12/13, client-dev): ChaserView가 `world.groundAt`(nearY = chaserHint 층 높이 → 이후 직전 높이)로 계단·반층 방 위에 서고, lobby가 chaserHint 층을 RemoteView에 넘김. 숨기 가득은 night error 핸들러가 서버 msg(`ui.hideFull`) 그대로 자막, dayHum은 기존 chaserSay 경로. 잡힌 학생은 RemoteView가 대기석에 앉아(sit)·머그(mug)·탁자 쪽으로 그림. 캡처 `tools/out/stairs-chaser/`(`npx tsx tools/stairs-chaser.ts`, 임시 TEACHER_PIN 환경변수): 5층에서 본 4층·4층 A에서 본 5층 교무부장님(p15·p40·p70), 대기석 A가 머그 든 장면 `b-enters-hold-seated-A.png`(B도 잡혀 앉은 시점이라 '들어가 본 컷'이 아니라 맞은편에서 본 컷), 콘솔 에러 0. 사진 속 ♪ 아이콘은 ?debug=1 캡처라서 보이는 것. 위층 올려다보기 컷은 카메라 pitch 부호가 아래를 향해 계단 위 교무부장님을 위에서 내려본 듯함(p15가 랜턴 빛 확인용). typecheck·lint·test 233·build 통과.
- [x] **T3-4 대기 방·은신처 정원 데이터 (P-24 ①, Q-8)** · integrator(opus)
  읽기: PLANNING_INBOX P-24·Q-8 답, GDD 4·4-1절, SPACES office, shared/interactables.ts·types.ts, data/building.json, CONTRACTS 3절 4번
  `holdRoomId`를 `2f-main-office`로(대기석 8자리 위치를 데이터로), 은신처 사물에 정원(기본 1, 화장실 칸 2, 강당 무대 커튼 4)을 데이터 필드로, CONTRACTS 3절 4번 '은신처 하나에 한 사람' → '정원(데이터)'. server/src는 고치지 않는다(T3-2가 적용).
  완료 기준: 계약 테스트, typecheck·test·build 통과, 계약 변경 기록.
  결과(12/13): building.json `holdRoomId: 2f-main-office`·`holdSeats` 8자리(동쪽 끝 소파 둘레, u·v 비율)·`hideCapacity {wc:2, hall:4}`, types `HideSpot.capacity`·`BuildingDef.holdSeats/hideCapacity`, layout `holdSeats()`·`hideCapacity()`·`HIDE_CAPACITY_DEFAULT`. shared 테스트 2개 추가(59 통과), chaser 제외 전체 176 통과, shared·client(teacher 제외)·server(chaser.test 제외) typecheck 통과. 남은 실패는 모두 진행 중인 남의 작업: chaser.test 4개·`LURE_STAY_S`(T3-2), build의 `./teacherMap` 없음(H-15). 강당 무대 커튼 은신처는 아직 없음(만들면 hall=4 자동). T3-2가 할 일: 숨기 거부를 정원으로, 잡힌 자리를 `holdSeats` 순서로.
- [x] **T3-6 B1 창 정리 (Q-7)** · world-builder(sonnet)
  읽기: PLANNING_INBOX Q-7 답, SPACES 'B1 공통'·lab, TASKS T3-1d 결과 줄
  B1 창을 모두 없애고(달빛 바닥 패치도), 지구과학실 남벽에 높은 띠창 하나(아래턱 1.8m, 높이 0.6m, 달빛은 급식실의 절반). 캡처 `tools/out/world-all/`에 B1 2장, 삼각형 한도 안, typecheck·build 통과.
  결과(12/13, world-builder): B1 남·북 창·화장실 높은창·계단실 창·하늘빛·복도 달빛 웅덩이 제거, 지구과학실 남벽에 띠창 1(1.8~2.4m, 달빛 0.35/0.06 = 급식실의 절반, 창밖 벽돌 없음). 캡처 B1-earth-strip·B1-corridor-nowin, 10.7~13.5만 삼각형, 콘솔 에러 0. client typecheck의 world 오류 0(남은 tsc 오류는 server/chaser.ts `LURE_STAY_S`·T3-2 몫이라 build 전체는 거기서 막힘).
- [x] **T3-5 교무실 = 가장 따뜻한 방 (P-24 ①)** · art-director(opus) — T3-4·T3-6 뒤
  읽기: PLANNING_INBOX P-24 ①, ART_SIGNATURE 2절, STYLE 1절, SPACES office
  교무실(2층 중앙) 조명 프리셋: 호박색, 건물에서 가장 밝은 방, 문틈·복도 쪽 창으로 빛이 샘, 대기석 8자리. 완료 기준 = P-24 ①의 캡처 2장(복도에서 본 교무실, 대기석에 앉은 시점) 직접 확인, 드로콜·삼각형 한도 안.
  결과(12/13, art-director): 프리셋 `holdOffice`(대기 방 안에서만, STYLE 1-2절) + 늘 켜진 호박색 천장등·스탠드, 복도 쪽 창 시트지 발광(`warmFrost`)·복도 바닥 번짐·맞은편 벽 창살 무늬·문 안쪽 빛·문 쪽 실내등(복도에서 kOut), 밤에만(`rig.registerWarm` × warmK). 방 재배치: 마주 보는 책상 섬 4개(24자리) + 동쪽 대기석(holdSeats 그대로 소파 3·보조 의자 2, 낮은 탁자·머그·러그·스탠드·탕비 선반·게시판·시계). 캐릭터 `sit` 자세·`mug` 들기(김). 캡처 `tools/out/office-final/`(1-corridor-door·2-seat 외 5장, low/ 3장): 고 89~234콜·15~28만 삼각형(대기석 8명 최악 234/27.9만), 저 59~146콜, 콘솔 에러 0, client typecheck·test·build·lint 통과. **남은 연결(ui 구역)**: `ui/remote.ts`에서 상태 caught인 학생을 `setState('sit')`+`setCarry('mug')`+탁자 쪽 회전(CONTRACTS 1절) — 지금은 서 있는 자세로 보인다.
- [x] **T3-3 미니맵·층 표시·조원 위치** · Codex Astra 6.3 (ui/, 예비 client-dev)
  결과(12/13, Codex Astra H-14): 층·반층 팻말, 접는 종이 미니맵(내 위치·방향, 조원 점, 다른 층 ↑↓), 교무부장님 미표시, 오프라인·로컬 2탭 콘솔 에러 0, 캡처 tools/out/minimap/.
- [x] **T3-12 3단계 끝 기획 검토 (AUTOPILOT 1절)** · planner(fable) — H-19(Astra 다른 눈) 뒤
  보고 첫 줄에 지금 쓰는 모델 이름.
  자료: H-19와 같은 지표·캡처 3장(`tools/out/office-final/2b-rescue.png`, `tools/out/ui-stage3/teacher-section.png`, `tools/out/ui-stage3b/night-subtitle.png`), 리뷰 요약(docs/reviews/2026-12-13-stage3.md, 2026-12-13-stage3-code.md), Astra 다른 눈 `docs/reviews/2026-12-13-stage3-plan-astra.md`. PLANNING_INBOX Q-9.
  할 일: ① Q-9 답 ② Astra 지시의 채택 여부 ③ 4단계로 넘어가기 전 지시 최대 3개(Astra 채택분 포함) ④ 결정은 PLANNING_INBOX(새 P-번호)와 기획 문서에. 코드는 고치지 않는다.
- [x] **T3-14 서버 접속 방식 의견 (Q-10, 선생님 요청)** · planner(fable)
  보고 첫 줄에 지금 쓰는 모델 이름. 읽기: PLANNING_INBOX Q-10, docs/DEPLOY.md 2·3·5절, REVIEW_QUEUE R-5.
  할 일: Q-10에 추천 하나와 이유(수업 50분·30명·학교 와이파이·집 서버·공개 저장소 기준), 수업 당일 사고 대응 한 줄을 답으로 적는다. 돈·집 네트워크 공개는 선생님 결정이므로 '권고'로 쓰고 REVIEW_QUEUE R-5에 한 줄 덧붙인다. 코드·DEPLOY는 고치지 않는다.
  결과(12/13, planner = Fable 5.2): (가) 도메인 + Cloudflare 고정 터널 권고, (다)는 집 주소가 공개 저장소에 남아 권하지 않음. 차선 (나) + 수업 날 아침 재시작 금지 + 교실 노트북 서버 리허설. 당일 대응: 10분 전 휴대폰 데이터로 방 만들기, 끊기면 30초 뒤 노트북 서버로 새 방. 선생님 결정 대기(R-5). 4단계 안에 비상 절차 리허설(qa-runner).
- [ ] **T3-15 설치 뒤 작은 고칠 것 (12/13 미니PC 설치에서 발견)** · client-dev(sonnet) + server-dev(opus)
  ① (client-dev) Pages → 터널 → 미니PC 끝까지 시험(`tools/multi-check.ts --base https://meangyulim.github.io/sehwa-escape/ --server wss://<터널>`) 15개 중 'edge squeeze was on while A was the target'만 FAIL — H-18(밤 UI) 뒤 쫓기는 학생 화면 가장자리 남색 조임이 꺼졌는지, 시험의 선택자가 낡았는지 확인해 고친다. 결과 `tools/out/pages-tunnel/`.
  ② (server-dev) `server/scripts/start-tunnel.ps1`: git commit이 실패하면(예: user.email 없음) 바뀐 config.json이 작업 트리에 남아, 다음 `-SetUrl`이 원격과 비교하지 않고 'remote already points at'으로 끝난다 → 원격(`origin/main`) 내용과 비교하고, 실패 때 파일을 되돌린다. 테스트용으로 띄운 start-tunnel.ps1이 뮤텍스를 쥐고 남지 않게(T2-5a 때 띄운 것이 남아 있었음).
- [x] **T3-16 교사 화면 관전 (선생님 직접 요청 12/13)** · ① server-dev(opus) → ② Codex Astra H-20(ui/)
  읽기: CONTRACTS 3절 1번의 교사 줄(교사는 플레이어가 아니다·overview), shared/protocol.ts의 `snap`·`overview`·`obj`/`objs`, GDD 145줄(교사 화면 = 단면도).
  ① (server-dev) 계약 + 서버 + client/src/net: 교사 연결의 C `watch`로 학생 한 명 또는 교무부장님(separate 밤은 조 세계마다 하나)을 따라가기 시작·바꾸기·그만두기(교사 아니면 `error notAllowed`). 따라가는 동안 서버는 그 대상이 있는 층·세계를 그 층 학생이 받는 것과 같은 `snap`(같은 빈도, 대상이 층을 바꾸면 자동으로 따라감)과 그 세계의 `objs`(시작·세계가 바뀔 때)·`obj`로 교사에게 보낸다. 교사는 여전히 players·추격 대상·과반 모수·snap의 p에 들지 않는다. 대상이 끊기거나 나가면 어떻게 할지 계약에 적는다. client/src/net에 관전 시작·그만두기 함수와 교사용 snap 경로. 메시지 모양은 server-dev가 정하고 CONTRACTS 3절 1번 + '계약 변경 기록'에 남긴다.
  완료 기준(①): 테스트(관전 시작·층 이동 따라감·대상 바꿈·그만둠·학생이 watch 보내면 거부·separate 세계), typecheck·test·build·lint, 교사 1명이 관전해도 stage3-check load 틱이 지금보다 눈에 띄게 늘지 않음(짧게 5분이면 됨). 이 PC의 8787은 상시 서버(`C:\Users\LIM\sehwa-server`, 예약 작업)가 쓰므로 시험은 다른 PORT로, 상시 서버·터널은 건드리지 않는다.
  ② (Codex H-20, ① 뒤) 교사 화면에서 점·이름을 누르면 3D 관전 화면, 지도로 돌아가기. 세부는 HANDOFF H-20.
  기본값(총괄): 관전 화면에는 학생의 퍼즐 종이·HUD를 띄우지 않고 3D 세계만 보인다(교실 TV에 띄워도 다른 조에 답이 새지 않게). GDD 반영은 다음 planner 호출 때 함께.
  결과 ①(12/13, server-dev): C `watch {target: {p}|{c}|null}` → S `watching {target, world, gone?}` + objs, 대상 세계·층 snap(학생과 같은 문자열·틱, 교사에게는 혼자 층 2Hz 줄이기 없음)·obj, 졸음 대상은 계속·강퇴/세계 소멸은 gone, 연결 단위(net이 재접속 뒤 다시 보냄). net `watch()`·`unwatch()`·`watching`. 테스트 +7(서버 6·net 1), typecheck·test 265·build·lint 통과. load 5분(PORT 18787, `--watch` 추가): 관전 없음 틱 평균 1.95·최대 4.64ms / 관전 1명 2.02·4.67ms(관전 snap 9.3/s, 대상 16번 바꿈). 첫 관전 회차는 중간 4샘플 최대 6.4~7.4ms였으나 재측정에서 재현 안 됨(기계 잡음으로 봄).
  총괄 확인 ①(12/13): 변경은 server·shared·net·CONTRACTS·TASKS·tools/stage3-check.ts(--watch)뿐, typecheck·test 265·lint 다시 돌려 통과.
- [x] **T3-17 방 코드 없애기: 한 수업 = 한 방 (선생님 직접 결정 12/13)** (① 완료) · ① server-dev(opus) → ② Codex H-21(ui/, H-20 뒤)
  읽기: CONTRACTS 3절 1번(교사·학생 hello, 재접속, PIN 시도 제한, 방 20개), shared/protocol.ts `hello`·`welcome`·`error`.
  선생님 결정: 교사 PIN만 남기고 학생의 방 코드 입력은 없앤다. 모두 같은 수업에 들어온다고 본다. 중간 참여는 허용(지금 규칙 그대로: 밤에 처음 온 학생은 인원 적은 조 → 그 조 5층 시작 교실 앞).
  ① (server-dev) 서버에 '지금 수업' 방은 하나만: 교사가 PIN으로 들어오면 끝나지 않은 수업 방이 있으면 거기에 붙고, 없으면 새로 만든다. 판이 끝난 뒤 교사가 새 판을 열 수 있는 길(예: admin 명령)을 계약에 둔다. 학생 `hello`는 방 코드 없이 → 지금 수업에 들어감, 수업이 없으면 기다리라는 오류(새 코드, 클라가 몇 초마다 다시 시도할 수 있게). 기존 room 필드가 오면 무시하거나 그대로 받아도 됨(옛 클라 호환 여부는 server-dev 판단, 계약에 적기). 재접속 token·PIN 제한은 그대로. client/src/net의 hello도 맞춘다. 학생 밤 시작 자리·교무부장님 출발 자리가 판마다 고정인지(5층 3-n반 앞 / 2층 교무실) 테스트로 못 박는다.
  완료 기준(①): 테스트(수업 없음 → 대기 오류, 교사 생성 → 학생 입장, 교사 재접속은 같은 방, 판 끝 → 새 판, 중간 참여 자리), typecheck·test·build·lint, CONTRACTS 3절 1번·계약 변경 기록. 8787은 상시 서버가 쓰므로 시험은 다른 PORT.
  ② (Codex H-21, H-20 뒤) 입장 화면에서 방 코드 칸 없애기, 교사 화면의 방 코드 표시 정리, '수업이 아직 안 열림' 대기 문구(lines.json ui).
  결과 ①(12/13, server-dev): [x] 서버 지금 수업 하나(Hub.current), 교사 PIN = 붙기/없거나 끝났으면 새로, 학생 hello 방 코드 무시 → 없으면 `error noClass`(net이 3초마다 재시도), 새 판 = 교사 `admin new`(ended만, 연결된 사람 모두 새 방 lobby로 옮김). hello.room 선택·무시(옛 클라 호환). 테스트 room.test 'one class per server' 6개(밤 시작 자리·교무실 출발 판마다 고정 포함)·net.test 실제 ws·client net 3개, typecheck·test 277·build·lint 통과. `ui.noClass` 임시 문구 넣음(② 다듬기). ②가 할 일: entry의 방 코드 칸·교사 방 코드 표시 제거, noClass 대기 화면, 판 끝 화면에 '새 판'(admin new) 버튼, 다른 room의 welcome이 다시 오면 낮 대기실로.
  총괄 확인 ①(12/13): server·shared·net 테스트 258 통과(전체는 server-dev 277), typecheck 오류 0. lines.json은 ui.noClass 한 줄만 이 커밋에(나머지는 H-20 몫).
- [x] **T3-18 시작 흐름 다시 짜기 (Q-11, 선생님 직접 결정)** · planner(fable)
  보고 첫 줄에 지금 쓰는 모델 이름. 읽기: PLANNING_INBOX Q-11, GDD 3-1·4·8절, STORY 4-1·5절(B0), PLANNING_INBOX P-23·P-25, TASKS T3-17.
  할 일: Q-11의 ①~⑤에 답해 새 P-번호로 PLANNING_INBOX에 적고, GDD·STORY의 해당 절을 고친다. 선생님 결정(시작 전 3D 없음·대기 화면에서 조·낮은 시작 애니메이션으로·스폰 고정·중간 참여)은 바꾸지 않고 그 안에서 설계한다. 구현 작업은 TASKS에 새 항목으로(서버 계약 → 대기 화면 UI → 시작 애니메이션 순, 담당 구역은 COLLAB 표대로). 코드는 고치지 않는다.
  완료 기준: P-번호 1개, GDD·STORY 고친 절 목록, 새 TASKS 항목, Q-11 체크.
  결과(12/13, planner = Fable 5.2): P-26 — 대기 화면(2D) 조 카드 3×2, 정원 그대로·교사 옮기기는 정원 무시, 낮 = 시작 때 20초 한 컷(그 조 5층 3-N반 자리, 칠판 주번·복선 대사 4줄), 조작 안내는 밤 첫 60초 ui.nightHints, 늦은 학생은 컷 없이 밤부터(lateJoin·5초 무적), 교사 관전 GDD 8절, 중앙교무실→교무실. GDD 2·3-1·3-2·4·4-2·5·6·6-1·7·8, STORY 1·3·4-1·5(A0), ART_SIGNATURE, SPACES, IDEAS 고침, lines.json 덧붙임.
  총괄 확인(12/13): lines.json에 H-20(관전)·T3-17(noClass)·P-26 키가 모두 남아 있음, 새 작업 T3-20·T3-21·H-23로 옮김.
- [ ] **T3-19 손글씨 글꼴·입장 화면 그림 (선생님 직접 요청 12/13)** · Codex Astra H-21(글꼴) → H-22(그림)
  선생님 승인: 나눔펜·개구 손글씨 글꼴 내려받기(총괄이 받아 둠 `C:\Users\LIM\sehwa-fonts\`, 저장소 밖), 둘을 비교 캡처한 뒤 하나로. 입장 화면에 그림(ASSETS.md 절차, 원래 T5-0의 타이틀 그림을 당겨 옴).
  결과 글꼴(12/13, Codex H-21 → 총괄 확인): 두 글꼴 부분 글꼴(나눔펜은 예약 이름 때문에 Sehwa Pen으로 이름 바꿈), 비교 캡처 tools/out/hand-fonts/, 기본값 개구(태블릿에서 더 읽힘) → 선생님 결정 보류(12/13, 더 고민 중), T3-25에서 두 글꼴 비교 캡처, 첫 로딩 +9.8KB. 입장 화면 그림은 H-22 대기.
- [x] **T3-20 시작 흐름 계약 + 서버** · server-dev(opus), T3-17 ①과 같은 묶음(hello가 겹침). 읽기: GDD 3-1·3-2절, CONTRACTS 3절 1번, shared/protocol.ts. 할 일: ① 대기 중에는 위치·snap을 주고받지 않는다(학생은 조 카드 선택 메시지만, 정원 검사·옮기기·교사 조 수 변경·교사 옮기기는 정원 무시) ② '시작' → 조 확정(미정 자동 배정)·좌석 배정(조 안 순번 → 그 조 5층 3-N반 좌석, 판마다 같음) → 낮 컷 구간 `INTRO_S` 20초(shared 상수) 뒤 밤 시계 0초. 시작 신호에 컷 시작 시각과 그 조의 사물함 clue 한 줄을 싣는다(T4-0 ②의 '로비에서 clue'를 이것으로 바꿈). 컷 구간에는 입력 무시·교무부장님 2층 교무실 정지·타이머 정지·일시정지 거부 ③ 컷 도중 입장 = 자동 배정 후 밤부터, 밤 중 첫 입장 = 인원 적은 조·시작 교실 문 앞·5초 무적 ④ 서버의 낮 순찰 교무부장님 제거. 완료 기준: 항목마다 테스트(자리·교무부장님 출발 자리가 판마다 같음 포함), typecheck·test·build·lint, CONTRACTS·계약 변경 기록. (P-26)
  결과(12/13, server-dev): phase `intro` + S `intro {ts, at, nightAt, clue}`(학생만 clue = variant.ts startClue, 퍼즐 '@start' 조별 변형) · 대기 중 pose·snap·overview·교무부장님 없음(C team 만, 정원만 검사) · admin `teams`·`mode`(대기 중) → S `setup` · setTeam 정원 무시 · 좌석 = 조 안 id 순 → 5층 3-N반 classroomSeats[k] 의자, yaw π · 컷 동안 입력 버림·교무부장님 교무실 정지·endsAt null·pause 거부 · 컷 도중 입장 = 그 판에 있는 조 중 최소 → 다음 좌석 + intro, 밤 중 첫 입장 = 앞문 밖 복도·5초 무적·welcome.late · 0명인 조는 그 판에 없는 조(자동 배정·separate 교무부장님 제외) · 낮 순찰 제거(greet 무시) · client net `serverTime()`·setup 반영. 서버 테스트 177 + net·protocol, typecheck·test 287·build·lint 통과. 남은 것: tools/bots.ts 등 qa 도구는 밤까지 20초 더 기다림(코드 변경 불필요해 보임, 미확인), data/puzzles.json `_note`의 '3층 2-N반 칠판' 문구는 낡음(content 구역).
  총괄 확인(12/13): 변경은 server·shared·net·CONTRACTS·TASKS뿐, typecheck 0·test 287·lint 통과. data/puzzles.json _note의 낮 대기실 문구는 총괄이 P-26에 맞게 고침. 도구(bots·multi-check·stage3-check·ui-capture)는 H-23에서.
- [x] **T3-21 낮 한 컷 + 밤 첫 60초 안내** · client-dev(sonnet, 연출·player) + art-director(opus, 5층 낮·전환 프리셋 값) — T3-20 뒤. 읽기: STORY 4-1절·5절 A0·B0, GDD 3-2절, ART_SIGNATURE 2-1절, lines `_note`. 할 일: 시작 신호에 맞춰 3D를 켜고 A0 타임라인대로 고정 카메라 컷(자막은 기존 자막 경로, 소리 꺼도 읽힘), 전환 끝 = 1막 밤 프리셋 값, 암전 → B0. 3초 넘게 늦으면 컷 없이 밤에 합류, 준비가 덜 된 태블릿도 같은 길. `ui.nightHints` 3줄(기존 `ui.hints` 자리), 중간 참여의 `lines.lateJoin`. 낮 3층 대기실 진입 코드와 3층 2-N반 조 팻말·칠판 주번은 걷어 낸다. 완료 기준: 컷 캡처 4장(칠판 / 앞문의 교무부장님 / 전환 중간 / B0 첫 화면 — 낮과 같은 구도), 두 탭에서 컷 대사 시각 차이 0.5초 이내, 30fps, 콘솔 에러 0. (P-26) — art-director는 ART.md/STYLE의 '전환 10초' 표기를 8초로도 고친다
  결과 art-director(12/13): 전환 8초(art 기본값·STYLE·ART·json), 끝 = 그 막·방 밤 값 그대로(freezeDusk(1) = 밤 캡처 확인), 전환 중 손전등 0 → 끝날 때 켜짐, 낮 교실 프리셋 조정(햇빛 6.4·하늘 #CFDCEE 0.95)·duskA 저품질 바닥 빛 0.36, `art.setAct(a, instant)`·`actOf(층)` 추가. 컷 순서·구도(칠판/앞문 교무부장님 멈춤 자리/창/책상)는 STYLE 1-1절. client-dev 몫: 지금 게임은 setAct를 부르지 않아 밤이 늘 2막 색 — 컷 시작에 setAct(1,true), 층 바뀔 때 setAct(actOf). 캡처 tools/out/intro-look/final/(고·저 4장).
  결과(12/13, client-dev): ui/game.ts(3D, 시작 신호 때 처음 만듦)·transition.ts(A0 20초 컷·늦으면 건너뜀·B0)·chalk.ts(칠판 낮/밤 글씨, 세계 낙서 덮음)·lobby.ts(2D 대기 임시판, H-23이 교체), night.ts nightHints 3줄·lateJoin·setAct 연결, lines.board.dayHead 추가. 한계: 컷 캡처 4장·30fps는 headless 소프트웨어 GL이라 미측정, 서버 spawn yaw(π)가 클라 규약과 달라 클라가 칠판 쪽으로 덮어씀, 밤 중 늦은 입장은 clue(주번)를 못 받음.
  총괄 확인(12/13): 변경은 ui(game·chalk 새 파일, lobby·night·transition)·lines.json board 줄뿐, client typecheck 0·client test 46. art 몫(8초 전환·5층 낮/노을)은 캡처 sheet-high 직접 봄. board.dayHead "야자 22:00 종료"는 STORY 4-1 칠판 범위라 채택. **미확인**: 컷 캡처·30fps·두 탭 대사 시각 → T3-21c.
- [x] **T3-21b 낮 컷 뒤 서버 손질** · server-dev — ① 시작 좌석 spawn yaw를 클라 규약(CONTRACTS)과 맞춘다: 지금 서버 π는 클라에서 +z(칠판 반대)를 보게 돼 클라가 덮어쓰는 중. 칠판을 보게 서버 값을 고치고 계약에 방향 규약을 한 줄 적는다. ② 밤에 처음 들어온(컷을 못 본) 학생도 자기 조 주번 clue를 받게 한다(welcome.late 또는 intro와 같은 모양의 메시지, 계약에 기록). 테스트로 고정. 클라 쪽 덮어쓰기 제거는 client-dev가 H-23 때 함께.
  결과(12/13): 좌석 yaw π→π/2(`SEAT_YAW`, 앞=(−sin,−cos)), yaw 규약을 CONTRACTS 1절·protocol `Spot`에 기록. 밤 학생 welcome에 `clue`(intro.clue와 같은 값 — late·새로고침·밤 조 이동) 추가·계약 기록. 테스트 3개, typecheck·test(서버 178·shared 64)·lint 통과. client-dev H-23: 좌석 yaw 덮어쓰기 제거 + `welcome.clue`를 late 입장 때 표시.
- [x] **T3-21c 낮 컷 실제 화면 확인** · qa-runner — 시험 포트 서버(8787 말고) + 로컬 클라이언트로 교사 1·학생 2를 붙여 시작: playwright는 channel chrome + GPU 인자(--ignore-gpu-blocklist --enable-gpu --use-angle=d3d11). 확인: 컷 네 장면(칠판·앞문 교무부장님·노을 창·책상) 캡처 tools/out/intro-cut/, 두 탭 대사 시각 차이 0.5초 안, 컷 중 fps, 3D 만드는 데 걸린 시간(3초 넘으면 보고), 밤 시작 뒤 nightHints, 콘솔 오류 0. 고치지 말고 결과만 TASKS에.
  결과(12/13, qa-runner → 총괄 기록): 도구 tools/intro-cut-check.ts(시험 서버·Vite·교사1·학생2 한 번에, --noshots는 fps·대사 시각만). 통과: 3D 만들기 1.7~2.0초(한 번 5.9초), 두 탭 대사 차이 0~54ms, 밤 시작 nightHints[0], 콘솔 0. **실패**: ① 컷 2초·9.6초 부근에서 3.5~6초 멈춤(매번 같은 두 지점, 첫 렌더 셰이더 컴파일과 교무부장님 사라짐·달리는 발소리 시점 의심) → 대사 5줄 중 2줄 누락, 암전 해제가 7.1초로 밀림. ② 밤이 되면 시작 자리(23.85, 2.77)에서 사방으로 못 움직임(좌석 충돌 의심). ③ 칠판 장면 캡처 없음(정지 탓), 캡처는 flow.seek로 시각 고정해 다시. → T3-21d.
- [x] **T3-21d 낮 컷 멈춤 + 밤 시작 자리 갇힘 (모듈 걸친 버그)** · integrator — H-23 client-dev 몫 뒤(transition.ts가 겹침). 재현: `npx tsx tools/intro-cut-check.ts --noshots`(T3-21c 결과 줄). ① 밤 시작에 학생이 좌석에서 못 움직이는 원인을 찾아 고친다(서버 좌석 자리·클라 충돌 어느 쪽이든, 겹친 충돌체에서 빠져나오는 안전장치 포함). ② 컷 중 수 초 멈춤을 없앤다(암전 2초 동안 셰이더·재질 미리 컴파일 등). 기기가 잠깐 멈춰도 대사가 빠지지 않게(늦게라도 보이게) 한다. ③ intro-cut-check로 fps 30 이상·대사 5줄·이동 확인, flow.seek로 네 장면 캡처 tools/out/intro-cut/. 태블릿 실기 fps는 다음 실기 시험에서.
  결과(12/13, integrator): 원인 ① 서버 좌석 자리(의자 = 책상 중심+0.17)가 책상 충돌 상자(반 깊이 0.23) 안이라 resolveCircle이 안쪽으로 밀어 갇힘(행 간격 0.84라 뒤로는 못 빠짐) → player/physics `escapeOverlap`(가장 가까운 빈 자리, 통로로 0.6m)을 충돌체 다시 만들 때마다(시작·순간이동·문 닫힘), 회귀 테스트 player.test. ② 멈춤 = 셰이더 첫 사용 컴파일: 첫 프레임(3.9초) + 교무부장님이 숨을 때 랜턴 점광이 빠져 조명 개수(셰이더 키)가 바뀌어 전 재질 재컴파일(9.6초 3초) → chaser/view 숨길 때 점광은 장면에 남김(세기 0, 아래로 치움), `art.compile()`(합성기 버퍼 기준 병렬 컴파일 + 후처리 재질 + 타일 텍스처 대기) 끝날 때까지 game.ts가 그리지 않음(검은 화면 ~3.3초, 컷 시계는 그대로 흐름), transition 대사는 늦어도 순서대로 보임(대기열, 최소 1.2초). ③ intro-cut-check: 컷 중 멈춤 0(검은 화면 안 0.1~0.4초만), fps 53, 대사 5줄 두 탭 차 0.4초 안, 이동 PASS, 콘솔 0. flow.seek 캡처 tools/out/intro-cut/(칠판은 3.9초). typecheck·test(client 47)·build·lint 통과. 남은 것: 칠판 장면이 검은 화면 탓에 2초→약 1초로 짧아짐(느린 태블릿은 더 짧음), 태블릿 실기 fps.
  총괄 확인(12/13): intro-cut-check 결과 파일 13항목 모두 PASS(컷 fps 54.9, 대사 5줄 두 탭 차 0~404ms, 밤 걷기 뒤 nightHints[1], 콘솔 0). 캡처 1-board(칠판·주번)·6-night-hint2(밤에 걸어 칠판 앞까지 감) 직접 봄. client typecheck 0·test 47. 남은 것: 컴파일 대기로 암전이 약 3.3초가 되어 칠판 장면이 약 1초로 짧아짐 — 태블릿 실기 때 보고 필요하면 컷 시간표 조정.
- [x] **T3-23 전체화면 버튼 + 주소창에 잘리는 화면 (선생님 직접 요청 12/13)** · client-dev(12/13 Astra 한도 절약으로 이관) — 세부는 HANDOFF H-25. H-23보다 먼저. 아이폰 사파리는 웹 전체화면을 막으므로 홈 화면에 추가 안내로 대신.
  결과(12/13, client-dev): ui/fullscreen.ts(입장 제스처 전체화면+가로 잠금 시도, 상단 중앙 44px 토글, iOS는 addToHome 쪽지 7초, 홈앱이면 숨김), manifest.webmanifest, index.html meta·100dvh, game.ts visualViewport/orientation 재맞춤, lines.ui 3줄. typecheck·test·build·lint 통과. 미확인: 모바일 흉내 캡처(tools/out/fullscreen/)·버튼이 교사 화면 상단과 겹치는지.
  총괄 확인(12/13): 모바일 흉내 캡처를 총괄이 찍음(tools/out/fullscreen/, 안드로이드 812×375·아이패드·아이폰 가로 × 교사 입장·학생 입장) — 버튼 44px 상단 가운데, 콘솔 오류 0, 아이폰 흉내(전체화면 API 없앰)에서 누르면 홈 화면 추가 쪽지 뜸. 홈 화면 앱 시작 주소가 개발용 기준 장면(./)이라 학생 입장(./?mode=lobby)으로 총괄이 고침. client typecheck 0·build 통과. 남은 것: 아이폰 홈 화면 아이콘(apple-touch-icon PNG)과 버튼 자리 다듬기는 T3-25, 교사 대시보드 상단과 겹침은 H-23 캡처 때 확인.
- [x] **T3-25 입장 화면 꾸미기 (+ 손글씨 두 가지 비교 캡처)** · art-director(주도·직접 구현) — T3-23 뒤(같은 입장 화면 파일). 선생님(12/13): "입장 화면 이미지 생성은 괜찮은데 꾸미는 것은 클로드가, 아트 디렉터 끼고", "폰트는 이것(개구) 말고 다른 것이 괜찮다". 읽기: docs/STYLE.md, ART_SIGNATURE 1·2절, ART.md 6절. 대상: 교사·학생 입장 화면과 수업 대기(noClass) 상태(client/src/ui/entry.ts와 그 CSS). 그림 title.webp는 그대로 쓰고 새로 만들지 않는다. 할 일: 그림과 어울리게 제목·입장 쪽지·버튼·체크박스·비상 주소 접기를 다듬는다(폰 교사 캡처에서 체크된 항목 형광펜 칸이 글자와 어긋나 보임). 움직임은 가볍게, 줄임 설정 존중. 손글씨는 선생님이 더 고민 중(12/13) — 기본값(개구)·두 글꼴 파일·&hand= 옵션은 그대로 두고, 꾸민 입장 화면을 두 글꼴로 각각 캡처(*-gaegu.png·*-pen.png)해 비교용으로 남긴다. 전체화면 버튼(상단 가운데, fullscreen.ts) 자리·모양도 입장 화면에 맞추고, 아이폰 홈 화면 아이콘(apple-touch-icon 180px PNG, title.webp에서 잘라 만들기 가능)을 manifest·index.html에 넣는다. 정한 모양을 STYLE.md UI 절에 적는다. 완료: 태블릿·폰·PC × 교사·학생 캡처 tools/out/entry-polish/, 첫 로딩 크기, 콘솔 오류 0, typecheck·test·build·lint. 동시 작업 경계(12/13): H-23(client-dev)이 lobby·fakeNet·transition·night를 고치는 동안 T3-25는 entry.ts·fullscreen.ts·ui/fonts·theme.css의 손글씨 변수만 고친다.
  결과(12/13, art-director): entry.css 새로 둠(입장 규칙을 stage.css에서 옮김) — 그림 속 불 켜진 창이 숨 쉬는 호박색 빛, 귀퉁이 비네트, 손글씨 제목 두 줄 + 붓 밑줄, 형광펜을 글자 상자에 붙여 어긋남 고침(폰 ✓ 겹침도), noClass = 도장 + 손글씨 메모 + 눌린 버튼 점 셋, 비상 주소는 절취선 밑, PC 큰 화면 ×1.2, 줄임 설정 존중. 전체화면 버튼 = 터치 버튼 재료(입장 화면만 글자 붙임). apple-touch-icon 180 + icon-192/512(창 + 달) → index.html·manifest. **총괄 지시(12/13)로 손글씨 기본값은 개구 그대로, 두 파일·&hand= 유지** → 비교 캡처 tools/out/entry-polish/{tablet,phone,pc}-{teacher,student,noclass}-{gaegu,pen}.png. 글꼴 빠짐: fonts.ts가 손글씨를 lines 일부·제목 글자만 잘라 대기 화면 '조·하면'만 손글씨로 섞였음 → 손글씨 두 굵기를 UI 글자 전부로 다시 자름, 캡처 fallback-*.png로 섞임 없음 확인. 첫 로딩 629KB(개구)/628KB(펜), 콘솔 오류 0, typecheck 0·test 289·build 통과, lint는 tools/tmp/h23-capture.mjs(남의 파일)만 실패. STYLE 6절 글꼴·입장·전체화면 갱신.
- [x] **T3-26 창밖 풍경: 주차장 뒤 막 없애기 + 교실 창 왼쪽 세화여중 (선생님 직접 요청 12/13)** · art-director — 선생님(고쳐 말함): "복도 창 너머 주차장 뒤에 있는 막 같은 것"을 없애 달라, "교실 창 왼쪽에 세화여중이 보여야 한다, 살짝 구현". ① 복도 북쪽 창밖 원경에서 주차장 뒤를 가리는 판(배경 판·안개 카드·단색 띠 등)을 찾아 없애고, SPACES 1절대로 주차장 너머 큰 도로·고층 아파트 단지 실루엣이 보이게 한다. ② 교실 남쪽 창에서 보면 왼쪽(동쪽)에 세화여중을 낮은 학교 건물 + 회색 지붕 체육관 덩어리로 간단히 세운다(SPACES 1절·TASKS 123줄 동쪽 설명, 참고 사진·간판 글자 없이 덩어리와 창 불빛 정도). 복도 북쪽 창 동쪽 끝에서도 그 체육관이 보이면 맞다. 밤·낮, 고품질·저품질 모두. 원경은 싸게(낮은 폴리곤·합친 메시, 그림자 안 받음), fps가 떨어지지 않게. world 쪽 원경 코드도 고쳐도 된다(ui·player는 integrator 작업 중이라 건드리지 않음). 완료: 같은 자리 전후 캡처(3층·5층 복도 창, 3층·5층 교실 창, 낮·밤) tools/out/window-clear/, typecheck·test·build.
  art-director 결과(12/13): '막'의 정체 = 2·3·4층 복도 창 6m 앞에 선 가짜 벽. shared/layout.ts hLineWithGaps가 범위 밖 틈 때문에 반층 급식실 남벽을 x 29→118.6까지 늘였고(창 하단 2/3를 가림), floor.ts는 북쪽 방 사이 수십 m 틈마다 문 위 '보'를 걸어 5층까지 가로 띠가 떠 있었다 → 둘 다 고침(범위 밖 틈 무시, 4.5m 넘는 틈엔 보 없음). 원경(exteriorWorld.ts): 창을 회색 벽처럼 채우던 도로 앞 고층 3동 숨김, 도로 건너 보도 가로수 줄, 동쪽 이음에 낮 색 추가(전엔 낮에도 밤 색), 세화여중 = 본관 동쪽 4층 크림색 학교 동(남북으로 길게, 운동장 동쪽 변) + 북측 회색 박공 지붕 체육관(38×20), 창 띠·창살·밤 불빛 몇 칸, 글자 없음, 합친 메시 1개·그림자 없음. 유리는 원인이 아니라 그대로 둠. 체육관은 동쪽 끝 북쪽 화장실 돌출부에 가려 복도 창에선 안 보임(교실 창·위치상 정상). 전후 캡처 tools/out/window-clear/{before,after}/ (3F·5F × 복도 corrN·corrNE·교실 classSE × 낮·밤 × high·low, tools/window-capture.ts), 콘솔 오류 0, 드로콜 -1~2·삼각형 +5k·fps 변화 없음, typecheck 0·test 289·build 통과.
- [x] **T3-22b 반복 소리 이음새 22ms 끊김** · client-dev — H-26(Astra 청취) 결과: wait·school·wind·crickets·fluor·kettle·tap을 반복 재생하면 경계에서 약 22ms 끊김. 원인은 mp3 인코더 앞 여백(디코딩 길이가 manifest 길이보다 529샘플 김). 반복 소리는 loopStart를 앞 여백만큼, loopEnd를 loopStart+manifest 길이로 잡거나(필요하면 10ms 교차 페이드), 다른 방법이면 근거를 적는다. iOS에서도 같은 방식이 통해야 한다. 확인: ?mode=sound에서 반복 파일 7개 이음새 파형을 OfflineAudioContext로 렌더해 경계 전후 무음·급변이 없는지 수치로, typecheck·test·build.
  결과(12/13, client-dev): engine.loopPoints()로 loopStart=디코딩길이−manifest 길이(앞 22.04ms, 실측 RMS가 본문의 1/10 이하인 여백), loopEnd=끝. 반복 소스에만 적용(iOS도 WebAudio 표준). ?mode=sound의 seamReport(window.__seam)로 7개 파일 OfflineAudioContext 렌더: 이음새 무음 0.02~0.04ms, 이음새 단차/직전 50ms 최대 단차 비 0.26~1.45(튐 없음). typecheck 0·test 289·build 통과.
- [x] **H-23 대기 화면 UI + 도구 고치기 (P-26)** · client-dev(대기 화면 UI·fakeNet) + qa-runner(tools: bots·multi-check·stage3-check·ui-capture) — 12/13 Astra 한도 절약으로 이관. T3-21 뒤(임시 2D 대기 화면 lobby.ts를 새로 짬). 세부는 HANDOFF H-23. 동시 작업 경계(12/13): T3-25(art-director)가 entry.ts·fullscreen.ts·fonts·theme.css를 고치는 동안 client-dev는 lobby·fakeNet·transition·night와 대기 화면 전용 CSS만. qa-runner의 도구 몫은 client-dev 몫이 끝난 뒤.
  art-director 검토(12/13, tools/out/lobby-ui/ + entry-polish/fallback-*.png): 고칠 것 — ① 22px보다 작은 라벨(조 수·조 운영 방식·접속 n명)은 손글씨 말고 --sans 700(글꼴 빠짐을 고치니 작은 손글씨가 흐리게 읽힘) ② 학생 조 고르기: 위 빈 띠(태블릿 60~190px)와 카드 아래 빈칸이 커서 떠 보임 → 카드 높이를 내용에 맞추고 묶음을 세로 가운데, 제목은 입장 화면처럼 손글씨 + 호박색 밑줄 ③ 내 조 카드 전체를 호박색으로 칠하지 말고 종이 그대로 + 호박색 3px 테두리 + 조 이름에 형광펜 ④ 가득 찬 조는 회색 판 말고 종이 55% + '가득' 도장. 펜 글꼴이면 조 번호가 작아 보이니 --hand-bold가 400일 때 1.15배.
  art-director 고침(12/13, lobby.css·teamBoard.ts만): 작은 라벨(접속·조 수·조 운영 방식)은 sans, 학생 화면은 제목 + 붓 밑줄과 카드 묶음을 가운데 한 덩어리로, 학생 카드 = 자리마다 괘선(빈자리 점선, 교사 카드는 점선 칸), 내 조 = 종이 그대로 + 호박색 테두리·들림 + 조 이름 형광펜 + '확인' 도장, 가득 찬 조 = 바랜 종이 + 인원수가 빨간 도장(회색 판 없앰), 펜이면 조 번호 1.15배. 전후 캡처 tools/out/lobby-polish/(before/, -pen), 콘솔 오류 0, typecheck 0·test 289·build 통과.
  결과 client-dev 몫(12/13): [x] lobby.ts 새로(조 카드 3×2·맨 위 한 줄·접속 인원, 3D 없음·프레임 콜백 0 확인), teamBoard.ts·lobby.css 새 파일(학생·교사 공용 카드 판), 교사 대기 화면(같은 카드 판·조 미정·조 수/모드 admin teams·mode·이름 눌러 옮기기=setTeam, 지도는 시작 때 만듦), fakeNet 새 흐름(조 수·모드·intro 20초→밤), transition 서버 yaw 덮어쓰기 제거·welcome.clue(늦은 입장) 연결, lines.ui phase.lobby '대기 중'·classOf·connected, fonts 다시 만듦. 캡처 tools/out/lobby-ui/(태블릿·폰·PC × 학생·교사·옮기기 창·4조·시작). typecheck·test 288·build·lint 통과, 콘솔 오류 0. 한계: 멋 부리기 토글은 미구현(4단계), 가득 찬 카드 누름(teamFull 한 줄)은 코드만 확인·캡처 안 함, 진짜 서버 연결은 안 해 봄. 남은 것: qa-runner의 tools(bots·multi-check·stage3-check·ui-capture `[name=room]`).
  총괄 확인(12/13): 3층 복도 창 낮 전후·3층 교실 창 낮 캡처 직접 봄 — 창 아래 2/3를 가리던 가짜 벽이 사라지고 가로수·아파트가 보임, 교실 창 왼쪽에 세화여중 동이 보임. shared/layout.ts 수정(벽 선분 범위 버그)은 서버도 쓰므로 배포 때 서버 재시작 필요. 전체 typecheck 0·test 289.
  결과 qa-runner 도구 몫(12/13): bots(조 카드 직접 선택·full 재시도·컷 동안 정지·hideTaken 따로 셈·--local은 무작위 임시 PIN)·multi-check·stage3-check·ui-capture·intro-cut-check(임시 PIN 무작위, 조 카드 셀렉터)를 P-26 흐름으로 고침. bots 30 × 3분 exit 0(teamed 30·intro 30·night 30·오류 0, hideTaken 2), ui-capture 태블릿 콘솔 0. multi-check는 밤 걷기 'Walk timed out'에서 멈춤 → T3-21d 뒤 재실행, stage3 load 1분은 틱 지표 미달(기존 STATUS 항목).
  총괄 확인(12/13, client-dev 몫): 캡처 tools/out/lobby-ui/ 태블릿 학생·교사 직접 봄 — 카드 3×2·정원 흐림·교사 조 수/모드 버튼 동작. **문제**: 일부 글자가 다른 글꼴로 섞여 보임("시작하면"의 "하면", "1조"의 "조", "조 수") → 글꼴 부분집합에 글자가 빠진 것으로 보임, T3-25(art-director)가 글꼴 파일을 만지는 중이라 함께 확인. 화면 승인은 art-director가 T3-25 뒤 캡처로. 남은 것: qa-runner 도구 몫.
  결과(12/13, qa-runner 도구 몫 → 총괄 기록): bots·multi-check·stage3-check·ui-capture·intro-cut-check를 새 흐름(조 카드 → 시작 → 20초 컷 → 밤)에 맞춤, lint 통과. 봇 30+교사 1분: 입장·조 선택·컷·밤 30/30, 오류 0. ui-capture 태블릿 콘솔 0. **남은 실패**: multi-check 밤 걷기 시간 초과·브라우저 4초 멈춤 → T3-21d와 같은 원인으로 보고 T3-21d 뒤 다시. 봇 3분 notAllowed 2건("이미 누가 있어") → 총괄 판단: 숨을 자리가 찬 것은 정상 게임 응답이라 도구가 오류로 세지 않게 고친다(qa-runner). stage3 틱 평균 2.8ms·최대 22.9ms는 기존 틱 문제(T3-15)로.
  결과(12/13, qa-runner multi-check 재실행 → 총괄 기록): 밤 걷기 실패는 도구 경로 문제(좌석→복도 직선이 책상·닫힌 문에 막힘)로 확인, routeTo가 책상 줄 통로→가까운 문(layout room.doors, 문 열기 interact)으로 가게 고침. 3회 중 1회 끝까지 PASS(입장·조·컷·밤·스냅샷·잡힘·숨기·구출·해제·서로 보임·콘솔 0). 나머지 2회: B가 구출하러 가다 5층 복도에 남은 교무부장님에게 잡힘(시험 시나리오 문제, 게임 설계상 정상일 수 있음), 가장자리 조임 1회 FAIL(T3-15), 브라우저 탭 크래시 1회(원인 미상). → H-23 [x], 남은 것은 T3-27.
- [x] **T3-28 난이도 3단계(교사 화면 버튼)** · integrator — 선생님 결정 12/13(DECISIONS): 대기 중 교사 화면에서 쉬움·보통·어려움을 고르고 **기본 쉬움**. 어려운 곳으로 꼽힌 것: 너무 금방 들킴, 들키면 못 도망감.
  읽기: shared/constants.ts PLAYER·CHASER·RULES, CONTRACTS 3절(admin teams·mode 메시지), server/src/chaser.ts에서 이 값들을 읽는 곳, client controller 체력, ui/teamBoard.ts 교사 버튼 줄.
  수치(보통 = 지금 값 그대로): 쉬움 = CHASER.CHASE 3.9(학생 달리기 4.2의 0.93배)·SIGHT 10·FOV_DEG 60·HEAR_RUN 9·MAX_CHASE_SAME_S 12·SPEEDUP_MAX 0.15·CATCH_DIST 1.0, PLAYER.STAMINA_S 9·STAMINA_REGEN_S 7. 어려움 = CHASE 4.6·SIGHT 16·FOV_DEG 80·STAMINA_S 5, 나머지 보통. 값은 shared에 `DIFFICULTY` 표 하나로 두고 ★ 표시.
  할 일: ① 계약 — admin 난이도 메시지(대기 중에만, 일시정지 중 허용은 판단해서 CONTRACTS에 적기), 상태·welcome에 현재 난이도를 실어 늦게 온 학생도 같은 체력 값을 쓰게. ② 서버 — 교무부장님 두뇌가 상수 대신 판의 난이도 값을 읽게, 시뮬레이션(server/src/simFloors.ts)도 난이도 인자. ③ 클라 — 교사 화면 "조 수 · 조 운영 방식" 줄 옆에 "난이도" 버튼 3개(같은 모양, 글자는 lines.json), 학생 체력은 받은 값 사용, fakeNet도 따라가게.
  확인: `npx tsx tools/sim-chase.ts`를 난이도별로 — 따돌림 비율 쉬움 65~80%·보통 40~60%(지금 42.9%)·어려움 25~40%를 목표로, 벗어나면 쉬움 값만 조정하고 결과 줄에 표. 교사 화면 캡처(태블릿 1280×800·폰 가로) 직접 보기, typecheck·test·build·lint. 서버 재시작 필요 여부를 결과 줄에.
  결과(12/13, integrator): 교사 대기 화면 "난이도 쉬움·보통·어려움"(기본 쉬움) → admin difficulty → setup·welcome → 서버 교무부장님 `ChaserState.tune`, 학생 체력은 받은 값. 수치는 표대로(쉬움 값 안 바꿈, 아래 이유). sim-chase(3층 5명, 200판 시드 1) 따돌림 쉬움 42.8%·보통 42.9%(그대로)·어려움 44.2% — **목표 미달이고 지표가 난이도에 거의 안 움직임**: 잡힘의 절반가량이 추격 시작 1.5초 안 근접 조우(모퉁이·문)이고 시뮬 봇이 도망 길이 없으면 서 있어서 속도는 덜 듣고, 시야를 좁히면 먼 거리 추격(대개 따돌림)이 줄어 비율이 오히려 내려감(쉬움 변형 실험: 추격 3.0+시야 14여야 63%, 시야 8이면 36%). 시야를 넓혀 지표를 맞추면 "금방 들킨다" 결정과 반대라 손대지 않음 → 판별은 잡힘 수로: 봇 1명당 판별 잡힘 1.93·2.23·2.41, 여러 층 27분 30명(sim-floors 20판) 1인당 잡힘 **1.65·2.23·2.42**, 끼임 0. 캡처 tools/out/difficulty/(태블릿·폰 가로, 버튼 줄·눌림 확인, 콘솔 0), 폰은 난이도가 둘째 줄로 내려감. 글꼴 부분집합 다시 만듦(새 글자 포함). typecheck·test 294(+tools/sim 14)·build·lint 통과. **서버 재시작 필요**(admin difficulty·setup 모양 바뀜, 클라와 함께 배포). 따돌림 목표를 계속 쓸지는 총괄 판단(시뮬 봇 개선 = qa-runner 몫).
  총괄 확인(12/13): typecheck 0·test 294·build·lint 통과, 교사 화면 태블릿(한 줄)·폰 가로(난이도 둘째 줄) 캡처 직접 봄. 따돌림 비율은 시뮬 봇 한계(길 없으면 서 있음, 잡힘 절반이 모퉁이 1.5초 안 마주침)로 난이도를 못 잼 → 난이도 지표는 1인당 잡힘(쉬움 1.65·보통 2.23·어려움 2.42, 27분 30봇 20판)으로 바꿈(DECISIONS). 따돌림 40~60%는 보통의 참고값으로만 남김.
- [x] **T3-29 쉬움: 들킨 순간 교무부장님 멈칫** · server-dev — 선생님 결정 12/13: T3-28 시뮬에서 잡힘의 절반이 모퉁이·문 마주침 1.5초 안이라 속도·체력으로는 안 줄어듦. 쉬움에서만 교무부장님이 학생을 **눈으로 처음 보고 추격으로 넘어갈 때** `SPOT_PAUSE_S` 1.0★ 동안 그 학생 쪽을 보며 멈춘 뒤 쫓는다(보통·어려움 0). 멈춘 동안 상태 코드는 기존 SUSPECT를 써서 계약·클라 변경 없이 랜턴·소리가 지금처럼 반응하게(안 되면 이유를 결과 줄에). 이미 추격 중인 대상을 잠깐 놓쳤다 다시 본 경우에 멈출지는 판단해서 적기.
  구역: shared/constants.ts의 DIFFICULTY 표, server/src/chaser.ts(+test), 필요하면 CONTRACTS 한 줄. client/·shared/layout.ts는 건드리지 않는다(T3-30과 병렬).
  확인: chaser 테스트(쉬움은 멈춤, 보통은 바로 추격), `npx tsx tools/sim-chase.ts --difficulty easy`와 server/scripts/sim-floors.ts 쉬움 1인당 잡힘이 1.65보다 얼마나 줄었는지 표, typecheck·test·lint. 서버 재시작 필요.
  결과(12/13, server-dev): constants `CHASER.SPOT_PAUSE_S` 0 + `DifficultyTune.SPOT_PAUSE_S`(쉬움 1.0★), chaser.ts `ChaserState.spot` — 처음 보면 chaseStart 한 번·그 학생 쪽을 보며 SUSPECT로 서 있음(이동·잡기·듣기·층 옮기기 멈춤, 방송은 받아 둠) → 끝나면 CHASE, 그새 사라졌으면 마지막 본 곳 수색(lost). 판단: 수색 중 놓친 같은 학생을 다시 보면 멈추지 않음(모퉁이 들락날락으로 묶어 두기 방지), 다른 학생은 멈춤. 상태 코드 SUSPECT라 계약·클라 변경 없음(CONTRACTS 3절 1번 끝에 한 줄). 잡힘 표 — sim-floors 쉬움 20판 1인당 1.65 → **1.41**(−15%), sim-chase 쉬움 200판 1인당 1.93 → **1.19**(−38%)·따돌림 42.8% → 60.3%(목표 65~80% 아직 밑). 끼임 0. chaser 테스트 +6(63), typecheck·test(루트 300·server 187)·lint 통과. **서버 재시작 필요.**
  총괄 확인(12/13): server·shared 테스트 252 통과, server tsc 0. 쉬움 1인당 잡힘 1.65→1.41(여러 층 20판). 놓친 학생을 다시 보면 안 멈추는 판단 채택. 배포 때 서버 재시작.
- [x] **T3-30 사물 뚫림(사물함 등) 전수 점검** · world-builder — 선생님 제보 12/13: 학교 안에서 사물함 같은 물건을 몸이 뚫고 지나감. 할 일: ① 층마다 가구·물건 메시와 플레이어 충돌 상자(world colliders)를 맞대어, 눈에 보이는 단단한 물건(사물함·교탁·캐비닛·책장·신발장·정수기·피아노·실험대·소파·청소함 등) 중 충돌 상자가 없는 것을 찾는 점검 도구를 tools/에 만든다. ② 빠진 것을 모두 막는다. 한 줄로 붙은 사물함은 상자 하나로 묶어 상자 수를 늘리지 않는다. ③ 숨는 곳(은신처)·문 통로·교실 자리·스폰·계단 입구는 막히지 않게, T3-21d의 끼임 풀기가 새 상자 때문에 엉뚱하게 밀지 않는지 본다.
  구역: client/src/world/**, 새 tools 점검 스크립트, 필요하면 shared/layout.ts(서버도 쓰므로 결과 줄에 표시). shared/constants.ts·server/src/chaser.ts는 건드리지 않는다(T3-29와 병렬). 교무부장님(서버)이 가구를 통과하는 문제는 이번 범위 밖 — 보이면 결과 줄에 적기만.
  확인: 점검 도구 결과 빠진 것 0(층별 표), 사물함으로 걸어 들어가면 막히는 회귀 테스트, 3층 교실·복도 캡처 직접 보기, 층별 fps·충돌 상자 수 전후, typecheck·test·build·lint.
  결과(world-builder 12/13): tools/collide-check.ts 신설(`npx tsx tools/collide-check.ts`, dev 서버 자동 기동, 기록 훅은 world/dev.ts 의 `?collide=1`). 교실 사물함·교탁·캐비닛은 원래 막혀 있었고(교실 사물함 걷기 회귀 통과) 빠졌던 것은 전자칠판 받침장(교실 전부)·화장실 청소중 표지·도서관 신간 전시대·교장실 책장·교무실류 캐비닛 줄 끝·창고 상자·6층 카페 카운터(메시가 90도 틀어져 상자와 어긋나 메시를 고침)·4층 강당 무대 옆 계단 → 모두 추가. 의자·스툴은 일부러 안 막음(결정), 열린 칸 문짝은 제외. 층별 빠진 것 B1·1F·2F·3F·4F·5F·6F 모두 0. 충돌 상자 수 전→후 B1 65→63·1F 77→82·2F 170→169·3F 387→404·4F 318→333·5F 354→370·6F 8→8, fps 56 안팎(3F 교실 high 캡처). 부수 수정: 교무실류 문 앞 줄 책상 상자가 문을 막아 방에 못 들어가던 것(체육교무실·2F 의자실·부교장실·1·2학년 교무실·4F 3학년 교무실)은 문 폭만큼 책상을 비움, 창고 선반 양끝 통로 0.6→0.8 m(0.6 이라 반경 0.3 이 못 지나감). 남은 문제(기존, 도구의 참고 출력): 1F 도서관 은신처 h2(27.5,5.3)가 서가 상자 안, 실험실(B1 지학·물리·AV, 1F 생물·화학)·컴퓨터실·급식실 일부 빈 칸이 책상·실험대 사이에 갇힘(방 전체는 아님), 6F 자습실은 문에서 도달 안 됨(문 위치 확인 필요). shared/ 수정 없음 → 서버 재시작 불필요(클라만). 교무부장님(서버)의 가구 통과는 보지 않음.
- [x] **T3-31 전 층 화면 결함 검수용 캡처 묶음** · qa-runner — 선생님 결정 12/13: 사물 뚫림 같은 문제를 Gemini Neon 눈 검수로도 잡는다(Neon은 명령 실행 불가 → 캡처는 Claude 쪽). 할 일: `tools/floor-review-capture.ts` — 기존 tools/world-tour.ts 방식(임의 시점)을 써서 B1~6F와 반층(2.5·3.5·4.5) 전부를 **고정 시점**으로 찍는다. 층마다 복도 양 끝 두 방향, 대표 방 안(교실 앞·뒤, 특별실, 교무실, 화장실), 계단 입구, 가구가 몰린 곳(사물함 줄·교탁·실험대)을 물건 높이 눈높이로. 밤 기본, 낮은 3층·5층만. 1280×800 고품질. 64장 이하. 파일명 `{층}-{장소}-{방향}-{시간}.png`, 같은 폴더에 시점 좌표·콘솔 오류를 적은 manifest.json. 결과 폴더 tools/out/floor-review/.
  구역: tools/floor-review-capture.ts만(새 파일). client/src/world·shared는 건드리지 않는다(T3-30이 작업 중). 시점이 벽에 박히면 좌표만 고친다.
  확인: 지금 상태로 한 번 돌려 전 장이 벽 속·검은 화면이 아닌지 몇 장 직접 보고, 장수·걸린 시간·콘솔 오류 수를 결과 줄에. 최종 촬영은 총괄이 T3-30 커밋 뒤 다시 돌린다.
  결과(12/13, qa-runner → 총괄 기록): tools/floor-review-capture.ts — building.json에서 시점 자동 선택, 60장(층당 8, 6F 5, 반층 각 2, 낮은 3F·5F 각 2), 220초(--jobs 2), 콘솔 0. 3장 직접 봄(벽 속·검은 화면 없음). HUD(조이스틱·버튼·시계)가 찍힘 → H-27에 "HUD 무시" 추가. 최종 촬영은 T3-30 커밋 뒤 총괄이 png 지우고 다시 실행.
- [x] **T3-32 소리가 안 난다는 착각 없애기** · client-dev — 선생님 제보 12/13: 소리 시험하려고 눌렀는데 안 남. 총괄 진단(Pages에서 확인): 파일 45개 200, AudioContext running, 개인 소리(drum·xylo)는 재생됨. 그러나 설계상 학생 기본값 "내 기기 스피커"에서는 common 채널(bell·대기 음악·낮 컷 공기·막 음악)이 안 나고, 교사 화면은 스피커 기본 꺼짐 → 대기 화면·교사 화면·시험장 기본 상태에서 아무 소리도 안 들림.
  할 일: ① ?mode=sound 시험장은 기본을 "모든 소리"(earphone)로 시작하고, 각 버튼에 지금 기기 설정에서 들리는지 표시(안 들리면 흐리게 + 이유 한 마디). 로드 안 된 파일을 누르면 로드 뒤 재생. ② 소리 버튼으로 설정을 바꾸면 그 설정에서 들리는 짧은 확인음을 한 번(학생 스피커·이어폰 = 개인 소리, 교사 켬 = bell). ③ 학생이 "내 기기 스피커"일 때 소리 메뉴에 한 줄: 음악·종소리는 교실 스피커(선생님 화면)에서 나고, 혼자 다 들으려면 이어폰(문구는 lines.json ui.sound). ④ 교사 화면 스피커 버튼이 꺼져 있으면 눈에 띄게(꺼짐 표시가 지금 너무 작음 — 디자인은 art-director 캡처 승인).
  구역: client/src/audio/**, client/src/ui/soundButton.ts, data/lines.json의 ui.sound, 교사 화면 스피커 버튼 스타일. client/src/world(T3-30 작업 중)·shared는 건드리지 않는다. 기본값 정책(교사 기본 켬 여부·학생 스피커에서 common 허용)은 바꾸지 않는다 — 선생님 R-3 답을 기다림.
  확인: Pages와 같은 빌드에서 Playwright로 시험장 기본 상태 bell 재생(played 증가), 설정 바꿀 때 확인음 played 증가, 태블릿·폰 캡처(소리 메뉴·교사 버튼) 직접 보기, 글꼴 부분집합 재생성, typecheck·test·build·lint.
  결과(12/13, client-dev): 시험장 기본 earphone·안 들리는 버튼 흐림+이유(whyMuted)·미로드 파일은 로드 뒤 재생(playSoon), 소리 버튼 확인음(교사 켬=bell, 학생=paper)·스피커일 때 안내 말풍선(ui.sound.speakerHint), 교사 꺼짐은 호박색 알약+글자. 시험장 bell played 0→1 확인, 글꼴 재생성, typecheck·test 300·build·lint 통과. 캡처 tools/out/t3-32/. 교사 실제 화면 캡처는 art-director 승인 대기, 교사 역할 버튼은 dev 인스턴스 중복으로 CSS만 확인.
- [x] **T3-32b 교사 "교실 스피커 꺼짐" 알약이 폰에서 시작 버튼을 가림** · art-director — T3-32 총괄 확인(12/13): 실제 교사 화면(?teacher=1&fake=1, PIN 아무거나)에서 1280×800은 괜찮지만 844×390에서 호박색 알약이 `시작` 버튼 위에 겹쳐 누를 수 없음. 좁은 화면에서도 시작·일시정지·종료·전체화면과 겹치지 않게 다시 배치하고(예: 좁으면 아이콘만+호박색 점, 글자는 title·aria-label), 꺼짐이 여전히 눈에 띄게. 디자인 승인도 이 항목에서 같이.
  구역: client/src/ui/soundButton.ts의 스타일·배치만. 확인: 1280×800·1024×768·844×390·667×375에서 상단 버튼 상자 겹침 0을 스크립트로 재고 캡처 직접 보기, 켬·꺼짐 두 상태, typecheck·build.
  결과(12/13, art-director): R-3 반영해 호박색 알약 폐기 → 교사도 차분한 아이콘 토글(글자는 title·aria-label, 켬=호박색 아이콘·테두리, 꺼짐=평소 흐린 아이콘). 교사 화면에서는 전체화면 버튼 왼쪽(right:calc(50%+30px))에 둬 시계와 시작 사이 빈칸에 들어감. 4개 화면×켬·꺼짐 겹침 0(이전 5), 캡처 tools/out/t3-32b/final-*.png 직접 봄, typecheck·build·lint 통과. 관전 화면(watch-bar)은 fake 모드에서 진입 못 해 미확인.
- [x] **T3-33 소리는 학생 각자 기기에서 전부(R-3 답)** · client-dev — 선생님 결정 12/13: "소리는 각자 폰이랑 태블릿에서 나면 좋겠어, 그래야 몰입되지". 학생 "내 기기 스피커"에서도 common(대기 음악·종·낮 컷 공기·막 음악·방송 차임)을 이어폰과 같은 **동기 사본**으로 낸다. 교사 화면 스피커는 기본 꺼짐 유지(켜면 교실 스피커로도 같이 남). 30대가 한 교실에서 같이 틀므로 스피커 모드의 음악·공기는 이어폰보다 낮게(값은 판단해 SOUND.md에), 동기 어긋남은 SOUND.md의 동기 방식 그대로.
  할 일: engine.allows·관련 분기, 시험장 이유 표시, lines.json ui.sound.speakerHint 문구를 새 방식에 맞게("선생님 화면에서 나요" 삭제 — 예: 이어폰을 쓰면 방향이 더 잘 들려요), SOUND.md '누가 듣나' 표와 manifest 주석.
  구역: client/src/audio/**, data/lines.json의 ui.sound, docs/SOUND.md. client/src/ui/soundButton.ts는 건드리지 않는다(T3-32b art-director 작업 중), client/src/world도(T3-30).
  확인: Playwright로 학생 스피커 모드 대기 화면에서 wait 음악·bell이 재생(played 증가), 끔이면 0, 교사 꺼짐이면 교사 탭 0, typecheck·test·build·lint.
  결과(12/13, client-dev): engine.allows가 학생은 끔만 아니면 common도 허용(스피커·이어폰 동일), 스피커 모드의 common 음악·공기는 −5 dB(trim, 모드 바꾸면 재생 중 반복음도 다시 맞춤), 문구·SOUND.md·manifest 주석 갱신. typecheck·test 48·build·lint 통과. 미확인: Playwright 재생 횟수 확인(미실행), 실청취.
  총괄 확인(12/13, 로컬 빌드 ?mode=sound Playwright): 학생 스피커에서 bell 재생(played 4→5), 끔 0, 교사 꺼짐 0, 교사 켬 재생. 개인 소리는 그대로 재생. client tsc 0.
- [x] **T3-34 갇힌 곳·못 가는 곳 정리 (T3-30 점검 도구가 찾은 기존 문제)** · world-builder — tools/collide-check.ts가 참고로 낸 목록: ① 1F 도서관 은신처 h2가 서가 충돌 상자 안 → 숨기 불가·끼임 ② 6F 자습실이 문에서 걸어서 못 감 ③ 실험실·컴퓨터실·급식실의 일부 빈 칸이 책상·실험대 사이에 갇힘(학생이 들어가면 못 나옴, 스폰·자리 배정에 쓰이면 끼임). 할 일: 은신처는 서가 밖 실제 숨을 자리로 옮기거나 서가 상자를 나눔, 6F는 문에서 이어지게, 갇힌 칸은 통로를 열거나 갇힌 칸에 스폰·은신처·퍼즐 지점이 없음을 확인.
  구역: client/src/world/**, tools/collide-check.ts(갇힘·도달 검사를 '참고'에서 '실패'로 올릴 수 있으면). 은신처 좌표가 shared나 data에 있으면 그 줄만, 서버도 쓰면 결과 줄에 "서버 재시작 필요".
  확인: collide-check 층별 갇힘·도달 불가 0(또는 남은 것은 쓰이지 않는 칸이라는 근거), 도서관 h2에서 숨기 → 나오기 회귀, typecheck·test·build·lint.
  결과(12/13, world-builder): 원인은 가로·세로(w·d)가 뒤바뀐 두 가구. 도서관 창가 바 테이블과 급식실 배식대가 방을 세로로 가로질러 통로·은신처 h2를 막았다 → 바로잡음(서가는 의자 자리 피해 0.5m 짧게). 6F 자습실은 칸막이 책상 줄이 문 쪽을 막아 동쪽 2m 비우고 가운데 가로 통로 추가, 실험대 길이 2.0→1.6(줄 사이 0.8m 틈), 컴퓨터실 좌석 간격 0.9, 좁은 현관 홀 벤치 폭 축소. collide-check에 갇힘 검사(은신처·사물·0.8m 이상 닫힌 칸)를 '실패'로 올리고 --lost·--dump 추가: 전 층 0. typecheck·test 300·lint·build 통과. 미확인: 도서관 h2 숨기→나오기 실플레이.
- [x] **T3-35 엘리베이터 위치: 중앙계단 바로 왼쪽** · world-builder — 선생님 정정 12/13: "엘리베이터 위치가 잘못됐어, 중앙계단 왼쪽 옆에 있어야 해". 지금은 data/building.json elevator.anchor가 4층 2-8 뒤(남쪽 줄, Q-2 메모)이고 shared/layout.ts가 남쪽 줄 슬롯으로 놓는다. 중앙계단 = stairs.xRatio 0.52(북쪽 계단). "왼쪽" = 복도에서 계단을 바라볼 때 왼쪽 = 서쪽(-x), 평면도(북쪽 위)로 봐도 서쪽. → 엘리베이터를 **북쪽 줄, 중앙계단 바로 서쪽에 붙여** 모든 층 같은 x로(부분 층·반층은 지금 규칙대로). 문은 복도 쪽, 주황 틀 외형(SPACES.md)은 그대로.
  할 일: building.json elevator 정의(앵커 방식 바꾸기)와 _note(선생님 정정 12/13), layout.ts 배치(북쪽 방 배치가 계단처럼 엘리베이터 칸을 피하도록), 4층 Q-2 메모(2-8·2-7 사이)와 어긋나면 결과 줄에 어느 쪽인지 적기. 엘리베이터 호출 소리 함정·교무부장님 유인 위치가 엘리베이터 좌표를 쓰면 같이 따라가는지 확인(server는 읽기만, 고칠 게 있으면 결과 줄에).
  구역: data/building.json, shared/layout.ts(+test), client/src/world의 엘리베이터 표현. 서버가 layout을 쓰므로 **서버 재시작 필요**. T3-34와 같은 담당이므로 순서대로.
  확인: tools/layout-svg.ts로 4F·3F 평면도 다시 그려 직접 보기, 4층 중앙계단 앞 캡처(엘리베이터가 계단 왼쪽), collide-check 0, typecheck·test·build·lint.
  결과(12/13, world-builder): building.json elevator = {nextToStair:1, widthM:2.4}, layout.ts가 북쪽 줄 중앙계단(x 66.1) 바로 서쪽 63.7~66.1에 모든 층(6F 제외) 같은 x로 놓고 북쪽 방은 이를 피해 배치(4F 학생회실은 계단 동쪽 그대로). 4층 2-8 x 55.4~65.0·2-7 65.0~74.6, 엘리베이터 중심 64.9 = 2-8·2-7 경계 맞은편이라 선생님 말씀과 일치(차이 0). 문 z=-1.5, 벽 닫힘, 호출 버튼·소음 위치는 객체 좌표를 따라 이동(서버 코드 수정 없음). 서버 재시작 필요. test 300·collide 0. 미확인: 4층 계단 앞 화면 캡처.
  총괄 확인(12/13): 4층 중앙계단 앞 캡처 직접 봄 — 복도에서 북쪽을 보면 엘리베이터(주황 틀, 야간 운행 정지 안내문)가 중앙계단 바로 왼쪽. 4층 2-8·2-7 경계 맞은편(x 64.9). 선생님 추가 설명과 일치. 서버 재시작 필요.
- [x] **T3-36 교장실·교감실 안 배치 다시** · art-director — 선생님 요청 12/13: "교감실에는 안쪽에 교감샘 책상 하나 있고 앞에 협탁 정도 있어야 해. 교장실도 크긴 크지만 일반적인 교장실을 참고해서 디테일 배치해야 하고". 지금은 client/src/world/special.ts의 office 분기(principal 여부)로 2f-principal·2f-vice가 거의 같은 사무실 가구를 씀.
  목표(한국 중·고등학교의 흔한 모습, 사진은 열지 않고 상식으로): **교감실** = 문에서 먼 안쪽에 교감 선생님 책상 하나(의자, 모니터, 명패, 서류함), 그 앞에 낮은 협탁 + 손님 의자 둘 정도, 벽에 책장·서류 캐비닛 하나, 화분. 너무 꽉 채우지 않는다. **교장실** = 안쪽 벽 쪽 큰 원목 책상(가죽 의자, 명패, 결재판), 책상 뒤 벽에 교훈 액자·학교 사진, 책상 양옆 깃대(태극기·교기 — 글자·실제 학교 상징은 그리지 않고 색면만), 방 가운데 손님용 소파 세트(긴 소파 + 1인 소파 둘, 낮은 탁자), 장식장(트로피·상패 색면), 화분(난), 벽시계, 작은 회의 탁자는 공간이 남으면. 두 방 모두 밤 조명 기준에서 읽히게.
  구역: client/src/world/special.ts의 교장실·교감실 부분(+필요하면 furn.ts 새 가구 함수), docs/SPACES.md의 두 방 설명 한 단락, docs/STYLE.md는 새 재질이 생길 때만. 새 가구는 모두 충돌 상자(T3-30 기준, 의자는 제외) — tools/collide-check.ts 0 유지. 은신처·문 통로 막지 않기. T3-34·T3-35(world-builder) 뒤에 한다(같은 파일).
  확인: 두 방 밤·낮 캡처(문에서 본 것, 안쪽에서 본 것) 직접 보기, 2F fps·드로콜 전후(가구는 합쳐서 드로콜을 늘리지 않기), collide-check 0, typecheck·test·build·lint.
  결과(12/13, art-director): special.ts에 buildPrincipal·buildVice(+ execDesk·execChair·credenza·wallFrame·flagStand·armchair·lowTable·trophyCabinet·bookcase·orchid·bigPlant·fileCabinet 부품) — 모두 방 묶음에 합침(새 Mesh·InstancedMesh 없음). 교장실 = 동쪽 머리 벽(책상·가죽 의자·크레덴자·교훈 액자·깃대 둘) + 남쪽 창 아래 소파 세트·러그 + 서쪽 장식장 둘·책장·시계·학교 사진, 교감실 = 남쪽 창 앞 책상 하나 + 협탁·손님 의자 둘·러그 + 책장 둘·철제 캐비닛 하나·화분. 2F 드로콜 113→112(교장실 문 밤 고품질)·126→125(교감실), 삼각형 +18k/+8k(최대 277k ≤ 300k), 저품질 65~146. collide-check 2F 0, typecheck·test 305·build·lint 통과. 캡처 tools/out/t336/r2-*(밤·낮·문·안쪽, high·low) 직접 봄. SPACES.md 두 방 단락. STYLE.md 변경 없음(새 재질 없음).
  총괄 확인(12/13): 교장실 낮(문에서)·교감실 밤(안쪽) 캡처 직접 봄 — 교장실 안쪽 원목 책상·깃대 둘·교훈 액자(글자 없는 획)·소파 세트·러그, 교감실 안쪽 책상 하나+앞 협탁·손님 의자 둘·책장. 요청대로. collide-check 전 층 0, typecheck·test 305·build·lint 통과. 2층 삼각형 277k(한도 300k 근접) — T5 성능 때 볼 것.
- [x] **T3-37 Neon 화면 검수(H-27) '상' 21건 고치기** · world-builder — docs/reviews/2026-12-13-floor-review.md의 '상' 줄만(중·하는 같은 원인으로 같이 풀리는 것만). 총괄이 3장 직접 봄: 복도 북쪽 창 바로 밖 벽돌 벽(2F~5F 서쪽 복도) — 실제로 창이 벽을 보고 있음, 1F 계단 '↓ B1' 하행 구간이 평평한 어두운 바닥처럼 보임 — 확인 필요, 급식실(2.5·3.5F) 가운데 긴 구조물이 식탁 줄과 겹침 — 실제로 보임. 나머지는 각 캡처를 직접 열어 확인한 뒤 고치고, Neon이 틀린 것은 '오검'으로 적는다.
  묶음(원인별): ① 북쪽 별동·화장실 동과 맞닿은 복도 창(창 없애거나 벽으로, 바닥 달빛 무늬도) ② 1F→B1 하행 계단 ③ 급식실 가운데 겹침 ④ 벽-바닥·벽-천장 틈 누광(1F 생물실, 4.5F 강당 모서리, 5F·6F 자습실, B1 지구과학실) ⑤ 낮 복도 끝이 하늘로 끊김(3F·5F) ⑥ 4F 음악실 피아노 뚜껑 ⑦ 6F 자습실 입구 문틀·유리 양문(SPACES.md) ⑧ 1F 도서관 서가 앞 블록, B1 재활용실 선반이 문 막음 ⑨ 3F 북쪽 방(3f-rights) 안 벽돌 외벽.
  구역: client/src/world/**, 필요하면 shared/layout.ts(서버 재시작 표시). **special.ts의 교장실·교감실 부분은 건드리지 않는다(T3-36 art-director와 병렬)**. tools/collide-check.ts 0 유지.
  확인: `npx tsx tools/floor-review-capture.ts`를 고친 층만(--floors) 다시 찍어 해당 장 전후 직접 보기, 결과 줄에 건별 고침/오검/남김 표, typecheck·test·build·lint.
- [x] **T3-38 소리 버튼은 켬·끔만, 아이폰 무음 모드에서도 소리(미디어 볼륨)** · client-dev — 선생님 결정 12/13: "내 기기/이어폰을 고를 필요가 있나? 어차피 연결된 걸로 나오는 건데" · "무음 모드에서도 나게 해, 미디어 볼륨으로 치게". 할 일: ① 학생 소리 버튼을 켬/끔 두 상태로(스피커·이어폰 구분 삭제, 저장된 옛 값은 켬으로 옮김). 믹스는 한 가지 — T3-33의 스피커 모드 −5 dB와 이어폰 사이에서 정하고 SOUND.md에 근거. 방향·거리 표현은 늘 켠다. 교사 화면 토글은 그대로. ② iOS: `navigator.audioSession.type = 'playback'`(있으면)으로 무음 스위치를 무시하고 미디어 볼륨을 따르게, 없는 옛 iOS는 첫 입력 때 무음 HTML <audio> 반복 재생 요령으로 미디어 채널을 연다(배터리·다른 앱 소리 영향은 SOUND.md에 한 줄). 끔이면 둘 다 멈춤. ③ lines.json ui.sound 문구 정리(speakerHint 삭제 또는 "이어폰을 쓰면 방향이 더 잘 들려요" 한 줄 안내만), 시험장 버튼도 켬/끔·교사로.
  구역: client/src/audio/**, client/src/ui/soundButton.ts, data/lines.json의 ui.sound, docs/SOUND.md. world·special.ts는 건드리지 않는다(T3-36·T3-37 작업 중).
  확인: Playwright로 켬에서 bell·wait 재생, 끔에서 0, 옛 저장값(earphone/speaker) → 켬, audioSession 분기는 가짜 navigator로 단위 테스트, 태블릿·폰 캡처(소리 버튼) 직접 보기, 글꼴 부분집합, typecheck·test·build·lint.
  결과(12/13): 켬·끔 2상태(옛 값 켬), 믹스 한 가지(공통 음악·공기 −5 dB, 근거 SOUND.md), audio/mediaChannel.ts(audioSession 'playback' / 무음 <audio> 대체) + 단위 테스트 5개, lines.json ui.sound 정리, 글꼴 재생성. typecheck·test 305·build·lint 통과. 미실행: Playwright 켬/끔 재생·태블릿·폰 캡처(실기기 iOS 무음 스위치 확인 필요).
  총괄 확인(12/13, 로컬 Playwright): 시험장 첫 버튼 on|off, 기본 켬에서 bell 재생(played 0→1), 끔 0, 다시 켬 재생. 태블릿·폰 대기 화면 소리 버튼 '소리 켜짐', 전체화면 옆 아이콘 겹침 없음. 실제 아이폰 무음 스위치는 선생님 기기 확인 필요.
  결과(12/13, world-builder): 서버 재시작 불필요(layout 무변경). 건별 — ①복도 북쪽 창 막힘(2F~5F 4장) 고침: 북쪽 별도 건물(급식실·강당) 발자국 x 0.2~31.2 앞은 창·달빛 무늬 없이 막힌 벽(floor.ts); ②1F→B1 하행 계단 고침(부분): 단 모서리에 밝은 미끄럼 띠, 구조는 원래 있었음(stairs.ts), 밤 1F 캡처에서 단이 읽힘; ③급식실 가운데 겹침 이미 해결(T3-34, 캡처가 이전 것) 오검; ④누광 틈(1F 생물실·4.5F 강당·5F/6F 자습실·B1 지구과학실) 남김: 창 달빛 바닥 무늬(decals moonWindows) 가장자리 조각으로 의심, 원인 미확정; ⑤낮 복도 끝 하늘 사각형(3F·5F) 고침: 낮 프리셋 안개가 멀어 청크 컷 경계가 보였음, 안개 far>40이면 껍데기 가시거리 확대(floorWorld.ts); ⑥피아노 뚜껑 고침(경첩+지지대, special.ts); ⑦6F 자습실 문틀·유리 양문·유도등 추가(special.ts, 멀리서는 안 보이는 inner라 가까이서 확인 필요); ⑧도서관 서가 앞 블록 오검(촬영 시점이 대출대 안), B1 재활용실 선반은 문 앞 2m 비우도록 줄 수 조정(storage 공통); ⑨3F 3f-rights 벽돌 고침: 옆 칸이 붙은 쪽 외벽 벽돌 판 생략(이웃 방·계단실 안쪽 벽돌도 같이 해결). 전후 캡처 tools/out/fr-after. typecheck·test 305·build·collide 0(B1,1F,4F,6F). 참고: 캡처 중 콘솔 'principal is not defined' 4건은 T3-36(special.ts 교장실)의 작업 중 오류, 내 구역 아님.
- [x] **T3-39 소리 빠짐 전수 조사(구현됨/소재 있음/소재 필요)** · client-dev — 선생님 요청 12/13: "음악뿐 아니라 발걸음 소리들도… 이런 거 전부 다 구현해야 해". 할 일: 게임에서 일어나는 모든 일을 목록으로 만들고 소리 연결 여부를 표로 — ① 플레이어(걷기·달리기·웅크리기·점프·착지, 표면별, 다른 학생 발소리 거리별), ② 사물 조작(문·전등·블라인드·사물함·의자·수도·분필·간식·숨기·나오기·엘리베이터 호출 등 shared/interactables.ts 전부), ③ 교무부장님(순찰·의심·추격·수색·멈칫·층 이동·잡음·대사 신호), ④ 판 흐름(대기·시작·낮 컷·밤·막 전환·일시정지·재개·5분 전·끝·결과), ⑤ 잡힘·코코아·구출·풀림, ⑥ UI(버튼·쪽지·알림·미니맵), ⑦ 4단계 예정(퍼즐 4종 입력·성공·실패, 열쇠 조각, 탈출, 프롤로그·에필로그 — GDD·STORY에서 이름만). 각 줄: 신호 위치(파일:줄 또는 메시지), 지금 소리(파일명 또는 없음), 상태(구현됨/소재 있음·연결 안 됨/소재 필요), 소재가 필요하면 Astra에게 줄 사양(길이·느낌·반복 여부·채널·참고 단어 영어 2~3개).
  결과(12/13, client-dev): docs/SOUND_COVERAGE.md. 소재 필요 7건(파일 8개, N1~N10), 소재 있음·연결 안 됨 9건(T3-40), 4단계 연결 목록 포함. manifest 45 = mp3 45 일치. 청취는 안 하고 코드 대조만.
  구역: docs/SOUND_COVERAGE.md 새 파일 하나(코드는 읽기만). 결과로 총괄이 H-28(Astra 소재)·T3-40(연결)을 만든다.
  확인: 표의 '구현됨' 줄 몇 개를 ?mode=sound나 코드로 실제 확인했다는 표시, 소재 필요 수 요약.
- [ ] **T3-41 벽-바닥·벽-천장 틈 빛샘 (T3-37 남은 것)** · art-director — Neon H-27 '상' 중 못 고친 것: 1F 생물실 남벽 위 검은 삼각 틈, 4.5F 강당 동남 모서리 세로 빛샘, 5F·6F 자습실 오른쪽 벽-바닥 흰 줄, B1 지구과학실 남벽 아래 흰 줄. world-builder는 창 달빛 바닥 무늬(데칼) 가장자리를 의심했지만 원인 미확정. 할 일: 원인 찾기(데칼·그림자 바이어스·벽 판 높이·청크 경계 중 무엇인지) → 고치기, 같은 원인이 다른 방에도 있으면 같이. 1F→B1 하행 계단이 아직 어두운 것도 계단 조명으로 읽히게(T3-37 결과 줄).
  구역: client/src/world/**, client/src/art/**. T3-36 뒤(같은 사람·같은 파일).
  확인: tools/floor-review-capture.ts --floors 1F,4.5F,5F,6F,B1 전후 해당 장 직접 보기, fps 전후, typecheck·test·build·lint.
- [x] **T3-40a 있는 소재로 빠진 소리 연결 9건** · client-dev — T3-39 SOUND_COVERAGE.md의 '소재 있음·연결 안 됨' 9건: 교무부장님 랜턴, 전자칠판·형광등 상시음, 정수기 마시는 소리, 스스로 일어날 때 머그, 웅크리기 천 소리, 일시정지 때 소리 내림, 수도 소리 거리 갱신, 계단 건너 층의 구두 소리, 밤 방 안 전등 소리. SOUND.md 규칙(채널·우선·거리·층)대로.
  구역: client/src/audio/**, client/src/ui/(game.ts·night.ts·remote.ts·hudAudio.ts 등 소리 호출만), client/src/chaser/view.ts(소리 호출만), docs/SOUND.md·SOUND_COVERAGE.md 표 갱신. **client/src/world는 건드리지 않는다**(T3-36·T3-37·T3-41) — 위치가 필요하면 이미 있는 layout·객체 좌표를 읽기만.
  확인: 각 건 ?mode=sound 시험 버튼이나 Playwright로 재생 확인(played 증가·동시 12개 한도 안), 일시정지 때 내려가는지, typecheck·test·build·lint.
  결과(12/13, client-dev): 9건 중 8건 연결(lantern·전등/전자칠판 상시음·mug·웅크리기 천·일시정지·수도 거리·계단 건너 −9 dB·smartBoard 딸깍), 정수기 drink는 정수기 사물이 없어 보류. 새 audio/ambience.ts, SOUND_COVERAGE.md 11절. typecheck·lint·test 305·build 통과, 시험장 재생 확인(played 3, dropped 0).
- [x] **T3-40b 새 소재 8개 연결** · client-dev — H-28(Astra) 뒤. sehwa-sound-src\h28\trial의 WAV를 기존 규격 mp3로 바꿔 client/public/audio에 넣고 manifest·연결(N1 잠긴 문, N2 점프 이륙, N3·N4 분필 줍기·던지기, N10 방송 마이크는 지금 신호에, N5·N6·N9는 4단계 신호가 생기면 쓰도록 manifest와 시험장에만). 확인: 시험장 재생, ffmpeg 음량·피크 측정 표, 첫 로딩 크기 변화 없음, typecheck·test·build·lint.
  결과(12/13, client-dev): mp3 10개(+32 KB) manifest 55=파일 55, 잠긴 문·점프·분필 줍기·방송 마이크 연결, chalk-throw·dial-tick·lock-open·wipe는 manifest·시험장만. 피크 표 SOUND_COVERAGE 12절. typecheck·test 305·build·lint 통과. 미확인: 브라우저 실제 재생(시험장).
  총괄 확인(12/13, 로컬 시험장): files 55/55, 새 10개 각각 played +1, 유인 방송(마이크+차임) +4, 콘솔 0.
- [ ] **T3-42 교감실 = 교무실 안 유리 칸막이 방, 문 하나** · world-builder — 선생님(12/13): "우리 학교 교감실 입구는 (복도 쪽) 한 개고 그렇게 크진 않아. 교무실에서 섹터만 유리로 나눈 느낌." 지금 2f-vice는 교무실(2f-main-office) 옆 독립 방(w 0.6, 복도 문 둘)이다. 할 일: ① 교감실 폭을 줄이고(약 2/3) 줄어든 만큼 교무실을 넓힌다(2층 다른 방 x 위치는 그대로). ② 교무실-교감실 사이 벽을 사무실 유리 칸막이로(허리 아래 불투명 판 + 위 투명 유리 + 얇은 프레임, 밤에 안이 비쳐 보이게). ③ 문은 둘: 복도 쪽 보통 문 하나(지금 두 개 → 하나) + 교무실 쪽 유리 칸막이에 유리문 하나(선생님 12/13 정정: "복도 쪽 문도 있고 교무실에서 유리문으로 들어가는 것도 있어"). 교무실↔교감실이 유리문으로 바로 이어진다. ④ T3-36이 놓은 책상 하나·앞 협탁·손님 의자 둘·책장을 작아진 방에 맞게 다시 놓기(창 쪽 안쪽에 책상, 문 앞 1m 비움). ⑤ 추격자 길찾기·문 목록·validate가 새 문 구조를 쓰는지(교무실 안 문이 방-방 연결이 되면 계약 확인 — 필요하면 CONTRACTS 먼저). 서버 재시작 필요 여부를 결과에 적기.
  구역: data/building.json(2F 교감실·교무실 w, 문 지정), shared/layout.ts·types.ts(방-방 문이 없으면 추가)·layout.test.ts, client/src/world/**(유리 칸막이·special.ts 교감실 가구). T3-41 뒤(같은 파일).
  확인: 2F collide-check 0·--lost 0, 교무실에서 유리 너머 교감실 캡처·교감실 안 캡처(밤·낮), server 테스트(길찾기), typecheck·test·build·lint.
- [ ] **T3-27 multi-check 구출 구간 안정화** · qa-runner — 교무부장님이 가까이 남아 있으면 B의 구출 경로를 다른 계단·층으로 돌리거나, 교사 화면 기능(예: 일시정지 뒤 위치 확인)으로 시나리오를 결정적으로 만든다. 게임 코드는 고치지 않는다. 탭 크래시가 다시 나오면 GPU 인자·메모리 기록을 남긴다. 5회 연속 PASS가 목표.
- [x] **T3-22 소리 전체: 배경음·효과음 (선생님 직접 요청 12/13)** · ① Codex Astra H-24a(조사·받기·듣고 고르기, 12/13 선생님: "아스트라는 소리를 들을 수 있다") → ② 총괄 확인 → ③ Codex Astra H-24b(게임에 넣기) (원래 T5-1을 당겨 옴)
  선생님 방향(12/13): 합성보다 **무료 에셋을 받아 수준 높은 소리를 먼저**. Codex에는 소리 파일 생성 기능이 없음(이미지만, 총괄 확인). 합성은 맞는 파일이 없는 것(예: 자작 콧노래 4마디)에만.
  ① (Codex H-24a) 후보 조사·받기·듣고 고르기 — 선생님이 무료 에셋을 받아 쓰라고 직접 정함(12/13), 받는 범위·조건은 HANDOFF H-24a. 처음 맡긴 general-purpose 조사는 멈춤(만든 파일 없음). 읽기 GDD 3-2·4·4-1·5·8절, ART_SIGNATURE 7·1절, STORY 0·3·4-1·5절, docs/LICENSES.md 맨 위 규칙. 필요한 소리 목록(발소리 재질별·착지·교무부장님 구두·랜턴·문 조용히/쾅·전등·블라인드·수도꼭지·피아노 음·엘리베이터 딩·방송 차임·사물함·잡힘·구출·코코아·숨소리·종이 UI·종례 종·낮 교실·밤 건물 공기·바람·형광등·귀뚜라미·펜 소리 등)과 장면별 배경 음악(대기·낮 컷·밤 막별·교무실·5분 전·탈출·에필로그·아침; 엔딩 체크리스트는 음악 없음)마다 후보 1~2개: 공식 배포처 URL, 묶음·파일 이름, **라이선스 원문을 그 페이지에서 확인**(CC0 우선, CC-BY는 표기 필요라고 적기, 재배포 제한·AI 학습용 금지 같은 조건이 있으면 제외 — 저장소가 공개라 파일이 그대로 공개됨), 형식·크기, 로그인 필요 여부. 출처는 Kenney.nl·OpenGameArt·Freesound(CC0만)·기타 공식 배포처. 유명 곡·게임 음악 금지. 결과 docs/SOUND_ASSETS.md(표, 총 크기 추정, 로그인이 필요한 것은 따로).
  ② 총괄: H-24a가 받은 목록·라이선스 확인, 선생님께 표로 보고, LICENSES.md 기록 확인.
  ③ client-dev H-24b(audio 구역, 12/13 이관): 세부는 HANDOFF H-24b. 끝나면 Astra가 시험 페이지를 짧게 들어 보고 음량·이음새만 검수(한도 남을 때).
  결과(12/13, client-dev H-24b): 소리 mp3 45개(821 KB, 첫 입력 뒤 받음)와 audio/ 엔진(역할·모드별 허용, 동시 12개, 리미터, 벽시계 맞춘 공통 음악)을 넣고 대기·낮 컷·밤(발소리·문·전등·수도·막 음악·긴장)·잡힘/풀림·5분 전·탈출·결과(펜+귀뚜라미)를 연결, 소리 버튼(학생 스피커/이어폰/끔, 교사 켜기)과 시험장 `?mode=sound`, 문서는 SOUND.md 구현 절. typecheck·test 289·build 통과, client lint 0(tools 기존 오류는 그대로), 첫 로딩 +약 6 KB gzip, 콘솔 오류 0. **미확인: 실제 청취(Astra 검수 대기), 밤 단계 소리 브라우저 확인(렌더 루프 안 돎), iOS·30대, lines.json ui.sound 5줄은 규칙상 요청 없이 추가했으니 확인, 소리 버튼 새 글자 폰트.**
  총괄 확인(12/13): mp3 45개 900KB(첫 입력 뒤에만 받음), ffmpeg로 전부 측정 — 최대 피크 −2.2 dBFS로 깨짐 없음, 음악 −29~−35 LUFS·효과음 −24~−36 LUFS. 소리 버튼은 전체화면 버튼 옆, 태블릿·폰 학생 대기 화면에서 겹침 없음·콘솔 0. 새 문구 ui.sound 5줄 채택, 글꼴 부분집합은 총괄이 tools/fonts.ts로 다시 만듦. 소리 시험장 ?mode=sound(영어 라벨, 개발용). 남은 것: Astra 짧은 청취 검수(반복 이음새·어울림만, 음량은 측정으로 대신), iOS 실기기·30대 동시 재생은 실기 시험에서.
- [ ] **T3-13 딩·방송 횟수 규칙 (Q-9 답)** · server-dev(opus) — T3-10 뒤
  읽기: PLANNING_INBOX Q-9 답, GDD 5절 '층 이동', CONTRACTS 3절 7번
  엘리베이터 딩: 같은 층 20m, 추격 중이면 무시, 체류 재시작은 한 방문에 1번. 방송: 조마다 2번, 남은 횟수를 클라에 전달(CONTRACTS 3절 7번에 한 줄·계약 기록). `lines.broadcast` 1줄 확정.
  완료 기준: 규칙마다 테스트, typecheck·test·build·lint, sim-floors 목표 안.
  완료 기준(단계): 5층에서 지하까지 걸어 내려갈 수 있고, 추격자가 층을 넘어 쫓아옴. 봇 30 + 사람 2로 15분 무사고.
  결과(12/13, planner = Fable 5.2): Q-9 = 딩은 같은 층 20m·추격은 못 끊음·체류 재시작은 방문당 1번, 방송은 조당 2번. 지시 3개 = P-25(퍼즐 종이 든 채 도망, 첫 5분 낮의 메아리·조별 첫 행선지, 교무실 문 안 잠김·잡힌 60초가 단서). Astra ②는 T5-2a로. 선생님 질문 R-7.
- [x] **T3-9 3단계 끝 자동 검증** · qa-runner(sonnet)
  읽기: 이 절의 '완료 기준(단계)', TASKS T3-2·T3-2c 결과 줄, tools/stairs-walk.ts·stairs-chaser.ts·multi-check.ts·bots.ts 사용법(파일 머리 주석)
  ① 5층 → 지하 1층 걸어 내려가기(반층 포함, 끼임 0) ② 로컬 서버에서 교무부장님이 계단으로 층을 넘어 쫓아옴(학생 탭이 계단을 내려가면 따라옴, 층 기록) ③ 봇 30 + 브라우저 학생 2탭 15분: 오류·끊김 0, 틱 최대·평균(다른 무거운 작업이 없는 조용한 상태, 목표 최대 ≤5ms·평균 ≤2ms) ④ 콘솔 에러 0. 임시 TEACHER_PIN은 환경변수만, 띄운 프로세스만 끈다.
  완료 기준: `tools/out/stage3-check/report.md`에 ①~④ PASS/FAIL과 숫자, 실패는 재현 절차만.
  결과(12/13, qa-runner, tools/stage3-check.ts): ① 5F→B1 걷기 PASS(끼임 0; 계단 입구 노드가 중앙 벽 끝에서 0.2m라 반지름 0.3m가 모서리에 걸린 적 1번) ② 층 넘어 추격 PASS(3번 모두 1.6~6.5초) ④ 콘솔 에러 0 PASS ③ FAIL: 봇30+2탭 15분 틱 평균 3.64ms·최대 51.3ms(소켓 쓰기 평균 2.94ms), 평균이 2.4→4.8ms로 계속 오름, 끊김 0. 봇만 15분 기준선 평균 2.62·최대 4.83ms. → T3-10.
- [x] **T3-11 B1 띠창 밖·벽 틈새 정리 (Neon 3단계 검수 ③)** · world-builder(sonnet)
  읽기: docs/reviews/2026-12-13-stage3.md '지금 고칠 것' 3번과 해당 이미지 행, SPACES 'B1 공통'·lab
  B1 지구과학실 띠창 밖으로 지상 운동장 펜스·난간이 보임 → 반지하 채광정(어두운 옹벽 + 위로 하늘·달)처럼 하늘과 달만 보이게, 띠창 아래 바닥 앞 밝은 틈 없애기. 5·6층 자습실 벽-천장 경계 흰 점선 누광, 계단실(stairs/07) 천장 수직 틈새선·공중 가로 바 없애기.
  완료 기준: 같은 시점 다시 캡처(`tools/out/world-all/`의 B1-earth-strip, high/5F-study·6F-study, 계단 07 시점) 직접 확인, 삼각형·드로콜 한도, typecheck·build 통과.
  결과(12/13, world-builder): B1 띠창 밖에 어두운 옹벽 채광정(floor.ts, 지상 펜스·난간 가림), 벽 상단을 천장 슬래브 안으로 0.06m 박아 5·6층 자습실 점선 누광 제거, 계단실 중앙벽도 같게(stairs.ts). 캡처 tools/out/world-all/after/. 계단 07(2층 층참, stairs-walk 재촬영 tools/out/stairs-t311/): 벽 조각 이음 0.03m 겹침(세로 틈 선 1개 제거) + 난간 기둥 추가(왼쪽 공중 사선 막대가 난간으로 읽힘). 6F-study 확인 깨끗. 남음: 화면 가운데 위 짙은 가로 바는 위 층참 슬래브 밑면, 가는 흰 선 1개는 위로 오르는 난간 하이라이트로 추정(미제거). B1 띠창은 물리적으로 맞음(창 윗단이 지면보다 낮음), 하늘 한 줄은 T5-2a. 5F 바닥-벽 가는 선 잔존.
  총괄 확인(12/13): stairs-t311/07 다시 봄 — 난간이 기둥과 함께 읽힘, 흰 선 1개·5F 바닥-벽 가는 선·B1 띠창 하늘 한 줄은 T5-2a 목록으로.
- [ ] **T3-10 3단계 리뷰 반영 (Carbon H-16)** · server-dev(opus) — T3-9 측정이 끝난 뒤
  읽기: docs/reviews/2026-12-13-stage3-code.md '4단계 전에 고칠 것' 5개와 해당 상세 행만
  ① 계단 예고 snap.c에 추격자 층을 실어 수신 층에서 높이가 맞게(계약 변경이면 CONTRACTS·기록) + 층 바뀐 직후 보간 정지 없애기 ② 1f-admin 문 닫기 무한 왕복, simFloors가 그런 끼임을 잡게 ③ 체류 만료 때 leaving 누락·경유 층 lastOn·반층 계단실 재경로 순간이동 ④ 반층 문턱 층 되돌림, 강당 무대 커튼 은신처(정원 4) 생성, 교무실·방송실 벽 너머 판정, 대기석 중복 ⑤ 30명 틱 소켓 쓰기 줄이기(스파이크 5ms 아래로). 추가(T3-9): 15분 동안 틱 평균이 2.4→4.8ms로 계속 오른다 — 시간에 따라 쌓이는 원인(버퍼·목록·리스너 등)부터 찾기, 51ms 스파이크 1회. 재현 `npx tsx tools/stage3-check.ts --steps load --minutes 15`(결과 tools/out/stage3-check/). ⑥ 계단 입구 노드를 중앙 벽 끝에서 띄우기(지금 0.2m, 반지름 0.3m가 걸림; shared/layout 수정이면 계약 기록).
  완료 기준: 항목마다 테스트, typecheck·test·build·lint, sim-chase(3층)·sim-floors 목표 안, stage3-check load 15분(봇 30 + 2탭) 틱 평균 ≤2ms·최대 ≤5ms, 평균이 시간에 따라 오르지 않음. client 쪽(net/interp·chaser/view)을 고치면 결과에 적기.
  결과(12/13, 미완 — 틱 기준 못 넘음): ①~④·⑥ 고침 + 테스트(233→258, typecheck·test·build·lint 통과). ① snap.cf(교무부장님 층 차이)·계단 예고는 보이는 면만(입구 구역 제외)·chaserHint는 층 바뀌면 바로, client net/interp 이웃 층 이동 때 버퍼 유지(사람 빼고 추격자 cf 재계산)·client chaser/view `stairY`(stairFootCandidates로 그 층 기준 높이) ② 방과 방 사이 문은 복도 쪽에서 닫기(closeSide), simFloors가 문 왕복·실패 정지를 끼임으로 셈 ③ 체류 만료 시 항상 leaving·startLure가 leaving 지움·경유 층 lastOn 안 씀(10초 미만)·NavNode/PathPoint dy + 링크 위 출발 후보로 계단 재경로 순간이동·왕복 없음 ④ 층 바꿈 검증을 계단실 한 점 기준으로(5F→4.5층 강당 문턱), 강당 커튼 은신처(정원 4), 구출·방송 여유 0, separate setTeam 때 대기석 재배정 ⑥ 입구 노드 양쪽 2개·STAIR_NODE_N 0.6(모든 계단 선이 벽 끝에서 >0.3m). ⑤ cloneState·문짝 목록 색인·hint 바뀔 때만·혼자 층 snap 2Hz·ping 틱당 4개. sim-chase 따돌림 42.9%·잡힘 2.23·끼임 0, sim-floors 잡힘 2.26·공백 중앙 79.6s·끼임 0. stage3-check load 15분(05:39 report.md, CPU 배경 7~8%): 틱 평균 2.84ms(전 3.64)·최대 50.3ms, 소켓 쓰기 평균 2.41ms, 평균이 2.3→3.3ms로 여전히 오름, 끊김 0. 남은 원인 추정: 계산은 ~0.5ms로 평탄하고 오르는 몫은 소켓 쓰기 — ws 없는 순수 TCP 31소켓 벤치·3연결 캡처 서버에서도 쓰기 시간이 시간에 따라 오름(Windows 루프백/소켓 쪽). 50ms는 끝 무렵 브라우저 캡처와 겹친 1회. 계단 캡처 재확인(tools/out/stairs-chaser-t310/, 5개 PASS·콘솔 에러 0): 5층에서 본 4층 계단의 교무부장님은 아래쪽 계단(랜턴 빛)에, 4층에서 본 5층 쪽도 카메라 코앞 머리·중앙 벽 관통 없음 — 다만 두 장 모두 몸이 화면에 또렷이 잡히지 않아 art/총괄 눈 확인 필요. 첫 캡처 1회는 Chrome 'Target crashed'(PC 여유 메모리 4.4GB)로 실패 뒤 재시도.

## 4단계 — 퍼즐과 스토리
- [ ] **T4-0 4단계 계약 (P-25)** · integrator(opus) — T3-10·T3-13 뒤, T4-1 전에
  읽기: PLANNING_INBOX P-25 전문, GDD 4절 '잡힘'·7절 '첫 5분', SPACES office, shared/types.ts PuzzleDef, data/puzzles.json `lead`·`_note`, CONTRACTS 3절 5번·4절
  ① `PuzzleDef.lead?: string` ② (P-26으로 바뀜) 그 조의 사물함 clue 한 줄은 T3-20이 시작 신호에 실음 — T4-0에서는 확인만 ③ 대기석의 그 조 학생에게는 puzzleOpen 없이 교무실 달력 clue가 보임(계약 예외 한 줄) ④ 잡힌 학생의 조작은 '조사'(대기석 분실물 상자 notes.lostbox)와 '일어나기'뿐.
  완료 기준: 계약 테스트, typecheck·test·build, CONTRACTS·계약 변경 기록.
- [ ] **T4-1 서버 퍼즐 엔진 4종 + 열쇠·점수·탈출** · server-dev(opus) — 읽기: ARCHITECTURE 7절, CONTRACTS 4절, types PuzzleDef, data/puzzles.json
  추가(P-25): 읽기에 GDD 4절 '잡힘' 하위 2줄·7절 '첫 5분', SPACES office. 교무실 문에 출입증 조건 없음(열쇠함만 requires), 로비 사물함 clue, 대기석 달력 clue, 방송 횟수(T3-13). puzzles.json `startRooms` 3-1~3-6.
- [ ] **T4-2 퍼즐 UI 4종 + 쪽지 뷰어 + 소품 상호작용** · Codex Astra 6.3 (ui/·puzzle/, 예비 client-dev) + client-dev(player/ 쪽 사물) — 읽기: CONTRACTS 3절 5번, SPACES 해당 방, GDD 4-1절 4단계분(분필 던지기, 간식·정수기, 칠판 표식, 블라인드·전자칠판·악기·엘리베이터 호출 등 나머지 — P-13)
  추가(P-25 ①): 읽기에 GDD 7절 마지막 묶음. 퍼즐·쪽지 종이를 펴도 게임은 멈추지 않음 — 가로 62%·세로 84% 이하, 뒤를 덮지 않음, 그리는 순서 월드 < 종이 < 자막·남색 조임·잡힘 연출, 같은 층 9m 안 교무부장님이면 가까운 쪽 가장자리 호박색(9m 0 → 5m 최대, 아이콘·글자·깜빡임 없음), 조이스틱·종이 밖 누르면 0.2초 안에 내려가고 적던 답·틀린 횟수 유지. 낮 칠판 사물함 단서·시작 칠판 `lines.startBoard`·보상 종이 `lead` 한 줄. 대기석에서 달력이 읽히고 분실물 상자를 앉은 채 조사.
- [ ] **T4-3 스토리 연출 B0~B7, 체크리스트 결과 화면, 에필로그, 엔딩 분기** · Codex Astra 6.3(결과 화면 등 ui/) + client-dev(sonnet, 연출) + art-director(opus) — 읽기: STORY 전체, ART_SIGNATURE 4·5절
  추가(P-14): 에필로그 뒤 아침 5초 컷(T1-0j 아침 프리셋, 쪽지 3장 이상이면 책상마다 소보로빵, 합장 인사, 대사 없음 — STORY 4-1절).
  추가(P-25 ③): 읽기에 GDD 4절 '잡힘' 하위 2줄, SPACES office(달력·분실물 상자 자리).
- [ ] **T4-4 콘텐츠 확장** · Antigravity Neon (HANDOFF, 예비 content-writer; 교무부장님 대사·쪽지 새 안은 planner 채택) — 읽기: data/*.json의 _note, STORY 쪽지 절
  할 일: 퍼즐 variants 6개씩, quiz 120문항, lines 배열 8~10개씩. 
  완료 기준: `tools/validate-data.ts` 통과(스키마, 정답 인덱스 범위, 중복 id 없음). 퀴즈 정답은 integrator가 무작위 20문항 검수.
  ⛳ 선생님 확인: 한 조(4명)로 처음부터 끝까지 플레이. 소요 시간·난이도·퀴즈 내용 검수.
  추가(P-25 ②): 읽기에 GDD 7절 '첫 5분'. `lines.startBoard`(routes·spare)와 퍼즐 `lead`를 변형마다 맞추기.

- [ ] **T4-5 한국어 문장 검수** · Antigravity (COLLAB 4-2절, T4-4 직후) — 퀴즈·퍼즐 문구는 직접 수정, 대사·쪽지는 제안 표만. 총괄이 제안을 STORY 3절 기준으로 채택 여부 결정.
- [ ] **T4-6 자동 완주 테스트 (AUTOPILOT 3절, 4단계 ⛳ 대체)** · Codex Astra 6.3 (tests/)
  봇 4명이 퍼즐 정답을 서버에서 받아(테스트 모드 전용) 처음부터 탈출까지. 모든 퍼즐·열쇠·엔딩 분기·체크리스트 결과 화면이 한 번씩 실행되는지.
  추가(P-25): 4단계 끝 여러 층 시뮬에 '퍼즐 앞 20초 서 있기' 행동을 넣어 1인당 잡힘 1~3회 확인(넘으면 Q로).
- [ ] **T4-7 멋 부리기와 단속 (GDD 4-2절, P-22)** · server-dev(opus: 시야 보정·보너스·물티슈 3초 판정) + Codex Astra 6.3(대기 화면의 토글 3개, GDD 4-2절·P-26) + client-dev(거울에서 다시 바르기·물티슈 연출) — 대사는 data/lines.json `style`.

## 5단계 — 마감
- [ ] **T5-0 이미지 에셋 생성** (docs/ASSETS.md 목록) · Codex Astra 6.3 — 4단계 T4-3 전에 title·cocoa·ending·note-paper 먼저
- [ ] **T5-1 소리 전체**(발소리, 방송 차임, 배경음) · → T3-22(Codex H-24)로 당겨 옴, 5단계에는 다듬기만
- [ ] **T5-2a 전 층 아트 패스** · art-director(opus) — 읽기에 SPACES v0.2 study·av·cafeteria·hall 포함(P-8·P-9) — 퍼즐 무대 10곳을 기준 장면 수준으로 끌어올림, 방마다 이야기 소품, Antigravity 화면 검수 1회
  추가 목록(12/12): docs/reviews/2026-12-12-stage1.md '5단계 아트 패스(T5-2a)로' 7건(블라인드 그림자 모아레, 나무 패널 암부, 저품질 창빛·유도등 반사, 계단참 창, 화장실 칸 문 명도, 낮 블룸·반사, 교무부장님 라펠·앞머리 외곽선).
  추가(12/13): 잡힘 화면(코코아 머그·일어나기·구하기 버튼)을 T2-6 UI 규칙(STYLE 6절)에 맞추기. 잡힌 학생 화면에 일반 조작 버튼(달리기·조사)이 그대로 보임.
  추가(12/13, 3단계 검수): docs/reviews/2026-12-13-stage3.md '5단계 아트 패스로' 전부, 계단 층참 흰 선 1개, 5F 바닥-벽 가는 선, B1 지구과학실 띠창 위 하늘 한 줄. 급식실 문 위 큰 숫자 사인(P-25, SPACES cafeteria).
- [ ] **T5-2 연출 다듬기**(전환, 파티클, 손전등, 튜토리얼 힌트) · client-dev
- [ ] **T5-3 성능·안정화**(저사양 태블릿 프로파일, 재접속, 30명 30분 부하) · integrator(opus) + Codex Astra 6.3(측정 도구)
- [ ] **T5-3a 한국어 문장 최종 검수** (UI 문구·교사용 안내 포함) · Antigravity
- [ ] **T5-4 교사용 운영 안내 1쪽**(docs/TEACHER_GUIDE.md) · Antigravity Neon (예비 content-writer)
  ⛳ 최종: 실제 한 반 리허설.

## 선생님이 해 주실 일 (코드 밖)
- [x] 교무부장님께 캐릭터·얼굴 그림 사용 허락 받기 (공개 저장소에 올라간다는 점 포함) — 12/12 허락(P-15). 캐릭터는 새로 만든 3D 모델이라 push 가능. 일러스트 이미지는 쓰지 않으므로 올리지 않는다(P-16), private 폴더 gitignore 유지. 실명 미사용, 호칭 '교무부장님'.
- [ ] 계단·복도·지하 실험실·현관 사진 직접 촬영 (SPACES의 (확인) 항목)
- [ ] T0-2 평면도 SVG 확인, 실제와 다른 점 알려주기
- [ ] 설치 중 관리자 권한 창이 뜨면 승인, `gh auth login`의 브라우저 로그인 1회 (설치 자체는 T0-0에서 총괄이 터미널로 함)

## 계약 변경 기록
- 12/13 · T3-10 types `NavNode.dy?` / layout `PathPoint.dy?`, 계단 입구 노드 양쪽 2개(Su·Sd, 가운데 S 없앰), `stairZone`·`stairFootRel`·`stairAt`·`pointLevel`·`stairFootCandidates`·`nearestNode(…, dy?)`, 강당(hall, 반층 포함) 무대 커튼 은신처, constants `LAYOUT.STAIR_NODE_N` 1.0→0.6 / protocol S `snap.cf?`(교무부장님 층 − f, 계단의 예고만), `chaserHint` 바뀔 때만 / tuning `SRV.HINT_GAP_MS·SOLO_SNAP_EVERY·PINGS_PER_TICK` / 구출·방송은 방 사각형 안(여유 없음) · 3단계 리뷰 반영(CONTRACTS 1절 layout, 3절 3·6·7)
(날짜 · 무엇을 · 왜)
- 12/13 · T3-2 protocol `ChaserSayKey`에 'dayHum'(낮 순찰 혼잣말, to = NO_TARGET) / `snap.c` 의미 확장: 교무부장님이 계단실 안이면 바로 위·아래층 snap에도 실림(GDD 5절 '계단의 예고') / constants `CHASER.FLOOR_STAY_S·FLOOR_STAY_EXTRA_S·FLOOR_UNVISITED_DIV·OPENING_S·HUM_GAP_S·HUM_JITTER_S·FOLLOW_S·FOLLOW_STAIR_R·HELPER_CALL_GAP_S·HELPER_CALL_S` / data/lines.json `broadcast`(임시 1줄, content-writer 확인) / CONTRACTS 3절 1(밤 시작 자리 3-n반)·3(층 고르기·계단 예고)·7(방송 판정)·14(dayHum) · P-24 ②, 방송 유인 · server-dev
- 12/13 · World 계약: `groundAt(x,z,nearY?)`(월드 절대 y, 반층 방 + dy·계단 경사), `stairLink(x,z,y): FloorId|null` 추가(계단실에서 setFloor 대상). FloorWorld·createWorld 시그니처 변화 없음 · 계단 걷기(T3-1)
- 12/12 · shared/package.json 추가(`@sehwa/shared`, exports `./*` → `./*.ts`), shared/constants.test.ts 추가 · client·server가 같은 경로로 shared를 import하도록 (CONTRACTS 2절)
- 12/12 · shared/constants.ts에 `LAYOUT` 추가(문·계단·길찾기 노드 치수), eslint에 tools/**/*.ts node 전역 허용 · layout.ts 숫자를 상수 파일에 두기 위해
- 12/12 · shared/types.ts: RoomDef.zone, BuildingDef.annex·stairs.alignToRoom, RoomLayout.annex 추가(모두 optional) · 서쪽 별동 표현. layout.ts에 annexEdge() 추가, floorExtent()는 벽 기준으로 변경
- 12/12 · shared/types.ts: RoomDef.zone에 'end', stairs.south·floors, RoomLayout.deadEnd 추가(optional). FloorLayout.stairs의 Rect는 z0>0이면 남쪽 줄 계단(입구 z0 쪽=복도 쪽 벽), z1<0이면 북쪽 줄(입구 z1 쪽). constants LAYOUT.ROOM_UNIT_W 추가. 6F 부분 층 연결 계단 2개→1개
- 12/12 · 화면 캡처 담당을 Antigravity → 총괄/qa-runner(Playwright `tools/lookdev-capture.ts`)로 옮기고, Antigravity는 명령 없이 이미지만 읽고 검수(COLLAB 4-1·5절) · agy 비대화형 실행이 명령 권한을 받을 수 없어서(선생님 결정)
- 12/12 · T1-1a 사물 상호작용 계약: types `InteractableDef{id,kind,roomId,pos,dir,state}`·`InteractableKind`·`ObjState`·`ObjAction`·`Seat`, `FloorLayout.objects`(필수), RoomType `elevator` 추가 / 새 파일 shared/interactables.ts / layout `classroomSeats()` / protocol C2S `interact`·`throw`·`land`, S2C `obj`·`objs`·`loot`·`noise`(f 포함) / constants `SEAT`, `LAYOUT.OBJ_INSET·SWITCH_OFF·SMARTBOARD_DZ·CHALK_DZ·SNACK_COUNT`, `PLAYER.JUMP_H·JUMP_MIN_S·REACH·THROW_RANGE·EAT_S`, `CHASER.DOOR_OPEN_S·REVERT_S·TRACE_NOTICE·TRACE_INSPECT_S·TRACE_MEMORY_S` · P-13·Q-1·Q-2 (CONTRACTS 1·3·4절). 과제 원문 대비 추가: 사물 방향 `dir`, 늦게 들어온 사람용 `objs`, 획득 알림 `loot`, noise 층 `f`. CONTRACTS 1절 segmentsBlock 인자 순서 오기를 실제(walls,a,b)로 정정
- 12/12 · constants `CHASER.GIVE_UP_IGNORE_S·CATCH_PAUSE_S·SUSPECT_LOOK_S·SEARCH_RADIUS·SEARCH_LOOK_S·LOOK_SPIN·SAME_SPOT·STAND_OFF·STUCK_S` 추가(모두 임시) · T1-3 추격자 두뇌 세부값. protocol 변경 없음

- 12/12 · T1-1b protocol `PlayerInfo.style: number`(필수) + `STYLE_BIT`·`STYLE_MASK`, constants `LAYOUT.WC_SINK_DX·WC_SINK_DZ`, 북쪽 화장실 수도꼭지를 세면기 앞으로 · GDD 4-2 멋 부리기 자리(동작은 T4-7), 사물 위치가 화장실 부품과 어긋나서 · integrator
- 12/12 · T1-6b protocol: C `hello`에 `pin?`·`mode?`(교사 room ''=새 방), `admin`에서 `create`·`mode` 삭제, S `welcome`에 `role`·`pos: Spot|null`, `correct`에 `f`·`yaw|null`·`why: MoveWhy`, `rescued.by: number|null`, error `badPin`, 상수 `POSTURE_CODE`·`TEACHER_ID`, 타입 `Spot`·`MoveWhy`·`RoomMode` / layout `segmentsBlock` 끝점 접촉·공선 겹침도 막힘 · H-8 리뷰 3·4·5(교사 무인증, 층 없는 강제 이동, 문설주 꼭짓점 시야 누수). 서버 환경변수 `TEACHER_PIN` (CONTRACTS 3·4절) · integrator
- 12/12 · T1-6c constants `RULES.TEAM_WIPE_RESPAWN_S` → `SELF_RELEASE_S: 60` / protocol C `standUp`, S `caught.releaseAt`, `rescued.by null` = 스스로 일어남, `MoveWhy` 'revive' → 'release'(대기 방 문 앞), `snap.c` = `ChaserTuple` 5칸(추격 대상 id) + `NO_TARGET` / types `BuildingDef.holdRoomId`(필수), building.json `holdRoomId: "3f-rights"` / CONTRACTS 3절 3·4·6번(숨기 무효는 어느 상태든, `{room}` 출처) · P-23 ③ 잡힌 뒤 60초 스스로 일어남·전멸 복귀 삭제, T1-8b 본인만 조임, T1-6a 발견 · integrator
- 12/12 · T2-2n protocol: C `hello.teams?`(새 방 조 수), C `setTeam {id,team}`(교사만·로비만), S `welcome.teams`(필수), S `overview`(교사 평면도, 타입 `OverviewPlayer`·`OverviewChaser`), 상수 `CLOSE`(일부러 끊을 때 close 코드, 클라 재접속 안 함). 서버 `Conn.close(code?)`. CONTRACTS 1절 net 인터페이스 구체화(`getInterpolated` 반환형·`count`·`move`·`close`) · H-9 계약 부족 3건(교사 위치·조 수·교사 조 이동), 강퇴·중복 탭 재접속 핑퐁 방지 · server-dev
- 12/12 · T1-1 `createWorld(layout, art, startFloor?)`: art를 인자로 받음(조명·재질·그림자 범위를 art 리그에 위임). World 멤버는 CONTRACTS 1절 · world-builder
- 12/12 · T3-0 types `MezzanineDef`·`FloorDef.mezzanines`·`RoomLayout.dy`·`BuildingDef.elevator`·`BuildingDef.westLink`, RoomType `cafeteria`·`hall`, constants `LAYOUT.MEZZ_DY`, InteractableDef.roomId `'corridor'`(서쪽 연결문) / layout: 반층 방(아래층 소속, 계단참 nav), 층마다 같은 x 엘리베이터 칸(벽 막힘·nav 없음), `<층>-westlink` 잠긴 문 · P-10 반층 공간·편복도·세화고 연결문, Q-2 엘리베이터. 관심 영역 결정: 반층 = 아래층 (CONTRACTS 2절 '건물 레이아웃 규칙') · integrator
- 12/13 · T2-3 protocol: `CHASER_STATE.DAY`(4, 낮의 교무부장님), 타입 `ChaserSayKey`('dayRun'|'dayBow'), C `greet`, S `chaserSay {f,key,line,to}` / constants `CHASER.LINE_GAP_S·DAY_SCOLD_DIST·GREET_DIST·DAY_BOW_S·SPEEDUP_MAX` / data/lines.json `chaser.dayRun·dayBow`(임시 3줄씩, content-writer 확인) / CONTRACTS 3절 3·4·6·14번 · P-14 낮 교무부장님(뛰지 말고·합장 인사), 서버 추격자 연결 · server-dev
- 12/13 · T3-1c constants `LAYOUT.STAIR_ENTRY_D·STAIR_STEPS·STAIR_TREAD` 추가, `STAIR_NODE_S` 1.0→0.5 / layout `stairGeom()`·`StairGeom` export, 계단실 중앙 벽을 `FloorLayout.walls`에, nav 계단 노드 S·N → S·U·L·D(층 전환 간선 = 층참 L, 주인 규칙은 CONTRACTS 2절 '계단실') · 월드 stairLink와 같은 자리에서 층 전환, 서버 이동 검증·시야가 중앙 벽을 막음 · integrator
- 12/13 · T2-5a protocol 주석만(타입 변경 없음): C `setTeam` 판이 끝나기 전까지(밤에도), `CLOSE.TIMEOUT` = hello 없음 + 끝난 방 정리 / CONTRACTS 1절 net(재접속 지터, 죽은 token 지움)·3절 1(다음 틱 roster, 재접속 loot·board, 밤 늦은 입장 자동 배정, 하트비트, PIN 시도 제한·방 20개)·3(강제 이동 뒤 옛 pose 버림, 서버가 보는 자세)·4(은신 벽·1인·이동 3m)·4절(벽 너머 조작·투척 금지, 간식 무방비, 층 전환, greet) · server-dev
- 12/13 · T3-5 art(CONTRACTS 1절): `CharState`에 `'sit'`, `Carry`에 `'mug'`·`'none'`(학생용, 시간대 API는 교무부장님만 바꿈), `Character.setLowTier`(art 내부) / world `LampSpot{k,kOut,range,warm}`·`FloorCtx.warmSpill`, `world/hold.ts`(대기 방 id·대기석·탁자 방향) / dev `?mode=world`에 `hold`·`seatcam`·`eye`·`open`·`tod`, world-tour 8번째 칸 = 덧붙일 쿼리 · P-24 ① · art-director
- 12/13 · T3-4 types `HideSpot.capacity`(필수)·`BuildingDef.holdSeats?: {u,v}[]`·`BuildingDef.hideCapacity?: Partial<Record<RoomType, number>>` / layout `HIDE_CAPACITY_DEFAULT`(1)·`holdSeats(layout, def)`·`hideCapacity(floor, spot)` / building.json `holdRoomId` 3f-rights → `2f-main-office`, `holdSeats` 8자리, `hideCapacity {wc:2, hall:4}` / CONTRACTS 3절 4번(은신처 하나에 한 사람 → 정원, 조 무관, `ui.hideFull`)·6번(대기 방·대기석) · P-24 ①, Q-8 · integrator
- 12/13 · T3-16 protocol: 타입 `WatchTarget`(`{p: id}`|`{c: 세계}`), C `watch {target: WatchTarget|null}`(교사만), S `watching {target, world, gone?}` / CONTRACTS 3절 1번 '교사 관전'(snap·objs·obj 받음, 졸음 대상은 계속, 강퇴·세계 소멸은 gone, 연결 단위) + 1절 net `watch()`·`unwatch()`·`watching`
- 12/13 · T3-17 protocol: C `hello.room` 선택·무시(옛 클라 호환), C `admin cmd 'new'`(arg = 조 수, ended 때만 새 판, 연결된 교사·학생 옮김), S `error code 'noClass'`(지금 수업 없음·끝남, 연결 유지) / client net `CLASS_RETRY_MS`(3초 재시도), Saved token에서 room 빠짐(같은 role이면 첨부) / data/lines.json `ui.noClass` / CONTRACTS 1절 net·3절 1번(한 수업 = 한 방, 교사·학생 hello, 새 판, 시작 자리 고정, 방 20개 → 하나) · 선생님 결정 · server-dev
- 12/13 · T3-20 protocol: 타입 `Phase`(lobby·intro·playing·paused·ended — welcome·phase), S `intro {ts, at, nightAt, clue?}`(낮 한 컷 시작 신호), S `setup {teams, mode}`, `welcome.mode?`·`welcome.late?`, C `admin cmd 'teams'|'mode'`(대기 중만), C `team`(정원만, 자리 무관), `setTeam`(정원 무시), `greet`·`ChaserSayKey`·`CHASER_STATE.DAY` 서버가 안 씀(타입만) / constants `RULES.INTRO_S`(20)·`INTRO_LATE_S`(3) / client net `serverTime()`, `count`는 setup 반영 / CONTRACTS 1절 net·3절 1번(대기 화면·처음 들어온 자리·조 수·모드·setTeam)·2번(시작 흐름 전체)·3번(이동은 밤만, DAY 안 씀)·14번(낮 순찰 없앰) · P-26 · server-dev
- 12/13 · T3-28 constants `DIFFICULTY`(easy·normal·hard)·`DifficultyTune`·`Difficulty`·`DIFFICULTIES`·`DIFFICULTY_DEFAULT`('easy') / protocol C `admin cmd 'difficulty'`(대기 중만, 일시정지 중도 안 됨), S `setup.difficulty`(필수)·`welcome.difficulty?` / server `ChaserState.tune`·`createChaser(…, tune)`·`Room.difficulty`, simFloors·sim-chase `difficulty` 인자 / client net `difficulty`, PlayerController `staminaS`·`staminaRegenS` / CONTRACTS 1절 net·3절 1번 · 선생님 결정 난이도 3단계 · integrator
- 12/13 · T3-21d art(CONTRACTS 1절 art 줄): `art.compile(): Promise<void>`(첫 화면 전 셰이더 병렬 미리 컴파일) 추가, 조명은 켜고 끄지 않고 세기로 끈다(교무부장님 랜턴 점광은 숨을 때도 장면에 남음). shared 변경 없음.
