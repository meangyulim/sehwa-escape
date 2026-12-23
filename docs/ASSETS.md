# 이미지 에셋 (ASSETS)

## 원칙
- 이미지 생성이 필요하면 **Codex CLI로 GPT 이미지 모델에 맡긴다.** Claude 에이전트가 SVG·캔버스로 대충 그려서 대체하지 않는다(아이콘 같은 단순 도형은 예외).
- 첫 사용 시 `codex --help`로 현재 설치 버전의 비대화형 실행 방법과 이미지 생성 지원 방식을 확인하고, 확인한 명령을 이 문서 '실행 방법'에 적어 둔다. 추측한 명령을 반복 시도하지 않는다. 안 되면 선생님께 보고.
- 생성 요청은 client-dev 또는 content-writer가 아래 '목록'의 프롬프트로 한다. 결과는 `client/public/img/`에 저장, 파일명은 목록의 이름 그대로.
- 학생 사진·수집한 참고 사진을 생성 모델의 참고 이미지로 넣지 않는다. 교무부장님 얼굴은 선생님이 제공한 일러스트만 참고로 쓴다(허락 확인 후). → 12/12 본인 허락 확인(P-15). 단 일러스트를 잘라 얼굴에 붙이지 않는다(P-16): 그림은 특징 읽기용으로만 쓰고 원본·잘라 낸 이미지는 `client/public/private/`에만 둔다.

## 공통 스타일 (모든 프롬프트 끝에 붙임)
"flat cel-shaded illustration, soft rounded shapes, limited palette of cream #EFEAE0, lime green #A8C64A, brick red #B4513E, teal #1F8A78, night navy #0E1626, no text unless specified, clean edges, game asset"

## 목록
| 파일 | 크기 | 용도 | 프롬프트 요지 |
|---|---|---|---|
| title.webp | 1920×1080 | 시작 화면 | 밤의 붉은 벽돌 학교 건물, 창 하나만 불 켜짐, 달, 소나무 실루엣, 복도 창에 합장한 작은 실루엣 |
| ~~chaser-face.png~~ | — | 쓰지 않음(P-16): 얼굴은 3D 조형 + 평면 그림(캔버스·SVG)으로 캐릭터화 | 제공 일러스트는 특징 참고용, private 폴더에만 |
| ~~chaser-icons.png~~ | — | **만들지 않음**(12/12 ART 3-1절: 머리 위 아이콘 없이 빛과 소리로만 알림) | — |
| cocoa.webp | 1024×768 | 잡힘 컷 | 따뜻한 스탠드 불빛 아래 교무실 책상 위 김 나는 코코아 머그와 접힌 체크 담요. **결과(H-33)** 내장 `image_gen`, 1024×768 WebP, 188,078바이트 |
| ending.webp | 1920×1080 | 엔딩 컷 | **머리(H-58, 12/23)**: 선생님 "검은 머리, 아주 살짝 시스루, 조금 더 긴 머리"에 맞춰 내장 `image_gen`으로 머리카락만 다시 그려 A안 채택(얼굴·몸·배경은 H-52 그림 그대로, 귀걸이 옆 경계는 총괄이 다듬음). 앞머리는 선생님 "너무 시스루"에 따라 총괄이 코드로 다시 그림(가르마에서 쓸어 넘긴 검은 가닥, 끝에서만 실금, 275KB). 열린 현관 유리문 너머 달빛과 밤바람, 합장하고 배웅하는 선생님. **결과(H-52)** 내장 `image_gen`으로 제공 일러스트와 H-51 C안의 얼굴·어깨선, D안의 긴 주름치마를 참고해 그린 H-52 D안 채택. 머리 약 190×208px, 어깨 폭 320px(y=530, 1.68배), 팔꿈치 바깥 폭 353px(1.86배), 턱부터 재킷 밑단까지 465px(2.24배), 손 길이 약 145px(0.70배), 인물 오른쪽 끝 x≈677px. 1920×1080 WebP, 286,946바이트 |
| note-paper.webp | 800×1000 | 쪽지 배경 | 줄 있는 메모지, 체크박스 낙서, 모서리 접힘 |
| posters-atlas.webp | 2048×2048 | 복도·교실 게시물 16칸 | 급식표, 시간표, 동아리 모집, 안전수칙 풍의 가상 포스터 (읽을 수 없는 낙서체 글씨) |
| ui-icons.png | 스프라이트 | HUD 버튼 | 달리기, 웅크리기, 손, 열쇠 조각 A/B/C, 손전등 |
| team-badges.png | 6×128 | 조 배지 | 6색 원형 배지, 숫자 1~6 |

