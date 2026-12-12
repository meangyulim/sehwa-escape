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
