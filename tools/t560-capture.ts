/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-60 (QA only, touches no game code): clue/puzzle prop captures for the Neon review (H-45), notes + start board, and the through-the-wall prompt scan.
//   npx tsx tools/t560-capture.ts [--out tools/out/t560] [--parts props,notes,walls]
// props: per puzzle, one contact sheet (4 headings, first one faces the nearest wall) at the puzzle prop and one at the clue prop. Hand-button label + tag spot are logged.
// notes: 7 note pages + the start-room blackboard.   walls: every non-door object, standing spots in OTHER rooms that still pick it (controller prompt) + the restroom mirror panel (faucet distance only).
// Uses the shared dev server on 5173 (never started or stopped here).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import { memoSkeleton, stepRooms, startRoomOf } from '../shared/memo';
import type { BuildingDef, FloorLayout, PuzzleDef } from '../shared/types';
import building from '../data/building.json';
import puzzlesJson from '../data/puzzles.json';
import lines from '../data/lines.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't560')));
const parts = arg('parts', 'props,notes,walls').split(',');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const report: Record<string, any> = {};
const files: string[] = [];
mkdirSync(out, { recursive: true });
const say = (k: string, v: unknown) => console.log(k, typeof v === 'string' ? v : JSON.stringify(v));
if (!(await fetch(base, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false))) { console.error('shared dev server 5173 is down - tell the coordinator, not starting it'); process.exit(2); }

const skeleton = memoSkeleton((puzzlesJson as unknown as { puzzles: PuzzleDef[] }).puzzles);
const floorOfRoom = (id: string): FloorLayout => LAYOUT.floors.find((f) => f.rooms.some((r) => r.id === id))!;
const BTN: Record<string, string> = (lines as any).ui?.prompt ?? {};
const btnLabel = (key: string): string => {
  const hit = (function find(o: any): string | undefined { for (const [k, v] of Object.entries(o ?? {})) { if (k === key && typeof v === 'string') return v; if (v && typeof v === 'object') { const r = find(v); if (r) return r; } } return undefined; })(lines);
  return hit ?? BTN[key] ?? key;
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
await ctx.addInitScript('window.__name = (f) => f;');
// the shared dev server hot-reloads while other agents edit code: stop the page from following (solo mode needs no websocket)
await ctx.addInitScript(`(() => { const W = window.WebSocket; const F = function (u, p) { if (p === 'vite-hmr' || (Array.isArray(p) && p.includes('vite-hmr'))) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 1 }; return new W(u, p); }; F.prototype = W.prototype; Object.assign(F, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = F; })();`);
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const sheetPage = await ctx.newPage();

const place = (f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const spotOf = (key: string): Promise<{ x: number; z: number; r: number } | null> => page.evaluate(`window.__sehwa.world.puzzleSpot(${JSON.stringify(key)})`) as any;
const waitSpot = async (key: string, ms = 7000) => { for (let t = 0; t < ms; t += 250) { const s = await spotOf(key); if (s) return s; await sleep(250); } return null; };
const setSolved = (team: number, solved: string[], notes: string[] = []) => page.evaluate(`(() => { for (var t = 0; t <= 8; t++) window.__sehwa.night.puzzle.setStatus({ team: t, keys: [], solved: ${JSON.stringify(solved)}, score: 0, escapedRank: null, notes: ${JSON.stringify(notes)} }); })()`);
const nearestWallYaw = (f: FloorLayout, x: number, z: number): number => {
  let best = Infinity, by = 0;
  for (const w of f.walls) {
    const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.z) * dz) / l2));
    const px = w.a.x + dx * t - x, pz = w.a.z + dz * t - z, d = Math.hypot(px, pz);
    if (d < best && d > 0.05) { best = d; by = Math.atan2(-px, -pz); }
  }
  return by;
};

