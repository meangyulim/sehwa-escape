/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 멋 부리기 캡처 (T4-7 client): ?mode=solo 실제 Room 에서 대기 토글 / 화장실 거울 / 잡힌 뒤 물티슈를 찍는다.
//   npx tsx tools/style-capture.ts [--out tools/out/style] [--size 844x390]  (폭 900 이하면 터치 기기로 연다)
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'style')));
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
const solo = (code: string) => `(() => { const room = window.__solo.room; const p = [...room.players.values()][0]; ${code} })()`;
try {
  const [vw, vh] = arg('size', '1280x800').split('x').map(Number) as [number, number];
  const touch = vw <= 900;
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  // 1) waiting screen toggles
  let page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&debug=1&chaser=0`);
  await page.locator('.dr-strip .key').click({ timeout: 20000 });      // in front of the mirror (T5-118)
  await page.waitForSelector('.dr-glass:not(.wait)', { timeout: 20000 });
  await page.locator('.dr-check').nth(0).click();
  await page.locator('.dr-row').nth(3).locator('.dr-o').nth(1).click();
  await sleep(1500);
  await page.screenshot({ path: join(out, 'lobby.png') });
  console.log('lobby style', await page.evaluate(solo('return p.style')));
  await page.close();

  // 2) night: restroom mirror, then caught + auto wipe (T5-34)
  page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&debug=1&chaser=0&intro=0&floor=1F`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
  await page.evaluate(solo(`p.style = 3; room.rosterDue = true; room.place(p, { f: '1F', x: 18.4, z: -4.3, yaw: 1.57 }, 'spawn', Date.now());`));
  await sleep(1500);
  await page.screenshot({ path: join(out, 'mirror.png') });
  console.log('mirror visible', await page.locator('.sty-mirror.on').count());
  await page.locator('.sty-mirror .sty-toggle').nth(1).click();    // earring on
  await sleep(600);
  await page.screenshot({ path: join(out, 'mirror-busy.png') });
  await sleep(2400);
  console.log('mirror state', await page.evaluate(solo('return JSON.stringify({ st: p.state, f: p.f, x: p.x, z: p.z, mirror: p.mirror, eat: p.eatingUntil - Date.now() })')));
  console.log('after mirror style', await page.evaluate(solo('return p.style')));
  await page.evaluate(solo(`room.catchPlayer(p, Date.now());`));
  await sleep(4500);
  console.log('caught, wipe button (must be 0, T5-34)', await page.locator('.sty-wipe').count());
  await page.screenshot({ path: join(out, 'wipe.png') });
  console.log('cocoa sheet text', JSON.stringify(await page.locator('.cv-cut.cw').innerText().catch(() => '')));
  await sleep(1500);
  await page.screenshot({ path: join(out, 'wipe-hold.png') });
  await sleep(3000);
  console.log('after auto wipe', await page.evaluate(solo('return JSON.stringify({ st: p.state, style: p.style, since: p.wipeSince })')));
  await page.screenshot({ path: join(out, 'wiped.png') });
  console.log('errors', JSON.stringify(errors));
} finally { await browser.close(); stopDev(); }
