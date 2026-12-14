// T5-33 층 전환 멈춤 시험. 실제 월드(?mode=proto&world=1)에서 계단실에 서 있다가 층을 바꾸는 흐름을 되풀이하고,
// 그동안의 가장 긴 프레임(멈춤)과 층 전환 순간 setFloor 동기 시간·힙을 잰다.
//   npx tsx tools/floor-switch-check.ts [--throttle 4] [--port 5173] [--limit 300] [--rounds 2]
// - 처음 8초는 교실에서 계단까지 걷는 시간 어림. 순서: 3F 동쪽 계단실 → 4F → 5F → 4F → 3F → 2F → 1F → 2F → 3F 를 rounds 번 (위·아래 이웃을 미리 짓는 시간을 주려고 층마다 계단실에 2초 선다)
// - 통과 기준(리허설, P-29): 전체 구간 가장 긴 프레임 ≤ limit ms(기본 300). 실패면 exit 1.
// - 힙은 GC 뒤 값. 3층만 남기므로 같은 층 묶음으로 돌아오면 비슷해야 한다(누적 없음)
// - dev 서버가 없으면 띄우고 PID 로만 끈다(공용 5173 은 켜져 있으면 그대로 쓴다, 끄지 않는다).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const THROTTLE = Number(arg('throttle', '1'));
const LIMIT = Number(arg('limit', '300'));
const base = `http://localhost:${arg('port', '5173')}/`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); dev = null; } }
process.on('exit', stopDev);
if (!(await isUp(base))) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200); }

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars', '--enable-precise-memory-info'] });
const errs: string[] = [];
let fail = false;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (er) => errs.push(er.message));
  await page.goto(`${base}?mode=proto&world=1&chaser=0&floor=3F&x=16.4&z=-0.8&yaw=0`, { waitUntil: 'load' });
  await page.waitForFunction('window.__player && window.__player.world', undefined, { timeout: 90_000 });
  await sleep(3000);
  const cdp = await page.context().newCDPSession(page);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  // 프레임 간격 기록(rAF)
  await page.evaluate(`(() => { const w = window; w.__fr = []; let last = performance.now(); const loop = (t) => { w.__fr.push([t, t - last]); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); })()`);
  const ROUNDS = Number(arg('rounds', '2'));
  const seq = Array.from({ length: ROUNDS }, () => ['4F', '5F', '4F', '3F', '2F', '1F', '2F', '3F']).flat();
  const rows: string[] = [];
  let worst = 0;
  // 게임 시작 뒤 첫 계단까지 걷는 시간 어림(교실 → 복도 → 계단실)
  await sleep(8000);
  const ORDER = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];
  let cur = '3F';
  for (const f of seq) {
    // 그 층으로 가는 계단 한가운데(동쪽 계단: 서쪽 절반 = 오르는 계단, 동쪽 절반 = 내려가는 계단)에 세워 두고 기다린 뒤 층을 바꾼다
    const x = ORDER.indexOf(f) > ORDER.indexOf(cur) ? 14.8 : 16.4;
    await page.evaluate(`(() => { const p = window.__player; p.pc.setFloor(p.pc.floorId, { x: ${x}, z: -4.0 }); })()`);
    await page.evaluate(`window.__fr.length = 0`);
    await sleep(2000);   // 계단실에 서 있는 동안(미리 짓기가 여기서 돈다)
    const r = await page.evaluate(`(() => { const p = window.__player, t0 = performance.now();
      p.pc.setFloor('${f}', { x: ${x}, z: -4.0 }); p.world.setFloor('${f}');
      return { sync: performance.now() - t0, t0 }; })()`) as { sync: number; t0: number };
    await sleep(1500);
    await cdp.send('HeapProfiler.collectGarbage');   // 힙은 GC 뒤에 잰다(버린 층이 정말 풀렸나)
    const st = await page.evaluate(`(() => { const fr = window.__fr, t0 = ${r.t0}; let pre = 0, post = 0;
      for (const [t, d] of fr) { if (t < t0) pre = Math.max(pre, d); else post = Math.max(post, d); }
      const m = performance.memory; return { pre, post, heap: m ? m.usedJSHeapSize / 1048576 : 0, info: window.__player.world.debug() }; })()`) as { pre: number; post: number; heap: number; info: Record<string, unknown> };
    worst = Math.max(worst, st.pre, st.post);
    cur = f;
    rows.push(`${f}: setFloor ${r.sync.toFixed(0)}ms | 기다리는 동안 최장 프레임 ${st.pre.toFixed(0)}ms | 전환 뒤 최장 ${st.post.toFixed(0)}ms | heap ${st.heap.toFixed(0)}MB | ${JSON.stringify(st.info)}`);
  }
  console.log(`throttle x${THROTTLE}`);
  for (const r of rows) console.log(r);
  console.log(`가장 긴 프레임 ${worst.toFixed(0)}ms (기준 ${LIMIT}ms) → ${worst <= LIMIT ? 'OK' : 'FAIL'}`);
  if (worst > LIMIT) fail = true;
  if (errs.length) { console.log('콘솔 오류:', errs.slice(0, 5)); fail = true; }
} finally {
  await browser.close();
  stopDev();
}
process.exit(fail ? 1 : 0);
