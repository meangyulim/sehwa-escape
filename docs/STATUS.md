# STATUS (자율 진행 현황)

갱신: 12/12 · 총괄(Opus 메인 세션) — 이 세션은 길어져서 여기서 넘긴다.

## 지금 어디까지
- 0단계 완료. 1단계 구현 완료: T1-0 기준 장면 승인·STYLE.md, T1-0i 얼굴 캐릭터화, T1-0j 낮·노을·아침 프리셋, T1-0k 화장실·학생 얼굴, T1-1 3층 월드, T1-1a 사물 상호작용 계약, T1-1b 수도꼭지·style 비트, T1-2 조작·점프, T1-3 추격자 두뇌, T1-4 추격자 표시·소리·잡힘 컷, T1-5 추격 시뮬(봇 수정 후 시드 1~3 모두 목표 안).
- 마지막 커밋은 `git log -1`로 확인한다. push까지 끝났다(Pages 자동 배포).

## 다음 3개
1. T1-0m 학생 멋 부리기 부품(art-director, P-22 ①).
2. 1단계 끝 검증: Neon 화면 검수 1회(HANDOFF 새 H-번호, 캡처는 `npx tsx tools/world-capture.ts` + lookdev-day), Carbon으로 server/src/chaser.ts·shared 계약 독립 리뷰 1회, 그다음 planner(Fable) 기획 검토(지표: REVIEW_QUEUE R-1, 캡처 3장, 쌓인 Q-6 함께). 첫 planner 호출 때 Fable로 도는지 확인(P-19).
3. 2단계 시작 전 전달함 확인 → T2-1(server-dev) ∥ T2-2 ui(Codex Astra) 등.

## 열린 문제
- 태블릿 30fps 실측 전. 고품질 삼각형: 3층 월드 최대 26.8만(한계 안), 기준 장면 lookdev는 35~44만(기준 장면 전용, 게임 화면 아님).
- 엘리베이터 다른 층 위치 선생님 확인 대기(데이터만 바꾸면 됨).
- 월드 바닥 창빛(world/decals.ts)이 달 방향 고정 → T2-2 낮 대기실에서 해 방향으로.
- Codex는 `%APPDATA%\npm\codex.cmd`로 부른다(COLLAB 호출 명령).

## 사용량 메모
- 12/12 Codex Astra: H-5·H-6 두 번(각 수 분). Antigravity: Neon·Carbon 확인 호출만, Gemini 주간 약 96% 남음. Claude 서브에이전트: art-director·integrator·client-dev·world-builder·server-dev 여러 번.
