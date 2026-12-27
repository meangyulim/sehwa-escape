# 숨은 선생님 피규어 빚기 (T5-140)

게임에 들어가는 `client/public/models/teachers/{chem,pe,geo}.glb` 를 블렌더 스크립트로 다시 만드는 곳. 게임은 이 폴더를 쓰지 않는다.

## 차례
블렌더 5.3 이상(설치 없는 판이면 된다)의 자리를 `BLENDER` 에 적고 Git Bash 에서 돌린다. 파이썬은 numpy 와 Pillow 만 쓴다.

```bash
export BLENDER=/c/…/blender.exe
FIG=pe LITE=.75 bash make.sh "head:body hair:body arms:body shirt:body shorts:body legs:body shoes:body ball:body" 1024
FIG=pe python glb.py pe.glb        # 이 폴더에 나온다. 확인한 뒤 client/public/models/teachers/ 로 옮긴다
```

| 피규어 | 부품:스크립트 |
|---|---|
| chem | `head:body knit:body coat:body pants:body shoes:body hands:body flask:body hair:hair fringe:hair yeti:pets hachi:pets daisy:pets` (앞에 `LITE=.8`) |
| pe | `head:body hair:body arms:body shirt:body shorts:body legs:body shoes:body ball:body` (앞에 `LITE=.75`) |
| geo | `head:body sweater:body skirt:body legs:body hands:body hat:hat hair:hat globe:props bread:props case:props` |

- 한 부품만 고칠 때: 그 부품만 적는다. 이미 빚은 부품을 다시 줄이기만 하면 `부품:-`.
- 굽기 전에 보기: `sculpt.sh 부품:스크립트 …` 다음 `look.sh 이름 부품,부품 F,L S` (F 앞, L·R 비스듬히, S 옆, Q 뒤 비스듬히, W 위, C 정수리, 소문자는 몸 전체). 한 번에 둘까지만 그린다(메모리).
- 끝나면 `packcheck.py <피규어>` 로 그림이 겹친 데가 없는지 본다.

## 실제 피규어로 만들 원본 뽑기
부품을 다 빚은 다음(`sculpt.sh`), 개발 서버가 켜진 채로 `node stand.mjs`(받침과 이름표를 게임에서 가져온다, 한 번만) → `FIG=pe $BLENDER -b --factory-startup --python export.py -- 나갈폴더 100`(높이 mm). 부품이 나뉜 `.blend`, 색이 든 `.glb` 가 나온다. `solid.py -- 파일.blend 파일.stl` 은 모든 부품을 0.1mm 눈금으로 자라 붙여 구멍 없는 한 덩어리로 만든다(출력용, mm). `touch.py -- 파일.blend` 는 아무 데도 닿지 않는 조각을 찾는다(발과 소품은 받침에 0.4mm 박아 둔다). `proof.py -- 파일 그림.png` 은 나온 파일을 새로 열어 그려 본다. 얼굴 그림은 점 색으로 옮겨 가므로 stl 에는 보이지 않는다.

## 하는 일
`lib.py`(덩어리를 빚는 도구) → `light.py`(삼각형을 줄이고 그림 자리를 편다) → `bake.py`·`comp.py`(색·그늘·잔주름을 그림 두 장으로) → `glb.py`(작은 파일 하나). 다리를 줄이고 전체를 키우는 비율은 `glb.py` 의 `TUCK`.

## 배운 것
- 얼굴은 완성된 카드 그림의 큰 눈 얼굴을 그대로 옮긴다(`lift.py`). 사진에 가깝게 고친 얼굴도, 눈을 가늘게 고친 얼굴도 선생님이 물리셨다.
- 머리는 가는 가닥 여러 올. 화학 선생님은 앞머리만 봉긋하고 바로 옆은 얼굴에 붙는다(`hair.py`, `SIDE=full` 은 옆까지 봉긋한 다른 안).
- 체육 선생님 머리는 귀 너비 정도의 투블록이다. 정수리 가르마 양쪽이 솟았다가 휘어 내려오고 끝이 살짝 돈다. 좌우는 같게 둔다(12/27 선생님: 펑퍼짐하지 않게, 사실적인 비대칭은 말고, 너무 곧지 않게, 가르마와 적당한 볼륨은 살려서, 뒷머리도 조금 봉긋하게). 양쪽 가닥의 뿌리는 가운데를 조금 넘겨 겹쳐야 정수리에 틈이 생기지 않는다.
- 겹친 면이 있으면 블렌더가 몰래 지워 그림 자리가 하나씩 밀린다. 굽기 전에 지운다(`light.py`).
- 게임에서는 달빛 테두리를 거의 끄고 어두운 색을 조금 밝힌다(`client/src/art/teacherDoll.ts loadFigure`). 끄지 않으면 가는 머리결마다 푸른 점이 생긴다.
- 사진과 실명은 이 폴더에 두지 않는다.
