# 배포 (DEPLOY) — T2-3, T2-5a, T3-60 갱신

ARCHITECTURE 8절의 결정 사항. 클라는 GitHub Pages(정적), 서버는 미니PC + Cloudflare 터널(wss).

```
태블릿 ──https──> GitHub Pages (client/dist, config.json의 serverUrl)
       ──wss───> Cloudflare 터널 ──http──> 미니PC localhost:8787 (server, npm run start)
```

## 1. 클라 — GitHub Pages
- 워크플로: `.github/workflows/pages.yml`. `main`에 push하면 `npm ci` → `npm run build`(BASE_PATH = 저장소 이름) → Pages 배포.
- 처음 한 번(선생님): GitHub 저장소 Settings → Pages → Source를 **GitHub Actions**로.
- 서버 주소는 `client/public/config.json`의 `serverUrl` 하나뿐이다(코드에 주소를 쓰지 않는다). 저장소 기본값은 로컬 개발용 `ws://localhost:8787`.

## 2. 서버 — 미니PC (Windows)
1. Node.js(.nvmrc 없음, Pages와 같은 26 이상)와 git을 설치하고 저장소를 **서버 전용으로 따로 clone**한다(터널 B 방식이 이 clone에서 config.json을 커밋·푸시한다). `npm ci`.
2. 교사 PIN을 사용자 환경변수로 둔다(코드·config.json 금지):
   `[Environment]::SetEnvironmentVariable('TEACHER_PIN', '<숫자>', 'User')`
   포트를 바꾸려면 `PORT`도 같은 방법으로(기본 8787).
3. cloudflared 설치: `winget install --id Cloudflare.cloudflared`
4. 자동 시작 등록(한 번): `powershell -ExecutionPolicy Bypass -File server\scripts\install-tasks.ps1`
   - 로그온 때 `SehwaEscape-server`(`start-server.ps1`: `npm run start`, 꺼지면 5초 뒤 다시)와 `SehwaEscape-tunnel`(`start-tunnel.ps1`)이 숨은 창으로 뜬다.
   - 두 스크립트는 한 번에 하나만 돈다(이름 있는 뮤텍스). 손으로 한 번 더 실행해도 로그에 'already running'만 남기고 끝난다. 포트(8787)를 이미 다른 것이 쓰고 있으면 서버 스크립트는 30초마다 다시 확인한다(꺼진 줄 알고 계속 재시작하지 않는다).
   - `TEACHER_PIN`·`PORT` 사용자 환경변수는 서버를 (재)시작할 때마다 다시 읽는다. PIN을 바꾸면 서버가 다음에 재시작할 때부터 적용된다.
   - 미니PC가 재부팅 뒤 스스로 로그온하도록 Windows 자동 로그온을 켜고, 절전은 끈다(`powercfg /change standby-timeout-ac 0`).
   - **꺼짐 방지(T3-60)**: 두 관리 프로그램은 Ctrl+C·Ctrl+Break를 무시하고, 서버(node)와 cloudflared는 각자 따로 숨은 콘솔에서 돈다. 12/13에 두 관리 프로그램이 꺼진 원인은 다른 프로그램(에이전트 셸 등)이 node를 끄려고 그 콘솔에 Ctrl+C를 보낸 것으로 본다 — 같은 콘솔의 관리 프로그램까지 함께 꺼졌다(재현 확인). 이제 그런 Ctrl+C는 node만 끄고 관리 프로그램이 5초 뒤 다시 켠다.
   - **감시 작업 `SehwaEscape-watchdog`**(`watchdog.ps1`, 로그온 1분 뒤부터 5분마다, 창 없이): 관리 프로그램이 없으면 예약 작업을 다시 시작, `localhost:8787`이 두 번 연속 응답이 없으면 그 node를 끔(관리 프로그램이 다시 켬), 터널 주소가 두 번 연속 426이 아니면 cloudflared를 끔(새 주소로 다시 뜨고 올림), 임시 주소가 config.json과 다르면(올리기 실패) 다시 올림. 한 일은 `logs/watchdog-날짜.log`에 한 줄씩. 예약 작업의 '실패하면 다시 시작'은 실행 자체가 실패할 때만 동작해서(스크립트가 끝난 것은 성공으로 침) 이 감시가 대신한다.
   - 스크립트를 바꾼 뒤: 서버 clone에서 `git pull` → `install-tasks.ps1` 다시 실행(관리자 권한 불필요) → 접속 0명일 때 두 관리 프로그램을 끄면 감시가 5분 안에 새 스크립트로 켠다.
   - 해제: `Unregister-ScheduledTask -TaskName SehwaEscape-server,SehwaEscape-tunnel,SehwaEscape-watchdog -Confirm:$false`
