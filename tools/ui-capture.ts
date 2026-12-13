// UI 시안 캡처 (T2-6). 가짜 네트워크(?fake=1)로 교사 탭 + 학생 탭을 함께 돌려 한 판의 UI를 차례로 찍는다.
//   npx tsx tools/ui-capture.ts [--out tools/out/ui-art] [--url http://localhost:5173/] [--sizes tablet,phone]
// - tablet = 1280x800, phone = 844x390(가로, 터치) + 세로 390x844 안내 화면 한 장.
// - dev 서버(5173)가 없으면 스스로 띄우고 끝나면 끈다. 설치된 Chrome(channel: 'chrome')을 쓴다.
// - 결과: <out>/<size>-<shot>.png, <out>/console.json (페이지별 콘솔 에러)
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page, type BrowserContext } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'ui-art')));
const base = arg('url', 'http://localhost:5173/');
const sizes = arg('sizes', 'tablet,phone').split(',');
const SIZE: Record<string, { width: number; height: number; touch: boolean }> = {
  tablet: { width: 1280, height: 800, touch: false },
  phone: { width: 844, height: 390, touch: true },
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

let dev: ChildProcess | null = null;
const isUp = async (url: string) => { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev(): void {
  if (!dev || dev.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' });
  else dev.kill('SIGTERM');
  dev = null;
}
process.on('exit', stopDev);
async function ensureServer(): Promise<void> {
  if (await isUp(base)) return;
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true });
  for (let i = 0; i < 150; i++) { if (await isUp(base)) return; await sleep(200); }
  throw new Error('dev server did not start');
}

const errors: Record<string, string[]> = {};
function watch(page: Page, name: string): Page {
  errors[name] ??= [];
  page.on('console', m => { if (m.type() === 'error') errors[name]!.push(m.text()); });
  page.on('pageerror', e => errors[name]!.push(String(e)));
  return page;
}

async function run(ctx: BrowserContext, size: string): Promise<void> {
  const shot = (page: Page, name: string) => page.screenshot({ path: join(out, `${size}-${name}.png`) });
  const teacher = watch(await ctx.newPage(), `${size}:teacher`);
  await teacher.goto(`${base}?teacher=1&fake=1`);
  await teacher.evaluate(() => document.fonts.ready);
  await sleep(700);
  await shot(teacher, 'teacher-entry');
  await teacher.fill('[name=pin]', '0000');
  await teacher.evaluate(() => { document.querySelector<HTMLButtonElement>('form .key')!.disabled = true; });
  await sleep(300);
  await shot(teacher, 'teacher-entry-stamp');   // the stamp shown while connecting
  await teacher.evaluate(() => { document.querySelector<HTMLButtonElement>('form .key')!.disabled = false; });
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk');
  await sleep(600);

  const studentEntry = watch(await ctx.newPage(), `${size}:student-entry`);
  await studentEntry.goto(`${base}?mode=lobby`);
  await studentEntry.evaluate(() => document.fonts.ready);
  await studentEntry.fill('[name=nickname]', 'sample');
  await sleep(700);
  await shot(studentEntry, 'student-entry');
  await studentEntry.close();

  // P-26: 2D waiting screen (team cards, no 3D) -> teacher start -> 20 s day cut -> night
  const student = watch(await ctx.newPage(), `${size}:lobby`);
  await student.goto(`${base}?mode=lobby&fake=1`);
  await student.waitForSelector('.wait2d');
  await sleep(1500);
  await shot(student, 'wait');
  await teacher.bringToFront();
  await sleep(600);
  await shot(teacher, 'teacher-wait');
  // move "you" (student 1, no team) to team 3 from the teacher screen (name button -> dialog)
  const pending = teacher.locator('.lobbyboard .unassigned button').first();
  if (await pending.count()) {
    await pending.click();
    await sleep(300);
    await shot(teacher, 'teacher-dialog');
    await teacher.click('dialog .key:has-text("3조")');
  }
  await student.bringToFront();
  await sleep(500);
  await shot(student, 'wait-team');
  await teacher.bringToFront();
  await teacher.click('header .key.amber');
  await student.bringToFront();
  await sleep(4000);
  await shot(student, 'cut-board');
  await sleep(9000);
  await shot(student, 'cut-window');
  await sleep(10000);
  await shot(student, 'b0');
  await teacher.bringToFront();
  await sleep(500);
  await shot(teacher, 'teacher-playing');
  await teacher.click('header .key >> nth=1');
  await sleep(500);
  await shot(teacher, 'teacher-paused');
  await teacher.click('header .key >> nth=2');
  await sleep(500);
  await shot(teacher, 'teacher-end');
  await student.bringToFront();
  await sleep(400);
  await shot(student, 'end');

  // in-game HUD (look-dev scene with the game HUD)
  const hud = watch(await ctx.newPage(), `${size}:hud`);
  await hud.goto(`${base}?view=1&q=high&shot=1`);
  await sleep(3500);
  await shot(hud, 'hud');
  await hud.click('.btn.hand');
  await sleep(400);
  await shot(hud, 'hud-toast');
  for (const p of ctx.pages()) await p.close();
}

mkdirSync(out, { recursive: true });
await ensureServer();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
try {
  for (const size of sizes) {
    const s = SIZE[size]!;
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1, hasTouch: s.touch, isMobile: s.touch });
    await run(ctx, size);
    await ctx.close();
    console.log(`${size}: done`);
  }
  const portrait = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = watch(await portrait.newPage(), 'portrait');
  await p.goto(`${base}?teacher=1&fake=1`);
  await sleep(800);
  await p.screenshot({ path: join(out, 'phone-portrait.png') });
  await portrait.close();
} finally {
  await browser.close();
  writeFileSync(join(out, 'console.json'), JSON.stringify(errors, null, 2));
  const total = Object.values(errors).reduce((n, e) => n + e.length, 0);
  console.log(`console errors: ${total}`);
  stopDev();
}
