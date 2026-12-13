# 자동 순회 점검 결과 (SWEEP)

T3-50 · 만든 도구 `tools/sweep.ts` · 실행 2026-12-13 10:56 UTC · 473초 · 다시 돌리기 `npx tsx tools/sweep.ts` (옵션은 파일 맨 위)

이 표는 **보고만** 한다(고치지 않음). 총괄이 묶어서 world-builder·integrator 에 넘긴다. 심각도 '정보'는 의도일 수 있는 항목이다.

범위: 방 122개(계단실 제외) · 문 190개(열림 확인 178, 설계상 잠김 11) · 끼임 걷기 976회 · 메시 덩어리 36455 · 캡처 936장 (`tools/out/sweep/<층>/<방>-<c=방 가운데|d=문 앞>-<N|W|S|E>.jpg`, gitignore)

| 종류 | 실패 |
|---|---|
| 문 안 열림 | 1 |
| 떠 있음 | 30 |
| 묻힘 | 6 |
| 빈 방 | 30 (정보 5) |
| 닫힌 빈터 | 0 (정보 67) |
| 합계 | 67 (정보 72) |

점검 방식 요약
- 끼임: 방마다 0.25 m 격자(몸 반지름 0.3 + 4 cm, 몸 높이 0.2~1.5 m 상자·벽)로 문 앞 안쪽 0.8 m 까지 길을 찾아 **컨트롤러로 실제 걷는다**(방 가운데 + 서로 먼 시작점 최대 8곳). 3초에 0.3 m 못 가면 끼임. 은신처는 1 m 앞에서 들어갔다 나온 뒤 4방향 1.5초씩 걸어 1 m 이상 벗어나는지.
- 떠 있음·묻힘: 층 메시를 꼭짓점 용접(2 mm)으로 덩어리로 나눠(인스턴스는 개별) 바닥(groundAt)과 아래면 차이 5 cm 초과. 다른 덩어리·충돌 상자 윗면(5 cm 안)이 받치거나 벽에 10 cm 안으로 붙은 것은 뺀다. 이어 붙은 덩어리 안의 떠 있는 부분은 못 찾는다(휴리스틱).
- 문: 문 앞 1 m 에서 조사 → 서버(혼자 해 보기 호스트)가 열어 주는지 → 열린 뒤 3초 걸어 문 너머 0.6 m.
- 교무부장님 머무름: 서버 두뇌(stepChaser)를 플레이어 없이 층별로 돌려(문 여는 중·두리번·되돌리기·잡은 뒤 멈춤은 뺌) 3초 넘게 같은 자리인 곳.

| 층 | 방 | 문제 | 상세 | 캡처 경로 | 고칠 담당(추정) |
|---|---|---|---|---|---|
| B1 | 예능실 (b1-art2) | 떠 있음 | props 조각 1개 묶음, 아래면 -2.76 m, 바닥과 +0.84 m, 묶음 크기 0.06×0.6×0.36 @ (50.72, 5.23) | `tools/out/sweep/B1/b1-art2-*.jpg` | world-builder |
| B1 | 예능실 (b1-art2) | 떠 있음 | props 조각 1개 묶음, 아래면 -2.76 m, 바닥과 +0.84 m, 묶음 크기 0.06×0.6×0.36 @ (50.72, 4.3) | `tools/out/sweep/B1/b1-art2-*.jpg` | world-builder |
| B1 | 시청각실 (b1-av) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 11.81 m² @ (76.1, 5.25) — 가구로 둘러싸임 | `tools/out/sweep/B1/b1-av-*.jpg` | world-builder |
| B1 | 지구과학실험실 (b1-earth) | 떠 있음 | props 조각 2개 묶음, 아래면 -2.55 m, 바닥과 +1.05 m, 묶음 크기 0.6×0.75×0.6 @ (78.82, 4.35) | `tools/out/sweep/B1/b1-earth-*.jpg` | world-builder |
| B1 | 에듀테크실 (b1-edutech) | 떠 있음 | warmGlow 조각 1개 묶음, 아래면 -1.92 m, 바닥과 +1.68 m, 묶음 크기 0.04×0.45×0.45 @ (33.77, 2.99) | `tools/out/sweep/B1/b1-edutech-*.jpg` | world-builder |
| B1 | 에듀테크실 (b1-edutech) | 떠 있음 | warmGlow 조각 1개 묶음, 아래면 -1.92 m, 바닥과 +1.68 m, 묶음 크기 0.04×0.45×0.45 @ (33.77, 4.5) | `tools/out/sweep/B1/b1-edutech-*.jpg` | world-builder |
| B1 | 에듀테크실 (b1-edutech) | 떠 있음 | warmGlow 조각 1개 묶음, 아래면 -1.92 m, 바닥과 +1.68 m, 묶음 크기 0.04×0.45×0.45 @ (33.77, 6) | `tools/out/sweep/B1/b1-edutech-*.jpg` | world-builder |
| B1 | 에듀테크실 (b1-edutech) | 떠 있음 | warmGlow 조각 1개 묶음, 아래면 -1.92 m, 바닥과 +1.68 m, 묶음 크기 0.04×0.45×0.45 @ (33.77, 7.51) | `tools/out/sweep/B1/b1-edutech-*.jpg` | world-builder |
| B1 | 엘리베이터 (b1-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/B1/b1-elev-*.jpg` | world-builder |
| B1 | 체육교과실 (b1-pe-office) | 떠 있음 | props 조각 1개 묶음, 아래면 -2.76 m, 바닥과 +0.84 m, 묶음 크기 0.06×0.6×0.36 @ (59.69, 4.6) | `tools/out/sweep/B1/b1-pe-office-*.jpg` | world-builder |
| B1 | 체육기재실 (b1-pe-store) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (129.26, 8.14) — 가구로 둘러싸임 | `tools/out/sweep/B1/b1-pe-store-*.jpg` | world-builder |
| B1 | 변전실 (b1-power) | 빈 방 (정보) | 충돌 상자 0개 (문이 설계상 잠김 — 의도한 빈 방일 수 있음) | `tools/out/sweep/B1/b1-power-*.jpg` | world-builder (의도 확인) |
| B1 | 운동부실 (b1-sports) | 떠 있음 | props 조각 12개 묶음, 아래면 -3.46 m, 바닥과 +0.14 m, 묶음 크기 1.63×1.66×0.5 @ (120.97, 8.27) | `tools/out/sweep/B1/b1-sports-*.jpg` | world-builder |
| B1 | 운동부실 (b1-sports) | 떠 있음 | props 조각 3개 묶음, 아래면 -3.46 m, 바닥과 +0.14 m, 묶음 크기 0.38×1.66×0.5 @ (119.93, 8.27) | `tools/out/sweep/B1/b1-sports-*.jpg` | world-builder |
| B1 | 운동부실 (b1-sports) | 떠 있음 | props 조각 9개 묶음, 아래면 -3.46 m, 바닥과 +0.14 m, 묶음 크기 1.21×1.66×0.5 @ (117.4, 8.27) | `tools/out/sweep/B1/b1-sports-*.jpg` | world-builder |
| B1 | 운동부실 (b1-sports) | 떠 있음 | props 조각 15개 묶음, 아래면 -3.46 m, 바닥과 +0.14 m, 묶음 크기 2.05×1.66×0.5 @ (115.3, 8.27) | `tools/out/sweep/B1/b1-sports-*.jpg` | world-builder |
| 1F | 방송실 (1f-broadcast) | 빈 방 | 충돌 상자 1개 | `tools/out/sweep/1F/1f-broadcast-*.jpg` | world-builder |
| 1F | 현관(동) (1f-door-e) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-door-e-*.jpg` | world-builder |
| 1F | 현관(서) (1f-door-w) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-door-w-*.jpg` | world-builder |
| 1F | 현관 (1f-door-w2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-door-w2-*.jpg` | world-builder |
| 1F | 엘리베이터 (1f-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/1F/1f-elev-*.jpg` | world-builder |
| 1F | 회의실 (1f-meeting) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 2.69 m² @ (0.81, 3.43) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-meeting-*.jpg` | world-builder |
| 1F | 회의실 (1f-meeting) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 1 m² @ (1.23, 7.96) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-meeting-*.jpg` | world-builder |
| 1F | 1층 교무실 (1f-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 2.38 m² @ (69.7, -4.25) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-office-*.jpg` | world-builder |
| 1F | 1층 교무실 (1f-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 3.06 m² @ (75.34, -4.21) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-office-*.jpg` | world-builder |
| 1F | 교직원 화장실 (1f-wc-staff) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-wc-staff-*.jpg` | world-builder |
| 1F | 교직원 화장실 (1f-wc-staff) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (123.8, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc-staff-*.jpg` | world-builder |
| 1F | 교직원 화장실 (1f-wc-staff) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (123.78, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc-staff-*.jpg` | world-builder |
| 1F | 교직원 화장실 (1f-wc-staff) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (123.87, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc-staff-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc1) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-wc1-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (22.42, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc1-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (22.4, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc1-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (22.49, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc1-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-wc2-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (39.4, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc2-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (39.38, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc2-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (39.47, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc2-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc3) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/1F/1f-wc3-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (88.3, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc3-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (88.28, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc3-*.jpg` | world-builder |
| 1F | 화장실 (1f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (88.37, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/1F/1f-wc3-*.jpg` | world-builder |
| 2F | 이사장실 (2f-chair) | 빈 방 (정보) | 충돌 상자 0개 (문이 설계상 잠김 — 의도한 빈 방일 수 있음) | `tools/out/sweep/2F/2f-chair-*.jpg` | world-builder (의도 확인) |
| 2F | 엘리베이터 (2f-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/2F/2f-elev-*.jpg` | world-builder |
| 2F | 평가관리실 (2f-exam) | 빈 방 (정보) | 충돌 상자 0개 (문이 설계상 잠김 — 의도한 빈 방일 수 있음) | `tools/out/sweep/2F/2f-exam-*.jpg` | world-builder (의도 확인) |
| 2F | 1학년부 교무실 (2f-g1-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 18.25 m² @ (110, 4.78) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-g1-office-*.jpg` | world-builder |
| 2F | 2학년부 교무실 (2f-g2-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 18.38 m² @ (29.66, 4.53) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-g2-office-*.jpg` | world-builder |
| 2F | 2학년부 교무실 (2f-g2-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 3.13 m² @ (24.87, 5) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-g2-office-*.jpg` | world-builder |
| 2F | 2학년부 교무실 (2f-g2-office) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 2 m² @ (18.1, 5.12) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-g2-office-*.jpg` | world-builder |
| 2F | 교무실 (2f-main-office) | 문 안 열림 | 문 2f-main-office-door3 앞 1 m 에서 조사 후 3.5초 안에 안 열림 — 문 대신 다른 사물이 조사 대상으로 잡힘(문 곁 사물이 문을 가리는 UX 문제일 수 있음)(문구 blind.lower, 처음 상태 closed, 조사 문구 blind.lower) | `tools/out/sweep/2F/2f-main-office-*.jpg` | integrator (상호작용·서버 판정) |
| 2F | 교무자료실 (2f-teach-data) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/2F/2f-teach-data-*.jpg` | world-builder |
| 2F | 여교사 화장실 (2f-wc-f) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/2F/2f-wc-f-*.jpg` | world-builder |
| 2F | 여교사 화장실 (2f-wc-f) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (29.42, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-f-*.jpg` | world-builder |
| 2F | 여교사 화장실 (2f-wc-f) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (29.4, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-f-*.jpg` | world-builder |
| 2F | 여교사 화장실 (2f-wc-f) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (29.49, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-f-*.jpg` | world-builder |
| 2F | 남교사 화장실 (2f-wc-m) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/2F/2f-wc-m-*.jpg` | world-builder |
| 2F | 남교사 화장실 (2f-wc-m) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (88.3, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-m-*.jpg` | world-builder |
| 2F | 남교사 화장실 (2f-wc-m) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (88.28, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-m-*.jpg` | world-builder |
| 2F | 남교사 화장실 (2f-wc-m) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (88.37, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc-m-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc1) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/2F/2f-wc1-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (5.2, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc1-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (5.18, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc1-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (5.27, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc1-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/2F/2f-wc2-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (123.8, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc2-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (123.78, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc2-*.jpg` | world-builder |
| 2F | 화장실 (2f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (123.87, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/2F/2f-wc2-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (5.81, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (9.61, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (13.41, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (17.21, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (21.01, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 2F | 급식실(2.5층) (m25-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 6.35 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (24.81, -26.31) | `tools/out/sweep/2F/m25-cafeteria-*.jpg` | world-builder |
| 3F | (이름 없음) (3f-blank1) | 빈 방 (정보) | 충돌 상자 0개 (문이 설계상 잠김 — 의도한 빈 방일 수 있음) | `tools/out/sweep/3F/3f-blank1-*.jpg` | world-builder (의도 확인) |
| 3F | (이름 없음) (3f-blank2) | 빈 방 (정보) | 충돌 상자 0개 (문이 설계상 잠김 — 의도한 빈 방일 수 있음) | `tools/out/sweep/3F/3f-blank2-*.jpg` | world-builder (의도 확인) |
| 3F | 엘리베이터 (3f-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/3F/3f-elev-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc1) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/3F/3f-wc1-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (5.2, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc1-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (5.18, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc1-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (5.27, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc1-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/3F/3f-wc2-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (28.2, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc2-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (28.18, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc2-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (28.27, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc2-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc3) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/3F/3f-wc3-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (81.3, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc3-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (81.28, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc3-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (81.37, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc3-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc4) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/3F/3f-wc4-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (123.8, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc4-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (123.78, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc4-*.jpg` | world-builder |
| 3F | 화장실 (3f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (123.87, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/3F/3f-wc4-*.jpg` | world-builder |
| 3F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 3.77 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (15.62, -4.04) | - | world-builder |
| 3F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 3.77 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (14.28, -4.04) | - | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (5.81, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (9.61, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (13.41, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (17.21, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (21.01, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 3F | 급식실(3.5층) (m35-cafeteria) | 떠 있음 | props 조각 1개 묶음, 아래면 9.95 m, 바닥과 +0.95 m, 묶음 크기 0.3×0.12×0.4 @ (24.81, -26.31) | `tools/out/sweep/3F/m35-cafeteria-*.jpg` | world-builder |
| 4F | 엘리베이터 (4f-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/4F/4f-elev-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | props 조각 1개 묶음, 아래면 11.25 m, 바닥과 +0.45 m, 묶음 크기 0.4×0.06×0.8 @ (2.09, 5.55) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | props 조각 1개 묶음, 아래면 11.22 m, 바닥과 +0.42 m, 묶음 크기 0.4×0.05×0.4 @ (16.02, 7.31) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | metal 조각 2개 묶음, 아래면 11 m, 바닥과 +0.2 m, 묶음 크기 0.34×0.67×0.34 @ (15.02, 6.81) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | metal 조각 2개 묶음, 아래면 11 m, 바닥과 +0.2 m, 묶음 크기 0.34×0.67×0.34 @ (15.02, 7.81) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | metal 조각 2개 묶음, 아래면 11 m, 바닥과 +0.2 m, 묶음 크기 0.4×0.67×0.4 @ (15.52, 7.11) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 음악실 (4f-music) | 떠 있음 | metal 조각 2개 묶음, 아래면 11 m, 바닥과 +0.2 m, 묶음 크기 0.44×0.67×0.44 @ (15.52, 7.61) — 이 방 7건 중 큰 6건 | `tools/out/sweep/4F/4f-music-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc1) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/4F/4f-wc1-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (5.2, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc1-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (5.18, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc1-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (5.27, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc1-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/4F/4f-wc2-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (28.2, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc2-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (28.18, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc2-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (28.27, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc2-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc3) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/4F/4f-wc3-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (81.3, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc3-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (81.28, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc3-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (81.37, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc3-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc4) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/4F/4f-wc4-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (123.8, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc4-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (123.78, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc4-*.jpg` | world-builder |
| 4F | 화장실 (4f-wc4) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (123.87, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/4F/4f-wc4-*.jpg` | world-builder |
| 4F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 7.37 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (15.62, -4.04) | - | world-builder |
| 4F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 7.37 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (14.28, -4.04) | - | world-builder |
| 5F | 엘리베이터 (5f-elev) | 빈 방 | 충돌 상자 0개 | `tools/out/sweep/5F/5f-elev-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc1) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/5F/5f-wc1-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (39.75, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc1-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (39.73, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc1-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc1) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (39.83, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc1-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc2) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/5F/5f-wc2-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (83.66, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc2-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (83.64, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc2-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc2) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (83.74, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc2-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc3) | 빈 방 | 충돌 상자 2개 | `tools/out/sweep/5F/5f-wc3-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.88 m² @ (123.8, -6.64) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc3-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.69 m² @ (123.78, -5.23) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc3-*.jpg` | world-builder |
| 5F | 화장실 (5f-wc3) | 닫힌 빈터 (정보) | 문 앞에서 닿지 않는 빈 자리 0.75 m² @ (123.87, -3.62) — 가구로 둘러싸임 | `tools/out/sweep/5F/5f-wc3-*.jpg` | world-builder |
| 5F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 10.97 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (15.62, -4.04) | - | world-builder |
| 5F | 복도 (복도) | 묻힘 | metal 조각 5개 묶음, 아래면 10.97 m, 바닥과 -3.76 m, 묶음 크기 0.05×2.57×3.09 @ (14.28, -4.04) | - | world-builder |

## T3-65 재점검 (12/13, world-builder)
`npx tsx tools/sweep.ts --floors B1,1F,2F,3F,4F` 다시 돌림. 고침: 4F 음악실 의자·드럼 스탠드·의자 기둥·큰북, B1 운동부실 문짝 받침, 지구과학실험실 지구본 기둥, 에듀테크실 무드등 링, 급식실 배식대 충돌 높이 0.95, 1F 방송실 꾸밈(랙·모니터·녹음 코너), 2F 교무자료실 꾸밈.
남은 항목은 모두 **오탐**:
- B1 예능실 2·체육교과실 1: 걸이대에 걸린 옷 아래면(옷걸이에 매달림).
- B1 소나무각 시계(벽 면에서 3cm 띄움 = STYLE 규칙, 도구 벽 판정이 10cm 라 걸림).
- B1 운동부실 사물함 문짝 4묶음: 받침대 윗면(0.1m) 위에 얹힘(묶음이 따로 용접돼 못 봄).
- 3·4·5F 복도 '묻힘' 철제 묶음: 아래층으로 내려가는 계단의 아래 흐름 난간(층 바닥보다 낮은 게 정상).
- '빈 방(충돌 상자 2개)' 화장실: 칸막이는 충돌 상자가 아니라 벽 선분(prefabs.wcRoom walls)이라 도구가 못 센다. 칸막이 충돌 자체는 확인(넘김 ⑧).