5. 로그: 저장소 `logs/`(gitignore). `server-날짜.log`에 30초마다 틱 통계(`tickAvgMs`·`tickMaxMs`·`tickIoAvgMs`(틱 끝 소켓 쓰기 몫)·`heapMB`)가 찍힌다. 14일 지난 `server-*.log`·`tunnel-*.log`는 스크립트가 지운다.
6. 서버가 스스로 지키는 것(T2-5a): 10초마다 ping을 보내 응답 없는 연결(태블릿 잠금·와이파이 이탈)은 끊고 그 학생을 '졸음'으로(잡히지 않음), 보내지 못한 데이터가 1MB 넘게 쌓인 연결도 끊는다(학생 탭은 token으로 다시 붙는다). 끝난 방은 10분 뒤 남은 탭을 닫고 정리한다. 방은 서버 전체 20개까지. 교사 PIN은 한 IP에서 1분에 5번, 서버 전체에서 1분에 20번 틀리면 1분 동안 잠긴다(잠긴 동안은 맞는 PIN도 거부, 이미 들어와 있는 교사 탭의 자동 재접속은 영향 없음). 터널로 들어온 연결은 `CF-Connecting-IP`로 IP를 본다.

## 3. 터널 — 두 방식 (T2-3 결정)
**A. 고정 주소(권장, 도메인이 있을 때).** Cloudflare에 도메인을 연결하고 이름 있는 터널을 만든다.
```
cloudflared tunnel login
cloudflared tunnel create sehwa
cloudflared tunnel route dns sehwa game.<도메인>
```
`%USERPROFILE%\.cloudflared\config.yml`에 `tunnel: sehwa`, `credentials-file: …\<id>.json`, `ingress: [{hostname: game.<도메인>, service: http://localhost:8787}, {service: http_status:404}]`.
사용자 환경변수 `TUNNEL_NAME=sehwa`를 두면 `start-tunnel.ps1`이 `cloudflared tunnel run sehwa`를 돌린다. `config.json`은 한 번만 `wss://game.<도메인>`으로 바꿔 커밋한다.

**A-2. 고정 주소, 도메인 없이(T5-148, 지금 쓰는 방식).** 무료 Cloudflare 계정 하나로 된다. 주소는 `config.json`에 있고 바뀌지 않는다.
- 길: 학생 기기 → `*.workers.dev`의 Worker → Workers VPC 서비스(`localhost:8787`) → 이름 있는 터널 → 이 PC의 서버. Worker 코드는 한 줄이다: `export default { async fetch(request, env) { return env.GAME.fetch('http://localhost:8787/', request); } };`
- 이 PC: 터널 열쇠는 `%USERPROFILE%\.cloudflared\<이름>-tunnel-key`(본인만 읽기, 저장소·대화에 넣지 않는다), 사용자 환경변수 `TUNNEL_NAME=<이름>`. `start-tunnel.ps1`이 이 파일이 있으면 `--token-file`로 돌린다.
- 터널을 껐다 켜도 주소가 같아 Pages를 다시 올리지 않는다. 임시 주소로 돌아가려면 `TUNNEL_NAME`을 지우고 터널 관리 프로그램을 다시 시작한다(새 주소가 열리기까지 15분까지 걸린다).
- 다른 프로그램도 같은 계정에 `<프로그램>.<계정 이름>.workers.dev`로 더할 수 있다. 계정 이름을 바꾸면 그 아래 주소가 모두 바로 바뀌고 옛 주소는 멈춘다: `config.json`을 고쳐 올린다. 새 이름의 인증서가 나오기까지 몇 분 걸린다.
- 조심: Workers VPC는 12/30 기준 시험 운영(베타)이라 무료다. 무료 Worker는 하루 요청 10만 번(접속 한 번 = 요청 한 번).

