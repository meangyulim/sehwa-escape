/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes the in-tab solo server and debug globals */
// Teacher walkthrough manual captures (12/22): ?mode=solo on the shared dev server 5173 (never started or stopped here).
// For each puzzle, in play order: the clue prop (with its wall tag), the puzzle prop, the opened puzzle paper with the clue pinned beside it, then the one
// picture the whole team sees (T5-106) after the in-tab server solves it (room.solve, the same path a right answer takes). Also the special rooms and the exit.
//   npx tsx tools/manual-capture.ts [--out tools/out/manual/steps] [--size 1180x820]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 'manual', 'steps')));
const [W, H] = arg('size', '1180x820').split('x').map(Number) as [number, number];
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
if (!(await fetch(base, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false))) { console.error('5173 down'); process.exit(2); }

const PUZ = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'data/puzzles.json'), 'utf8')).puzzles as any[];
const NOHMR = `(() => { const W = window.WebSocket; const F = function (u, p) { if (p === 'vite-hmr' || (Array.isArray(p) && p.includes('vite-hmr'))) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 1 }; return new W(u, p); }; F.prototype = W.prototype; Object.assign(F, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = F; })();`;
const errors: string[] = [];
const report: any[] = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await ctx.addInitScript('window.__name = (f) => f;');
await ctx.addInitScript(NOHMR);
const page: Page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const place = (f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const spotOf = (key: string): Promise<{ x: number; z: number; r: number; h?: number } | null> => page.evaluate(`window.__sehwa.world.puzzleSpot(${JSON.stringify(key)})`) as any;
const waitSpot = async (key: string, ms = 6000) => { for (let t = 0; t < ms; t += 250) { const s = await spotOf(key); if (s) return s; await sleep(250); } return null; };
const roomOf = (id: string) => LAYOUT.floors.flatMap((f) => f.rooms.map((r) => ({ f: f.id, r }))).find((x) => x.r.id === id);
const shot = async (name: string) => { await page.screenshot({ path: join(out, name) }); return name; };
const closeAll = async () => { await page.evaluate(`(() => { var n = window.__sehwa.night; n.puzzle.close && n.puzzle.close(); n.memo && n.memo.close && n.memo.close(); })()`).catch(() => 0); await page.keyboard.press('Escape').catch(() => 0); await sleep(400); };
const hand = () => page.evaluate(`(() => { var b = document.querySelector('.tc-act'); var t = document.querySelector('.wp-tag.on'); return { btn: b ? b.textContent : null, tag: t ? t.textContent : null }; })()`) as Promise<{ btn: string | null; tag: string | null }>;
const sheetText = () => page.evaluate(`(function(){ var e = document.querySelector('.puzzle-sheet.open'); return e ? e.innerText.replace(/\\n+/g,' / ').slice(0, 400) : ''; })()`) as Promise<string>;
const variantOf = () => page.evaluate(`(() => { var s = window.__solo; var room = s.room; var me = Array.from(room.players.values())[0]; return { code: room.code, team: me.team }; })()`) as Promise<{ code: string; team: number }>;

/** stand `d` m from a spot toward the room centre (or from the nearest wall when `wall`), facing the spot */
function standAt(f: string, room: { rect: { x0: number; x1: number; z0: number; z1: number } }, s: { x: number; z: number }, d: number, wall: boolean): { x: number; z: number; yaw: number } {
  if (wall) {
    const walls = LAYOUT.floors.find((x) => x.id === f)!.walls; let best = 1e9, ux = 0, uz = 1;
    for (const w of walls) { const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((s.x - w.a.x) * dx + (s.z - w.a.z) * dz) / l2)); const px = w.a.x + dx * t - s.x, pz = w.a.z + dz * t - s.z, dd = Math.hypot(px, pz); if (dd < best && dd > 0.05) { best = dd; ux = px / dd; uz = pz / dd; } }
    const x = s.x - ux * d, z = s.z - uz * d;
    return { x, z, yaw: Math.atan2(-ux, -uz) };
  }
  const cx = (room.rect.x0 + room.rect.x1) / 2, cz = (room.rect.z0 + room.rect.z1) / 2;
  let vx = cx - s.x, vz = cz - s.z; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
  const x = s.x + vx * d, z = s.z + vz * d;
  return { x, z, yaw: Math.atan2(-(s.x - x), -(s.z - z)) };
}
const solved = new Set<string>();
const solve = async (id: string) => {
  if (solved.has(id)) return; solved.add(id);
  await page.evaluate(`(() => { var s = window.__solo; var q = Array.from(s.room.players.values())[0]; s.room.solve(q, ${JSON.stringify(PUZ.find((p) => p.id === id))}); })()`);
  await sleep(1200);
};

