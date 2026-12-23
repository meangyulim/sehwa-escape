/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 탈출한 뒤 따라가기 캡처 (T4-10): ?mode=solo 에 두 번째 조 학생을 붙이고 1조를 탈출시켜 B5 뒤 따라가기 화면(.after)을 찍는다.
//   npx tsx tools/after-escape-capture.ts [--out tools/out/finale-solo]   (--notes: 조가 모은 쪽지 수, 3 이상이면 아침 책상에 빵)
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'after-escape')));
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let dev: ChildProcess | null = null;
const isUp = async () => { try { return (await fetch(base, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev() { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);
if (!(await isUp())) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp()); i++) await sleep(200); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  page.on('console', m => { if (m.text().includes('[dbg]')) console.log(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(3000);
  const shot = (n: string) => page.screenshot({ path: join(out, `${n}.png`) });
  await page.evaluate(`(function () {
    var solo = window.__solo;
    var s = solo.hub.open({ send: function () {}, close: function () {} }, Date.now());
    solo.hub.message(s, JSON.stringify({ t: 'hello', role: 'student', name: 'other' }), Date.now());
    var me = Array.from(solo.room.players.values())[0];
    var other = solo.room.players.get(s.pid);
    if (other && other.team === me.team) other.team = me.team === 1 ? 2 : 1;
    solo.room.escape(me.team, Date.now());
  })()`);
  let seen = false;
  for (let t = 0; t < 40 && !seen; t++) {
    await sleep(1000);
    const st = await page.evaluate(() => ({ after: !!document.querySelector('.after.live'), line: document.querySelector('.after-line span')?.textContent ?? '', fin: document.querySelector('.fin')?.className ?? '' }));
    if (t % 4 === 0) console.log(t, JSON.stringify(st));
    if (st.after) { await sleep(1500); await shot('after'); seen = true; console.log(JSON.stringify(st)); }
  }
  await shot('after-final');
  console.log('after view', seen, 'errors', JSON.stringify(errors));
} finally { await browser.close(); stopDev(); }
