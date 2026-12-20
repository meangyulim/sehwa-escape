/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-58 extras (QA only, touches no game code). Own Vite on a free port; never 5173/8787.
//   npx tsx tools/t558-check.ts [--out tools/out/t558]
// e = three side entrances (captures + door.open), w = chalk through wall (prompt of another room's object), r = removed actions (kinds, buttons)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't558')));
const parts = arg('parts', 'e,w,r').split(',');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const report: Record<string, unknown> = {};
mkdirSync(out, { recursive: true });
const sayRow = (k: string, v: unknown) => console.log(k, JSON.stringify(v));

const { createServer } = await import('vite');
const vite = await createServer({ root: join(import.meta.dirname, '..', 'client'), logLevel: 'silent', server: { host: '127.0.0.1', port: 5183, strictPort: false, hmr: false, watch: null } });
await vite.listen();
const mbase = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
async function soloOpen(query = 'chaser=0&intro=0') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[solo] ${String(e)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[solo] ${m.text()}`); });
  await page.route('**/config.json*', (r) => r.fulfill({ json: { serverUrl: 'ws://127.0.0.1:8798' } }));
  await page.goto(`${mbase}?mode=solo&${query}&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
  return { ctx, page };
}
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (page: Page, yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, name) });

try {
  const { ctx, page } = await soloOpen();
  if (parts.includes('e')) {
    const rows: any[] = [];
    for (const id of ['1f-door-w', '1f-door-w2', '1f-door-e']) {
      const r = getRoom(LAYOUT, id)!; const c = roomCenter(r);
      const row: any = { room: id, rect: r.rect, doors: r.doors };
      // inside looking out toward the corridor (north), then walking test: stand in the room, see whether collision lets us reach the corridor
      await place(page, '1F', c.x, c.z, 0); await look(page, 0, -0.05); await sleep(4500);
      await shot(page, `e-${id}-inside.png`);
      row.corridor = null;
      // from the corridor (z 0) looking at the room (south), then from the room's edge looking out; long waits because the floor streams in
      await place(page, '1F', c.x, 0, Math.PI); await look(page, Math.PI, -0.08); await sleep(4000);
      await shot(page, `e-${id}-fromCorridor.png`);
      await place(page, '1F', c.x, r.rect.z0 + 2.5, Math.PI); await look(page, Math.PI, -0.05); await sleep(2500);
      await shot(page, `e-${id}-mid.png`);
      // simulate walking straight from room center to corridor using the player controller
      const fzN = 0;
      row.walk = await page.evaluate(`(async () => { var P = window.__sehwa.player; var fz = 0; var sz = ${c.z}; var res = { start: sz, end: null, moved: false };
        window.__solo.room.place(Array.from(window.__solo.room.players.values())[0], { f: '1F', x: ${c.x}, z: sz, yaw: 0 }, 'spawn', Date.now());
        await new Promise(r => setTimeout(r, 600)); P.yaw = ${fzN < c.z ? 0 : Math.PI};
        var key = 'KeyW'; window.dispatchEvent(new KeyboardEvent('keydown', { code: key, key: 'w' }));
        await new Promise(r => setTimeout(r, 3500)); window.dispatchEvent(new KeyboardEvent('keyup', { code: key, key: 'w' }));
        res.end = P.pos ? P.pos.z : null; res.moved = true; return res; })()`);
      rows.push(row); sayRow('entrance', { room: id, walk: row.walk, roomZ: [r.rect.z0, r.rect.z1] });
    }
    report.entrances = rows;
  }
  if (parts.includes('w')) {
    const rows: any[] = [];
    const F = LAYOUT.floors.find((f) => f.id === '5F')!;
    const objRoom = new Map(F.objects.map((o) => [o.id, o.roomId]));
    for (const r of F.rooms.filter((x) => /^3-\d+$/.test(x.id))) {
      const bad: any[] = [];
      const pts: [number, number, number][] = [];
      const { x0, x1, z0, z1 } = r.rect;
      for (let k = 1; k <= 5; k++) {
        const t = k / 6;
        pts.push([x0 + 0.35, z0 + (z1 - z0) * t, -Math.PI / 2]);   // west wall
        pts.push([x1 - 0.35, z0 + (z1 - z0) * t, Math.PI / 2]);    // east wall
        pts.push([x0 + (x1 - x0) * t, z0 + 0.35, 0]);              // north
        pts.push([x0 + (x1 - x0) * t, z1 - 0.35, Math.PI]);        // south
      }
      for (const [x, z, yaw] of pts) {
        await place(page, '5F', x, z, yaw); await look(page, yaw, 0); await sleep(120);
        const pr = await page.evaluate('(() => { var q = window.__sehwa.player.prompt; return q ? { id: q.id, key: q.key, room: q.def && q.def.roomId } : null; })()') as any;
        if (pr && pr.room && pr.room !== r.id && pr.key !== 'hideSpot.leave') bad.push({ at: [+x.toFixed(1), +z.toFixed(1)], yaw: +yaw.toFixed(2), ...pr });
      }
      rows.push({ room: r.id, foreignPrompts: bad }); sayRow('wall', { room: r.id, foreign: bad.length, sample: bad.slice(0, 2) });
    }
    void objRoom;
    report.wallPick = rows;
  }
  if (parts.includes('r')) {
    const kinds = new Set<string>(); for (const f of LAYOUT.floors) for (const o of f.objects) kinds.add(o.kind);
    const ui = await page.evaluate(() => ({ btns: Array.from(document.querySelectorAll('button, .key, [class*=jump], [class*=btn]')).map((b) => (b.className + ':' + (b as HTMLElement).innerText).slice(0, 40)).slice(0, 60), text: document.body.innerText.match(/점프|의자|블라인드|전자칠판|칠판 켜/g) }));
    report.removed = { kinds: [...kinds], forbidden: [...kinds].filter((k) => ['chair', 'blind', 'smartBoard'].includes(k)), ui };
    sayRow('removed', report.removed);
    await place(page, '5F', 40, 0.4, 0); await sleep(500);
    const y0 = await page.evaluate('window.__sehwa.player.y ?? 0');
    await page.keyboard.press('Space'); await sleep(250);
    const y1 = await page.evaluate('window.__sehwa.player.y ?? 0');
    report.spaceJump = { y0, y1 }; sayRow('space', report.spaceJump);
    await shot(page, 'r-hud.png');
  }
  await ctx.close();
} catch (e) { report.fatal = String((e as Error).stack ?? e); console.error('FATAL', report.fatal); }
finally {
  await browser.close().catch(() => {}); await vite.close().catch(() => {});
  report.consoleErrors = errors.slice(0, 25);
  writeFileSync(join(out, 'report-extras.json'), JSON.stringify(report, null, 2));
  console.log('console errors:', errors.length, errors.slice(0, 8));
  process.exit(0);
}
