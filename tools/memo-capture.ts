// 할 일 메모 캡처 (T4-2a): 가짜 네트워크로 밤까지 간 뒤 메모에 가짜 조 상태를 넣어 찍는다.
//   npx tsx tools/memo-capture.ts [--out tools/out/memo] [--sizes tablet,phone]
// 찍는 것(크기마다 4장): band(띠만) / check(✓가 그어지는 중) / full(10줄이 다 찬 메모) / keys(열쇠 3개).
// 확인도 같이 한다: 메모를 편 채 조이스틱 자리를 누르면 0.2초 안에 내려가는지, 띠와 메모가 다른 HUD와 겹치지 않는지(콘솔에 출력).
import { pickTeam } from './lib/pickTeam.ts';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { memoSkeleton } from '../shared/memo';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'memo')));
const base = 'http://localhost:5173/';
const sizes = arg('sizes', 'tablet,phone').split(',');
const SIZE: Record<string, { width: number; height: number; touch: boolean }> = { tablet: { width: 1280, height: 800, touch: false }, phone: { width: 844, height: 390, touch: true } };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const skel = memoSkeleton(JSON.parse(readFileSync(join(root, 'data', 'puzzles.json'), 'utf8')).puzzles);

let dev: ChildProcess | null = null;
const isUp = async () => { try { return (await fetch(base, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev() { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);
if (!(await isUp())) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp()); i++) await sleep(200); }

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
try {
  for (const size of sizes) {
    const s = SIZE[size]!;
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1, hasTouch: s.touch, isMobile: s.touch });
    const shot = (page: Page, name: string) => page.screenshot({ path: join(out, `${size}-${name}.png`) });
    const teacher = await ctx.newPage();
    await teacher.goto(`${base}?teacher=1&fake=1`);
    await teacher.evaluate(() => document.fonts.ready);
    await sleep(700);
    await teacher.fill('[name=pin]', '0000');
    const student = await ctx.newPage();
    student.on('pageerror', e => errors.push(`${size}: ${e}`));
    student.on('console', m => { if (m.type() === 'error') errors.push(`${size}: ${m.text()}`); });
    await student.goto(`${base}?mode=lobby&fake=1&debug=1`);
    await student.waitForSelector('.wait2d');
    await sleep(1200);
    await pickTeam(student, 3);
    await sleep(500);
    await teacher.bringToFront();
    for (let i = 0; i < 5 && !(await teacher.locator('header .key.amber').isVisible()); i++) { await teacher.fill('[name=pin]', '0000').catch(() => {}); await teacher.click('form .key').catch(() => {}); await sleep(1500); }
    await teacher.click('header .key.amber');
    await student.bringToFront();
    try { await student.waitForFunction(() => (window as unknown as { __sehwa?: { night?: { active: boolean } } }).__sehwa?.night?.active === true, null, { timeout: 90000 }); }
    catch (e) { await shot(student, 'dbg-student'); await teacher.bringToFront(); await shot(teacher, 'dbg-teacher'); throw e; }
    await sleep(2500);
    const myTeam = Number(/\d/.exec(await student.locator('.team b').first().innerText())?.[0] ?? 1);
    const call = (code: string) => student.evaluate(`(() => { const m = window.__sehwa.night.memo; ${code} })()`);
    await call(`m.load(${JSON.stringify(skel)}); m.setStatus({ team: ${myTeam}, solved: [], keys: [] });`);
    await sleep(900);
    await shot(student, 'band');
    await call(`m.setStatus({ team: ${myTeam}, solved: ['p-5f-locker'], keys: [] });`);
    await sleep(380);
    await shot(student, 'check');
    await sleep(1500);
    const solved = ['p-5f-locker', 'p-4f-piano', 'p-6f-cafe', 'p-1f-library'];
    await call(`m.setStatus({ team: ${myTeam}, solved: ${JSON.stringify(solved)}, keys: ['A'] }); m.toggle();`);
    await sleep(700);
    await call(`m.setCaught(['별명하나', '별명둘'], '교무실');`);
    await sleep(60);
    await shot(student, 'full');
    await call(`m.setStatus({ team: ${myTeam}, solved: ${JSON.stringify(solved)}, keys: ['A', 'B', 'C'] });`);
    await sleep(700);
    await shot(student, 'keys');
    // layout checks: band and sheet vs the other HUD parts; pressing outside closes within 0.2 s
    const report = await student.evaluate(`(() => {
      var r = function (q) { var e = document.querySelector(q); return e && e.getBoundingClientRect(); };
      var hit = function (a, b) { return !!a && !!b && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); };
      var parts = ['.tc-base', '.tc-btn', '.night-clock', '.minimap', '.fs-btn'];
      var band = r('.memo-band'), sheet = r('.memo-sheet'), jump = r('.tc-btn.jump') || r('.tc-btn');
      return { band: parts.filter(function (q) { return hit(band, r(q)); }), sheet: parts.filter(function (q) { return hit(sheet, r(q)); }), rows: document.querySelectorAll('.memo-sheet .mrow').length, sheetBottom: sheet && Math.round(sheet.bottom), sheetRight: sheet && Math.round(sheet.right), btns: Array.prototype.map.call(document.querySelectorAll('.tc-btn'), function (b) { return Math.round(b.getBoundingClientRect().left); }), sheetBox: sheet && { w: Math.round(sheet.width), h: Math.round(sheet.height) } };
    })()`);
    console.log(size, JSON.stringify(report));
    const t0 = Date.now();
    await student.mouse.click(40, s.height - 40);
    await student.waitForFunction(() => !(window as unknown as { __sehwa: { night: { memo: { open: boolean } } } }).__sehwa.night.memo.open, null, { timeout: 1000 });
    console.log(size, 'closed after press in', Date.now() - t0, 'ms');
    await ctx.close();
  }
} finally {
  await browser.close();
  console.log(`console errors: ${errors.length}`, errors.slice(0, 5));
  stopDev();
}
