/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// T5-62 capture (solo room): hand button + tag at the student-council memo (clue prop, wall 1.62 m) and at the piano (puzzle prop).
//   npx tsx tools/t562-capture.ts [--size 844x390]   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const [vw, vh] = arg('size', '844x390').split('x').map(Number) as [number, number];
const out = join(root, 'tools', 'out', 't562');
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await ctx.addInitScript('window.__name = (f) => f;');
const errs: string[] = [];
const page = await ctx.newPage();
page.on('pageerror', (e: Error) => errs.push(e.message));
page.on('console', (m: any) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:5173/?mode=solo&chaser=0&debug=1&difficulty=easy&intro=0', { waitUntil: 'load' });
await page.waitForFunction('(() => { const w = window; return !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === "5F"; })()', undefined, { timeout: 120_000 });
const ev = <T>(s: string) => page.evaluate(s) as Promise<T>;
const shot = (n: string) => page.screenshot({ path: join(out, `${vw}x${vh}-${n}.png`) });
import { readFileSync } from 'node:fs';
const puzzles = JSON.parse(readFileSync(join(root, 'data/puzzles.json'), 'utf8')).puzzles as { id: string }[];
// the piano needs the locker first (requires): solve it for real through the solo room
await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.solve(q, ${JSON.stringify(puzzles.find((p) => p.id === 'p-5f-locker'))}); })()`);
await sleep(1500);
await ev(`(() => { window.__sehwa.night.puzzle.close(); window.__sehwa.night.puzzle.closePuzzle(); })()`);
const place = async (f: string, x: number, z: number, yaw: number) => {
  await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.place(q, {f:'${f}', x:${x}, z:${z}, yaw:${yaw}}, 'spawn', performance.now()); })()`);
  await sleep(2500);
  await ev(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.05; })()`);
  await sleep(700);
};
const btn = () => ev<string>(`(document.querySelector('.tc-interact, .tc-use, .tc-btn:not([style*="none"])')?.textContent ?? '') + ' | tag=' + (document.querySelector('.wp-tag.on')?.textContent ?? '-')`);
// council memo (clue prop): the clue room of the piano puzzle for team 1 is 4f-council
const sp = await ev<any>(`window.__sehwa.world.setFloor ? (window.__sehwa.world.setFloor('4F'), 0) : 0`).catch(() => 0);
let cs: { x: number; z: number; h?: number } | null = null;
for (let i = 0; i < 20 && !cs; i++) { await sleep(1000); cs = await ev<{ x: number; z: number; h?: number } | null>(`window.__sehwa.world.puzzleSpot('p-4f-piano|4f-council|clue')`); }
console.log('clue spot', JSON.stringify(cs), sp);
if (cs) {
  await place('4F', cs.x, cs.z + 1.4, 0);
  console.log('council', await btn());
  await shot('council-memo');
}
const ps = await ev<{ x: number; z: number } | null>(`window.__sehwa.world.puzzleSpot('p-4f-piano|4f-music')`);
if (ps) {
  await place('4F', ps.x, ps.z + 1.4, 0);
  console.log('music', await btn());
  await shot('piano');
}
console.log('errors', errs.length, errs.slice(0, 4));
await browser.close();
