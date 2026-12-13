# 수업 전 점검 (T3-60). 미니PC의 서버 clone 에서:  powershell -ExecutionPolicy Bypass -File server\scripts\check.ps1
# 서버·터널 관리 프로그램과 감시 작업, 로컬 서버 응답, 터널 주소 응답, Pages 의 config.json 주소가 같은지, 학생 입장 응답까지 보고
# 마지막 줄에 OK/문제를 한국어 한 줄로 낸다. 종료 코드 0 = OK, 1 = 문제. 아무것도 바꾸지 않는다(학생 입장은 빈 이름으로 물어서
# 서버가 '이름 오류'로 답하는지만 본다 — 수업 방에 아무도 들어가지 않는다).
# -PagesUrl https://<계정>.github.io/<저장소>/ : Pages 주소(생략하면 git origin 에서 만든다).
# 이 파일은 한국어 출력 때문에 UTF-8(BOM) 으로 저장한다.
param([string]$PagesUrl)
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'common.ps1')
$problems = New-Object System.Collections.Generic.List[string]
function Report([bool]$ok, [string]$what, [string]$problem) {
  if ($ok) { Write-Output "  [OK] $what" } else { Write-Output "  [!!] $what"; $problems.Add($problem) }
}

# 1. 관리 프로그램·감시 작업
Report (Test-Keeper 'server') '서버 관리 프로그램 실행 중' '서버 관리 프로그램 꺼짐(5분 안에 감시가 켬, 급하면 Start-ScheduledTask SehwaEscape-server)'
Report (Test-Keeper 'tunnel') '터널 관리 프로그램 실행 중' '터널 관리 프로그램 꺼짐(5분 안에 감시가 켬, 급하면 Start-ScheduledTask SehwaEscape-tunnel)'
$wd = Get-ScheduledTask -TaskName 'SehwaEscape-watchdog' -ErrorAction SilentlyContinue
Report ($null -ne $wd -and $wd.State -ne 'Disabled') '감시 작업(5분마다) 등록됨' '감시 작업 없음(install-tasks.ps1 다시 실행)'

# 2. 로컬 서버
$port = Get-ServerPort
$code = Get-HttpStatus "http://127.0.0.1:$port/" 10
Report ($code -eq 426) "로컬 서버 응답 (localhost:$port -> $code)" "로컬 서버가 응답하지 않음(logs/server-날짜.log 확인)"

# 3. 터널 주소 = 로컬 config.json, 터널 응답
$live = Get-LiveTunnelUrl $root
$local = Get-ConfigUrl (Join-Path $root 'client\public\config.json')
Report ($null -ne $live -and $null -ne (Get-TunnelProcess $root)) "터널 실행 중 ($live)" '터널(cloudflared)이 돌지 않음'
Report ($live -and $local -eq $live) '로컬 config.json = 터널 주소' "로컬 config.json($local)이 터널 주소와 다름(감시가 5분 안에 다시 올림)"
$tcode = if ($live) { Get-HttpStatus ($live -replace '^wss://', 'https://') 15 } else { 0 }
Report ($tcode -eq 426) "터널 주소 응답 (-> $tcode)" "터널 주소가 응답하지 않음(-> $tcode)"

# 4. Pages: 입장 화면과 config.json
if (-not $PagesUrl) {
  $origin = (& git -C $root remote get-url origin 2>$null) | Select-Object -First 1
  if ("$origin" -match 'github\.com[:/]([^/]+)/([^/.]+)') { $PagesUrl = "https://$($Matches[1].ToLower()).github.io/$($Matches[2])/" }
}
if (-not $PagesUrl.EndsWith('/')) { $PagesUrl += '/' }
$pcode = Get-HttpStatus $PagesUrl 15
Report ($pcode -eq 200) "Pages 입장 화면 ($PagesUrl -> $pcode)" "Pages 입장 화면이 열리지 않음(-> $pcode)"
$pagesJson = Get-HttpText ($PagesUrl + 'config.json?t=' + [DateTime]::UtcNow.Ticks) 15
$pagesUrl2 = $null
if ($pagesJson) { try { $pagesUrl2 = ($pagesJson | ConvertFrom-Json).serverUrl } catch { } }
Report ($live -and $pagesUrl2 -eq $live) 'Pages config.json = 터널 주소' "Pages 주소($pagesUrl2)가 터널과 다름(배포 중이면 1~2분 뒤 다시, 계속이면 GitHub Actions 확인)"

# 5. 학생 입장 응답: Pages 가 알려 주는 주소로 접속해 빈 이름 hello -> error badName 이면 정상
$entry = $false
$target = if ($pagesUrl2) { $pagesUrl2 } else { $live }
if ($target) {
  try {
    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $cts = New-Object System.Threading.CancellationTokenSource 10000
    $ws.ConnectAsync([Uri]$target, $cts.Token).Wait()
    $hello = [Text.Encoding]::UTF8.GetBytes('{"t":"hello","name":"","role":"student"}')
    $ws.SendAsync((New-Object 'ArraySegment[byte]' -ArgumentList @(, $hello)), [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cts.Token).Wait()
    $buf = New-Object byte[] 65536
    for ($i = 0; $i -lt 5 -and -not $entry; $i++) {
      $r = $ws.ReceiveAsync((New-Object 'ArraySegment[byte]' -ArgumentList @(, $buf)), $cts.Token)
      $r.Wait()
      $text = [Text.Encoding]::UTF8.GetString($buf, 0, $r.Result.Count)
      if ($text -match '"code":"badName"') { $entry = $true }
    }
    $ws.Abort(); $ws.Dispose()
  } catch { }
}
Report $entry '학생 입장 응답 (빈 이름 -> 이름 오류)' '학생 입장 응답 없음(wss 접속 또는 서버 판정 실패)'

# 지금 접속 수: 서버 로그의 마지막 30초 통계
$conns = '?'
$slog = Get-ChildItem (Join-Path $root 'logs') -Filter 'server-*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($slog) {
  $last = Get-Content $slog.FullName -Tail 400 | Where-Object { $_ -like '{"stats"*' } | Select-Object -Last 1
  if ($last -match '"conns":(\d+)') { $conns = $Matches[1] }
}

if ($problems.Count -eq 0) { Write-Output "OK — 서버·터널·Pages 주소가 같고 학생 입장 응답까지 정상 (지금 연결 $($conns)개)"; exit 0 }
Write-Output ("문제 — " + ($problems -join '; '))
exit 1