try {
  await page.goto(`${base}?mode=solo&chaser=0&intro=0&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(4000);
  await page.addStyleTag({ content: '.coach{display:none!important}.minimap::before{display:block!important}' });      // this script jumps from room to room and never walks, so the practice would never end
  console.log('room', JSON.stringify(await variantOf()));
  await shot('00-start-classroom.png');

  // play order for the manual (T5-102): first → A → B → C (two steps each) → spare (2) → the three traces
  const steps: { id: string; room: string; clueRoom?: string; pitch?: number }[] = [
    { id: 'p-5f-locker', room: '3-1', pitch: -0.12 },
    { id: 'p-4f-piano', room: '4f-music', clueRoom: '4f-council', pitch: -0.18 },
    { id: 'p-4f-hall', room: 'm45-hall', pitch: -0.05 },
    { id: 'p-3f-switch', room: '2-3', pitch: -0.05 },
    { id: 'p-2f-keybox', room: '2f-main-office', clueRoom: '2f-main-office', pitch: -0.05 },
    { id: 'p-2f-tray', room: 'm25-cafeteria', clueRoom: 'm35-cafeteria', pitch: -0.3 },
    { id: 'p-1f-indicator', room: '1f-chem', pitch: -0.08 },
    { id: 'p-b1-circuit', room: 'b1-physics', clueRoom: 'b1-physics', pitch: -0.1 },
    { id: 'p-b1-earth', room: 'b1-earth', pitch: -0.18 },
    { id: 'p-2f-pc', room: '2f-computer', pitch: -0.2 },
    { id: 'p-1f-library', room: '1f-library', clueRoom: '1f-library', pitch: -0.15 },
    { id: 'p-6f-cafe', room: '6f-study', pitch: -0.12 },
  ];
  let n = 1;
  for (const st of steps) {
    const q = PUZ.find((p) => p.id === st.id)!;
    for (const r of (q.requires ?? []) as string[]) await solve(r);
    const row: any = { id: st.id };
    const tag = String(n).padStart(2, '0') + '-' + st.id.replace(/^p-/, '');
    // clue prop
    if (st.clueRoom) {
      const R = roomOf(st.clueRoom)!;
      await place(R.f, (R.r.rect.x0 + R.r.rect.x1) / 2, (R.r.rect.z0 + R.r.rect.z1) / 2, 0); await sleep(2500);
      const cs = await waitSpot(`${st.id}|${st.clueRoom}|clue`);
      if (cs) {
        const p = standAt(R.f, R.r, cs, 1.5, true);
        await place(R.f, p.x, p.z, p.yaw); await sleep(2200); await look(p.yaw, -0.03); await sleep(900);
        row.clue = await hand(); row.clueShot = await shot(`${tag}-a-clue.png`);
        // the clue is a picture (T5-74): the hand button opens it full size
        await page.locator('.tc-act').click({ timeout: 3000 }).catch(() => 0); await sleep(1500); row.cluePaper = await shot(`${tag}-a2-card.png`); await closeAll();
      } else row.clue = 'no spot';
    }
    // puzzle prop
    const R = roomOf(st.room)!;
    await place(R.f, (R.r.rect.x0 + R.r.rect.x1) / 2, (R.r.rect.z0 + R.r.rect.z1) / 2, 0); await sleep(2500);
    // the sync switch has no prop spot: it is the room's light switch (puzzle.ts switchSpot)
    const sw = st.id === 'p-3f-switch' ? LAYOUT.floors.flatMap((f) => f.objects).find((o) => o.kind === 'lightSwitch' && o.roomId === st.room) : undefined;
    const ps = sw ? { x: sw.pos.x, z: sw.pos.z, r: 2.4 } : await waitSpot(`${st.id}|${st.room}`);
    if (ps) {
      const p = standAt(R.f, R.r, ps, sw ? 1.3 : 1.4, !!sw);
      await place(R.f, p.x, p.z, p.yaw); await sleep(2200); await look(p.yaw, st.pitch ?? -0.1); await sleep(900);
      row.prop = await hand(); row.propShot = await shot(`${tag}-b-prop.png`);
      await page.locator('.tc-act').click({ timeout: 3000 }).catch(() => 0);
      await sleep(1800);
      row.paper = await sheetText(); row.paperShot = await shot(`${tag}-c-paper.png`);
      await closeAll();
    } else row.prop = 'no spot';
    for (let i = 0; i < 40 && await page.locator('.mo').count(); i++) await sleep(300);      // an earlier picture first
    await solve(st.id);
    if (st.id === 'p-4f-hall') { await sleep(2500); await shot(`${tag}-d0-cue.png`); await place('4F', 15.9, -4.2, 0); await sleep(1500); }      // the hall's picture comes after the visit, or on leaving
    await page.waitForSelector('.mo.on', { timeout: 9000 }).catch(() => 0); await sleep(700);
    row.moment = await page.evaluate(`(() => { var m = document.querySelector('.mo'); return m ? m.innerText.replace(/\\n+/g, ' / ') : document.querySelector('.speech').textContent; })()`); row.momentShot = await shot(`${tag}-d-moment.png`);
    await closeAll();
    report.push(row); console.log(JSON.stringify({ id: row.id, clue: row.clue, prop: row.prop, paper: String(row.paper).slice(0, 80), moment: String(row.moment).slice(0, 80) }));
    n++;
  }
  // special rooms: broadcast, detention calendar is the keybox clue above, exit with three keys
  for (const [name, roomId, pitch] of [['broadcast', '1f-broadcast', -0.1], ['exit', '1f-door-main', -0.03]] as [string, string, number][]) {
    const R = roomOf(roomId); if (!R) { console.log('no room', roomId); continue; }
    const cx = (R.r.rect.x0 + R.r.rect.x1) / 2, cz = (R.r.rect.z0 + R.r.rect.z1) / 2;
    const yaw = name === 'exit' ? Math.PI : 0;
    await place(R.f, cx, name === 'exit' ? R.r.rect.z0 + 1.6 : cz, yaw); await sleep(2500); await look(yaw, pitch); await sleep(900);
    const h = await hand(); await shot(`90-${name}.png`); console.log(name, JSON.stringify(h));
    await page.locator('.tc-act').click({ timeout: 3000 }).catch(() => 0); await sleep(1500);
    console.log(name, 'sheet', await sheetText()); await shot(`90-${name}-open.png`);
    if (name === 'exit') { await page.locator('.pz-key.wide').click({ timeout: 3000 }).catch(() => 0); for (let t = 0; t < 6; t++) { await sleep(1500); await shot(`91-escape-${t}.png`); } }
    else await closeAll();
  }
} catch (e) {
  console.error('FATAL', (e as Error).stack ?? e);
} finally {
  writeFileSync(join(out, 'report.json'), JSON.stringify({ steps: report, errors: errors.slice(0, 30) }, null, 2));
  console.log('console errors:', errors.length, errors.slice(0, 5));
  await browser.close().catch(() => {});
  process.exit(0);
}