/** four headings at one spot -> one contact sheet png */
async function scene(name: string, f: string, x: number, z: number, yaw0: number, info: Record<string, unknown> = {}) {
  await place(f, x, z, yaw0);
  await sleep(1400);
  const bufs: Buffer[] = [];
  const meta: any[] = [];
  for (let k = 0; k < 4; k++) {
    const yaw = yaw0 + (k * Math.PI) / 2;
    await look(yaw, -0.02);
    await sleep(550);
    meta.push(await page.evaluate(`(() => { var pl = window.__sehwa.player, pz = window.__sehwa.night.puzzle; return { room: window.__sehwa.world.roomAt(pl.pos.x, pl.pos.z).id, prompt: pl.prompt && pl.prompt.key, label: pz.label(pl.prompt, false), tag: pz.labelSpot(pl.prompt, false) }; })()`));
    bufs.push(await page.screenshot());
  }
  const html = `<body style="margin:0;background:#111"><div style="display:grid;grid-template-columns:960px 960px;gap:4px">${bufs.map((b, i) => `<div style="position:relative"><img src="data:image/png;base64,${b.toString('base64')}"><span style="position:absolute;left:6px;top:6px;color:#fff;background:#000a;font:14px sans-serif;padding:2px 6px">${name} #${i + 1}${i === 0 ? ' (faces nearest wall)' : ''}</span></div>`).join('')}</div></body>`;
  await sheetPage.setViewportSize({ width: 1928, height: 1204 });
  await sheetPage.setContent(html);
  await sleep(200);
  const file = `${name}.png`;
  await sheetPage.screenshot({ path: join(out, file) });
  files.push(file);
  return { file, at: { f, x: +x.toFixed(2), z: +z.toFixed(2) }, ...info, views: meta };
}

