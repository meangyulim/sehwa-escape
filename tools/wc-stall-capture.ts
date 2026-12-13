// 화장실 칸 문 닫힘 캡처(T3-62): 숨기 전·들어가는 중·숨은 상태·나오는 중 → tools/out/hide/wc-*.png
// npx tsx tools/wc-stall-capture.ts [--out <폴더>]   (dev 서버 5173 이 있으면 그대로 쓴다)
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
import { buildLayout } from '../shared/layout';

const root = resolve(import.meta.dirname, '..');
const oi = process.argv.indexOf('--out');
const out = resolve(oi >= 0 ? process.argv[oi + 1]! : join(root, 'tools', 'out', 'hide'));
mkdirSync(out, { recursive: true });
const layout = buildLayout(JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')));
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const spots = layout.floors.flatMap((f) => f.hideSpots.map((h) => ({ f, h, room: f.rooms.find((r) => r.id === h.roomId)! })));
const t = spots.find((s) => s.room.type === 'wc' && s.h.id.endsWith('-h1') && s.f.id !== 'B1')!;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errs: string[] = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  const { f, h } = t;
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (er) => errs.push(er.message));
  await page.goto(`${base}?mode=solo&chaser=0&debug=1&difficulty=easy&floor=${f.id}`, { waitUntil: 'load' });
  await page.waitForFunction(`(() => { const w = window; return !!w.__solo && !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === '${f.id}'; })()`, undefined, { timeout: 120_000 });
  await sleep(2500);
  // 칸 문 앞(서쪽 0.75m)에서 동쪽을 본다
  const sx = h.pos.x - 0.75, sz = h.pos.z;
  await page.evaluate(`(() => { const w = window; const pl = [...w.__solo.room.players.values()][0]; w.__solo.room.place(pl, { f: '${f.id}', x: ${sx}, z: ${sz}, yaw: 0 }, 'spawn', Date.now()); })()`);
  await sleep(1200);
  await page.evaluate(`(() => { const p = window.__sehwa.player; p.yaw = -Math.PI / 2; p.pitch = -0.1; })()`);
  await sleep(500);
  console.log('prompt', await page.evaluate('window.__sehwa.player.prompt && window.__sehwa.player.prompt.key'));
  await page.screenshot({ path: join(out, 'wc-before.png') });
  await page.evaluate('window.__sehwa.input.pressInteract()');
  for (const [i, ms] of [[1, 90], [2, 90], [3, 90], [4, 90]] as const) { await sleep(ms); await page.screenshot({ path: join(out, `wc-enter-${i}.png`) }); }
  await sleep(900);
  await page.screenshot({ path: join(out, 'wc-hidden.png') });
  console.log(await page.evaluate('(() => { const p = window.__sehwa.player; return { hid: p.hiddenIn, w: p.hideView.w, yaw: p.yaw }; })()'));
  await page.evaluate('window.__sehwa.input.pressInteract()');
  await sleep(160);
  await page.screenshot({ path: join(out, 'wc-exit-mid.png') });
  await sleep(1200);
  await page.screenshot({ path: join(out, 'wc-after.png') });
  console.log(await page.evaluate('(() => { const p = window.__sehwa.player; return { hid: p.hiddenIn, w: p.hideView.w }; })()'));
} finally { await browser.close(); }
console.log(`콘솔 오류 ${errs.length}건`, errs.slice(0, 5));
