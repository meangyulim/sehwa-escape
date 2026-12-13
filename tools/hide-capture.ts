// 숨기 연출 캡처(T3-54): 교실 교탁 밑·청소도구함, 화장실 칸, 실험실, 도서관, 강당 커튼 + 들어가는 중간 한 장.
// npx tsx tools/hide-capture.ts [--out <폴더>]   (dev 서버 5173 이 있으면 그대로 쓴다)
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
const pick = (type: string, n: number) => spots.find((s) => s.room.type === type && s.h.id.endsWith(`-h${n}`) && (s.room.dy ?? 0) === 0 && s.f.id !== 'B1');
const hall = spots.find((s) => s.room.type === 'hall');
const targets: [string, ReturnType<typeof pick>][] = [
  ['classroom-podium', pick('classroom', 1)], ['classroom-cabinet', pick('classroom', 2)], ['wc-stall', pick('wc', 1)],
  ['lab-bench', pick('lab', 1)], ['library-shelf', pick('library', 1)], ['hall-curtain', hall],
];

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errs: string[] = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  for (const [name, t] of targets) {
    if (!t) { console.log(name, 'MISSING spot'); continue; }
    const { f, h, room } = t;
    for (let attempt = 0; attempt < 4; attempt++) {
    const page = await ctx.newPage();
    try {
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (er) => errs.push(er.message));
    await page.goto(`${base}?mode=solo&chaser=0&debug=1&difficulty=easy&floor=${f.id}`, { waitUntil: 'load' });
    await page.waitForFunction(`(() => { const w = window; return !!w.__solo && !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === '${f.id}'; })()`, undefined, { timeout: 120_000 });
    await sleep(2500);
    const cx = (room.rect.x0 + room.rect.x1) / 2, cz = (room.rect.z0 + room.rect.z1) / 2;
    // 은신처 점에서 방 중심 쪽으로 0.7m 떨어진 곳에서 점을 바라본다
    const d = Math.hypot(cx - h.pos.x, cz - h.pos.z) || 1;
    const sx = h.pos.x + ((cx - h.pos.x) / d) * 0.7, sz = h.pos.z + ((cz - h.pos.z) / d) * 0.7;
    const yaw = Math.atan2(-(h.pos.x - sx), -(h.pos.z - sz));
    await page.evaluate(`(() => { const w = window; const pl = [...w.__solo.room.players.values()][0]; w.__solo.room.place(pl, { f: '${f.id}', x: ${sx}, z: ${sz}, yaw: 0 }, 'spawn', Date.now()); })()`);
    await sleep(1200);
    await page.evaluate(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.1; })()`);
    await sleep(500);
    const prompt = await page.evaluate('window.__sehwa.player.prompt && window.__sehwa.player.prompt.key');
    await page.evaluate('window.__sehwa.input.pressInteract()');
    await sleep(170);
    if (name === 'classroom-podium') await page.screenshot({ path: join(out, 'enter-mid.png') });
    await sleep(1300);
    const st = await page.evaluate('(() => { const p = window.__sehwa.player; return { hid: p.hiddenIn, w: p.hideView.w, kind: p.hideView.kind }; })()');
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(name, f.id, h.id, 'prompt', prompt, JSON.stringify(st));
    break;
    } catch (e) { console.log('retry', name, String(e).slice(0, 90)); } finally { await page.close().catch(() => undefined); }
    }
  }
} finally { await browser.close(); }
console.log(`콘솔 오류 ${errs.length}건`, errs.slice(0, 5));
