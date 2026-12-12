# STATUS (자율 진행 현황)

갱신: 12/13 · 총괄(Opus 메인 세션)

## 지금 어디까지
- 1단계 완료·push(검토 지시 P-23 반영). 2단계 구현 완료: T2-1 서버 방·로비, T2-2(ui: Astra, net: server-dev), T2-3 서버 추격자·배포 스크립트, T2-3c 밤 게임 연결, T2-4 30분 부하(Astra), T2-5 Carbon 리뷰 → T2-5a 반영(틱 최대 4.09ms), T2-6 UI 아트 패스(선생님 요청), T2-7 planner 검토 → P-24.
- 3단계 진행 중: T3-0 반층 구조, T3-1 전 층 월드, T3-1b 계단 걷기, T3-1c 계단 충돌·시야, T3-1d 전 층 화면, T3-3 미니맵(Astra) 완료.
- 마지막 push: `43a1f7e`(T2-5a). 그 뒤 로컬 커밋은 `git log origin/main..`.

## 돌고 있는 일 (12/13)
- T3-2 층간 추격 + P-24 ② 층 이동 규칙 + 은신처 정원 적용 + dayHum (server-dev)
- T3-4 대기 방 2f-main-office·은신처 정원 데이터 (integrator)
- T3-6 B1 창 정리 (world-builder) → 끝나면 T3-5 교무실 조명 (art-director)
- H-15 교사 화면 단면도 (Codex Astra)

## 다음
1. 위 작업 검증·커밋, 새 글자 있으면 `npx tsx tools/fonts.ts`.
2. 3단계 끝 검증: Neon 화면 검수, Carbon 코드 리뷰, planner + Astra '다른 눈' 검토(AUTOPILOT 1절: 3단계 끝은 둘 다), push.
3. 4단계(퍼즐·스토리) 시작 전 전달함 확인.

## 열린 문제
- 외부 접속: Cloudflare 임시 터널 429 실패(R-5). 수업용은 선생님 계정의 고정 터널 필요(로그인 → 선생님).
- 선생님 답 대기: R-2 낮 조명, R-3 소리·조 미리 정하기, R-4 UI, R-6 B1 창 실제 여부.
- 태블릿 30fps 실측 전. 잡힘 화면(코코아 머그) UI 통일은 T5-2a.

## 사용량 메모
- 12/13 Codex Astra: H-9·H-10·H-12·H-14·H-15. Antigravity: Neon H-7·H-11, Carbon H-8·H-13. planner(Fable 5.2 확인): T1-7·T2-7.
