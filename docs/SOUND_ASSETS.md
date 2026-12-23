# H-24a 음원 선별표

2026-12-13 · T3-22 ① · [장면별 재생안](SOUND.md) · [라이선스 대장](LICENSES.md)

**후보 57개 중 39개 채택, 18개 제외.** 같은 녹음에서 좌우 걸음, 문 여닫기, 펜 두 획 등을 나눠 시험본 45개를 만들었다. 모두 저장소 밖 `C:\Users\LIM\sehwa-sound-src\`에 있다. 게임에는 아직 넣지 않았다.

| 구분 | 파일 수 | 실제 바이트 |
|---|---:|---:|
| 채택한 수신본 | 39 | 12,089,437 |
| 제외한 수신본 | 18 | 7,236,392 |
| 받은 MP3 합계 | 57 | 19,325,829 |
| 시험 WAV 합계 · 이대로 배포 시 | 45 | 4,739,672 |
| 작업 폴더 음원 합계 | 102 | 24,065,501 |

## 출처와 확인 범위

- **모두 로그인·결제 없이 받았다.** Freesound 55개는 개별 작품 페이지의 `Creative Commons 0` 표시, 상업적 복제·수정·배포 허용 안내와 CC0 링크를 확인하고 해당 페이지가 공유용으로 공개한 `-hq.mp3`만 받았다. 각 파일은 `fs-작품번호\` 아래에 있다. 출처 링크 아래 제목의 WAV·AIF 등은 등록명이다. 바이트 수와 편집 시간은 실제 받은 MP3 기준이다.
- **로그인 필요 · 미수신** — Freesound의 원본 다운로드는 로그인 대상이라 전부 제외했다. 아래 공개 MP3와 별개다. OpenGameArt 두 곡은 작품의 라이선스 항목에서 CC0 링크와 설명을 확인하고 공개 MP3를 각각 `oga-jrpg\`, `oga-mystical\`에 받았다. 둘 다 청취 후 제외했다. ZIP이나 실행 파일은 받지 않았다.
- 전체 57개는 [CC0 1.0 원문](https://creativecommons.org/publicdomain/zero/1.0/legalcode) 적용. 별도 저작자 표기 의무는 없고 추적용으로 게시자와 배포 페이지를 남겼다. 작품 설명에서 추가 사용 제한을 발견하지 않았다. CC-BY 채택은 없다. 소리 이름 옆 링크는 배포 페이지, 파일명 링크는 실제 수신 경로다.
- 후보별로 필요한 구간을 직접 듣고 잡음·길이·장면 적합성을 비교했다. 시험본은 모두 재청취했다. ↻는 두 번 이어 들은 루프이며 뒤 숫자는 교차 페이드 길이(초)다. 나머지는 단발이다. 제외 목록은 수신 기록을 위해 보존하며 배포 대상에서 뺀다.

## 채택

시험본은 모두 `trial\` 아래 무압축 PCM WAV, 모노 24 kHz, 16비트다. [Apple의 iOS Safari 지원 형식](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html)에 맞췄다. Windows에서 디코딩·청취했고, iOS 실기기와 교실 30대 동시 재생은 미검증이다.

원본의 초 단위 구간을 자르고 DC 성분과 불필요한 저역을 덜었다. 단발은 양끝을 짧게 감쇠하고, 루프는 앞뒤를 겹친 뒤 한 주기로 저장했다. 가장 큰 50 ms 구간의 RMS를 보통 효과음 −22 dBFS, 음악 −24~−26, 공기음 −28~−30 근처로 맞췄다. 순간 피크 상한은 −3.6 dBFS다. 실제 재생 때는 아래 파일에 [믹싱 규칙](SOUND.md)을 추가 적용한다.

| 소리 | 배포 페이지·등록명 | 허가 | 받은 파일·B | 시험본·B 및 원본 구간 → 길이 | 청취 판단 |
|---|---|---|---:|---|---|
| 복도 구두 | [georgisound · 368834](https://freesound.org/people/georgisound/sounds/368834/)<br>Footsteps_Hallway.wav | CC0 | [`368834_6790631-hq.mp3`](https://cdn.freesound.org/previews/368/368834_6790631-hq.mp3)<br>748,105 | `heel-hall-a.wav` 23,564 B<br>10.14–10.63 → 0.49초<br>`heel-hall-b.wav` 23,084 B<br>10.68–11.16 → 0.48초 | 뒤꿈치와 앞굽이 따로 들리고 짧은 복도 울림이 남는다. 같은 보행에서 두 발을 뽑아 순찰과 추격에 공용한다. |
| 나무 구두 | [Joao_Janz · 504020](https://freesound.org/people/Joao_Janz/sounds/504020/)<br>Wood Floor Classic Shoe Footstep 1_10 | CC0 | [`504020_9961300-hq.mp3`](https://cdn.freesound.org/previews/504/504020_9961300-hq.mp3)<br>28,272 | `heel-wood.wav` 13,724 B<br>0–0.285 → 0.285초 | 나무가 낮게 울리는 첫 타격만 살렸다. 뒤따르는 작은 딸깍임은 잘랐다. |
| 계단 구두 | [georgisound · 368835](https://freesound.org/people/georgisound/sounds/368835/)<br>Footsteps_Down_Stairs.wav | CC0 | [`368835_6790631-hq.mp3`](https://cdn.freesound.org/previews/368/368835_6790631-hq.mp3)<br>577,460 | `heel-stair.wav` 18,764 B<br>9.13–9.52 → 0.39초 | 한 박자 안에 바닥과 계단실 반사가 겹친다. 연속 발 구름 사이에서 한 발만 분리했다. |
| 학생 타일 | [SpliceSound · 170506](https://freesound.org/people/SpliceSound/sounds/170506/)<br>Footsteps, Tile, Male Sneakers, Slow Pace.wav | CC0 | [`170506_1480854-hq.mp3`](https://cdn.freesound.org/previews/170/170506_1480854-hq.mp3)<br>522,720 | `step-tile-a.wav` 18,764 B<br>4.2–4.59 → 0.39초<br>`step-tile-b.wav` 18,284 B<br>4.87–5.25 → 0.38초 | 고무 밑창의 가벼운 마찰로 구두와 분리된다. 유난히 큰 3.72초 지점은 피했다. |
| 학생 마루 | [Galbenshire · 464519](https://freesound.org/people/Galbenshire/sounds/464519/)<br>Footsteps_Wood.wav | CC0 | [`464519_7799897-hq.mp3`](https://cdn.freesound.org/previews/464/464519_7799897-hq.mp3)<br>405,304 | `step-wood-a.wav` 21,164 B<br>2.86–3.3 → 0.44초<br>`step-wood-b.wav` 21,644 B<br>4.08–4.53 → 0.45초 | 짧은 저음과 발을 떼는 기척이 한 쌍이다. 앞뒤 정적이 길어 두 발을 깨끗이 나눌 수 있다. |
| 학생 계단 | [jb_stems · 612161](https://freesound.org/people/jb_stems/sounds/612161/)<br>Sneaker footsteps, character closes slide door, exterior to interior. | CC0 | [`612161_1056843-hq.mp3`](https://cdn.freesound.org/previews/612/612161_1056843-hq.mp3)<br>191,424 | `step-stair.wav` 19,724 B<br>5.93–6.34 → 0.41초 | 운동화가 실내로 들어온 뒤의 낮은 한 발이다. 앞의 미닫이문 마찰은 제외했다. |
| 착지 | [SoundDesignForYou · 646664](https://freesound.org/people/SoundDesignForYou/sounds/646664/)<br>Landing On The Ground [5] | CC0 | [`646664_13085623-hq.mp3`](https://cdn.freesound.org/previews/646/646664_13085623-hq.mp3)<br>22,272 | `land.wav` 26,924 B<br>0.46–1.02 → 0.56초 | 한 번 묵직하게 닿고 작은 두 번째 마찰이 붙어 점프의 무게가 난다. |
| 랜턴 | [happy_boozer · 411530](https://freesound.org/people/happy_boozer/sounds/411530/)<br>Lantern swinging.wav | CC0 | [`411530_7117788-hq.mp3`](https://cdn.freesound.org/previews/411/411530_7117788-hq.mp3)<br>173,520 | `lantern.wav` 23,084 B<br>2.17–2.65 → 0.48초 | 손잡이가 금속 테두리에 닿는 순간만 쓴다. 앞뒤의 높은 삐걱임은 줄였다. |
| 조용한 문 | [tompallant · 208722](https://freesound.org/people/tompallant/sounds/208722/)<br>Wardrobe_Sliding_Door_open_close_Slow_metal_006.aif | CC0 | [`208722_257367-hq.mp3`](https://cdn.freesound.org/previews/208/208722_257367-hq.mp3)<br>176,328 | `slide.wav` 67,724 B<br>7.11–8.52 → 1.41초 | 나무장 문이 낮게 구르다 멎는다. 손으로 끝까지 받치는 동작에 맞는다. |
| 큰 문 레일·쾅 | [wlabarron · 509114](https://freesound.org/people/wlabarron/sounds/509114/)<br>Door sliding along a metal track | CC0 | [`509114_3782735-hq.mp3`](https://cdn.freesound.org/previews/509/509114_3782735-hq.mp3)<br>285,168 | `rail.wav` 43,244 B<br>7.47–8.37 → 0.9초<br>`slam.wav` 25,004 B<br>10.19–10.71 → 0.52초 | 레일이 잘게 떠는 부분과 둔한 끝 충격을 따로 뽑아 속도에 맞춰 이어 붙일 수 있다. |
| 전등 켜기 | [tbrook · 348225](https://freesound.org/people/tbrook/sounds/348225/)<br>Switch Light 05.wav | CC0 | [`348225_482507-hq.mp3`](https://cdn.freesound.org/previews/348/348225_482507-hq.mp3)<br>9,696 | `switch-on.wav` 11,804 B<br>0–0.245 → 0.245초 | 스프링이 짧고 낮게 두 번 닿아 손끝 조작과 맞는다. |
| 전등 끄기 | [ChrisTutorials · 440499](https://freesound.org/people/ChrisTutorials/sounds/440499/)<br>Light Switch Turn Off Sound | CC0 | [`440499_4629347-hq.mp3`](https://cdn.freesound.org/previews/440/440499_4629347-hq.mp3)<br>6,207 | `switch-off.wav` 13,820 B<br>0.083–0.37 → 0.287초 | 한 번에 날카롭게 끊겨 켜기와 구별된다. 앞 무음을 덜었다. |
| 블라인드 | [newagesoup · 347892](https://freesound.org/people/newagesoup/sounds/347892/)<br>window-blinds-raise-01.wav | CC0 | [`347892_4067257-hq.mp3`](https://cdn.freesound.org/previews/347/347892_4067257-hq.mp3)<br>34,272 | `blind.wav` 50,684 B<br>0.105–1.16 → 1.055초 | 줄이 달리고 얇은 날이 차례로 부딪힌다. 끝의 정적이 짧다. |
| 사물함 열기·닫기 | [diegoverdoodt · 232548](https://freesound.org/people/diegoverdoodt/sounds/232548/)<br>Locker Open Close.wav | CC0 | [`232548_3768144-hq.mp3`](https://cdn.freesound.org/previews/232/232548_3768144-hq.mp3)<br>97,169 | `locker-open.wav` 30,284 B<br>0.71–1.34 → 0.63초<br>`locker-close.wav` 45,164 B<br>2.09–3.03 → 0.94초 | 여는 한 번의 통 울림과 걸쇠 뒤 닫히는 두 번의 타격이 뚜렷하다. |
| 수도 | [brainwaves8 · 215997](https://freesound.org/people/brainwaves8/sounds/215997/)<br>A running faucet.wav | CC0 | [`215997_4037656-hq.mp3`](https://cdn.freesound.org/previews/215/215997_4037656-hq.mp3)<br>384,576 | `tap.wav` 192,044 B<br>0.95–5.35 → 4초 ↻0.4 | 가까운 물줄기가 일정하다. 중간 4초를 이어 들어도 수압이 튀지 않는다. |
| 의자 | [Soundscape_Leuphana · 210443](https://freesound.org/people/Soundscape_Leuphana/sounds/210443/)<br>20131202_chair falling on the ground_ZoomH4nXY.wav | CC0 | [`210443_3844637-hq.mp3`](https://cdn.freesound.org/previews/210/210443_3844637-hq.mp3)<br>38,515 | `chair.wav` 62,444 B<br>0–1.3 → 1.3초 | 긴 비명 같은 끌림 없이 등받이와 다리가 차례로 바닥을 친다. |
| 분필 투척 | [csaszi · 275217](https://freesound.org/people/csaszi/sounds/275217/)<br>Chalk_falls on ground_kreta CsG .wav | CC0 | [`275217_1147184-hq.mp3`](https://cdn.freesound.org/previews/275/275217_1147184-hq.mp3)<br>912,576 | `chalk-hit.wav` 36,044 B<br>2.09–2.84 → 0.75초 | 첫 톡 뒤 잘게 구르는 꼬리가 있어 떨어진 위치가 들린다. 녹음 중 발소리를 피했다. |
| 칠판 | [Anthousai · 398491](https://freesound.org/people/Anthousai/sounds/398491/)<br>writing - chalk - center 01.wav | CC0 | [`398491_5923045-hq.mp3`](https://cdn.freesound.org/previews/398/398491_5923045-hq.mp3)<br>151,200 | `chalk-mark.wav` 33,164 B<br>0.33–1.02 → 0.69초 | 짧은 획 사이에 분필이 떨어졌다 닿는 소리가 남는다. |
| 담요·옷 | [o_ciz · 475440](https://freesound.org/people/o_ciz/sounds/475440/)<br>Cloth_1(rustle, fabric, clothes).WAV | CC0 | [`475440_7009965-hq.mp3`](https://cdn.freesound.org/previews/475/475440_7009965-hq.mp3)<br>353,856 | `fabric.wav` 61,484 B<br>2.8–4.08 → 1.28초 | 두꺼운 천이 한 번 흘러내린다. 앞부분의 마이크를 건드린 듯한 저음을 피했다. |
| 간식 | [Crovic · 661729](https://freesound.org/people/Crovic/sounds/661729/)<br>Crinkling; Snack Bag.wav | CC0 | [`661729_14516003-hq.mp3`](https://cdn.freesound.org/previews/661/661729_14516003-hq.mp3)<br>68,472 | `snack.wav` 41,804 B<br>0.09–0.96 → 0.87초 | 두 번 구겨지는 비닐로 봉지를 여는 동작을 짧게 전달한다. |
| 정수기 | [launchsite · 557351](https://freesound.org/people/launchsite/sounds/557351/)<br>Hyacinthe_water fountain drinking_edited.wav | CC0 | [`557351_7281605-hq.mp3`](https://cdn.freesound.org/previews/557/557351_7281605-hq.mp3)<br>189,552 | `drink.wav` 86,444 B<br>4.63–6.43 → 1.8초 | 버튼과 마지막 기계 충격 사이의 물이 넘어가는 구간만 쓴다. |
| 피아노 | [Sadiquecat · 794463](https://freesound.org/people/Sadiquecat/sounds/794463/)<br>Upright Piano Remeau up close XY - G4 | CC0 | [`794463_5287430-hq.mp3`](https://cdn.freesound.org/previews/794/794463_5287430-hq.mp3)<br>173,088 | `piano-g.wav` 122,924 B<br>0–2.56 → 2.56초 | 긴 G4 한 음의 타건과 감쇠가 또렷하다. 사용 구간에서 큰 팝이 들리지 않는다. |
| 실로폰 | [curesforbrokenhearts · 761433](https://freesound.org/people/curesforbrokenhearts/sounds/761433/)<br>WOODEN XYLOPHONE | CC0 | [`761433_8738244-hq.mp3`](https://cdn.freesound.org/previews/761/761433_8738244-hq.mp3)<br>27,343 | `xylo.wav` 22,124 B<br>0–0.46 → 0.46초 | 마른 나무채 접촉과 높은 공명이 한 번에 끝나 피아노와 구분된다. |
| 드럼 | [Jagadamba · 219157](https://freesound.org/people/Jagadamba/sounds/219157/)<br>Bongo01.wav | CC0 | [`219157_4062622-hq.mp3`](https://cdn.freesound.org/previews/219/219157_4062622-hq.mp3)<br>11,273 | `drum.wav` 16,842 B<br>0–0.35 → 0.35초 | 작은 북의 짧은 통 울림이 있어 낮은 음량에서도 박자가 남는다. |
| 승강기 | [collierhs_colinlib · 588718](https://freesound.org/people/collierhs_colinlib/sounds/588718/)<br>Elevator Ding | CC0 | [`588718_13288396-hq.mp3`](https://cdn.freesound.org/previews/588/588718_13288396-hq.mp3)<br>11,059 | `ding.wav` 33,162 B<br>0–0.69 → 0.69초 | 550 Hz에 가까운 단음이다. 안내 음성과 문 동작이 끼지 않는다. |
| 종례·방송 | [melokacool · 662162](https://freesound.org/people/melokacool/sounds/662162/)<br>School Bell Chime | CC0 | [`662162_12364629-hq.mp3`](https://cdn.freesound.org/previews/662/662162_12364629-hq.mp3)<br>261,408 | `bell.wav` 38,924 B<br>0–0.81 → 0.81초 | 깨끗한 440 Hz 첫 음에 금속 배음이 남는다. 원래 종의 연속 음형은 쓰지 않는다. |
| 열쇠·구출 | [vmgraw · 235614](https://freesound.org/people/vmgraw/sounds/235614/)<br>Keys Jingling | CC0 | [`235614_4028838-hq.mp3`](https://cdn.freesound.org/previews/235/235614_4028838-hq.mp3)<br>203,616 | `key.wav` 18,764 B<br>1.53–1.92 → 0.39초 | 단단한 물체 몇 개가 가볍게 맞닿는다. 처음의 큰 취급 잡음은 잘랐다. |
| 머그·코코아 | [Anthousai · 398998](https://freesound.org/people/Anthousai/sounds/398998/)<br>dish - ceramic cup sounds.wav | CC0 | [`398998_5923045-hq.mp3`](https://cdn.freesound.org/previews/398/398998_5923045-hq.mp3)<br>445,536 | `mug.wav` 26,924 B<br>1.15–1.71 → 0.56초 | 짧은 도기 울림 뒤에 탁자가 받치는 소리가 난다. 뒤의 회전 소리는 제외했다. |
| 전기포트 | [FOSSarts · 740167](https://freesound.org/people/FOSSarts/sounds/740167/)<br>Water boiling inside electric kettle 2 | CC0 | [`740167_14631530-hq.mp3`](https://cdn.freesound.org/previews/740/740167_14631530-hq.mp3)<br>248,256 | `kettle.wav` 144,044 B<br>2.1–5.5 → 3초 ↻0.4 | 끓는 잔기포가 일정하고 휘슬이 없다. 3초 경계를 지나도 끊기지 않는다. |
| 숨 | [exe2be · 512741](https://freesound.org/people/exe2be/sounds/512741/)<br>Man breathing regularly then faster | CC0 | [`512741_2587400-hq.mp3`](https://cdn.freesound.org/previews/512/512741_2587400-hq.mp3)<br>370,768 | `breath.wav` 49,964 B<br>8.32–9.36 → 1.04초 | 낮게 내쉬는 한 호흡만 쓴다. 거칠게 몰아쉬는 후반은 제외했다. |
| 종이 UI | [OwlStorm · 320148](https://freesound.org/people/OwlStorm/sounds/320148/)<br>Paper Sketchbook Page Flips 1 | CC0 | [`320148_140737-hq.mp3`](https://cdn.freesound.org/previews/320/320148_140737-hq.mp3)<br>222,701 | `paper.wav` 67,244 B<br>2.32–3.72 → 1.4초 | 두꺼운 종이가 손에 걸렸다 펴진다. 큰 탁자 충격 사이에서 부드러운 장만 골랐다. |
| 귀가 체크 | [rui_aires · 365894](https://freesound.org/people/rui_aires/sounds/365894/)<br>writing_pen_2.wav | CC0 | [`365894_1099234-hq.mp3`](https://cdn.freesound.org/previews/365/365894_1099234-hq.mp3)<br>299,520 | `check-a.wav` 29,804 B<br>3.57–4.19 → 0.62초<br>`check-b.wav` 35,084 B<br>5.53–6.26 → 0.73초 | 펜 끝이 닿고 위로 빠지는 두 동작이 명료하다. 서로 다른 두 획으로 같은 표식의 반복감을 줄인다. |
| 교실·밤 건물 | [tvilgiat · 472678](https://freesound.org/people/tvilgiat/sounds/472678/)<br>Room Noise 2 | CC0 | [`472678_8992398-hq.mp3`](https://cdn.freesound.org/previews/472/472678_8992398-hq.mp3)<br>408,237 | `school.wav` 384,044 B<br>1.05–9.85 → 8초 ↻0.8 | 비어 있는 학교의 낮은 실내음이다. 대화가 없고 반복할 때 배경 위치가 바뀌지 않는다. |
| 창·현관 바람 | [NomadApe · 444921](https://freesound.org/people/NomadApe/sounds/444921/)<br>Wind through trees (loop) | CC0 | [`444921_8439257-hq.mp3`](https://cdn.freesound.org/previews/444/444921_8439257-hq.mp3)<br>1,336,689 | `wind.wav` 384,044 B<br>30–39 → 8초 ↻1 | 나뭇잎이 넓게 스친다. 앞의 새 울음과 뒤의 바람이 마이크를 때리는 구간을 피했다. |
| 형광등·TV | [ftpalad · 119910](https://freesound.org/people/ftpalad/sounds/119910/)<br>Fluorescent Lightbulb Hum.aif | CC0 | [`119910_1990698-hq.mp3`](https://cdn.freesound.org/previews/119/119910_1990698-hq.mp3)<br>562,584 | `fluor.wav` 144,044 B<br>6.05–9.25 → 3초 ↻0.2 | 고른 전기 진동이라 전원이 꺼지는 순간이 들린다. 반복 경계에서 맥동이 두드러지지 않는다. |
| 귀뚜라미 | [MrFossy · 521843](https://freesound.org/people/MrFossy/sounds/521843/)<br>Outdoors_Night_CricketsLoop.wav | CC0 | [`521843_129727-hq.mp3`](https://cdn.freesound.org/previews/521/521843_129727-hq.mp3)<br>226,080 | `crickets.wav` 429,644 B<br>0.18–9.44 → 8.95초 ↻0.31 | 한 마리의 짧은 울음과 사이의 공백이 뚜렷하다. 울음 간격에 맞춰 이어 펜이 들어갈 자리를 남겼다. |
| 대기·교무실·아침 | [xkeril · 826622](https://freesound.org/people/xkeril/sounds/826622/)<br>Memories of a sweet summer (music) (loop) | CC0 | [`826622_13504080-hq.mp3`](https://cdn.freesound.org/previews/826/826622_13504080-hq.mp3)<br>472,848 | `wait.wav` 480,044 B<br>3–13.08 → 10초 ↻0.08 | 둥근 전자피아노와 가벼운 윗음이 친근하다. 같은 박에서 이은 10초를 두 번 들어도 박이 밀리지 않는다. |
| 밤 복도 | [stixthule · 566107](https://freesound.org/people/stixthule/sounds/566107/)<br>pad_0044_082bpm.wav | CC0 | [`566107_2388718-hq.mp3`](https://cdn.freesound.org/previews/566/566107_2388718-hq.mp3)<br>1,084,784 | `night.wav` 562,124 B<br>0.24–11.95 → 11.71초 | 박을 세지 않는 긴 화음이라 걸음을 가리지 않는다. 후반의 두꺼운 전개를 피하고 앞 구절만 한 번씩 쓴다. |
| 밤 후반·현관 | [deadrobotmusic · 575477](https://freesound.org/people/deadrobotmusic/sounds/575477/)<br>Soft Upright Piano Loop 1 [128bpm] [E Minor] | CC0 | [`575477_11532701-hq.mp3`](https://cdn.freesound.org/previews/575/575477_11532701-hq.mp3)<br>346,983 | `home.wav` 720,044 B<br>0–15 → 15초 | 피아노 화음 사이의 긴 쉼이 발소리와 대사를 받쳐 준다. 끝이 가라앉아 무음으로 넘어가기 좋다. |

## 받은 뒤 제외

| 후보 | 배포 페이지·등록명 | 허가 | 받은 파일·B | 제외한 이유 |
|---|---|---|---:|---|
| 귀뚜라미 | [2887679652 · 167304](https://freesound.org/people/2887679652/sounds/167304/)<br>Night_crickets_Loopable.wav | CC0 | [`167304_1605388-hq.mp3`](https://cdn.freesound.org/previews/167/167304_1605388-hq.mp3)<br>679,104 | 여러 겹의 높은 쇳소리가 계속 차 있어 펜과 부딪힌다. |
| 코코아 따르기 | [growlerr · 333050](https://freesound.org/people/growlerr/sounds/333050/)<br>tea_poured_in_cup_vers3_record20151218235204.mp3 | CC0 | [`333050_5811447-hq.mp3`](https://cdn.freesound.org/previews/333/333050_5811447-hq.mp3)<br>187,728 | 물방울이 지나치게 가깝고 끈적하게 들려 머그 내려놓기만 남겼다. |
| 학생 마루 | [SoundsAreGr8 · 340983](https://freesound.org/people/SoundsAreGr8/sounds/340983/)<br>Footstep on wood | CC0 | [`340983_4978149-hq.mp3`](https://cdn.freesound.org/previews/340/340983_4978149-hq.mp3)<br>14,143 | 음량을 올리면 속이 빈 듯한 짧은 떨림이 커지고 신발 질감이 흐리다. |
| 추격 구두 | [georgisound · 368833](https://freesound.org/people/georgisound/sounds/368833/)<br>Footsteps_Quick.wav | CC0 | [`368833_6790631-hq.mp3`](https://cdn.freesound.org/previews/368/368833_6790631-hq.mp3)<br>304,129 | 빠른 보폭의 반사가 다음 발에 겹친다. 순찰 표본의 간격만 줄이는 편이 일정하다. |
| 피아노 | [jmases1 · 380630](https://freesound.org/people/jmases1/sounds/380630/)<br>Piano C4 Major scale.wav | CC0 | [`380630_6506465-hq.mp3`](https://cdn.freesound.org/previews/380/380630_6506465-hq.mp3)<br>116,201 | 음계의 다음 음이 빨리 들어와 긴 음을 따로 낼 수 없다. |
| 낮 복도 달리기 | [DRFX · 402773](https://freesound.org/people/DRFX/sounds/402773/)<br>Running up and Down in the Hallway | CC0 | [`402773_5106192-hq.mp3`](https://cdn.freesound.org/previews/402/402773_5106192-hq.mp3)<br>98,009 | 일정한 메아리가 붙어 나무판을 여러 번 두드리는 듯하다. |
| 종례 | [BennettFilmTeacher · 403459](https://freesound.org/people/BennettFilmTeacher/sounds/403459/)<br>Modern School Bell | CC0 | [`403459_7254895-hq.mp3`](https://cdn.freesound.org/previews/403/403459_7254895-hq.mp3)<br>110,520 | 긴 고음과 끝의 잡음이 경보처럼 들린다. |
| 교실 구두 | [tlcolbe · 406690](https://freesound.org/people/tlcolbe/sounds/406690/)<br>Walking down hallway_hardwood_heel to toe apparent.wav | CC0 | [`406690_6660506-hq.mp3`](https://cdn.freesound.org/previews/406/406690_6660506-hq.mp3)<br>150,480 | 두 굽은 잘 들리지만 일정한 바탕 잡음도 매번 따라온다. |
| 체크 | [851189 · 449504](https://freesound.org/people/851189/sounds/449504/)<br>Pen Writing On Paper | CC0 | [`449504_9289641-hq.mp3`](https://cdn.freesound.org/previews/449/449504_9289641-hq.mp3)<br>109,531 | 펜을 누르는 소리와 연속 필기가 가까워 한 획으로 쓰면 거칠다. |
| 착지 | [nhill2003 · 572459](https://freesound.org/people/nhill2003/sounds/572459/)<br>jump_land.wav | CC0 | [`572459_7139862-hq.mp3`](https://cdn.freesound.org/previews/572/572459_7139862-hq.mp3)<br>12,288 | 가장 큰 순간이 포화에 가깝고, 바닥보다 짧은 옷 마찰이 두드러진다. |
| 블라인드 | [JaredPaulOW · 595077](https://freesound.org/people/JaredPaulOW/sounds/595077/)<br>Window blinds opening and closing,OWI.wav | CC0 | [`595077_12596087-hq.mp3`](https://cdn.freesound.org/previews/595/595077_12596087-hq.mp3)<br>125,764 | 중간의 멈춤과 방향 전환이 길고 마찰음이 날카롭다. |
| 밤 공기 | [aSuperiorPotato · 619320](https://freesound.org/people/aSuperiorPotato/sounds/619320/)<br>Facility Hum Ambience Loopable | CC0 | [`619320_7553999-hq.mp3`](https://cdn.freesound.org/previews/619/619320_7553999-hq.mp3)<br>167,360 | 낮은 음이 한 음정으로 오래 남아 불길한 효과가 과하다. |
| 승강기 | [uniuniversal · 634327](https://freesound.org/people/uniuniversal/sounds/634327/)<br>Elevator_DingDong.wav | CC0 | [`634327_13601611-hq.mp3`](https://cdn.freesound.org/previews/634/634327_13601611-hq.mp3)<br>122,722 | 두 음 사이에 기계가 끼고 넓은 공간의 잡음도 들린다. |
| 대기 음악 | [Ncone · 710546](https://freesound.org/people/Ncone/sounds/710546/)<br>Soft Piano Loop | CC0 | [`710546_14716160-hq.mp3`](https://cdn.freesound.org/previews/710/710546_14716160-hq.mp3)<br>362,149 | 높은 선율의 강세와 음 수가 많아 조를 정하는 동안 대화와 경쟁한다. |
| 밤 공기 | [HECKFRICKER · 753541](https://freesound.org/people/HECKFRICKER/sounds/753541/)<br>House Vent Loop 02 | CC0 | [`753541_12863902-hq.mp3`](https://cdn.freesound.org/previews/753/753541_12863902-hq.mp3)<br>228,343 | 가까이서 도는 팬의 규칙적인 떨림이 너무 뚜렷하다. |
| 종이 UI | [OnlyOz · 828802](https://freesound.org/people/OnlyOz/sounds/828802/)<br>Paper Page Flip | CC0 | [`828802_16800499-hq.mp3`](https://cdn.freesound.org/previews/828/828802_16800499-hq.mp3)<br>15,936 | 끝이 채찍처럼 세게 닫혀 카드 조작마다 튄다. |
| 교무실 음악 | [Joth · oga-jrpg](https://opengameart.org/content/jrpg-piano)<br>JRPG Piano.mp3 | CC0 | [`JRPG Piano.mp3`](https://opengameart.org/sites/default/files/JRPG%20Piano.mp3)<br>501,990 | 부드럽지만 양손 선율의 움직임이 커서 조용히 달력을 읽는 장면을 이끈다. |
| 밤 음악 | [Indieteur · oga-mystical](https://opengameart.org/content/mystical-piano)<br>Mystical Piano.mp3 | CC0 | [`Mystical Piano_0.mp3`](https://opengameart.org/sites/default/files/Mystical%20Piano_0.mp3)<br>3,929,995 | 낮은 첫 화음과 긴장감 큰 반주가 학교를 공포물처럼 느끼게 한다. |

## 파일을 늘리지 않는 경우

- 걸음 속도, 문과 수도의 시작·정지, 코코아와 구출, 카드와 쪽지, 잡힘과 탈출은 위 파일을 조합한다. 장면별 음악 후보와 무음 구간은 [SOUND.md](SOUND.md)에 정리했다.
- 콧노래만 자작 네 마디 합성 예정이다. 추가 녹음 0 B. 대사 음원은 없음. 실제 인물의 목소리를 대신할 파일을 고르지 않았다. 기존 자막을 유지하고 같은 문장에는 같은 구두·쉼을 붙인다.

## H-26 청취 결과

**결과** — 반복 파일 7개를 각각 두 번 이어 들었을 때 경계에서 짧은 끊김이 들렸다. 구두 3종과 잡힘·풀림·5분 전 차임은 밤 학교의 긴장감과 교무실의 따뜻한 분위기에 어울렸다.

Chrome의 Web Audio로 디코딩한 7개 모두 `manifest.ts`의 길이보다 529샘플(24 kHz에서 약 22ms) 길었다. 아래의 ‘앞부분 보정’은 디코딩한 길이가 표기보다 긴 만큼만 시작점에서 건너뛰는 방법이다. 메모리에서 비교해 보니 끊김이 줄었고, 대기 음악에 남은 작은 클릭은 경계를 10ms 겹쳐 크로스페이드하자 사라졌다.

| 파일 | 청취 결과와 제안 |
|---|---|
| `wait.mp3` | 10.02초에 화음이 잠깐 끊기며 딸깍거린다. 앞부분 보정 후 경계에 10ms 크로스페이드를 적용한다. |
| `school.mp3` | 8.02초에 실내의 낮은 웅성거림이 순간 비었다가 돌아온다. 앞부분을 보정한다. |
| `wind.mp3` | 8.02초에 바람이 뚝 끊겼다가 다시 불어온다. 앞부분을 보정한다. |
| `crickets.mp3` | 8.97초에 울음 끝이 살짝 잘린다. 앞부분을 보정하고 경계를 10ms 크로스페이드한다. |
| `fluor.mp3` | 3.02초에 일정한 전등 소리가 잠깐 꺼졌다 켜진다. 앞부분을 보정한다. |
| `kettle.mp3` | 3.02초에 끓는 소리가 잠깐 끊긴다. 앞부분을 보정한다. |
| `tap.mp3` | 4.02초에 물줄기 소리가 끊겼다가 다시 세게 들린다. 앞부분을 보정한다. |
| `heel-hall-a.mp3` | 문제 없음. 복도에 구두 굽이 부딪힌 뒤 짧게 울려 접근을 알아차리기 쉽다. |
| `heel-wood.mp3` | 문제 없음. 마루에서는 짧고 둔탁하게 닫혀 복도와 구별된다. |
| `heel-stair.mp3` | 문제 없음. 계단을 딛는 마찰음이 섞여 자연스럽고 위협이 과하지 않다. |
| `mug.mp3` + `kettle.mp3` | 잡힘 장면의 음색은 문제 없음. 잔을 내려놓는 소리와 물 끓는 소리가 교무실에서 긴장을 풀어 준다. 포트의 반복 경계는 위 참조. |
| `key.mp3` / `mug.mp3` | 풀림 장면은 문제 없음. 구출 때의 짧은 열쇠 소리와 혼자 일어날 때의 잔 소리가 구별된다. |
| `bell.mp3` | 문제 없음. 맑은 한 음이 학교 방송을 떠올리게 하고 5분 전 안내가 이어질 여유가 있다. |

## H-28

**결과** — 8종을 각각 2~3개 후보로 비교해 9개 음원을 채택하고 10개를 제외했다. 다이얼 3종을 포함한 시험 WAV 10개(134,840 B)를 `C:\Users\LIM\sehwa-sound-src\h28\trial\`에 저장하고 다시 들었다. 게임 연결은 T3-40b에서 진행한다.

- 2026-12-13에 Freesound 개별 작품 페이지에서 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode) 표시와 상업적 복제·수정·배포 허용 안내를 확인했다. 저작자 표기 의무가 없고 작품 설명에 별도 제한이 없었다. 로그인 없이 공개된 HQ MP3만 사용했다.
- `h28\fs-작품번호\`에 새로 받은 15개(939,521 B)와 H-24a에서 복사한 4개(170506·646664·398491·475440, 1,050,048 B)가 있다. MP3 1,989,569 B와 WAV를 합쳐 **2,124,409 B**다. 표의 게시자는 작품 페이지, 파일명은 공개 MP3로 연결된다.
- 입력은 44.1 또는 48 kHz다. 아래 구간은 입력 파일 기준 초 단위다. 무음을 자르고 양끝을 감쇠해 모노 24 kHz, 16비트 PCM으로 저장했다. 가장 큰 50 ms 구간의 RMS를 −26~−22 dBFS로 맞췄다. 피크는 저장한 WAV 기준이다.

### 채택한 소리

| 동작 · 시험본 | 게시자 · 작품 번호 | 라이선스 | 입력 파일 · 크기 | 구간 → 길이 | 피크(dBFS) | 청취 판단 |
|---|---|---|---|---|---:|---|
| N1 잠긴 문<br>`door-locked.wav` · 24,044 B | [tvilgiat · 472674](https://freesound.org/people/tvilgiat/sounds/472674/) | CC0 | [`472674_8992398-hq.mp3`](https://cdn.freesound.org/previews/472/472674_8992398-hq.mp3) · 156,844 B | 2.659–3.159 → 0.50초 | −10.87 | 문짝이 두 번 걸리고 곧 멎는다. 같은 학교에서 녹음한 `school`의 빈 방 울림과 `slide` 끝의 낮은 충격에 잘 이어진다. |
| N2 점프 이륙<br>`jump-off.wav` · 7,244 B | [SoundDesignForYou · 646664](https://freesound.org/people/SoundDesignForYou/sounds/646664/) | CC0 | [`646664_13085623-hq.mp3`](https://cdn.freesound.org/previews/646/646664_13085623-hq.mp3) · 22,272 B | 0.141–0.291 → 0.15초 | −8.57 | `land`의 착지 전에 밑창과 옷이 가볍게 스친다. 뛰어오를 때 발을 또 구르는 느낌이 없다. |
| N3 분필 줍기<br>`chalk-pickup.wav` · 12,044 B | [Anthousai · 398491](https://freesound.org/people/Anthousai/sounds/398491/) | CC0 | [`398491_5923045-hq.mp3`](https://cdn.freesound.org/previews/398/398491_5923045-hq.mp3) · 151,200 B | 0.432–0.613 · 0.725배속 → 0.25초 | −6.48 | 첫 톡 뒤 가루가 쓸리는 부분만 남겼다. `chalk-hit`처럼 바닥에 여러 번 튀지 않는다. |
| N4 분필 던지기<br>`chalk-throw.wav` · 14,444 B | [FartCTO · 789840](https://freesound.org/people/FartCTO/sounds/789840/) | CC0 | [`789840_16960853-hq.mp3`](https://cdn.freesound.org/previews/789/789840_16960853-hq.mp3) · 14,976 B | 0.057–0.504 · 1.49배속 → 0.30초 | −15.10 | 저음을 덜고 빠르게 재생하면 가볍게 공기만 가른다. 뒤에 이어지는 `chalk-hit`의 첫 타격이 묻히지 않는다. |
| N5 다이얼<br>`dial-tick-1.wav` · 4,844 B<br>`dial-tick-2.wav` · 4,844 B<br>`dial-tick-3.wav` · 4,844 B | [hmilleo · 412546](https://freesound.org/people/hmilleo/sounds/412546/) | CC0 | [`412546_3482955-hq.mp3`](https://cdn.freesound.org/previews/412/412546_3482955-hq.mp3) · 167,619 B | 0.954부터 0.964 / 1 / 1.041배속 · 각 0.10초 | −5.93 / −5.69 / −5.32 | 카메라 다이얼의 얇은 한 칸을 반음 이내로 낮추고 높였다. 연달아 돌려도 `key`의 긴 금속 떨림과 구별된다. |
| N6 자물쇠 열기<br>`lock-open.wav` · 19,244 B | [NachtmahrTV · 553258](https://freesound.org/people/NachtmahrTV/sounds/553258/) | CC0 | [`553258_5620304-hq.mp3`](https://cdn.freesound.org/previews/553/553258_5620304-hq.mp3) · 128,166 B | 2.997–3.397 → 0.40초 | −9.04 | 작은 금속 마찰 다음에 걸쇠가 한 번 크게 풀린다. 다이얼보다 두껍고 `locker-open`의 문짝 울림보다 짧다. |
| N9 물티슈<br>`wipe.wav` · 28,844 B | [polyn · 540972](https://freesound.org/people/polyn/sounds/540972/) | CC0 | [`540972_11651516-hq.mp3`](https://cdn.freesound.org/previews/540/540972_11651516-hq.mp3) · 116,776 B | 0.079–0.339 / 0.908–1.190 · 두 번째는 0.303초에 시작 → 0.60초 | −14.48 | 높은 마찰음을 누르고 두 번째 획을 조금 작게 했다. `paper`의 각진 구김과 다른 부드러운 왕복 동작이 들린다. |
| N10 방송 마이크<br>`mic-click.wav` · 14,444 B | [cb9382 · 869755](https://freesound.org/people/cb9382/sounds/869755/)<br>[carroll27 · 151903](https://freesound.org/people/carroll27/sounds/151903/) | CC0 | [`869755_19181807-hq.mp3`](https://cdn.freesound.org/previews/869/869755_19181807-hq.mp3) · 12,768 B<br>[`151903_2094213-hq.mp3`](https://cdn.freesound.org/previews/151/151903_2094213-hq.mp3) · 45,792 B | 팝 0.207–0.297 + 잡음 0.517–0.797을 0.020초 뒤에 겹침 → 0.30초 | −12.10 | 마이크 단자의 낮은 퍽 뒤로 라디오 잡음이 짧게 사라진다. `bell` 앞에서 음성이나 긴 지직거림이 남지 않는다. |

### 제외한 후보

| 동작 | 게시자 · 작품 번호 | 라이선스 | 입력 파일 · 크기 | 제외 이유 |
|---|---|---|---|---|
| N1 | [MasterSuite · 667392](https://freesound.org/people/MasterSuite/sounds/667392/) | CC0 | [`667392_14357477-hq.mp3`](https://cdn.freesound.org/previews/667/667392_14357477-hq.mp3) · 13,673 B | 손잡이가 높게 한 번 튄다. 레일에 걸려 되밀리는 두 번째 충격이 약하다. |
| N2 | [SpliceSound · 170506](https://freesound.org/people/SpliceSound/sounds/170506/) | CC0 | [`170506_1480854-hq.mp3`](https://cdn.freesound.org/previews/170/170506_1480854-hq.mp3) · 522,720 B | 타일을 딛는 두 타격이 또렷해 연속 걸음처럼 들린다. |
| N3 | [Soundscape_Leuphana · 210294](https://freesound.org/people/Soundscape_Leuphana/sounds/210294/) | CC0 | [`210294_3844637-hq.mp3`](https://cdn.freesound.org/previews/210/210294_3844637-hq.mp3) · 30,634 B | 탁자에서 빠르게 튀어 낙하음과 헷갈린다. |
| N4 | [ironcross32 · 582896](https://freesound.org/people/ironcross32/sounds/582896/) | CC0 | [`582896_5965684-hq.mp3`](https://cdn.freesound.org/previews/582/582896_5965684-hq.mp3) · 17,520 B | 끝에 음높이가 꺾이는 전자음이 남는다. |
| N4 | [Evan_McLoud · 850166](https://freesound.org/people/Evan_McLoud/sounds/850166/) | CC0 | [`850166_3552348-hq.mp3`](https://cdn.freesound.org/previews/850/850166_3552348-hq.mp3) · 9,264 B | 대나무의 속 빈 퍽 소리가 분필이 부딪히는 소리처럼 들린다. |
| N5 | [el_boss · 643563](https://freesound.org/people/el_boss/sounds/643563/) | CC0 | [`643563_9129912-hq.mp3`](https://cdn.freesound.org/previews/643/643563_9129912-hq.mp3) · 176,204 B | 손끝으로 누르는 낮은 탁 소리가 커서 여러 칸 돌리면 버튼을 누르는 듯하다. |
| N6 | [Rudmer_Rotteveel · 536414](https://freesound.org/people/Rudmer_Rotteveel/sounds/536414/) | CC0 | [`536414_4921277-hq.mp3`](https://cdn.freesound.org/previews/536/536414_4921277-hq.mp3) · 8,245 B | 짧은 딱 한 번이라 다이얼 한 칸과 비슷하다. |
| N6 | [JPolito · 391704](https://freesound.org/people/JPolito/sounds/391704/) | CC0 | [`391704_149792-hq.mp3`](https://cdn.freesound.org/previews/391/391704_149792-hq.mp3) · 15,168 B | 쇠가 여러 번 맞닿아 풀림보다 잠긴 채 흔드는 동작에 가깝다. |
| N9 | [o_ciz · 475440](https://freesound.org/people/o_ciz/sounds/475440/) | CC0 | [`475440_7009965-hq.mp3`](https://cdn.freesound.org/previews/475/475440_7009965-hq.mp3) · 353,856 B | 두꺼운 천이 넓게 펄럭여 얼굴을 가볍게 닦는 동작보다 크다. |
| N10 | [AnLorenzo · 341342](https://freesound.org/people/AnLorenzo/sounds/341342/) | CC0 | [`341342_2180480-hq.mp3`](https://cdn.freesound.org/previews/341/341342_2180480-hq.mp3) · 25,872 B | 저음이 여러 번 울렁여 스위치를 켜기보다 마이크를 문지르는 것처럼 들린다. |

## H-31

**결과** — 심장 한 박과 은신처 걸쇠 후보를 각각 3개씩 듣고 1개씩 골랐다. 시험 WAV 2개(44,248 B)는 `C:\Users\LIM\sehwa-sound-src\h31\trial\`에 저장했다. 게임 연결은 T3-70b에서 진행한다.

- 2026-12-13에 Freesound 작품 6개의 배포 페이지에서 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)과 상업적 복제·수정·배포 허용 문구를 확인했다. 표기 의무가 없고 작품 설명에 재배포·AI 학습을 제한하는 조건이 없었다. 로그인 없이 각 페이지가 공개한 HQ MP3만 받았다.
- `h31\fs-작품번호\`의 MP3 6개(1,016,933 B)와 시험 WAV를 합쳐 **1,061,181 B**다. 아래 구간은 MP3 기준이다. 앞뒤 무음을 자르고 양끝을 짧게 감쇠한 뒤 모노 24 kHz, 16비트 PCM으로 저장했다. 피크는 저장한 WAV에서 측정했다.

### 채택한 소리

| 동작 · 시험본 | 게시자 · 작품 번호 | 라이선스 | 입력 파일 · 크기 | 구간 → 길이 | 피크(dBFS) | 청취 판단 |
|---|---|---|---|---|---:|---|
| 심장 한 박<br>`heart-beat.wav` · 19,244 B | [Bpianoholic · 493132](https://freesound.org/people/Bpianoholic/sounds/493132/) | CC0 | [`493132_8342372-hq.mp3`](https://cdn.freesound.org/previews/493/493132_8342372-hq.mp3) · 76,800 B | 0.220–0.620 → 0.40초 | −12.90 | 마이크 가까이에서 친 손뼉으로 만든 소리다. 낮고 둥근 첫 울림이 나고 약 0.22초 뒤에 작은 울림이 따라온다. 분당 120회에서도 다음 박까지 0.10초가 비어 두 박이 한 묶음으로 들린다. |
| 은신처 걸쇠<br>`hide-latch.wav` · 25,004 B | [wlabarron · 509112](https://freesound.org/people/wlabarron/sounds/509112/) | CC0 | [`509112_3782735-hq.mp3`](https://cdn.freesound.org/previews/509/509112_3782735-hq.mp3) · 43,680 B | 0.148–0.668 → 0.52초 | −12.13 | 찬장의 자석 걸쇠가 풀리며 짧게 달칵하고 문짝이 낮게 울린다. 닫는 소리를 빼고 저역 잡음과 날카로운 고음을 줄였다. 문이 열리는 1.5초 중 뒤쪽은 조용히 남아 빛이 들어오는 순간을 살린다. |

심장 소리는 분당 60·90·120회(음량 0.3·0.65·1.0)로 반복해 들었다. 걸쇠는 `slide`·`rail`·`lock-open`과 이어 듣고, 저장한 두 시험본을 분당 120회에서 겹쳐 들었다. 걸쇠의 첫 금속음과 뒤따르는 낮은 박동이 구분된다.

### 제외한 후보

| 동작 | 게시자 · 작품 번호 | 라이선스 | 입력 파일 · 크기 | 제외 이유 |
|---|---|---|---|---|
| 심장 한 박 | [Ultra-Edward · 790471](https://freesound.org/people/Ultra-Edward/sounds/790471/) | CC0 | [`790471_16786392-hq.mp3`](https://cdn.freesound.org/previews/790/790471_16786392-hq.mp3) · 75,864 B | 마이크를 톡톡 건드리는 두 타격이 비슷한 세기로 튀어 손끝으로 두드리는 느낌이 강하다. |
| 심장 한 박 | [Kevinflo · 91257](https://freesound.org/people/Kevinflo/sounds/91257/) | CC0 | [`91257_727342-hq.mp3`](https://cdn.freesound.org/previews/91/91257_727342-hq.mp3) · 450,262 B | 통 뚜껑과 큰북의 속 빈 울림이 길게 남아 두 번째 쿵이 북을 치는 소리처럼 들린다. |
| 은신처 걸쇠 | [timonunderwater · 532787](https://freesound.org/people/timonunderwater/sounds/532787/) | CC0 | [`532787_4682347-hq.mp3`](https://cdn.freesound.org/previews/532/532787_4682347-hq.mp3) · 223,447 B | 학교 문이 묵직하게 부딪히고 경첩이 높게 삐걱거려 작은 칸 문을 여는 장면에 과하다. |
| 은신처 걸쇠 | [SholeColtis · 683414](https://freesound.org/people/SholeColtis/sounds/683414/) | CC0 | [`683414_14670263-hq.mp3`](https://cdn.freesound.org/previews/683/683414_14670263-hq.mp3) · 146,880 B | 앞부분은 바람 같은 저음에 걸쇠가 묻히고 뒤쪽은 짧고 높은 끼익 소리가 두 번 튄다. |

<a id="t5-85"></a>
## T5-85 음악 10곡과 짧은 소리 11개 (12/23)

**음악** — 모두 작곡가 **Komiku**(Loyalty Freak Music)가 archive.org에 직접 올린 앨범이고, 항목마다 `licenseurl`이 CC0 1.0임을 항목 정보(metadata)로 확인했다. 표기 의무는 없지만 남긴다. 받은 후보 79곡(221MB)과 OpenGameArt 후보 30여 곡은 저장소 밖 `C:\Users\LIM\sehwa-sound-src\t585\`에 있다(앨범 BUILD YOUR OWN AUDIO ADVENTURE는 CC-BY 3.0이라 뺐다).
고른 방법: 귀로 듣지 못하므로 음높이 그림·빠르기·조성·타악기 비율·음량 곡선을 재서 장면마다 한 곡씩. 만든 방법: 마디 길이로 정확히 자르고, 끝 화음의 여운을 다음 바퀴 앞에 겹치고, 모노 32 kHz 64 kbps·−21 LUFS(봉우리가 높은 세 곡은 −22~−26)로 맞추고, 반복 곡은 앞뒤에 0.1초씩 이어 붙였다.

| 게임 파일 | 곡 | 앨범(archive.org, CC0) | 쓴 구간 | 길이(초) | B |
|---|---|---|---|---:|---:|
| `bgm-title.mp3` | Tale on the Late (Main Theme) | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 처음부터 44마디(분당 140박), 끝의 정적은 한 박 단위로 맞춤 | 75.4286 | 605,709 |
| `bgm-day.mp3` | Friends, 2018 | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 앞 18.6초(7마디), 11초부터 잦아듦, 반복 없음 | 18.6 | 149,517 |
| `bgm-night1.mp3` | Ambiant Wait | [The Binge Watchers](https://archive.org/details/Komiku-the_binge_watchers) | 첫 음부터 28바퀴(한 바퀴 3.624초), 끝 여운은 앞에 겹침 | 101.481 | 814,221 |
| `bgm-night2.mp3` | Is everything of this is true ? | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 전체 68마디(분당 120박) | 136 | 1,090,413 |
| `bgm-night3.mp3` | Rosa's Theme | [Helice Awesome Dance Adventure !!](https://archive.org/details/Komiku-HeliceAwesomeDanceAdventure) | 전체 32마디(분당 100박) | 76.8 | 616,653 |
| `bgm-last5.mp3` | Get Ready | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 전체 75초(분당 120박) | 75 | 602,253 |
| `bgm-chase.mp3` | Run ! Because ! | [Komiku Animal Summer Music Camp](https://archive.org/details/komiku-animal-summer-music-camp) | 전체 24마디(분당 160박) | 36 | 290,349 |
| `bgm-office.mp3` | Tea with Granma | [Poupi's incredible adventures !](https://archive.org/details/Komiku-Poupis_incredible_adventures) | 전체 28마디(분당 85박) | 79.0588 | 634,797 |
| `bgm-away.mp3` | The road we use to travel when we were kids | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 전체 76마디(분당 130박) | 140.308 | 1,124,685 |
| `bgm-ending.mp3` | Friends, 2068 | [Tale On The Late](https://archive.org/details/Komiku-TaleOnTheLate) | 전체 28마디(분당 90박) | 74.6667 | 599,661 |

**짧은 소리** — Kenney(kenney.nl)가 OpenGameArt에 직접 올린 꾸러미 셋([85 Short music jingles](https://opengameart.org/content/85-short-music-jingles) · [54 Casino sound effects](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips) · [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects), 모두 CC0, 꾸러미 안 license.txt 확인)에서 고르고, 전자음과 물방울은 직접 만들었다. 모노 24 kHz 64 kbps, 소리 나는 구간 RMS −22 dBFS.

| 게임 파일 | 원본 | 길이(초) | B |
|---|---|---:|---:|
| `solve.mp3` | Kenney 85 Short music jingles · jingles_PIZZA02 | 0.858 | 7,533 |
| `found.mp3` | Kenney 85 Short music jingles · jingles_PIZZA16 | 0.418 | 4,077 |
| `freed.mp3` | Kenney 85 Short music jingles · jingles_PIZZA10 | 0.748 | 6,765 |
| `piece.mp3` | Kenney 85 Short music jingles · jingles_PIZZA02 + 16 (이어 붙임) | 1.178 | 10,221 |
| `card-pick.mp3` | Kenney 54 Casino sound effects · card-slide-4 | 0.221 | 2,541 |
| `card-put.mp3` | Kenney 54 Casino sound effects · card-place-1 | 0.178 | 2,157 |
| `safe-open.mp3` | Kenney 50 RPG sound effects · metalLatch + doorOpen_1 | 1.011 | 8,877 |
| `beep.mp3` | 직접 만듦 (사인 합성) | 0.085 | 1,389 |
| `beep-ok.mp3` | 직접 만듦 (사인 합성) | 0.31 | 3,117 |
| `beep-no.mp3` | 직접 만듦 (사인 합성) | 0.345 | 3,501 |
| `drop.mp3` | 직접 만듦 (사인 합성) | 0.24 | 2,541 |

**물러난 파일** — `wait`·`night`·`home`(H-24a)은 새 음악으로 바꾸며 게임에서 뺐다(저장소 밖 `t585\retired\`).
