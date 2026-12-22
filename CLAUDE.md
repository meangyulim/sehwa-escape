# 세하여고 탈출하기 (Seha Escape)

세하여고 건물 전체를 무대로 한 3D 웹 멀티플레이 탈출 게임. 학생 30명이 태블릿/폰으로 동시 접속, 조별 경쟁. 교무부장님(마스코트 캐릭터)에게 잡히면 아웃.

## 구조
- `client/`  Three.js + Vite + TypeScript. GitHub Pages로 배포 (정적).
- `server/`  Node.js + ws + TypeScript. 미니PC에서 24시간 실행, 터널로 wss 공개.
- `shared/`  클라·서버 공용 타입과 상수. **모듈 간 약속은 여기와 docs/CONTRACTS.md 뿐.**
- `data/`    건물·퍼즐·대사 JSON. 내용 수정은 코드가 아니라 여기서.
- `docs/`    GDD.md(기획) · STORY.md(스토리) · ARCHITECTURE.md(설계) · CONTRACTS.md(계약) · SPACES.md(공간 외형) · ASSETS.md(이미지) · TASKS.md(작업 목록)

## 작업 규칙 (토큰 절약이 최우선)
1. 작업 시작 시 `docs/TASKS.md`에서 자기 작업 항목과 거기 적힌 문서 절만 읽는다. 문서 전체·다른 모듈 코드를 훑지 않는다.
2. 다른 모듈이 필요하면 코드를 읽지 말고 `shared/` 타입과 `docs/CONTRACTS.md`를 본다. 계약이 부족하면 계약을 먼저 고치고 TASKS.md에 기록한다.
3. 참고 사진은 저장소에 넣지 않는다. 공간 외형의 기본 기록은 `docs/SPACES.md`의 글이다. 모습을 사진과 맞출 때는(12/21 선생님 결정) 선생님이 대화에 보낸 사진을 총괄이 직접 보고, 사진·영상 분석은 GPT(Codex)에게도 맡길 수 있다. 사진 파일은 저장소 밖 임시 폴더에만 두고, 사람 얼굴·이름표가 찍힌 사진은 외부 모델에 넘기지 않는다. 화면 품질 기준은 `docs/ART.md`(승인 후 `docs/STYLE.md`)이고 art-director가 책임진다. 목표는 스팀 스테디셀러 인디 게임 수준의 일관된 화면이다.
4. **Claude가 할 수 있는 일은 전부 총괄(메인 세션, Opus)이 직접 한다**(12/21·12/22 선생님 결정: 개발·검수·아이디어·제작 모두. 한 대화·한 모델로 만들 때 품질이 일관된다). 다른 모델에는 Claude가 못 하는 것만 맡긴다: 이미지 생성 = Codex GPT(ASSETS.md). 독립된 눈이 필요한 검수는 새 Claude 에이전트에게 맡긴다. 큰 개편은 계획을 선생님께 보이고 승인받은 뒤 시작한다. 대화가 길어지면 TASKS·STATUS를 먼저 갱신해 요약 뒤에도 이어 간다.
5. 작업이 끝나면 TASKS.md의 해당 항목에 체크하고 한 줄 결과를 남긴다.
6. 한국어 UI. 코드·식별자·커밋 메시지는 영어.
7. Codex CLI·Antigravity와 구역을 나눠 협업한다. 구역과 넘김 방법은 `docs/COLLAB.md`, 넘김 목록은 `docs/HANDOFF.md`. 남의 구역은 수정하지 않는다.
8. 모델은 Opus와 Sonnet만 쓴다(Haiku·경량 모델 금지). 예외: 기획 담당 `planner` 에이전트만 Fable을 쓴다(호출 조건은 AUTOPILOT 1절, 모아서 부를 것). 에이전트 정의의 model·effort 값을 임의로 바꾸지 않는다. 노력 단계: 총괄 세션 = 높음(선생님이 세션에서 설정), server-dev·integrator·art-director = high, 나머지 = medium. 첫 위임 때 에이전트가 정의대로 도는지 한 번 확인하고, effort 설정이 적용되지 않으면 보고한다.
9. 이미지 생성이 필요하면 Codex CLI(GPT 이미지 모델)로 만든다. 절차와 목록은 `docs/ASSETS.md`.
10. 프로세스는 자기가 띄운 것만 PID로 끈다. `taskkill /im node.exe`·`Stop-Process -Name node`처럼 이름으로 전부 끄지 않는다 — 같은 PC에서 집 게임 서버(8787)·공용 개발 서버(5173)·다른 에이전트의 시험이 돈다. 공용 5173은 끄거나 다시 켜지 않는다(꺼져 있으면 총괄에게 알린다).

## 자율 진행 모드
선생님 결정으로 완성까지 멈추지 않고 진행한다. **`docs/AUTOPILOT.md`를 반드시 읽는다.** 그 문서의 규칙이 TASKS의 ⛳ 확인 지점과 아래 '작업 규칙'의 멈춤 조건보다 우선한다. 세션을 시작하면 CLAUDE.md → docs/AUTOPILOT.md → docs/STATUS.md(있으면) → docs/TASKS.md 순으로 읽는다.

## 기획실 전달함
기획 결정은 별도의 기획 채팅에서 내려와 `docs/PLANNING_INBOX.md`에 쌓인다. 총괄은 세션 시작 시, 단계 전환 시, "전달함 확인해"라는 말을 들었을 때 미처리 항목을 읽고 처리한 뒤 체크한다. 기획 문서(GDD·STORY·ART_SIGNATURE)의 내용을 바꾸고 싶거나 기획 판단이 필요한 질문이 생기면 직접 고치지 말고 `docs/PLANNING_INBOX.md`의 '기획실에 묻기'에 Q-번호로 적은 뒤, 선생님에게 "기획실에 Q-번호를 물어 달라"고 한 줄로 알린다.

## 절대 금지
- 학생 실명·사진, 수집한 참고 사진, 배치도 PDF, 좌석배치표를 저장소에 넣지 않는다 (공개 저장소).
- 교무부장님 캐릭터 이미지는 `client/public/private/`(gitignore)에 두고, 본인 허락 확인 전에는 커밋하지 않는다.
- 서버 주소·토큰을 코드에 하드코딩하지 않는다 (`client/public/config.json`, 서버는 환경변수).

## 품질 기준
태블릿(중급 안드로이드/아이패드)에서 30fps 이상, 첫 로딩 5MB 이하, 30명 접속에서 끊김 없이 30분.
