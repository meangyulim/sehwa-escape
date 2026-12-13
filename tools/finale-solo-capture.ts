/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 엔딩 실물 캡처 (T4-3): ?mode=solo(실제 Room 이 탭 안에서 돈다)에서 탈출을 강제해 B5 -> B6 -> B7 -> 아침을 찍는다.
//   npx tsx tools/finale-solo-capture.ts [--out tools/out/finale-solo] [--notes 3]   (--notes: 조가 모은 쪽지 수, 3 이상이면 아침 책상에 빵)
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'finale-solo')));
const notes = Number(arg('notes', '3'));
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
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&debug=1&chaser=0&morningSeat=mid`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(4000);
  const shot = (n: string) => page.screenshot({ path: join(out, `${n}.png`) });
  await shot('night');
  await page.evaluate((n) => {
    const room = (window as any).__solo.room;
    const me = [...room.players.values()][0];
    const g = room.prog(me.team);
    for (let i = 1; i <= n; i++) g.notes.push(`n${i}`);
    room.escape(me.team, Date.now());
  }, notes);
  let morning = false;
  for (let t = 0; t < 80 && !morning; t++) {
    await sleep(1000);
    const st = await page.evaluate(() => ({ m: (window as any).__sehwa.morning.active, f: document.querySelector('.fin')?.className ?? '', root: document.querySelector('.lobby')?.className }));
    if (t % 3 === 0) { await shot(`t${String(t).padStart(2, '0')}`); console.log(t, JSON.stringify(st)); }
    if (st.m) { await sleep(1800); await shot('morning'); await sleep(1800); await shot('morning-late'); morning = true; }
  }
  console.log('morning reached', morning, 'errors', JSON.stringify(errors));
} finally { await browser.close(); stopDev(); }