## 텍스처 (타일, 512×512, 이음매 없이 반복, 글자·그림자·조명 없음) — art-director 확정(T1-0)
저장: `client/public/img/` (파일명 그대로). 넣기만 하면 `client/src/art/materials.ts`가 자동으로 입힌다(월드 좌표 UV, 없으면 셰이더 무늬로 대신).
평평하고 고른 낮 조명 기준의 '재질 사진'처럼: 밤 분위기·비네트·강한 명암을 넣지 않는다(조명은 게임이 한다). 공통 스타일 문구 대신 아래 '텍스처 공통'을 붙인다.
텍스처 공통: "seamless tileable texture, top-down orthographic, flat even lighting, no shadows, no text, no vignette, subtle low-contrast detail, stylized realistic, 512x512"
| 파일 | 한 장이 덮는 크기 | 쓰는 곳 | 프롬프트 요지 |
|---|---|---|---|
| tex-floor-wood.webp | 1.2 m | 교실 바닥 (#C9A777) | 교실 나무무늬 장판(비닐), 밝은 황토색, 폭 18cm 판 6줄 가로 방향, 판마다 미세한 색 차이, 가는 결 |
| tex-floor-corridor.webp | 1.2 m | 복도·계단 바닥 (#BDB8AE) | 회색 테라조, 잔 점무늬(흰·짙은 회색 칩), 가장자리에 아주 옅은 줄눈 한 줄 |
| tex-wall-paint.webp | 2.0 m | 벽·천장 (#EFEAE0) | 크림색 무광 페인트, 아주 약한 롤러 얼룩, 거의 단색 |
| tex-wood-panel.webp | 1.0 m | 벽 하단 1.0m 나무 패널 (#B98A5E) | 세로 결 나무 패널, 30cm 판 이음매 세로 3줄, 중간 갈색 |
| tex-brick.webp | 2.0 m | 바깥 벽돌(3단계 외벽·엔딩) (#B4513E) | 붉은 벽돌, 고른 회색 줄눈, 길이 방향 가로 |

## 실행 방법
- `codex --help`, `codex exec --help`로 비대화형 실행 옵션을 확인했다(Codex CLI 0.169.0). 프로젝트 폴더에서 `codex exec -C . -m gpt-6.2-sol -s workspace-write "AGENTS.md를 먼저 읽고 docs/HANDOFF.md의 H-<번호>를 처리해."`로 생성 항목을 넘긴다.
- 세션에서 이미지 생성 스킬의 내장 `image_gen`을 호출한다. 프롬프트에는 목록의 요지와 공통 스타일을 붙이고, 텍스처에는 '텍스처 공통' 문구를 쓴다. H-1의 `note-paper.webp`는 이 내장 도구로 생성했다.
- `$CODEX_HOME/generated_images/`에 나온 PNG를 목록의 크기로 변환해 `client/public/img/`에 지정한 파일명으로 저장한다. 텍스처는 변환된 WebP를 2×2로 붙여 양쪽 반복 경계를 확인한다.
- 결과(H-22, 12/13) 내장 `image_gen`으로 참고 사진 없이 밤 학교 그림을 생성해 `client/public/img/title.webp`(1920×1080, 246,054바이트)로 변환하고 교사·학생 입장 화면에 적용했다.
- 파생(T3-25, 12/13 art-director): `client/public/apple-touch-icon.png`(180) · `icon-192.png` · `icon-512.png` = title.webp의 불 켜진 창 부분(250,380~950,1080)에 같은 그림의 달을 옮겨 붙여 256색으로 줄임(새로 생성하지 않음).
