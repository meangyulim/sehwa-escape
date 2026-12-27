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
- 굽기 전에 보기: `sculpt.sh 부품:스크립트 …` 다음 `look.sh 이름 부품,부품 F,L S` (F 앞, L·R 비스듬히, S 옆, 소문자는 몸 전체). 한 번에 둘까지만 그린다(메모리).
- 끝나면 `packcheck.py <피규어>` 로 그림이 겹친 데가 없는지 본다.

## 하는 일
`lib.py`(덩어리를 빚는 도구) → `light.py`(삼각형을 줄이고 그림 자리를 편다) → `bake.py`·`comp.py`(색·그늘·잔주름을 그림 두 장으로) → `glb.py`(작은 파일 하나). 다리를 줄이고 전체를 키우는 비율은 `glb.py` 의 `TUCK`.

## 배운 것
- 얼굴은 완성된 카드 그림의 큰 눈 얼굴을 그대로 옮긴다(`lift.py`). 사진에 가깝게 고친 얼굴도, 눈을 가늘게 고친 얼굴도 선생님이 물리셨다.
- 머리는 가는 가닥 여러 올. 화학 선생님은 앞머리만 봉긋하고 바로 옆은 얼굴에 붙는다(`hair.py`, `SIDE=full` 은 옆까지 봉긋한 다른 안).
- 겹친 면이 있으면 블렌더가 몰래 지워 그림 자리가 하나씩 밀린다. 굽기 전에 지운다(`light.py`).
- 게임에서는 달빛 테두리를 거의 끄고 어두운 색을 조금 밝힌다(`client/src/art/teacherDoll.ts loadFigure`). 끄지 않으면 가는 머리결마다 푸른 점이 생긴다.
- 사진과 실명은 이 폴더에 두지 않는다.
