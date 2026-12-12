# 이미지 에셋 (ASSETS)

## 원칙
- 이미지 생성이 필요하면 **Codex CLI로 GPT 이미지 모델에 맡긴다.** Claude 에이전트가 SVG·캔버스로 대충 그려서 대체하지 않는다(아이콘 같은 단순 도형은 예외).
- 첫 사용 시 `codex --help`로 현재 설치 버전의 비대화형 실행 방법과 이미지 생성 지원 방식을 확인하고, 확인한 명령을 이 문서 '실행 방법'에 적어 둔다. 추측한 명령을 반복 시도하지 않는다. 안 되면 선생님께 보고.
- 생성 요청은 client-dev 또는 content-writer가 아래 '목록'의 프롬프트로 한다. 결과는 `client/public/img/`에 저장, 파일명은 목록의 이름 그대로.
- 학생 사진·수집한 참고 사진을 생성 모델의 참고 이미지로 넣지 않는다. 교무부장님 얼굴은 선생님이 제공한 일러스트만 참고로 쓴다(허락 확인 후).

## 공통 스타일 (모든 프롬프트 끝에 붙임)
"flat cel-shaded illustration, soft rounded shapes, limited palette of cream #EFEAE0, lime green #A8C64A, brick red #B4513E, teal #1F8A78, night navy #0E1626, no text unless specified, clean edges, game asset"

## 목록
| 파일 | 크기 | 용도 | 프롬프트 요지 |
|---|---|---|---|
| title.webp | 1920×1080 | 시작 화면 | 밤의 붉은 벽돌 학교 건물, 창 하나만 불 켜짐, 달, 소나무 실루엣, 복도 창에 합장한 작은 실루엣 |
| chaser-face.png | 512×512 투명 | 추격자 얼굴 빌보드 | 제공 일러스트 기반 (private 폴더, 허락 전 커밋 금지) |
| chaser-icons.png | 3×128 스프라이트 | 상태 아이콘 ♪ ? ! | 말풍선 안 기호 3종 |
| cocoa.webp | 1024×768 | 잡힘 컷 | 교무실 책상 위 김 나는 코코아 머그와 접힌 담요, 따뜻한 스탠드 불빛 |
| ending.webp | 1920×1080 | 엔딩 컷 | 열린 현관 유리문, 밤공기, 뒤에서 합장하고 배웅하는 선생님 뒷모습/실루엣 |
| note-paper.webp | 800×1000 | 쪽지 배경 | 줄 있는 메모지, 체크박스 낙서, 모서리 접힘 |
| posters-atlas.webp | 2048×2048 | 복도·교실 게시물 16칸 | 급식표, 시간표, 동아리 모집, 안전수칙 풍의 가상 포스터 (읽을 수 없는 낙서체 글씨) |
| ui-icons.png | 스프라이트 | HUD 버튼 | 달리기, 웅크리기, 손, 열쇠 조각 A/B/C, 손전등 |
| team-badges.png | 6×128 | 조 배지 | 6색 원형 배지, 숫자 1~6 |

## 실행 방법
(첫 사용자가 확인 후 기록)
