/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// T5-15 capture (solo room): chalk in hand (before / just picked / thrown / hidden), waiting-screen style paper, 5F board route line,
// memo band + opened memo with the floor, night hint 2, padlock before / after the first puzzle.
//   npx tsx tools/t515-capture.ts [--size 844x390] [--out tools/out/t515]   (dev server 5173 must be running)
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const [vw, vh] = arg('size', '844x390').split('x').map(Number) as [number, number];
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 't515')));
mkdirSync(out, { recursive: true });
const tag = `${vw}x${vh}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const puzzles = JSON.parse(readFileSync(join(root, 'data/puzzles.json'), 'utf8')).puzzles as { id: string }[];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const touch = vw <= 900;
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
await ctx.addInitScript('window.__name = (f) => f;');
const errs: string[] = [];
const watch = (p: any) => { p.on('pageerror', (e: Error) => errs.push(e.message)); p.on('console', (m: any) => { if (m.type() === 'error') errs.push(m.text()); }); };

// 1) waiting screen: team cards + style paper
{
  const page = await ctx.newPage(); watch(page);
  await page.goto('http://localhost:5173/?mode=solo&debug=1&chaser=0&teams=6', { waitUntil: 'load' });
  await page.waitForSelector('.sty-toggles:not([hidden]) .sty-toggle', { timeout: 30000 });
  await sleep(800);
  const m = await page.evaluate(() => { const w = document.querySelector('.wait2d') as HTMLElement; const s = document.querySelector('.sty-toggles') as HTMLElement; const r = s.getBoundingClientRect(); return { scroll: w.scrollHeight - w.clientHeight, paper: [Math.round(r.top), Math.round(r.bottom), Math.round(r.width)], fs: getComputedStyle(document.querySelector('.sty-line')!).fontSize }; });
  console.log('lobby', JSON.stringify(m));
  await page.screenshot({ path: join(out, `${tag}-lobby.png`) });
  await page.close();
}

// 2) night
const page = await ctx.newPage(); watch(page);
await page.goto('http://localhost:5173/?mode=solo&chaser=0&debug=1&difficulty=easy&intro=0', { waitUntil: 'load' });
await page.waitForFunction('(() => { const w = window; return !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === "5F"; })()', undefined, { timeout: 120_000 });
const ev = <T>(s: string) => page.evaluate(s) as Promise<T>;
const shot = (n: string) => page.screenshot({ path: join(out, `${tag}-${n}.png`) });
await sleep(3500);
// hint 2 after a few steps
await ev(`(() => { const p = window.__sehwa.player; p.teleport('5F', { x: p.pos.x, z: p.pos.z + 0.8 }); })()`);
await sleep(1500);
console.log('hint', await ev<string>(`document.querySelector('.hint')?.textContent`));
await shot('hint2');
// padlock before (look at the locker wall) / after solve
const startPos = await ev<{ x: number; z: number; roomId: string }>(`(() => { const p = window.__sehwa.player; const q = window.__solo.room.players.values().next().value; return { x: p.pos.x, z: p.pos.z, roomId: '3-' + q.team }; })()`);
type O = { id: string; kind: string; pos: { x: number; z: number }; dir: { x: number; z: number }; room: string };
const objs = await ev<O[]>('window.__sehwa.player.objs.map(o => ({ id:o.id, kind:o.kind, pos:o.pos, dir:o.dir, room:window.__sehwa.world.roomAt(o.pos.x,o.pos.z).type }))');
const face = (sx: number, sz: number, tx: number, tz: number) => Math.atan2(-(tx - sx), -(tz - sz));
const place = async (x: number, z: number, yaw: number) => {
  await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.place(q, {f:'5F', x:${x}, z:${z}, yaw:${yaw}}, 'spawn', performance.now()); })()`);
  await sleep(800);
  await ev(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.05; })()`);
  await sleep(500);
};
const ownChalk = objs.find((o) => o.id === startPos.roomId + '-chalk')!;
console.log('start', JSON.stringify(startPos), objs.filter((o) => o.kind === 'chalk').map((o) => o.id + ':' + o.room).join(' '));
// stand 2.2 m in front of the lockers (back wall = +x), look at them
const lock = await ev<{ x: number; z: number }>(`window.__sehwa.world.puzzleSpot('p-5f-locker|${startPos.roomId}')`);
await place(lock.x - 1.6, lock.z, -Math.PI / 2);
await sleep(600);
await shot('padlock-before');
await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.solve(q, ${JSON.stringify(puzzles.find((p) => p.id === 'p-5f-locker'))}); })()`);
await sleep(1500);
await ev(`(() => { window.__sehwa.night.puzzle.close(); window.__sehwa.night.puzzle.closePuzzle(); })()`);
await sleep(700);
await shot('padlock-after');
// memo: band + opened memo with a caught teammate (fake) — band text and the floor on the open memo
await ev(`(() => { const m = window.__sehwa.night.memo; const o = m.setCaught; m.setCaught = (n, r, f) => o(['별명하나', '별명둘'], r, f); })()`);
await sleep(500);
await shot('memo-band');
await ev(`window.__sehwa.night.memo.toggle()`);
await sleep(900);
const mr = await ev<string>(`document.querySelector('.mr-caught .mr-text')?.textContent ?? ''`);
console.log('memo caught row', JSON.stringify(mr));
await shot('memo-open');
await ev(`window.__sehwa.night.memo.close()`);
await sleep(500);
// 5F board (route line)
const board = ownChalk;
{ const sx = board.pos.x + board.dir.x * 2.6, sz = board.pos.z + board.dir.z * 2.6; await place(sx, sz, face(sx, sz, board.pos.x, board.pos.z - 0.3)); await shot('board'); }
// chalk: before / picked / thrown / hidden
const state = () => ev<string>(`JSON.stringify({ held: window.__sehwa.player.hasChalk, throwBtn: document.querySelector('.tc-throw')?.className ?? null, hint: document.querySelector('.hint')?.textContent ?? '' })`);
{ const sx = board.pos.x + board.dir.x * 0.9, sz = board.pos.z + board.dir.z * 0.9; await place(sx, sz, face(sx, sz, board.pos.x, board.pos.z)); }
console.log('before pickup', await state());
await shot('chalk-0-before');
await ev(`window.__sehwa.input.pressInteract()`);
await sleep(900);
console.log('just picked', await state());
await shot('chalk-1-picked');
await sleep(4500);
console.log('after 4.5s', await state());
// throw with the real button / G key path (input edge) toward the room
await ev(`window.__sehwa.input.pressThrow()`);
await sleep(700);
console.log('thrown', await state());
await shot('chalk-2-thrown');
// hidden: take another chalk (re-present by waiting is slow) -> pick again if present, else skip
await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; q.chalk = ${JSON.stringify(board.id)}; s.room.send(q.sess, { t: 'loot', id: ${JSON.stringify(board.id)}, item: 'chalk' }); })()`);
await sleep(500);
const pod = objs.find((o) => o.kind === 'hideSpot' && o.id.startsWith(startPos.roomId) && o.id.endsWith('-h1'));
if (pod) {
  const sx = pod.pos.x + pod.dir.x * 1.0, sz = pod.pos.z + pod.dir.z * 1.0;
  await place(sx, sz, face(sx, sz, pod.pos.x, pod.pos.z - 0.95));
  await ev(`window.__sehwa.input.pressInteract()`);
  await sleep(1800);
  console.log('hidden', await state());
  await shot('chalk-3-hidden');
}
// band with the longest goal (keybox line): solve locker..pc for real, then the band must stay one line, <= 400 px
for (const id of ['p-4f-piano', 'p-3f-switch', 'p-2f-pc']) await ev(`(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.solve(q, ${JSON.stringify(puzzles.find((p) => p.id === id))}); })()`);
await sleep(2200);
await ev(`(() => { window.__sehwa.night.puzzle.close(); window.__sehwa.night.puzzle.closePuzzle(); })()`);
await sleep(600);
console.log('band', await ev<string>(`(() => { const b = document.querySelector('.memo-band'); const r = b.getBoundingClientRect(); return JSON.stringify({ text: b.querySelector('.mb-text').textContent, w: Math.round(r.width), h: Math.round(r.height), scrollW: b.scrollWidth, clientW: b.clientWidth, textH: Math.round(b.querySelector('.mb-text').getBoundingClientRect().height) }); })()`));
await shot('band-keybox');
// overlap check of the bottom-right buttons
const rects = await ev<string>(`JSON.stringify([...document.querySelectorAll('.tc-btn, .nt-rescue')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map(e => { const r = e.getBoundingClientRect(); return [e.className.replace('tc-btn ',''), Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }))`);
const R = JSON.parse(rects) as [string, number, number, number, number][];
let overlaps = 0;
for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i]!, b = R[j]!; if (a[1] < b[3] && b[1] < a[3] && a[2] < b[4] && b[2] < a[4]) { overlaps++; console.log('OVERLAP', a[0], b[0]); } }
console.log('buttons', rects, 'overlaps', overlaps);
console.log('errors', errs.length, errs.slice(0, 4));
await browser.close();