try {
  await page.goto(`${base}?mode=solo&chaser=0&intro=0&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(3000);
  const startRoom: string = await page.evaluate(`(() => { var w = window.__sehwa.world, pl = window.__sehwa.player; return w.roomAt(pl.pos.x, pl.pos.z).id; })()`) as any;
  const team = Number(startRoom.split('-')[1] ?? 1);
  say('start', { startRoom, team, startRoomOf: startRoomOf(team) });

  if (parts.includes('props')) {
    const rows: any[] = [];
    for (const step of skeleton) {
      if (!step.kind) continue;
      const rooms = stepRooms(step, team);
      const row: any = { id: step.id, title: step.title, kind: step.kind, puzzleRooms: rooms.puzzle, clueRoom: rooms.clue };
      await setSolved(team, step.requires ?? []);
      // puzzle prop(s)
      row.puzzle = [];
      for (const rid of rooms.puzzle) {
        const room = getRoom(LAYOUT, rid)!, fl = floorOfRoom(rid), c = roomCenter(room);
        await place(fl.id, c.x, c.z, 0); await sleep(800);
        let sp: { x: number; z: number } | null = null, face: number | null = null;
        if (step.kind === 'sync') {
          const sw = fl.objects.find((o) => o.kind === 'lightSwitch' && o.roomId === rid);
          if (sw) { sp = { x: sw.pos.x + sw.dir.x * 0.7, z: sw.pos.z + sw.dir.z * 0.7 }; face = Math.atan2(-(sw.pos.x - sp.x), -(sw.pos.z - sp.z)); }
        } else sp = await waitSpot(`${step.id}|${rid}`);
        if (!sp) { row.puzzle.push({ room: rid, error: 'no puzzle spot' }); continue; }
        await setSolved(team, step.requires ?? []);
        row.puzzle.push({ room: rid, ...(await scene(`prop-${step.id}-${rid}`, fl.id, sp.x, sp.z, face ?? nearestWallYaw(fl, sp.x, sp.z))) });
      }
      // clue prop
      const croom = getRoom(LAYOUT, rooms.clue)!, cfl = floorOfRoom(rooms.clue), cc = roomCenter(croom);
      await place(cfl.id, cc.x, cc.z, 0); await sleep(800);
      const cs = await waitSpot(`${step.id}|${rooms.clue}|clue`, 2500);
      await setSolved(team, step.requires ?? []);
      const pos = cs ?? cc;
      row.clue = { room: rooms.clue, hasClueSpot: !!cs, ...(await scene(`clue-${step.id}-${rooms.clue}`, cfl.id, pos.x, pos.z, nearestWallYaw(cfl, pos.x, pos.z))) };
      rows.push(row);
      say('prop', { id: row.id, title: row.title, puzzleLabel: row.puzzle.map((p: any) => p.views?.map((v: any) => v.label)), clueSpot: row.clue.hasClueSpot, clueLabel: row.clue.views.map((v: any) => v.label) });
    }
    report.props = rows;
  }

  if (parts.includes('notes')) {
    const NOTE_IDS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'];
    await place('5F', 40, 0.4, 0); await sleep(1500);
    await setSolved(team, [], NOTE_IDS);
    await page.evaluate('window.__sehwa.night.puzzle.showNotes()');
    await sleep(500);
    const n = await page.locator('.nt-list button').count();
    const texts: string[] = [];
    for (let i = 0; i < Math.max(n, 1); i++) {
      if (n) await page.locator('.nt-list button').nth(i).click();
      await sleep(250);
      texts.push((await page.locator('.nt-page').first().innerText().catch(() => '')).replace(/\n/g, ' / '));
      const f = `note-n${i + 1}.png`; await page.screenshot({ path: join(out, f) }); files.push(f);
    }
    await page.keyboard.press('Escape'); await sleep(300);
    report.notes = { buttons: n, texts };
    say('notes', { buttons: n });
    // start-room blackboard (west wall of the start room)
    const r = getRoom(LAYOUT, startRoom)!, c = roomCenter(r);
    await place('5F', r.rect.x0 + 2.6, c.z, Math.PI / 2); await look(Math.PI / 2, 0.02); await sleep(2500);
    const f = 'startBoard.png'; await page.screenshot({ path: join(out, f) }); files.push(f);
    report.startBoard = { room: startRoom, file: f };
  }

  if (parts.includes('walls')) {
    const REACH = 1.6, STEP = 0.25, WALL_MIN = 0.3;
    const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
    const wallDist = (f: FloorLayout, x: number, z: number) => { let b = Infinity; for (const w of f.walls) { const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.z) * dz) / l2)); b = Math.min(b, Math.hypot(w.a.x + dx * t - x, w.a.z + dz * t - z)); } return b; };
    const hits: any[] = [], mirror: any[] = [];
    for (const f of LAYOUT.floors) {
      const walk = [...f.rooms.map((r) => ({ id: r.id, rect: r.rect })), ...f.stairs.map((rect, i) => ({ id: `stairs${i}`, rect }))];
      const where = (x: number, z: number) => walk.find((w) => inRect(w.rect, x, z))?.id ?? null;
      const cand: { oid: string; kind: string; room: string; ox: number; oz: number; pts: [number, number][] }[] = [];
      for (const o of f.objects) {
        if (o.kind === 'door') continue;
        const own = getRoom(LAYOUT, o.roomId)?.rect; if (!own) continue;
        const pts: [number, number][] = [];
        for (let x = o.pos.x - REACH; x <= o.pos.x + REACH; x += STEP) for (let z = o.pos.z - REACH; z <= o.pos.z + REACH; z += STEP) {
          if (Math.hypot(x - o.pos.x, z - o.pos.z) > REACH || inRect(own, x, z) || !where(x, z) || wallDist(f, x, z) < WALL_MIN) continue;
          pts.push([+x.toFixed(3), +z.toFixed(3)]);
        }
        if (pts.length) cand.push({ oid: o.id, kind: o.kind, room: o.roomId, ox: o.pos.x, oz: o.pos.z, pts });
        if (o.kind === 'faucet' && getRoom(LAYOUT, o.roomId)?.type === 'wc') {
          const near = new Map<string, number>(); const samp = new Map<string, [number, number]>();
          for (let x = o.pos.x - 1.5; x <= o.pos.x + 1.5; x += STEP) for (let z = o.pos.z - 1.5; z <= o.pos.z + 1.5; z += STEP) {
            if (Math.hypot(x - o.pos.x, z - o.pos.z) > 1.6 * 0.9 || inRect(own, x, z)) continue;
            const w = where(x, z); if (!w || wallDist(f, x, z) < WALL_MIN) continue;
            near.set(w, (near.get(w) ?? 0) + 1); if (!samp.has(w) || Math.hypot(x - o.pos.x, z - o.pos.z) < Math.hypot(samp.get(w)![0] - o.pos.x, samp.get(w)![1] - o.pos.z)) samp.set(w, [+x.toFixed(2), +z.toFixed(2)]);
          }
          if (near.size) mirror.push({ floor: f.id, faucet: o.id, wc: o.roomId, standingIn: Object.fromEntries(near), closest: Object.fromEntries(samp), faucetPos: o.pos, button: (lines as any).ui?.style?.mirror ?? '다시 꾸미기' });
        }
      }
      if (!cand.length) continue;
      const res: any[] = await page.evaluate(`(() => { var P = window.__sehwa.player; var cand = ${JSON.stringify(cand)}; var out = [];
        P.hiddenIn = null; P.setFloor(${JSON.stringify(f.id)}, { x: cand[0].pts[0][0], z: cand[0].pts[0][1] }); P.rebuildColliders();
        for (var c of cand) { var seen = []; for (var q of c.pts) { P.pos = { x: q[0], z: q[1] }; P.yaw = Math.atan2(-(c.ox - q[0]), -(c.oz - q[1])); P.refreshPrompt();
          if (P.prompt && P.prompt.id === c.oid) seen.push(q); }
          if (seen.length) out.push({ oid: c.oid, kind: c.kind, room: c.room, n: seen.length, of: c.pts.length, sample: seen.slice(0, 3), key: null }); }
        return out; })()`) as any;
      for (const r of res) {
        const o = f.objects.find((x) => x.id === r.oid)!;
        const key = (await page.evaluate(`(() => { var P = window.__sehwa.player; P.setFloor(${JSON.stringify(f.id)}, { x: ${r.sample[0][0]}, z: ${r.sample[0][1]} }); P.rebuildColliders(); P.pos = { x: ${r.sample[0][0]}, z: ${r.sample[0][1]} }; P.yaw = Math.atan2(-(${o.pos.x} - ${r.sample[0][0]}), -(${o.pos.z} - ${r.sample[0][1]})); P.refreshPrompt(); return P.prompt && P.prompt.key; })()`)) as string | null;
        const standing = [...new Set(r.sample.map((s: number[]) => where(s[0]!, s[1]!)))];
        hits.push({ floor: f.id, object: r.oid, kind: r.kind, objectRoom: r.room, standingIn: standing, button: key ? btnLabel(key) : null, key, spots: r.n, of: r.of, sample: r.sample });
      }
      say('walls', { floor: f.id, objectsWithLeak: res.length });
    }
    // in-game check of the restroom mirror panel from the closest outside spot of each faucet
    for (const m of mirror) {
      const [where0, pt] = Object.entries(m.closest)[0] as [string, [number, number]];
      const fp = m.faucetPos as { x: number; z: number };
      await place(m.floor, pt[0], pt[1], Math.atan2(-(fp.x - pt[0]), -(fp.z - pt[1])));
      await look(Math.atan2(-(fp.x - pt[0]), -(fp.z - pt[1])), 0);
      await sleep(2200);
      m.standAt = { room: where0, x: pt[0], z: pt[1] };
      m.panelOn = await page.evaluate(`!!document.querySelector('.sty-mirror.on')`);
      m.playerRoom = await page.evaluate(`window.__sehwa.world.roomAt(window.__sehwa.player.pos.x, window.__sehwa.player.pos.z).id`);
      const f = `mirror-${m.faucet}.png`; await page.screenshot({ path: join(out, f) }); files.push(f);
      say('mirror', { faucet: m.faucet, from: m.standAt, playerRoom: m.playerRoom, panelOn: m.panelOn });
    }
    await place('5F', 40, 0.4, 0);
    report.wallPrompts = hits;
    report.restroomMirrorPanel = mirror;
    say('walls-total', { leakingObjects: hits.length, restroomFaucetsReachableFromOutside: mirror.length });
  }
} catch (e) {
  report.fatal = String((e as Error).stack ?? e);
  console.error('FATAL', report.fatal);
} finally {
  report.files = files;
  report.consoleErrors = errors.slice(0, 25);
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  say('files', files);
  console.log('console errors:', errors.length, errors.slice(0, 5));
  await browser.close().catch(() => {});
  process.exit(0);
}
