# 도구 협업 (COLLAB)

세 도구를 쓴다. 목적은 (1) 각 도구가 잘하는 일을 맡기고 (2) 한 도구의 사용량 한도에 몰리지 않게 나누는 것.
**원칙: 한 폴더는 한 번에 한 도구만 쓴다. 같은 일을 두 도구에 시키지 않는다(토큰 2배).**

## 0. 모델 등급
낮은 등급 모델은 쓰지 않는다. Claude Code는 Opus(서버·추격자·통합)와 Sonnet(그 외)만, Haiku 금지. Codex CLI는 고를 수 있는 최상위 모델(`gpt-6.2-sol`)로, Antigravity는 Gemini 4 Neon 사고 수준 high(`gemini-4-neon-high`)로 직접 지정하고, 경량·미니 모델로 내리지 않는다. Antigravity의 Hydrogen 모델과 Orchestrator 모드는 쓰지 않는다. 한도가 부족하면 모델을 낮추지 말고 작업을 미룬다.

## 1. 담당 구역
| 도구 | 역할 | 쓰는 곳 | TASKS 항목 |
|---|---|---|---|
| **Claude Code** | 총괄, 서버·추격자·퍼즐 판정, shared 계약, 통합·디버깅, 월드·클라 본 구현 | `server/` `shared/` `client/src/` `data/` `docs/` | 기본 전부 |
| **Codex CLI** | ⓪ GitHub 설정(저장소·원격·Pages·Actions) ① 이미지 생성(ASSETS.md) ② 독립 코드 리뷰(서버·네트워크 변경에 한해) ③ 테스트·도구 스크립트 | `.github/` `client/public/img/` `tests/` `tools/` `docs/reviews/` | T5-0, T1-5·T2-1의 봇/테스트 도구, 단계 끝 리뷰 |
| **Antigravity** | 브라우저로 직접 실행해 보는 화면 검수, UI·연출 다듬기, 태블릿 화면 크기별 레이아웃 점검 | `client/src/ui/` 의 스타일·레이아웃, `docs/reviews/` | T4-2·T5-2의 다듬기 부분, 단계 끝 화면 검수 |
- qa-runner(sonnet) 에이전트의 일 중 도구 스크립트 작성은 Codex가 맡고, 실행·결과 확인만 Claude 쪽 qa-runner가 한다.
- Antigravity가 UI를 다듬는 동안 Claude의 client-dev는 `client/src/ui/`를 건드리지 않는다(반대도 같음). 누가 쓰는 중인지는 HANDOFF.md 맨 위 '점유' 줄에 적는다.

## 2. 넘겨주는 방법 (Claude Code 총괄이 명령어로 호출)
총괄(Claude Code 메인 세션)이 셸에서 Codex CLI와 Antigravity를 비대화형으로 실행해 일을 넘긴다. 사람 중계 없음.
- **첫 호출 전 1회**: `codex --help`, `antigravity --help`(없으면 `gemini --help`)로 비대화형 실행 방법·모델 지정 옵션·작업 폴더 옵션을 확인하고, 확인한 정확한 명령 형식을 아래 '호출 명령'에 기록한다. 추측한 옵션으로 반복 시도하지 않는다.
- Antigravity에 명령줄 에이전트 실행이 없으면: 같은 계열 CLI(Gemini CLI)가 설치돼 있는지 확인해 그것으로 대체하고, 그것도 안 되면 선생님께 보고한다(이때만 사람이 Antigravity 창에 한 줄 지시를 붙여 넣음).
- 넘길 때 프롬프트는 항상 한 줄: `AGENTS.md를 먼저 읽고 docs/HANDOFF.md의 H-<번호>를 처리해.` 맥락을 프롬프트에 붙여 넣지 않는다.
- 호출은 한 번에 하나씩, 끝날 때까지 기다린 뒤 HANDOFF 항목의 '결과'와 완료 기준을 총괄이 확인한다. 출력 전체를 읽지 말고 마지막 요약과 '결과' 줄만 본다.
- 실패하면 같은 명령을 최대 1회만 재시도하고, 그래도 안 되면 원인을 HANDOFF에 적고 선생님께 보고한다.
- `docs/HANDOFF.md` 형식:
  ```
  점유: client/src/ui = Antigravity (12/14~)
  ## H-3 [Codex] 이미지 4종 생성  — 상태: 대기
  읽기: docs/ASSETS.md
  할 일: title, cocoa, ending, note-paper 생성 → client/public/img/
  완료 기준: 파일 4개, 각 500KB 이하 webp
  결과: (받은 도구가 한두 줄로 기록)
  ```
