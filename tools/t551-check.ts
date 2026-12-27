/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-51 patch-B/C screen check (QA only, touches no game code). Puzzle hands (item 7) and the WebKit phone (item 8) reuse tools/t540-check.ts:
//   npx tsx tools/t540-check.ts --parts 1 --out tools/out/t551/p1      npx tsx tools/t540-check.ts --parts 3 --out tools/out/t551/p3
//   npx tsx tools/t551-check.ts [--out tools/out/t551] [--parts s,o,k,f,r,g]
// Solo parts need the shared dev server on 5173 (never started/stopped here). Part g (3 students + teacher) runs a private server (8799) and Vite (5181+).
//   s = tint caught -> in-place 3 s wipe (spare), hidden variant, 2 per round then office (T5-34)   o = office auto wipe (tint -> earring), no wipe button
//   k = chalk throw flight (T5-25)   f = floor colors: stair number plates / landings, 3F-4F corridor, 4F music anteroom (T5-36)
//   r = 6F hall / cheer band / cafe counter + safe, 5F study, 1F west entrance, cafeteria 2F/3F, elevator card-key sign (T5-38/39)
//   g = earring glint (same team only, hidden behind a wall) + friend's view of the wipe (T5-34)
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't551')));
const parts = arg('parts', 's,o,k,f,r,g').split(',');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const report: Record<string, unknown> = {};
mkdirSync(out, { recursive: true });
const solo = parts.some((p) => 'sokfr'.includes(p));
if (solo && !(await fetch(base, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false))) { console.error('5173 is down (tell the lead)'); process.exit(1); }

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
async function open(query = 'chaser=0&intro=0', w = 1280, h = 800) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&${query}&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
  return { ctx, page };
}
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (page: Page, yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const me = (page: Page, code: string) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; ${code} })()`);
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, name) });
const sayRow = (k: string, v: unknown) => console.log(k, JSON.stringify(v));
/** yaw so the camera looks from (x,z) toward (tx,tz): forward = (-sin yaw, -cos yaw) */
const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));
const status = (page: Page) => me(page, 'return { st: p.state, style: p.style, spares: p.spares, spare: p.spare ? { left: Math.round(p.spare.until - Date.now()) } : null, wipeSince: p.wipeSince !== null, hid: p.hideSpot, f: p.f };');
const caption = (page: Page) => page.evaluate(() => (document.querySelector('.caption') as HTMLElement | null)?.innerText ?? '');
/** same branch as room.ts chaser 'caught' event (canSpare ? sparePlayer : catchPlayer). The chaser avoids the night floor early in a round, so the event itself is replayed */
const chaserCatch = (page: Page) => me(page, `var now = Date.now(); if (p.state !== 'free' && p.state !== 'hidden') return 'skip'; if ((p.style & 1) !== 0 && p.spares < 2) { room.sparePlayer(p, now); return 'spare'; } room.catchPlayer(p, now, 'caught'); return 'office';`);

// ---------- s. tint caught -> spared in place (T5-34) ----------
if (parts.includes('s')) {
  const { ctx, page } = await open();
  const r31 = getRoom(LAYOUT, '3-1')!, c = roomCenter(r31);
  const rows: any[] = [];
  await place(page, '5F', c.x, c.z, 0); await sleep(1200);
  for (let n = 1; n <= 3; n++) {
    await me(page, 'p.style = 1; p.graceUntil = 0; room.rosterDue = true;');
    await sleep(600);
    const posBefore = await me(page, 'return { f: p.f, x: +p.x.toFixed(2), z: +p.z.toFixed(2) };');
    const verdict = await chaserCatch(page);
    await sleep(150); await shot(page, `s${n}-0-plus0.15s.png`);
    await sleep(350);
    const row: any = { catch: n, branch: verdict, posBefore, t0: await status(page), cap0: await caption(page) };
    await shot(page, `s${n}-1-start.png`);
    await sleep(1400);
    row.t15 = await status(page);
    row.fx = await page.evaluate(() => { const f = document.querySelector('.sty-wipe-fx') as HTMLElement | null; return f ? { cls: f.className, op: getComputedStyle(f).opacity } : null; });
    row.wipeButtons = await page.locator('.sty-wipe').count();
    row.moveBlocked = await (async () => { const a = await me(page, 'return [p.x, p.z];') as number[]; await page.keyboard.down('KeyW'); await sleep(500); await page.keyboard.up('KeyW'); const b = await me(page, 'return [p.x, p.z];') as number[]; return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) < 0.3; })();
    await shot(page, `s${n}-2-wiping.png`);
    await sleep(2600);
    row.t45 = await status(page);
    row.cap45 = await caption(page);
    row.posAfter = await me(page, 'return { f: p.f, x: +p.x.toFixed(2), z: +p.z.toFixed(2) };');
    await shot(page, `s${n}-3-after.png`);
    rows.push(row); sayRow('spare', row);
    if (n === 3) {
      await sleep(2500);
      await shot(page, 's3-4-office-seat.png');
      row.seatedClass = await page.evaluate(() => document.body.className);
    } else { await sleep(1500); await me(page, 'p.graceUntil = 0;'); }
  }
  report.spare = rows;
  await ctx.close();

  // hidden variant: tint on, inside the podium, caught -> comes out in place and is released after 3 s
  const w = await open('chaser=0&intro=0&floor=5F');
  const spots = LAYOUT.floors.filter((f) => f.id === '5F').flatMap((f) => f.hideSpots.map((h) => ({ f, h, room: f.rooms.find((r) => r.id === h.roomId)! })));
  const t = spots.find((s) => s.room.type === 'classroom' && s.h.id.endsWith('-h1'))!;
  const cx = (t.room.rect.x0 + t.room.rect.x1) / 2, cz = (t.room.rect.z0 + t.room.rect.z1) / 2, d = Math.hypot(cx - t.h.pos.x, cz - t.h.pos.z) || 1;
  const sx = t.h.pos.x + ((cx - t.h.pos.x) / d) * 0.7, sz = t.h.pos.z + ((cz - t.h.pos.z) / d) * 0.7;
  await place(w.page, '5F', sx, sz, 0); await sleep(1000);
  await look(w.page, yawTo(sx, sz, t.h.pos.x, t.h.pos.z), -0.1); await sleep(400);
  await me(w.page, 'p.style = 1; room.rosterDue = true;');
  await w.page.evaluate('window.__sehwa.input.pressInteract()'); await sleep(1800);
  const h: any = { spot: t.h.id, hiddenBefore: await w.page.evaluate('window.__sehwa.player.hiddenIn'), serverBefore: await status(w.page) };
  await shot(w.page, 's4-1-hidden.png');
  h.branch = await me(w.page, `var now = Date.now(); if (p.state === 'hidden' && (p.style & 1) && p.spares < 2) { room.sparePlayer(p, now); return 'spare(hidden)'; } return 'not hidden: ' + p.state;`);
  const wTl: any[] = [];
  for (let i = 0; i < 16; i++) { wTl.push({ t: i * 0.25, w: await w.page.evaluate('+window.__sehwa.player.hideView.w.toFixed(2)'), hid: await w.page.evaluate('window.__sehwa.player.hiddenIn') }); await sleep(250); }
  h.hideViewTimeline = wTl.filter((_, i) => i % 2 === 0);
  h.t07 = await status(w.page); h.clientHiddenIn = await w.page.evaluate('window.__sehwa.player.hiddenIn'); h.cap = await caption(w.page);
  await shot(w.page, 's4-2-popped-out.png');
  await sleep(3800);
  h.t45 = await status(w.page); h.clientHiddenIn45 = await w.page.evaluate('window.__sehwa.player.hiddenIn');
  await shot(w.page, 's4-3-after.png');
  sayRow('spare-hidden', h); report.spareHidden = h;
  await w.ctx.close();
}

// ---------- o. office: auto wipe tint -> earring, no wipe button ----------
if (parts.includes('o')) {
  const { ctx, page } = await open();
  await me(page, 'p.style = 5; room.rosterDue = true;'); await sleep(500);   // tint + earring
  await me(page, 'room.catchPlayer(p, Date.now(), "caught");');
  const samples: any[] = [];
  const t0 = Date.now();
  for (const [at, name] of [[2.0, 'o1-seat-tint'], [3.6, 'o1b-seat-earring'], [5.5, 'o2-seat-done']] as const) {
    await sleep(Math.max(0, at * 1000 - (Date.now() - t0)));
    const row: any = { t: +((Date.now() - t0) / 1000).toFixed(1), ...(await status(page)), wipeButtons: await page.locator('.sty-wipe').count(), hasStand: await page.locator('.cv-btn').count() };
    row.fx = await page.evaluate(() => { const f = document.querySelector('.sty-wipe-fx') as HTMLElement | null; return f ? { cls: f.className, op: getComputedStyle(f).opacity } : null; });
    row.seated = await page.evaluate(() => document.body.classList.contains('seated'));
    samples.push(row); sayRow('office-wipe', row);
    await shot(page, `${name}.png`);
  }
  report.officeWipe = samples;
  await ctx.close();
}

// ---------- k. chalk throw (T5-25) ----------
if (parts.includes('k')) {
  const { ctx, page } = await open();
  const chalk = LAYOUT.floors.find((f) => f.id === '5F')!.objects.find((o: any) => o.id === '3-1-chalk' || o.kind === 'chalk') as any;
  const row: any = { chalk: chalk && { id: chalk.id, x: +chalk.pos.x.toFixed(2), z: +chalk.pos.z.toFixed(2) } };
  const sx = chalk.pos.x + 0.9, sz = chalk.pos.z;
  await place(page, '5F', sx, sz, 0); await look(page, Math.PI / 2, -0.35); await sleep(1500);   // facing west (-x) at the tray
  row.promptBefore = await page.evaluate('(() => { var p = window.__sehwa.player.prompt; return p ? p.key : null; })()');
  await page.evaluate('window.__sehwa.input.pressInteract()'); await sleep(1200);
  row.held = await page.evaluate('window.__sehwa.player.hasChalk');
  // carry it to the west end of the 3F corridor (open floor, no desks): target = end wall - 0.25 m, ~3.3 m ahead, so the landing is big enough to read
  await place(page, '3F', 3.6, 0.0, Math.PI / 2); await look(page, Math.PI / 2, -0.3); await sleep(3500);
  row.standAt = { f: '3F', x: 3.6, z: 0 }; row.heldAfterMove = await page.evaluate('window.__sehwa.player.hasChalk');
  const scan = `(() => { var out = []; var dust = 0; window.__sehwa.world.root.traverse(function (o) { var g = o.isMesh && o.geometry && o.geometry.parameters; if (!g) return; if (g.radiusTop === 0.008 && g.height === 0.08) out.push({ y: +o.position.y.toFixed(3), x: +o.position.x.toFixed(2), s: +o.scale.x.toFixed(2) }); if (g.width === 0.03 && g.height === 0.03 && o.visible) dust++; }); return { chalk: out, dust: dust }; })()`;
  const tl: any[] = [];
  await page.evaluate('window.__sehwa.input.pressThrow()');
  const t0 = Date.now();
  const marks: [number, string][] = [[0.12, 'k1-flight'], [0.35, 'k1b-flight-late'], [0.8, 'k2-landed-dust'], [2.5, 'k3-resting'], [6.3, 'k4-gone']];
  let mi = 0;
  while (Date.now() - t0 < 6800) {
    const t = (Date.now() - t0) / 1000;
    const s: any = await page.evaluate(scan);
    tl.push({ t: +t.toFixed(2), n: s.chalk.length, y: s.chalk[0]?.y ?? null, x: s.chalk[0]?.x ?? null, dust: s.dust, sc: s.chalk[0]?.s ?? null });
    if (mi < marks.length && t >= marks[mi]![0]) { await shot(page, `${marks[mi]![1]}.png`); mi++; }
    await sleep(20);
  }
  const ys = tl.filter((x) => x.y !== null).map((x) => x.y as number);
  const floorY = Math.min(...ys), yMax = Math.max(...ys) - floorY;
  const flightSamples = tl.filter((x) => x.y !== null && x.t < 0.6).length;
  const landed = tl.find((x) => x.y !== null && x.y - floorY < 0.05);
  const gone = tl.find((x) => x.n === 0 && x.t > 1);
  row.timeline = tl.filter((_, i) => i % 5 === 0);
  row.summary = { flightSamples, maxHeight: +yMax.toFixed(2), landedAt: landed?.t ?? null, dustSeen: tl.some((x) => x.dust > 0), firstGoneAt: gone?.t ?? null, handEmptyAfterThrow: (await page.evaluate('window.__sehwa.player.hasChalk')) === false };
  sayRow('chalk', row.summary); report.chalk = row;
  await ctx.close();
}

// ---------- f. floor colors (T5-36) ----------
if (parts.includes('f')) {
  const { ctx, page } = await open();
  for (const f of LAYOUT.floors) {
    const st = f.stairs[0]!;
    const sx = (st.x0 + st.x1) / 2;
    await place(page, f.id, sx, 0.6, 0); await look(page, 0, -0.02); await sleep(f.id === 'B1' ? 7000 : 2800);
    await shot(page, `f1-${f.id}-stair-from-corridor.png`);
    await place(page, f.id, sx, st.z1 - 0.9, 0); await look(page, 0, -0.1); await sleep(2000);
    await shot(page, `f2-${f.id}-stair-inside.png`);
    await look(page, Math.PI / 2, 0.0); await sleep(500);
    await shot(page, `f3-${f.id}-stair-inside-west.png`);
  }
  for (const id of ['3F', '4F']) {
    await place(page, id, 40, 0, Math.PI / 2); await look(page, Math.PI / 2, 0); await sleep(3000);
    await shot(page, `f4-${id}-corridor-west.png`);
    await look(page, -Math.PI / 2, 0); await sleep(800);
    await shot(page, `f4-${id}-corridor-east.png`);
  }
  // 4F music anteroom: west end of the corridor, facing the glass double doors; then inside
  const mu = getRoom(LAYOUT, '4f-music')!;
  await place(page, '4F', mu.rect.x1 + 7, 0, Math.PI / 2); await look(page, Math.PI / 2, 0); await sleep(3000);
  await shot(page, 'f5-4F-music-approach.png');
  await place(page, '4F', mu.rect.x1 + 2.5, 0, Math.PI / 2); await look(page, Math.PI / 2, 0); await sleep(2500);
  await shot(page, 'f6-4F-music-front.png');
  report.musicRoom = { rect: mu.rect, doors: mu.doors.map((d: any) => d.pos) };
  const mc = roomCenter(mu);
  await place(page, '4F', mu.rect.x0 + 2.5, mc.z, 0); await look(page, -Math.PI / 2, 0); await sleep(3000);
  await shot(page, 'f7-4F-music-inside.png');
  await ctx.close();
}

// ---------- r. rooms (T5-38 / T5-39) ----------
if (parts.includes('r')) {
  const { ctx, page } = await open();
  const s6 = LAYOUT.floors.find((f) => f.id === '6F')!.stairs[0]!, s5 = LAYOUT.floors.find((f) => f.id === '5F')!.stairs[0]!;
  let first = true;   // the first teleport onto a not-yet-built floor shows ~1 s of black; settle once before the real shots
  const go = async (name: string, f: string, x: number, z: number, yaw: number, pitch = 0, wait = 2800) => { await place(page, f, x, z, yaw); await look(page, yaw, pitch); await sleep(first ? wait + 5000 : wait); first = false; await shot(page, `${name}.png`); };
  const st6 = (s6.x0 + s6.x1) / 2;
  await go('r1-5F-6F-stairs-up-view', '5F', st6, s5.z1 - 0.8, 0, 0.25);
  await go('r1b-5F-stair-front-band', '5F', st6, s5.z1 - 0.8, Math.PI, 0.0, 1500);
  await go('r2-6F-stair-hall-from-stair', '6F', st6, s6.z1 - 1.2, 0, 0, 3000);
  const sr = getRoom(LAYOUT, '6f-study')!, sc = roomCenter(sr);
  await go('r3-6F-hall-from-corridor', '6F', sr.rect.x1 + 5, 0.4, Math.PI / 2, 0, 3000);
  await go('r3b-6F-entering', '6F', sr.rect.x1 - 0.5, sc.z, Math.PI / 2, 0, 3000);
  let spot6: any = null;
  for (let i = 0; i < 12 && !spot6; i++) { spot6 = await page.evaluate(`window.__sehwa.world.puzzleSpot('p-6f-cafe|6f-study')`); if (!spot6) await sleep(700); }
  report.cafeSpot = spot6;
  if (spot6) { await go('r4-6F-cafe-counter-safe', '6F', spot6.x + 2.4, spot6.z, Math.PI / 2, -0.12, 3500); await go('r4b-6F-safe-close', '6F', spot6.x + 1.0, spot6.z, Math.PI / 2, -0.25, 1800); }
  await go('r5-6F-study-east-view', '6F', sr.rect.x0 + 2, sc.z, -Math.PI / 2, 0, 2500);
  const s5r = getRoom(LAYOUT, '5f-study')!, c5 = roomCenter(s5r);
  await go('r6-5F-study-from-corridor', '5F', s5r.rect.x1 + 4, 0.4, Math.PI / 2, 0, 3000);
  await go('r6b-5F-study-inside-w', '5F', s5r.rect.x1 - 1.0, c5.z, Math.PI / 2, 0, 2500);
  await go('r6c-5F-study-inside-e', '5F', s5r.rect.x0 + 2, c5.z, -Math.PI / 2, 0, 2500);
  // 1F west entrance = passage x 5.6..8.4 running south from the corridor to the glass door at z = 9 (yaw PI = looking south)
  await go('r7-1F-west-entrance-from-corridor', '1F', 7, 0.3, Math.PI, 0, 3000);
  await go('r7b-1F-west-entrance-mid', '1F', 7, 4.0, Math.PI, 0, 2500);
  await go('r7c-1F-west-entrance-door', '1F', 7, 6.8, Math.PI, 0, 2000);
  await go('r7d-1F-west-entrance-looking-back', '1F', 7, 7.6, 0, 0, 2000);
  await go('r7f-1F-west-hall2-from-corridor', '1F', 15.95, 0.3, Math.PI, 0, 2500);
  await go('r7g-1F-west-hall2-inside', '1F', 15.95, 5.5, Math.PI, 0, 2500);
  const ad = getRoom(LAYOUT, '1f-admin')!;
  await go('r7e-1F-admin-glass', '1F', (ad.rect.x0 + ad.rect.x1) / 2, 0.4, Math.PI, 0, 2500);
  void ad;
  for (const [fl, id] of [['2F', 'm25-cafeteria'], ['3F', 'm35-cafeteria']] as const) {
    const cr = getRoom(LAYOUT, id)!, cc = roomCenter(cr);
    await go(`r8l-${fl}-cafeteria-lobby-from-stair`, fl, 15.95, -3.6, 0, 0, 3000);
    await go(`r8m-${fl}-cafeteria-doors-close`, fl, 15.95, -6.0, 0, 0.05, 1800);
    await go(`r8n-${fl}-cafeteria-entry-looking-back`, fl, 15.95, -9.2, Math.PI, 0, 2000);
    await go(`r8-${fl}-cafeteria-in-a`, fl, cc.x, cr.rect.z1 - 1.5, 0, 0, 3500);
    await go(`r8b-${fl}-cafeteria-in-b`, fl, cr.rect.x0 + 3, cc.z, -Math.PI / 2, 0, 2000);
    await go(`r8c-${fl}-cafeteria-in-c`, fl, cr.rect.x1 - 3, cc.z, Math.PI / 2, 0, 2000);
    report[`${fl}-cafeteria`] = { rect: cr.rect, doors: cr.doors.map((d: any) => d.pos), floorNow: await page.evaluate('window.__sehwa.player.floorId') };
  }
  for (const fl of ['1F', '3F']) {
    const e = getRoom(LAYOUT, fl === '1F' ? '1f-elev' : '3f-elev')!, dp = e.doors[0]!.pos;
    await go(`r9-${fl}-elevator-far`, fl, dp.x, dp.z + 2.2, 0, 0.05, 2500);
    await go(`r9b-${fl}-elevator-close`, fl, dp.x, dp.z + 1.0, 0, 0.1, 1500);
  }
  await ctx.close();
}

// ---------- g. earring glint + friend's view of the wipe, private server ----------
if (parts.includes('g')) {
  const { createServer } = await import('vite');
  const { startServer } = await import('../server/src/index.ts');
  const { createChaser } = await import('../server/src/chaser.ts');
  const { readWipe } = await import('@sehwa/shared/protocol');
  const pin = randomBytes(6).toString('hex');
  const srv = await startServer({ port: 8799, teacherPin: pin, log: () => {} });
  const vite = await createServer({ root: join(import.meta.dirname, '..', 'client'), logLevel: 'silent', server: { host: '127.0.0.1', port: 5181, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const mbase = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}/`;
  try {
    const tab = async (q: string) => {
      const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      p.on('pageerror', (e) => errors.push(String(e)));
      p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await p.route('**/config.json*', (r) => r.fulfill({ json: { serverUrl: 'ws://127.0.0.1:8799' } }));
      await p.addInitScript('window.__name = (f) => f;');
      await p.goto(mbase + q);
      return p;
    };
    const teacher = await tab('?teacher=1');
    await teacher.fill('[name=pin]', pin); await teacher.click('form .key'); await teacher.waitForSelector('.desk');
    const enter = async (name: string, teamIdx: number) => {
      const p = await tab('?mode=lobby&debug=1');
      await p.fill('[name=nickname]', name); await p.click('form .key'); await p.waitForSelector('.wait2d');
      await pickTeam(p, teamIdx + 1);
      return p;
    };
    const A = await enter('A', 0), B = await enter('B', 0), C = await enter('C', 1);   // A,B same team; C other team
    await sleep(600);
    await startAll(teacher);
    const active = (p: Page) => p.evaluate(() => (window as any).__sehwa?.night?.active === true);
    for (let i = 0; i < 240 && !((await active(A)) && (await active(B)) && (await active(C))); i++) await sleep(250);
    for (const pg of [A, B, C]) for (let i = 0; i < 160; i++) { if (!(await pg.evaluate(() => ((document.querySelector('.caption') as HTMLElement | null)?.innerText ?? '').length > 0))) break; await sleep(500); }   // wait out the prologue captions
    await sleep(2000);
    const room = [...srv.hub.rooms.values()][0] as any;
    const pl = (n: string) => [...room.players.values()].find((p: any) => p.name === n) as any;
    const pa = pl('A'), pb = pl('B'), pc = pl('C');
    report.teams = { a: pa.team, b: pb.team, c: pc.team };
    const far = () => room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0));
    far();
    const fl = '5F', r31 = getRoom(LAYOUT, '3-1')!, c = roomCenter(r31);
    // A stands in the corridor with an earring; B (same team) and C (other team) look at A from 14 m away along the corridor
    const ax = 40, az = 0.4;
    pa.style = 4; room.rosterDue = true;
    room.place(pa, { f: fl, x: ax, z: az, yaw: 0 }, 'spawn', Date.now());
    room.place(pb, { f: fl, x: ax + 14, z: az, yaw: Math.PI / 2 }, 'spawn', Date.now());
    room.place(pc, { f: fl, x: ax - 14, z: az, yaw: -Math.PI / 2 }, 'spawn', Date.now());
    await sleep(1800);
    for (const [pg, yaw] of [[B, Math.PI / 2], [C, -Math.PI / 2]] as const) await pg.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = 0.02; })()`);
    const sparkProbe = `(() => { var sc = window.__sehwa.remote.scene; var best = null; sc.traverse(function (o) { if (o.isSprite && o.visible && o.material.blending === 2 && o.material.opacity > 0.05) best = { op: +o.material.opacity.toFixed(2), s: +o.scale.x.toFixed(3), x: +o.position.x.toFixed(1), z: +o.position.z.toFixed(1) }; }); return best; })()`;
    const probe = async (pg: Page, label: string, shotName: string) => {
      const hits: any[] = []; let shotDone = false;
      for (let i = 0; i < 90; i++) {   // 9 s at 100 ms: several 1.6 s sparkle periods
        const s = await pg.evaluate(sparkProbe).catch(() => null);
        if (s) { hits.push(s); if (!shotDone && (s as any).op > 0.6) { shotDone = true; await pg.screenshot({ path: join(out, shotName) }); } }
        await sleep(100);
      }
      const row = { viewer: label, sparkleFrames: hits.length, sample: hits[0] ?? null, shot: shotDone };
      sayRow('glint', row); return row;
    };
    const rows: any[] = [];
    rows.push(await probe(B, 'B same team, clear corridor', 'g1-B-sees-glint.png'));
    rows.push(await probe(C, 'C other team, clear corridor', 'g2-C-no-glint.png'));
    // solid wall in between: A in the middle of classroom 3-1, B in the middle of the neighbouring classroom 3-2 (side wall, no window), same z, looking at A
    const r32 = getRoom(LAYOUT, '3-2')!, c2 = roomCenter(r32);
    room.place(pa, { f: fl, x: c.x, z: c.z, yaw: 0 }, 'spawn', Date.now());
    room.place(pb, { f: fl, x: c2.x, z: c2.z, yaw: yawTo(c2.x, c2.z, c.x, c.z) }, 'spawn', Date.now());
    await sleep(2500);
    await B.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yawTo(c2.x, c2.z, c.x, c.z)}; p.pitch = 0.0; })()`);
    report.wallGeometry = { aRoom: '3-1', bRoom: '3-2', dx: +(c2.x - c.x).toFixed(1), dz: +(c2.z - c.z).toFixed(1) };
    rows.push(await probe(B, 'B same team, solid wall between (A in 3-1, B in 3-2)', 'g3-B-wall-between.png'));
    report.glint = rows;

    // friend's view of the in-place wipe: B watches A (tint) while A is spared
    far();
    pa.style = 1; room.rosterDue = true;
    const bx = c.x - 2.2;   // A faces west (-x); B stands west of A so B sees A's front
    room.place(pa, { f: fl, x: c.x, z: c.z, yaw: Math.PI / 2 }, 'spawn', Date.now());
    room.place(pb, { f: fl, x: bx, z: c.z, yaw: Math.PI / 2 }, 'spawn', Date.now());
    await sleep(1500);
    await B.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yawTo(bx, c.z, c.x, c.z)}; p.pitch = -0.1; })()`);
    const seen = () => B.evaluate((id) => { const t = (window as any).__sehwa.remote.snapshot?.p.find((q: number[]) => q[0] === id); return t ? t[5] : null; }, pa.id);
    const log = async (tag: string) => { const code = await seen(); const row = { tag, code, wipe: readWipe(code ?? 0), style: pa.style, state: pa.state }; sayRow('friend', row); return row; };
    const fw: any[] = [await log('before')];
    await B.screenshot({ path: join(out, 'g4-friend-before.png') });
    room.sparePlayer(pa, Date.now());
    await sleep(1200); fw.push(await log('wiping-1.2s')); await B.screenshot({ path: join(out, 'g5-friend-sees-wipe.png') });
    await sleep(1500); fw.push(await log('wiping-2.7s')); await B.screenshot({ path: join(out, 'g6-friend-sees-wipe-late.png') });
    await sleep(1800); fw.push(await log('after')); await B.screenshot({ path: join(out, 'g7-friend-after.png') });
    report.friendWipe = fw;
  } finally {
    await vite.close(); await srv.close();
  }
}

await browser.close();
report.consoleErrors = errors.slice(0, 10);
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log('console errors:', errors.length, errors.slice(0, 5));
process.exit(0);
