/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 엔딩 캡처 (T4-3): 가짜 네트워크로 밤까지 간 뒤 B5 문 / B6 체크리스트 / B7 / 아침을 디버그 훅으로 불러 찍는다.
//   npx tsx tools/finale-capture.ts [--out tools/out/finale]
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'finale')));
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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const teacher = await ctx.newPage();
  await teacher.goto(`${base}?teacher=1&fake=1`);
  await sleep(700);
  await teacher.fill('[name=pin]', '0000');
  const student = await ctx.newPage();
  student.on('pageerror', e => errors.push(String(e)));
  student.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await student.goto(`${base}?mode=lobby&fake=1&debug=1`);
  await student.waitForSelector('.wait2d');
  await sleep(1200);
  await pickTeam(student, 3);
  await sleep(500);
  await teacher.bringToFront();
  for (let i = 0; i < 5 && !(await teacher.locator('.start-all').isVisible()); i++) { await teacher.fill('[name=pin]', '0000').catch(() => {}); await teacher.click('form .key').catch(() => {}); await sleep(1500); }
  await startAll(teacher);
  await student.bringToFront();
  await student.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(1500);
  const shot = (n: string) => student.screenshot({ path: join(out, `${n}.png`) });
  // the real road: the teacher ends the round -> B6 -> B7 -> morning (5 s)
  await teacher.bringToFront();
  await teacher.getByRole('button', { name: '종료' }).first().click();
  await student.bringToFront();
  for (let t = 0; t < 70; t++) {
    await sleep(1000);
    const st = await student.evaluate(() => ({ m: (window as any).__sehwa.morning.active, f: document.querySelector('.fin')?.className ?? '' }));
    if (t % 5 === 0) await shot(`real-${t}`);
    if (st.m) { await sleep(1700); await shot('real-morning'); break; }
  }
  console.log('errors', JSON.stringify(errors));
} finally { await browser.close(); stopDev(); }