**B. 임시 주소(도메인 없음, `TUNNEL_NAME`이 없을 때).** `TUNNEL_NAME`이 없으면 quick tunnel(`*.trycloudflare.com`)을 쓴다. 주소가 시작할 때마다 바뀌므로 `start-tunnel.ps1`이
1) cloudflared 로그에서 `https://….trycloudflare.com`을 읽고 2) 먼저 `fetch`·`pull --rebase`로 원격을 받은 뒤 3) `client/public/config.json`을 `wss://…`로 바꿔 그 파일만 commit·push 한다 → Pages가 1~2분 뒤 새 주소로 다시 배포된다.
- 받을 때 충돌하면(미니PC에 안 올라간 옛 config.json 커밋 등) 리베이스를 취소하고 **원격을 그대로 따른다**(`reset --keep @{u}`, 미니PC의 옛 config 커밋은 버림) → 새 주소를 다시 써서 올린다. 남아 있던 리베이스는 시작할 때 취소한다. push가 경합으로 거절되면 다시 받아서 3번까지. 모든 git 명령과 종료 코드는 `logs/tunnel-날짜.log`에 남는다.
- 숨은 창에서 git이 비밀번호 창을 띄우고 멈추지 않게 `GIT_TERMINAL_PROMPT=0`·`GCM_INTERACTIVE=never`로 돈다. 자격 증명이 만료되면 push가 실패로 기록되고 터널은 계속 돈다(그때는 미니PC에서 한 번 `git push`로 다시 로그인).
- 스크립트가 죽어 남은 cloudflared(`logs/cloudflared.pid`)는 다음 시작 때 끄고 새로 띄운다.
- 주소를 손으로 한 번만 올리기: `powershell -File server\scripts\start-tunnel.ps1 -SetUrl wss://<주소>`
- 미니PC의 git이 push할 수 있어야 한다(GitHub 로그인 또는 이 저장소 전용 토큰을 git 자격 증명 관리자에 저장 — 토큰을 파일에 쓰지 않는다).
- 수업 직전에 미니PC를 재시작했다면 Pages 배포가 끝났는지(Actions 탭 초록색) 확인하고 들어간다.
- push 없이 시험만: `powershell -File server\scripts\start-tunnel.ps1 -NoPush [-Minutes 30]` — 시험 복사본은 진짜 관리 프로그램과 다른 뮤텍스·pid·로그(`*-test`)를 써서 상시 터널을 막지 않고, cloudflared를 다시 띄우지 않으며 `-Minutes`(기본 30분) 뒤 스스로 끝난다(T3-15).
- 올릴 때 비교 대상은 작업 트리가 아니라 원격(`@{u}` = origin/main)의 config.json이다. commit이 실패하면(user.email 없음 등) config.json을 HEAD로 되돌리고 `-SetUrl`은 종료 코드 1로 끝난다 → 다음 시도·watchdog이 다시 올린다. 이미 하나가 돌고 있어 나갈 때는 쥔 프로세스(pid·명령줄)를 로그에 남긴다.

## 4. 확인 순서 (⛳ 선생님)
1. 미니PC `logs/server-*.log`에 `listening 8787`, `logs/tunnel-*.log`에 터널 주소.
2. 휴대폰 데이터(학교 밖 망)로 Pages 주소 접속 → 교사 화면에서 방 만들기 → 다른 기기 2대가 방 코드로 입장 → 시작 → 교무부장님에게 쫓기는지.
3. 학교 와이파이 + 학교 태블릿 3대로 같은 시험. `*.trycloudflare.com`이나 wss가 막히면 5절.
4. 수업 날에는 7절 점검 스크립트 한 번(OK가 나오면 들어간다).

## 5. 비상: 교실 노트북 서버
학교망이 터널을 막으면 같은 서버를 교실 노트북에서 돌린다: `npm ci` → `TEACHER_PIN` 설정 → `npm run start`. 학생 기기는 같은 와이파이에서 `ws://<노트북 IP>:8787`로 붙는다(방화벽에서 8787 인바운드 허용).
- Pages(https)에서는 브라우저가 `ws://`(평문) 연결을 막는다. 이때는 노트북에서 클라도 띄운다: `npm run dev -w client`(Vite `host: true`, 5173) → 학생은 `http://<노트북 IP>:5173`, 노트북의 `client/public/config.json`을 `ws://<노트북 IP>:8787`로.
- 교사 화면에서 serverUrl을 직접 입력하는 칸(ARCHITECTURE 8절)은 ui/ 담당 몫으로 남아 있다(HANDOFF 대상).

## 6. Linux 미니PC라면
`pm2 start "npm run start" --name sehwa --cwd <저장소>` + `pm2 save` + `pm2 startup`, 터널은 `cloudflared service install`(A 방식). B 방식 스크립트는 PowerShell 전용이다.

## 7. 수업 전 점검 (T3-60)
미니PC 서버 clone에서 `powershell -ExecutionPolicy Bypass -File server\scripts\check.ps1` 한 번이면 된다. 관리 프로그램 두 개와 감시 작업, 로컬 서버(426), 터널 주소 응답(426), 로컬 config.json·Pages의 config.json이 지금 터널 주소와 같은지, Pages 입장 화면(200), Pages가 알려 주는 주소로 학생 입장(빈 이름 hello → '이름 오류' 답)까지 보고 마지막 줄에 한국어 한 줄을 낸다. 아무것도 바꾸지 않고 수업 방에 아무도 넣지 않는다. 종료 코드 0 = OK.
```
  [OK] 서버 관리 프로그램 실행 중
  ...
  [OK] 학생 입장 응답 (빈 이름 -> 이름 오류)
OK — 서버·터널·Pages 주소가 같고 학생 입장 응답까지 정상 (지금 연결 0개)
```
문제가 있으면 마지막 줄이 `문제 — <무엇>(<할 일>)`이 된다. 미니PC를 막 재시작했거나 터널이 새 주소를 받은 직후에는 Pages 배포 1~2분 동안 'Pages 주소가 터널과 다름'이 나올 수 있다.
