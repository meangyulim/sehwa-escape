# 외부 에셋 라이선스 기록 (LICENSES)

CC0 등 재배포가 자유로운 것만 사용한다. 내려받기 전에 라이선스 파일을 확인하고 아래에 기록한다.

| 종류 | 묶음/이름 | 출처 주소 | 라이선스 | 사용한 파일 | 확인한 날 |
|---|---|---|---|---|---|
| 서체 | Noto Sans KR (가변) → `client/src/ui/fonts/sehwa-sans.woff2` (쓰는 글자만 남긴 부분 글꼴, name 표의 저작권·라이선스 문구는 그대로 둠) | Google Noto CJK, github.com/notofonts/noto-cjk (이 PC의 `C:/Windows/Fonts/NotoSansKR-VF.ttf`에서 만듦, 새로 내려받지 않음) | SIL OFL 1.1 — 글꼴 name 표 13·14번에서 확인. © 2014-2021 Adobe, Reserved Font Name 'Source'(이름을 쓰지 않으므로 해당 없음) | sehwa-sans.woff2 (52KB) | 2026-12-12 |
| 서체 | Noto Serif KR (가변) → `client/src/ui/fonts/sehwa-serif.woff2` (부분 글꼴) | 같은 곳 (`C:/Windows/Fonts/NotoSerifKR-VF.ttf`) | SIL OFL 1.1 — name 표 13·14번에서 확인. © 2017-2023 Adobe | sehwa-serif.woff2 (112KB) | 2026-12-12 |
| (없음) | T1-0 기준 장면은 외부 파일을 쓰지 않음: 가구·캐릭터는 코드 저폴리(`client/src/art/props.ts`, `characters.ts`), 하늘·무늬는 셰이더 | — | — | — | 2026-12-12 |

만드는 법: `npx tsx tools/fonts.ts`(의존성 없음, glyf·gvar 부분 글꼴 + WOFF2). OFL은 글꼴과 함께 저작권·라이선스 문구를 요구한다 → 부분 글꼴의 name 표(0·13·14번)에 그대로 남아 있다.
이 PC에 있었지만 쓰지 않은 서체(T2-6 확인): Paperlogy(name 표는 OFL이나 설명에 'PowerPoint 전용', G마켓 산스 파생이라 불분명), BM 을지로(OFL + 예약 이름), S-Core Dream·빛의 계승자·Swagger·상상토끼·Maplestory(각 회사 EULA), 문체부 궁체·수기체(라이선스 표기 없음).

후보(내려받기 전 선생님 승인 + 라이선스 파일 확인 필요, 아직 받지 않음):
- 본문 서체 Pretendard (SIL OFL 1.1 표기, github.com/orioncactus/pretendard) — T2-6에서 Noto Sans KR로 대신해 필요 없음.
- 손글씨 서체(칠판·쪽지) 후보: Nanum Pen Script / Gaegu (둘 다 OFL 표기) — 지금은 이름만 쓰고 없으면 시스템 글꼴.
