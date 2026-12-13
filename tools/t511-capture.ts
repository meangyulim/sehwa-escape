// T5-11 capture: phone 844x390. Chalkboard front (button = chalk or board-side object), corridor wall (no tag through the wall),
// podium (tag above the podium), piano paper (one hand font). npx tsx tools/t511-capture.ts  (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const out = join(resolve(import.meta.dirname, '..'), 'tools', 'out', 't511');
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true });
await ctx.addInitScript('window.__name = (f) => f;');
const page = await ctx.newPage();
const errs: string[] = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/?mode=solo&chaser=0&debug=1&difficulty=easy&floor=5F', { waitUntil: 'load' });
await page.waitForFunction('(() => { const w = window; return !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === "5F"; })()', undefined, { timeout: 120_000 });
await sleep(6000);
const ev = <T>(s: string) => page.evaluate(s) as Promise<T>;
const place = async (x: number, z: number, yaw: number) => {
  await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.place(q, {f:'5F', x:${x}, z:${z}, yaw:${yaw}}, 'spawn', performance.now()); })()`);
  await sleep(900);
  await ev(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.05; })()`);
  await sleep(600);
};
const state = () => ev<string>(`(() => { const p = window.__sehwa.player.prompt; return JSON.stringify({ prompt: p && p.id, btn: document.querySelector('.touch-prompt, [data-prompt], .act')?.textContent ?? null, tag: document.querySelector('.wp-tag.on')?.textContent ?? null }); })()`);
type O = { id: string; kind: string; pos: { x: number; z: number }; dir: { x: number; z: number }; room: string };
const objs = await ev<O[]>('window.__sehwa.player.objs.map(o => ({ id:o.id, kind:o.kind, pos:o.pos, dir:o.dir, room:window.__sehwa.world.roomAt(o.pos.x,o.pos.z).type }))');
const chalk = objs.find((o) => o.kind === 'chalk' && o.room === 'classroom')!;
// 1. chalkboard front: stand 0.9 m from the chalk facing it
const face = (sx: number, sz: number, tx: number, tz: number) => Math.atan2(-(tx - sx), -(tz - sz));
{ const sx = chalk.pos.x + chalk.dir.x * 0.9, sz = chalk.pos.z + chalk.dir.z * 0.9; await place(sx, sz, face(sx, sz, chalk.pos.x, chalk.pos.z)); console.log('board', chalk.id, await state()); await page.screenshot({ path: join(out, 'board.png') }); }
// 2. corridor wall: opposite the chalk's classroom wall
for (const side of [1, -1]) {
  for (let k = 1; k <= 14; k++) {
    const sz = chalk.pos.z + side * k * 0.5, sx = chalk.pos.x;
    const r = await ev<string>(`window.__sehwa.world.roomAt(${sx}, ${sz}).type`);
    if (r !== 'corridor') continue;
    await place(sx, sz, face(sx, sz, chalk.pos.x, chalk.pos.z)); console.log('corridor wall', await state()); await page.screenshot({ path: join(out, 'corridor.png') }); break;
  }
}
// 3. podium
const pod = objs.find((o) => o.kind === 'hideSpot' && o.room === 'classroom' && o.id.endsWith('-h1'))!;
{ const sx = pod.pos.x + pod.dir.x * 1.0, sz = pod.pos.z + pod.dir.z * 1.0; await place(sx, sz, face(sx, sz, pod.pos.x, pod.pos.z - 0.95)); console.log('podium', pod.id, await state()); await page.screenshot({ path: join(out, 'podium.png') }); }
// 4. piano paper (real puzzles.json prompt through the paper renderer)
const pz = JSON.parse((await import('node:fs')).readFileSync(join(resolve(import.meta.dirname, '..'), 'data/puzzles.json'), 'utf8')).puzzles.find((p: { id: string }) => p.id === 'p-4f-piano');
await ev(`window.__sehwa.night.puzzle.debugOpen(${JSON.stringify({ t: 'puzzle', id: 'p-4f-piano', prompt: pz.prompt, options: pz.options })})`);
await sleep(600); await page.screenshot({ path: join(out, 'piano.png') });
console.log('errors', errs.length, errs.slice(0, 3));
await browser.close();
