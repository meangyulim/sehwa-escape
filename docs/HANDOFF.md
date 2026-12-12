# 넘김 목록 (HANDOFF)
점유: (없음)

## H-0 [Codex] GitHub 설정 — 상태: 대기 (T0-1 완료 후 실행)
읽기: CLAUDE.md '절대 금지', docs/ARCHITECTURE.md 8절
할 일: gh 로그인 상태 확인 → 공개 저장소 생성(이름은 선생님께 확인, 기본 sehwa-escape) → origin 연결·첫 push → GitHub Pages를 Actions 배포로 설정 → `.github/workflows/pages.yml`(client를 vite build 해서 배포, base 경로 = 저장소 이름) 작성.
주의: .gitignore의 private 폴더·참고 사진·PDF가 올라가지 않았는지 push 전에 `git ls-files`로 확인. 토큰·비밀값을 파일에 쓰지 않는다. gh 로그인이 안 돼 있으면 멈추고 보고(로그인은 선생님이 직접).
브라우저가 필요한 단계(gh 로그인 승인, 웹에서만 되는 설정)는 Codex가 하지 말고 '결과'에 적어 총괄에게 돌려준다 → 총괄이 Chrome 브라우저 스킬/컴퓨터 유즈로 처리. 명령줄(gh)로 되는 것은 브라우저로 하지 않는다(스크린샷이 토큰을 많이 씀). 비밀번호·인증 코드 입력은 선생님이 직접.
완료 기준: 저장소 URL, Pages URL에서 빈 화면이 열림, Actions 1회 성공.
결과:

## H-1 [Codex] 이미지 생성 방법 확인 — 상태: 대기
읽기: docs/ASSETS.md
할 일: 설치된 Codex CLI에서 이미지 생성 실행 방법을 확인해 ASSETS.md '실행 방법'에 기록. 시험 삼아 note-paper.webp 1장 생성.
완료 기준: 실행 방법 기록 + client/public/img/note-paper.webp
결과:
