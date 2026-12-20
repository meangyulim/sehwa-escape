# 소리 빠짐 전수 조사 (T3-39)

2026-12-13 · client-dev · 근거: client/src 코드 읽기(소리 호출 grep 전부), shared/interactables.ts·protocol.ts, docs/SOUND.md·GDD 4-1·STORY. 코드는 고치지 않았다.

**상태 표기** `구현됨` 신호가 소리 파일(또는 합성)에 연결돼 있다 · `소재 있음` 파일은 manifest.ts에 있는데 신호에 연결 안 됨(T3-40) · `소재 필요` 맞는 파일이 없다(H-28, Astra) · `4단계` 신호 자체가 아직 없는 기능(소리는 그때 같이).
표의 `신호` 열은 파일:줄(조사 시점 기준). 파일 위치는 client/src 기준.

## 0. 요약

- manifest.ts 소리 45개 = client/public/audio mp3 45개(이름 대조 일치, 빠진 파일·남는 파일 없음).
- **소재 필요 7건(파일 8개)**: 잠긴 문 덜컹, 점프 이륙, 분필 줍기, 분필 던지기, 자물쇠 다이얼·열림(2개), 물티슈·거울 닦기, 방송실 마이크. 아래 5절에 Astra 사양.
- **소재 있음·연결 안 됨 9건**(T3-40): lantern, 전자칠판·형광등 상시음(fluor), 정수기 drink, 스스로 일어남 mug, 계단 건너 층의 구두 소리, 일시정지 시 소리 내림, 웅크리기 천 소리(fabric 짧게), 구출 진행 중 소리 없음 확인, 야간 방 안 전등 hum.
- **4단계에 같이 연결할 것**: 악기 3종(piano-g·xylo·drum), 칠판 표식(chalk-mark), 퍼즐 4종, 쪽지, 에필로그·아침 컷, 멋 부리기.
- 의도적 무음(SOUND.md): 다른 학생의 걷기·웅크리기·숨·UI, 교무부장님 의심·추격 경고음, 대사 음성, 잡힘 순간, 무적 5초, 카운트다운.

## 1. 플레이어

| 일 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| 걷기 (복도·교실·계단별) | ui/night.ts:269-280 이동 거리 0.72m마다 `audio.play('step')`, 바닥은 audio/surface.ts + 계단 방 | step-tile-a/b, step-wood-a/b, step-stair (−3 dB) | 구현됨 |
| 달리기 | 같은 줄, 간격 0.95m, extraDb 0 | 같은 표본, 3 dB 크게 | 구현됨 (달리기 전용 표본은 없음, 필요 없다고 봄) |
| 웅크려 걷기 | night.ts:272 `player.crouching`이면 걸음 취소 | 무음 | 구현됨(의도: 웅크리면 조용) |
| 웅크리기·일어서기 토글 | player/controller.ts:135 edges.crouch, 소리 호출 없음 | 없음 | 구현됨 (T3-40a: night.ts crouchCloth, fabric 0.3초 -10 dB, 은신·공중 제외) |
| 점프 이륙 | controller.ts:136 tryJump, 호출 없음 | 없음 | **소재 필요** (N2, 선택) |
| 점프 착지 (본인) | ui/game.ts:152 onLand → 서버 land + `audio.sample('land')` | land | 삭제(T5-54, 동작을 뺌) |
| 점프 착지 (남) | game.ts:129 noise `land`, 0.6m 안은 본인 것이라 생략 | land (6m) | 삭제(T5-54, 동작을 뺌) |
| 다른 학생 발소리 | ui/remote.ts:116 달릴 때만 12m 안 | step-* (−4 dB, 거리 감쇠·좌우) | 구현됨 (걷기는 SOUND.md대로 생략) |
| 다른 학생 거리별 | game audio `gainAt`, spatial(): 거리 제곱 감쇠 + 먹먹함 + 좌우 | | 구현됨 |
| 다른 층 학생 발소리 | noise·remote 모두 같은 층만 | 없음 | 구현됨(SOUND.md 2: 층 넘어는 구두만 예외) |
| 숨참·지침 | ui/touchControls.ts:71 → ui/hudAudio.ts `breathe` | breath | 구현됨 |
| 은신 들어가기·나오기 | game.ts:132-139 hideSound | 천 `fabric`, 사물함·화장실 칸은 `locker-open`+`locker-close` 0.7초 뒤 | 구현됨 |
| 달리다 문에 부딪힘(의자는 T5-54에서 뺌) | controller.ts:255 interact push → 서버 noise | chair / rail+slam | 구현됨 |
| 간식 먹기 2초 | game.ts:109 obj snack taken | snack | 구현됨 |

## 2. 사물 조작 (shared/interactables.ts의 kind 10개 전부)

noise 종류 `NoiseKind` 11개 중 소리를 낸 것은 game.ts:121-130 한 곳. 같은 층 전원에게 오고(서버 room.ts:958) 교무부장님이 낸 소리(room.ts:713)도 같은 길이라 플레이어가 한 것과 같은 소리가 난다.

| kind · 동작 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| door 열기·닫기 | noise `door` game.ts:122 | slide (4m) | 구현됨 (웅크리면 서버가 noise를 안 보냄 = 무음, 의도) |
| door 달리며 열기 | noise `doorSlam` game.ts:123 | rail + 0.8초 뒤 slam (10m) | 구현됨 |
| door 잠김 (locked) 시도 | 동작 표 없음(actions {}), 소리 호출 없음 | 없음 | **소재 필요** (N1) |
| lightSwitch 켜기·끄기 | obj game.ts:108 (본인·남·교무부장님 모두) | switch-on / switch-off (5m) | 구현됨 |
| 켜진 방의 형광등 상시음 | 신호 없음(켜진 스위치 상태를 소리로 쓰는 곳 없음) | 없음. fluor는 낮 컷에서만(scenes.ts dayCut) | 구현됨 (T3-40a: audio/ambience.ts, 내가 선 방의 전등 on이면 fluor 반복 .8, 방마다 하나) |
| hideSpot | 위 1절 | | 구현됨 |
| blind 내리기·올리기 | noise `blind` game.ts:124 | blind (6m) | 삭제(T5-54, 동작을 뺌) |
| faucet 틀기·잠그기 | obj game.ts:110-116 | tap 반복(8m), 잠그면 0.2초에 감쇠, 층을 옮기면 stopTaps | 구현됨. T3-40a: ambience.ts가 0.25초마다 거리·층으로 음량 갱신(가까워지면 커지고 멀면 멎음) |
| faucet 20초 자동 잠김 | 서버가 obj off를 보냄 | 같은 경로 | 구현됨 |
| smartBoard 켜기 | noise `smartBoard`는 game.ts:121 default로 버림, obj에도 처리 없음 | 없음 (스위치 딸깍도 없음) | 구현됨 (T3-40a: switch-on/off 한 번 + 같은 방 fluor 반복 .5, 켜 둔 동안) |
| chair 넘어뜨리기 | noise `chair` game.ts:125 | chair (10m) | 삭제(T5-54, 동작을 뺌) |
| chalk 줍기 | 본인 loot (controller.ts:244 hooks.onLoot), 소리 없음 | 없음 | **소재 필요** (N3) |
| chalk 던지기(날아감) | C2S throw, 소리 호출 없음 | 없음 | **소재 필요** (N4) |
| chalk 떨어짐 | noise `chalk` game.ts:126 | chalk-hit (8m) | 구현됨 |
| snack(매점 간식) | game.ts:109 | snack | 구현됨 |
| snack(정수기) | 같은 kind라 같은 처리 | snack 소리가 남 (물 마시는 소리가 아님) | 보류 (T3-40a 확인: 건물에 정수기 사물이 없다. snack은 매점 간식 3개뿐. 정수기 사물이 생기면 kind·id로 구분해 drink 연결) |
| elevatorCall | noise `elevator` game.ts:127 | ding (같은 층 20m) | 구현됨 (30초 쿨다운 중엔 서버가 noise를 안 보냄) |
| 서랍·책상 속·게시판 조사 | 사물 kind 없음(4단계) | | 4단계 (paper + locker-open 재사용) |
| 칠판 표식(○ × →) | 4단계 | chalk-mark 있음 | 4단계 |
| 피아노·실로폰·드럼 | kind 없음(4단계). SOUND.md에 표본 있음 | piano-g, xylo, drum 있음 | 4단계 (4단계에서 신호가 생기면 연결만) |
| 방송실 마이크 | C2S broadcast, 방송 차임은 아래 4절 | | 시작음 **소재 필요** (N10) |
| noise `run` | 서버 noise 아님(달리기는 remote.ts 걸음으로 처리) | | 구현됨 |
| noise `puzzleFail` | game.ts:128 | drum (20m, 정답 안 알려 줌) | 구현됨 |

## 3. 교무부장님

| 일 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| 순찰 걸음 (복도·마루·계단) | chaser/view.ts:167 걸음 주기마다 `chaserStep`, 바닥 `surfaceAt`/stair | heel-hall-a/b, heel-wood, heel-stair (24m, P0) | 구현됨 |
| 추격 달리기 | 같은 줄, 속도 3 초과면 `chaserStepRun` | 같은 표본 1.5 dB 크게, 간격만 짧음 | 구현됨 |
| 순찰 콧노래 | night.ts:309-314 순찰 중 가까울 때(12~20초 간격) `chaserHum` | gameAudio.ts hum() 합성 (16m) | 구현됨(합성. 선생님 결정으로 자작 유지) |
| 의심(SUSPECT) 시작 | night.ts:296 상태 바뀜 → 대사 자막만 | 구두 박만. 새 경고음 없음(SOUND.md B1) | 구현됨(의도: 무음) |
| 의심하며 멈추고 랜턴 들어 올림 | chaser/view.ts:156 `peek` 자세. 소리 호출 없음 | 없음 | 구현됨 (T3-40a: chaser/view.ts, peek로 바뀔 때 한 번·3초 쿨다운, 7m) |
| 추격 시작 | night.ts:297 자막만 | 구두 간격만 빨라짐 | 구현됨(의도) |
| 수색(SEARCH)·놓침 | night.ts:298 자막만 | | 구현됨(의도) |
| 멈칫(찾았다~) | 구두 걸음 신호가 끊김 | 구두가 멎음 | 구현됨 |
| 층 이동(계단) | 서버 chaserHint.floor (game.ts:163) 는 시각용 | 같은 층에서 보일 때만 heel-stair. 다른 층에서 계단 건너 소리(−9 dB)는 안 남 | 구현됨(계단 예고가 보이는 구간만, T3-40a: snap.cf≠0이면 −9 dB. 계단실 밖 다른 층 구두는 서버 신호(층·near)에 위치가 없어 불가 — 필요하면 integrator가 chaserHint 확장). 원래 메모: heel-stair 재사용. SOUND.md 2 "계단 위 구두는 양쪽 층에서 들린다". 서버 chaserHint가 층과 near만 줘서 걸음마다는 못 틈 → 신호가 모자랄 수 있음, T3-40이 먼저 확인) |
| 문 열기 1.5초 | 서버 noise door (room.ts:713) | slide (같은 소리) | 구현됨 |
| 전등 끄기·문 닫기·수도 잠그기 | 서버 obj/noise | 같은 소리들 | 구현됨 |
| 대사 신호 (자막) | night.ts:211 chaserSay, say() | 음성 없음(SOUND.md: 녹음 없음) | 구현됨(의도) |
| 가까워진 호박빛 경고 | 시각 | 소리 없음(의도) | 구현됨 |

## 4. 판 흐름

| 장면 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| 입장·첫 입력 | ui/soundButton.ts:83 첫 탭에서 오디오 깨움 | 교사 bell(.6), 학생 paper 앞 0.3초 | 구현됨 |
| 대기 | ui/lobby.ts:30, teacher.ts:73 → scenes.waitMusic | wait (교사·이어폰, 20초 켜고 20초 쉼, 벽시계 동기) | 구현됨 |
| 조 카드 누르기·모든 data-sfx 버튼 | soundButton.ts:98 | paper(.38초) | 구현됨 |
| 시작 신호 → 대기 음악 내림 | waitMusic(false) lobby.ts:23 | 0.2초에 내림 | 구현됨 |
| 낮 한 컷 20초 | ui/transition.ts:140, teacher.ts:157 → scenes.dayCut | bell 두 음, school, fluor, paper, chalk-mark, 13초 switch-off | 구현됨 |
| 낮 컷의 구두·운동화 세 발 | ui/transition.ts:234 | chaserStepRun (합성 대체 가능) | 구현됨 |
| 밤 시작 B0 | night.ts:343 nightOpen | fabric, school, wind, 60초 뒤 night 앞 5초 | 구현됨 |
| 막 전환 (층으로 판단) | game.ts:153 actMusic | 2막 night, 3막 home, 한 번만 | 구현됨 |
| 숨음·추격 중 음악 내림 | night.ts:387 tension | duckTo | 구현됨 |
| 일시정지 | transition.ts:275 phase paused (자막만) | 반복음·음악이 그대로 계속 나는지 확인 안 됨. 소리 내림 코드 없음 | 구현됨 (T3-40a: scenes.pauseSound → engine.setPaused, 마스터 0.06초 내림, 반복음은 자리 유지) |
| 재개 | phase playing 되돌아옴 | | 구현됨 (위와 한 묶음: 재개 때 놓친 일회음은 틀지 않음) |
| 5분 전 | night.ts:222, teacher.ts:158 → broadcastChime | bell 330→440→550 | 구현됨 |
| 유인 방송 | night.ts:223 announce broadcast, 그 층만 | bell 차임(개인) | 구현됨 |
| 방송 버튼 누르는 순간·방송실 마이크 | C2S broadcast, 소리 없음 | 없음 | **소재 필요** (N10) |
| 끝·결과 | night.ts:230, teacher.ts:160 → results | 모든 소리 끄고 crickets + check-a/b 펜 | 구현됨 |
| 먼저 탈출한 조 | night.ts:226 → escaped | key → slam(0.5초 뒤) → wind | 구현됨 |
| 에필로그·아침 컷 | 4단계 T4-3 | 소재 모두 있음(구두 heel-*, switch-off, fabric, check-*, school, wait) | 4단계 |

## 5. 잡힘 · 코코아 · 구출 · 풀림

| 일 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| 잡히는 순간 | night.ts:177 caught(본인) | tension 해제, 구두가 멎음. 별도 소리 없음(SOUND.md) | 구현됨 |
| 2층 교무실 도착 | night.ts:182 caughtOffice | mug(0.9초 뒤) + kettle 반복 | 구현됨 |
| 코코아 받음·다 마심 | night.ts:155, player/demo.ts:94 `cocoaChime` | mug (파일 로드 전엔 합성 두 음) | 구현됨 |
| 구출 중(5초 누르기) | rescue 버튼, 소리 없음 | kettle만 | 구현됨(의도: 새 소리 없음) |
| 구출 완료(당한 사람·구한 사람) | night.ts:200, 206 | key | 구현됨 |
| 스스로 일어남 (by null) | night.ts:195 | 포트·음악만 내림. 빈 머그 소리 없음 | 구현됨 (T3-40a: night.ts rescued by null → mug) |
| 풀려난 뒤 복도로 | night.ts:199 leaveOffice | kettle·음악 0.4초에 내림, wind | 구현됨 |
| 남이 잡힘·남이 구출됨 | 자막만 | 의도 무음 | 구현됨 |

## 6. UI

| 일 | 신호 | 지금 소리 | 상태 |
|---|---|---|---|
| 소리 버튼 켬·끔 | ui/soundButton.ts | 켜질 때만 종 혹은 paper | 구현됨 |
| 조 카드·미니맵·교사 지도 버튼 | data-sfx="paper" (teamBoard:35, minimap:84, teacherMap:60) | paper 짧게 | 구현됨 |
| 조이스틱·달리기·웅크리기·점프·상호작용 버튼 | ui/touchControls.ts | 없음 | 구현됨(의도: 행동 자체의 소리만) |
| 알림 글자(notify)·자막 | night.ts | 없음 | 구현됨(의도) |
| 쪽지 열기·퍼즐 종이 열기 | 4단계(T4-2) | paper 있음 | 4단계 |
| 오류·쿨다운 문구 | night.ts:231 | 없음 | 구현됨(의도) |

## 7. 4단계 예정 (GDD·STORY에서 이름만)

| 일 | 상태 · 쓸 소재 |
|---|---|
| 퍼즐 code 입력(칠판 암호→자물쇠 번호) | 다이얼 한 칸마다 **소재 필요**(N5 `dial-tick`), 열림 **소재 필요**(N6 `lock-open`), 실패는 drum(서버 noise) |
| 퍼즐 sequence(피아노 음 순서) | 소재 있음: piano-g(실측 390 Hz 비율로 음높이), xylo, drum. 정답음은 안 들려 줌 |
| 퍼즐 quiz(선택지) | paper 짧게로 충분, 정답은 key, 오답은 drum |
| 퍼즐 sync(두 교실 동시 스위치) | switch-on 두 번 + 성공 key |
| 열쇠 조각·출입증 획득 | key (SOUND.md: 조원에게는 표시만) |
| 탈출 | escaped(): key→slam→wind 이미 있음 |
| 프롤로그(B0)·에필로그(B7)·아침 5초 | 소재 있음(위 4절) |
| 멋 부리기: 물티슈·거울 닦기 3초 | **소재 필요** (N9 `wipe`) |
| 칠판 표식(chalk-mark) | 소재 있음 |
| 쪽지·분실물 상자 | paper |

## 8. Astra에게 줄 소재 사양 (H-28 후보)

공통: 모노, 건조(잔향 짧게), 24 kHz 64 kbps mp3로 옮길 수 있게 원본은 44.1 kHz 이상. 채널은 모두 `personal`, 거리 감쇠는 엔진이 한다.

| ID | 파일명 | 길이 | 느낌 | 반복 | 채널·우선·범위 | 참고 단어 |
|---|---|---|---|---|---|---|
| N1 | door-locked | 0.5초 | 미닫이 문이 잠금쇠에 걸려 두 번 덜컹, 금속 약하게 | 아니오 | personal P1, 4m | rattle, latch, sliding door |
| N2 | jump-off | 0.15초 | 운동화가 바닥을 차고 천이 스치는 아주 작은 소리(선택) | 아니오 | personal P2, 본인만 | sneaker push, cloth |
| N3 | chalk-pickup | 0.25초 | 분필을 쥐는 마른 톡, 가루 스침 | 아니오 | personal P2 | chalk, pick up, dry |
| N4 | chalk-throw | 0.3초 | 작은 물건을 던지는 쉭, 뒤끝 없음(떨어지는 소리는 chalk-hit이 맡음) | 아니오 | personal P1, 본인만 | whoosh, small throw |
| N5 | dial-tick | 0.1초 | 숫자 자물쇠 다이얼 한 칸 돌아가는 얇은 딸깍. 음높이 조금 다른 변형 3개면 더 좋음 | 아니오 | personal P2 | combination lock, dial, click |
| N6 | lock-open | 0.4초 | 사물함 자물쇠가 풀리는 짧은 철컥 | 아니오 | personal P1 | padlock, unlock, metal |
| N9 | wipe | 0.6초 | 물티슈로 얼굴을 닦는 부드러운 스침 2번(귀여운 느낌, 웃음) | 아니오 | personal P2 | wet wipe, rub, soft |
| N10 | mic-click | 0.3초 | 방송 마이크 켜짐: 낮은 퍽 + 짧은 전기 잡음 | 아니오 | personal P1, 방송한 사람 기기와 그 층 | microphone, pop, speaker |

N5·N6은 4단계 시작 때 필요하다. N2·N9는 선택(없어도 게임은 완성). 위 8개 외에는 새 소재가 필요한 줄이 없다.

## 9. 확인한 줄 (표의 '구현됨'을 실제로 대조한 것)

- manifest.ts 이름 45개와 client/public/audio/*.mp3 45개가 정확히 일치(스크립트 대조).
- game.ts:121-130 noise switch가 NoiseKind 11개 중 door·doorSlam·blind·chair·chalk·elevator·puzzleFail·land 8종을 소리에 연결하고 run은 걸음 경로, faucet은 obj 경로, smartBoard만 버린다는 것을 코드로 확인.
- 걷기·달리기 걸음(night.ts:269-280)과 남의 달리기 걸음(remote.ts:116), 교무부장님 걸음(view.ts:167)이 모두 `surfaceAt`로 표본을 고르는 것을 코드로 확인. 웅크릴 때 걸음이 취소되는 줄(night.ts:272) 확인.
- scenes.ts 큐(dayCut·nightOpen·actMusic·caughtOffice·leaveOffice·escaped·results)가 SOUND.md 장면별 큐 표와 같은 순서·파일인 것을 대조.
- 청취는 하지 않았다(코드·표 대조만). 시험 페이지 `?mode=sound`로 바로 눌러 볼 수 있는 줄: 걸음 3종, 구두 3종, 코코아, 장면 큐.

## 10. 다음 일 (총괄용)

- **H-28 (Astra)**: 8절 N1·N3·N4·N10 + 4단계 대비 N5·N6·N9 + 선택 N2. 파일 8개.
- **T3-40 (연결, client-dev)**: lantern(peek), 형광등 상시음(켜진 방), smartBoard 켜기·상시음, 정수기 drink, 스스로 일어남 mug, 웅크리기 fabric 짧게, 일시정지·재개 소리 내림, 수도 거리 갱신, 층 건너 구두 소리(신호 모자라면 서버 chaserHint 확장을 integrator에게). 새 소재 N1·N3·N4·N10이 오면 잠긴 문·분필·마이크도 같이.
- **4단계(T4-2·T4-3)**: 퍼즐 4종·쪽지·악기·칠판 표식·에필로그·멋 부리기는 7절 표대로 신호가 생길 때 연결. SOUND_COVERAGE.md 7절을 그 작업의 읽기 목록에 넣을 것.

## 11. T3-40a 결과 (12/13)

9건 중 8건 연결, 정수기 drink 1건 보류(정수기 사물 없음). 코드: audio/ambience.ts(새 파일: 켜진 방 전등음·수도 거리), engine.setPaused, scenes.pauseSound, chaser/view.ts(lantern, 계단 건너 −9 dB), ui/night.ts(웅크리기 천·스스로 일어남 mug), ui/game.ts(smartBoard 딸깍, ambience 호출 0.25초). 시험장 `?mode=sound`에서 일시정지 마스터 0.001, 재개 0.8, lantern·mug·fabric·roomhum played 3·dropped 0 확인.

## 12. T3-40b 결과 (12/13)
H-28 소재 10개(WAV→mp3 모노 24 kHz 64 kbps, +약 32 KB, 첫 로딩 번들 무관: 첫 입력 뒤에 받음) 연결. 피크(dBFS): door-locked −11.7, jump-off −9.0, chalk-pickup −6.8, chalk-throw −14.9, dial-tick-1/2/3 −6.1/−5.8/−5.8, lock-open −9.2, wipe −14.2, mic-click −12.6.
- 연결: N1 잠긴 문(controller onLocked, 0.6초 쿨다운, 문 위치 4 m) · N2 점프(onJump) · N3 분필 줍기(onLoot) · N10 방송 신호(broadcastChime(true) 앞에 mic-click, 차임은 0.3초 뒤).
- manifest·시험장만: N4 chalk-throw(클라에 던지기 동작·신호 없음), N5 dial-tick-1~3, N6 lock-open, N9 wipe(4단계 신호가 생기면 연결).