- 리뷰 결과는 `docs/reviews/날짜-주제.md`에 **문제 목록만** (파일:줄, 증상, 제안 한 줄). 리뷰 도구는 코드를 직접 고치지 않는다. 고치는 건 Claude의 담당 에이전트.

### 호출 명령 (첫 확인 후 기록)
(12/12 확인. 둘 다 game 폴더에서 실행. 출력은 마지막 메시지만 본다.)
- Codex (codex-cli 0.169.0, ChatGPT 로그인): `codex exec -C . -m gpt-6.2-sol -s workspace-write -o "$env:TEMP\codex-last.txt" "AGENTS.md를 먼저 읽고 docs/HANDOFF.md의 H-<번호>를 처리해."`
  - 최상위 모델 = `gpt-6.2-sol` (`codex debug models` 카탈로그 1순위, config 기본 effort high). GitHub 등 네트워크가 필요한 항목은 `-c sandbox_workspace_write.network_access=true` 추가.
- Antigravity (Antigravity CLI `agy` 1.5.27, winget `Google.AntigravityCLI`): `agy -p "AGENTS.md를 먼저 읽고 docs/HANDOFF.md의 H-<번호>를 처리해." --model gemini-4-neon-high --mode auto`
  - 모델 = Gemini 4 Neon, 사고 수준 high (`agy models`의 `gemini-4-neon-high`). Hydrogen·Orchestrator는 쓰지 않는다.
  - 모델 목록 `agy models`, 한도 `agy usage`. 작업 폴더 옵션이 없으므로 game 폴더로 이동 후 실행. `--model`이 틀리면 print 모드는 실패로 끝남(자동 강등 없음).

## 3. git 규칙
- GitHub 쪽 설정(저장소 생성, origin 연결, Pages·Actions 워크플로, 브랜치 보호)은 Codex 담당. Claude는 로컬 커밋과 push만 한다.
- 브랜치: Claude는 `main`에서 작업 단위 커밋. Codex는 `codex/<주제>`, Antigravity는 `ag/<주제>` 브랜치 → Claude integrator가 확인 후 병합.
- 다른 도구가 작업 중인 브랜치를 rebase·force-push 하지 않는다.

## 4. 토큰 아끼는 법 (세 도구 공통)
- 넘길 때 대화 내용을 붙여 넣지 말고 HANDOFF 항목 ID만 넘긴다. 필요한 맥락은 항목의 '읽기'에 파일·절로 적는다.
- 리뷰는 매 커밋이 아니라 **단계가 끝날 때 한 번**, 그리고 서버·네트워크·shared 변경에만. UI·콘텐츠는 교차 리뷰 안 함.
- 화면 검수는 스크린샷이 토큰을 많이 쓴다. 단계 끝 체크리스트(아래) 순서로 한 번만 돌린다.
- 이미지는 목록의 것만 생성하고, 마음에 안 들면 프롬프트를 고쳐 **한 번만** 재생성한다. 여러 장 뽑아 고르지 않는다.
- 한 도구의 한도가 바닥나면 그 구역 일을 다른 도구로 옮기지 말고 대기한다(구역이 섞이면 충돌 해결에 더 든다). 예외: 이미지 생성과 리뷰는 급하지 않으니 뒤로 미룬다.

## 5. 단계 끝 화면 검수 체크리스트 (Antigravity)
1. 1280×800(태블릿 가로), 844×390(폰 가로) 두 크기에서 로비 → 게임 → 퍼즐 → 잡힘 화면 캡처
2. 버튼이 손가락에 가려지거나 44px보다 작은 곳
3. 글자가 잘리거나 겹치는 곳
4. 콘솔 에러
→ `docs/reviews/`에 문제 목록만 기록.

## 6. 확인이 필요한 것
- Codex CLI와 Antigravity의 요금제별 사용량 한도는 이 문서에 적지 않았다(자주 바뀜). 선생님이 쓰는 요금제 기준으로 실제 소진 속도를 1단계에서 보고 3절 표의 분담을 조정한다.
- Antigravity가 AGENTS.md를 자동으로 읽는지는 버전에 따라 다를 수 있다. 안 읽으면 작업 지시 첫 줄에 "AGENTS.md를 먼저 읽어"를 붙인다.
