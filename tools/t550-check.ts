/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-50 patch-A screen check (QA only, touches no game code). Parts 1/3 of the checklist reuse tools/t540-check.ts (--parts 1 puzzle hands, --parts 3 WebKit phone).
//   npx tsx tools/t550-check.ts [--out tools/out/t550] [--parts a,c,f,h,m]
// Solo parts need the shared dev server on 5173 (never started/stopped here). Part m (two bots + teacher) runs a private server (8799) and Vite (5181+).
//   a = start-room lockers (T5-45) + blackboards (T5-24)     c = caught while hidden (T5-41)     f = prologue / hide hint / new-note band / locked paper (T5-43/44/46)
//   h = 1F central entrance hall (T5-30)                     m = remote walking direction (T5-49) + teacher QR (T5-47)
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';
import puzzles from '../data/puzzles.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't550')));
const parts = arg('parts', 'a,c,f,h,m').split(',');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const report: Record<string, unknown> = {};
mkdirSync(out, { recursive: true });
const solo = parts.some((p) => 'acfh'.includes(p));
if (solo && !(await fetch(base, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false))) { console.error('5173 is down (tell the lead)'); process.exit(1); }

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
async function open(query = 'chaser=0&intro=0', w = 1280, h = 800, wait = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&${query}&debug=1`);
  if (wait) { await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 }); await sleep(2500); }
  return { ctx, page };
}
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (page: Page, yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const floorOf = (rid: string) => LAYOUT.floors.find((f) => f.rooms.some((x) => x.id === rid))!.id;
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, name) });
const sayRow = (k: string, v: unknown) => console.log(k, JSON.stringify(v));

// ---------- a. start-room lockers (T5-45) + blackboards (T5-24) ----------
if (parts.includes('a')) {
  const { ctx, page } = await open();
  const rows: any[] = [];
  for (const id of ['3-1', '3-2', '3-3', '3-4', '3-5', '3-6']) {
    const r = getRoom(LAYOUT, id)!;
    const cz = (r.rect.z0 + r.rect.z1) / 2, c = roomCenter(r);
    await place(page, floorOf(id), c.x, c.z);
    let sp: { x: number; z: number; r: number } | null = null;
    for (let w = 0; w < 20 && !sp; w++) { await sleep(800); sp = await page.evaluate(`window.__sehwa.world.puzzleSpot('p-5f-locker|${id}')`) as any; }
    const row: any = { room: id, spot: sp && { x: +sp.x.toFixed(2), z: +sp.z.toFixed(2) }, eastWallGap: sp ? +(r.rect.x1 - sp.x).toFixed(2) : null, dzFromCenter: sp ? +(sp.z - cz).toFixed(2) : null };
    if (sp) {
      let found: any = null;
      for (let k = 0; k < 8 && !found; k++) {
        await place(page, floorOf(id), sp.x + 0.3, sp.z, (k * Math.PI) / 4); await sleep(500);
        const st = await page.evaluate(`(() => { var pr = window.__sehwa.player.prompt; return { key: pr ? pr.key : null, label: window.__sehwa.night.puzzle.label(pr, false) }; })()`) as any;
        if (st.label) found = st;
      }
      row.hand = found ? found.label : 'NO HAND BUTTON (own team start room only?)';
      await place(page, floorOf(id), sp.x - 1.1, sp.z, 0); await look(page, -Math.PI / 2, -0.05); await sleep(3500);
      await shot(page, `a1-locker-${id}.png`);
    }
    // blackboard (front wall = west) from the middle of the room
    await place(page, floorOf(id), r.rect.x0 + 3.2, cz - 0.25, 0); await look(page, Math.PI / 2, 0.05); await sleep(1800);
    await shot(page, `a2-board-${id}.png`);
    rows.push(row); sayRow('locker', row);
  }
  report.lockers = rows;
  await ctx.close();
}

// ---------- h. central entrance hall (T5-30) ----------
if (parts.includes('h')) {
  const { ctx, page } = await open();
  const ex = getRoom(LAYOUT, '1f-door-main')!;
  const mx = (ex.rect.x0 + ex.rect.x1) / 2;
  await place(page, '1F', mx, -0.2, Math.PI);          // corridor, facing south (+z) at the hall straight across the central stairs
  await look(page, Math.PI, -0.03);
  await sleep(3500);
  await shot(page, 'h1-hall-from-corridor.png');
  await place(page, '1F', mx, 4.5, Math.PI);
  await look(page, Math.PI, 0);
  await sleep(2500);
  await shot(page, 'h2-hall-inside.png');
  const info = await page.evaluate(`(() => { var w = window.__sehwa.world; var r = w.roomAt(${mx}, 4.5); return { room: r && r.id, type: r && r.type }; })()`);
  report.hall = { rect: ex.rect, info };
  sayRow('hall', report.hall);
  await ctx.close();
}

// ---------- c. caught while hidden -> waiting-seat view normal (T5-41) ----------
if (parts.includes('c')) {
  const rows: any[] = [];
  const spots = LAYOUT.floors.flatMap((f) => f.hideSpots.map((h) => ({ f, h, room: f.rooms.find((r) => r.id === h.roomId)! })));
  const want: [string, any][] = [
    ['podium', spots.find((s) => s.room.type === 'classroom' && s.h.id.endsWith('-h1') && s.f.id === '5F')],
    ['cabinet', spots.find((s) => s.room.type === 'classroom' && s.h.id.endsWith('-h2') && s.f.id === '5F')],
    ['wc-stall', spots.find((s) => s.room.type === 'wc' && s.h.id.endsWith('-h1') && (s.room.dy ?? 0) === 0 && s.f.id !== 'B1')],
  ];
  for (const [name, t] of want) {
    const row: any = { kind: name };
    if (!t) { row.result = 'FAIL no hide spot'; rows.push(row); continue; }
    const { f, h, room } = t;
    const { ctx, page } = await open(`chaser=0&intro=0&floor=${f.id}`);
    const cx = (room.rect.x0 + room.rect.x1) / 2, cz = (room.rect.z0 + room.rect.z1) / 2;
    const d = Math.hypot(cx - h.pos.x, cz - h.pos.z) || 1;
    const sx = h.pos.x + ((cx - h.pos.x) / d) * 0.7, sz = h.pos.z + ((cz - h.pos.z) / d) * 0.7;
    await place(page, f.id, sx, sz, 0);
    await sleep(1200);
    await look(page, Math.atan2(-(h.pos.x - sx), -(h.pos.z - sz)), -0.1);
    await sleep(500);
    row.prompt = await page.evaluate('window.__sehwa.player.prompt && window.__sehwa.player.prompt.key');
    await page.evaluate('window.__sehwa.input.pressInteract()');
    await sleep(1800);
    const st = () => page.evaluate('(() => { const p = window.__sehwa.player; return { hid: p.hiddenIn, w: +p.hideView.w.toFixed(2), kind: p.hideView.kind, floor: p.floorId, cls: document.body.className }; })()');
    row.hidden = await st();
    await shot(page, `c-${name}-1hidden.png`);
    await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; room.catchPlayer(me, Date.now()); })()`);
    await sleep(6500);
    row.caught = await st();
    row.vignette = await page.evaluate(`(() => { var els = Array.from(document.querySelectorAll('[class*="hide"],[class*="peek"],[class*="vig"]')); return els.map(e => e.className + ':' + getComputedStyle(e).opacity + '/' + getComputedStyle(e).display).slice(0, 6); })()`);
    row.seatText = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(일어날 수|분실물|대기)[^\n]*/) ?? [''])[0]);
    await shot(page, `c-${name}-2caught.png`);
    row.result = row.caught.w === 0 && !row.caught.hid ? 'PASS' : 'FAIL';
    rows.push(row); sayRow('hidecaught', row);
    await ctx.close();
  }
  report.hideCaught = rows;
}

// ---------- f. prologue / hide hint / new-note band / locked paper (T5-43 / T5-44 / T5-46) ----------
if (parts.includes('f')) {
  const { ctx, page } = await open('chaser=0', 1280, 800, false);
  const caps: { t: number; txt: string }[] = [];
  const t0 = Date.now();
  let first = true, shotMid = false;
  for (let i = 0; i < 120; i++) {
    const txt = await page.evaluate(() => (document.querySelector('.caption') as HTMLElement | null)?.innerText ?? '');
    const lines = txt.split('\n').filter(Boolean).length;
    if (txt && (!caps.length || caps[caps.length - 1]!.txt !== txt)) caps.push({ t: Math.round((Date.now() - t0) / 100) / 10, txt });
    if (lines >= 3 && !shotMid) { shotMid = true; await shot(page, 'f1-prologue.png'); }
    if (await page.evaluate(() => (window as any).__sehwa?.night?.active === true) && first) { first = false; report.nightActiveAt = (Date.now() - t0) / 1000; }
    if (!first && !txt) break;
    await sleep(250);
  }
  report.prologue = { captions: caps.map((c) => ({ t: c.t, lines: c.txt.split('\n').length, txt: c.txt.replace(/\n/g, ' | ') })) };
  sayRow('prologue', report.prologue);
  await sleep(1500);
  const hintNow = () => page.evaluate(() => (document.querySelector('.hint') as HTMLElement | null)?.innerText ?? '');
  report.hint0 = await hintNow();
  const startRoom = await page.evaluate(`window.__sehwa.world.roomAt(window.__sehwa.player.pos.x, window.__sehwa.player.pos.z).id`) as string;
  // hide hint + new-note band: solve the start-room locker for real (server-side), close the paper, watch the line
  const lockerQ = (puzzles as any).puzzles.find((x: any) => x.id === 'p-5f-locker');
  const spk = await page.evaluate(`window.__sehwa.world.puzzleSpot('p-5f-locker|${startRoom}')`) as any;
  await place(page, floorOf(startRoom), spk.x - 0.9, spk.z, -Math.PI / 2); await look(page, -Math.PI / 2, -0.05); await sleep(1200);
  await page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.solve(p, ${JSON.stringify(lockerQ)}); })()`);
  await sleep(1500);
  const bandSeen: string[] = [];
  let shotBand = false;
  for (let i = 0; i < 16; i++) {
    const b = await page.evaluate(() => { const e = document.querySelector('.memo-band') as HTMLElement | null; return e ? { cls: e.className, txt: e.innerText.replace(/\n/g, ' ') } : null; });
    if (b && /note-new/.test(b.cls) && !shotBand) { shotBand = true; await shot(page, 'f2-note-band.png'); }
    if (b && (!bandSeen.length || bandSeen[bandSeen.length - 1] !== b.txt)) bandSeen.push(`${b.txt}${/note-new/.test(b.cls) ? ' [note-new]' : ''}`);
    await sleep(500);
  }
  report.noteBand = bandSeen; sayRow('noteband', bandSeen);
  // paper closes (Escape) -> hide hint line
  await page.keyboard.press('Escape'); await sleep(600);
  const hh: string[] = [];
  for (let i = 0; i < 6; i++) { const t = await hintNow(); if (t && !hh.includes(t)) hh.push(t); if (/숨어/.test(t) && !(hh as any).shot) { (hh as any).shot = 1; await shot(page, 'f3-hide-hint.png'); } await sleep(700); }
  report.hideHint = hh; sayRow('hidehint', hh);
  // 먼저: paper — press the hand button at a prop whose prerequisite is not solved (the paper shows after E)
  const locked: any[] = [];
  for (const q of (puzzles as any).puzzles.filter((x: any) => x.kind && !x.id.startsWith('s-') && x.requires?.length && x.kind !== 'sync' && x.roomId !== '@start').slice(0, 3)) {
    const rid: string = q.roomId;
    const r = getRoom(LAYOUT, rid); if (!r) continue;
    const fl = floorOf(rid);
    const c = roomCenter(r);
    await place(page, fl, c.x, c.z); await sleep(2500);
    let sp: any = null;
    for (let w = 0; w < 15 && !sp; w++) { sp = await page.evaluate(`window.__sehwa.world.puzzleSpot('${q.id}|${rid}')`); if (!sp) await sleep(800); }
    if (!sp) { locked.push({ id: q.id, result: 'no spot' }); continue; }
    let paper: string | null = null, label: string | null = null;
    for (let k = 0; k < 8 && !paper; k++) {
      await place(page, fl, sp.x + 0.3, sp.z, (k * Math.PI) / 4); await sleep(600);
      label = await page.evaluate(`window.__sehwa.night.puzzle.label(window.__sehwa.player.prompt, false)`) as any;
      if (!label) continue;
      await page.keyboard.press('KeyE'); await sleep(700);
      paper = await page.evaluate(() => (document.querySelector('.puzzle-sheet.open') as HTMLElement | null)?.innerText ?? '') || null;
    }
    locked.push({ id: q.id, requires: q.requires, label, paper: paper && paper.replace(/\n/g, ' | ') });
    if (paper && locked.filter((l) => l.paper).length === 1) await shot(page, 'f4-locked-paper.png');
    await page.keyboard.press('Escape'); await sleep(400);
  }
  report.lockedPaper = locked; sayRow('locked', locked);
  await ctx.close();
}

// ---------- p. puzzle prop clue light: look straight at each prop from 1.6 m (T5-46 / part 1) ----------
if (parts.includes('p')) {
  const { ctx, page } = await open();
  const startRoom = await page.evaluate(`window.__sehwa.world.roomAt(window.__sehwa.player.pos.x, window.__sehwa.player.pos.z).id`) as string;
  const team = await page.evaluate(`Array.from(window.__solo.room.players.values())[0].team`) as number;
  for (const q of (puzzles as any).puzzles.filter((x: any) => x.kind && x.kind !== 'sync' && !x.id.startsWith('s-')) as any[]) {
    const rid: string = q.roomId === '@start' ? startRoom : q.roomId;
    const r = getRoom(LAYOUT, rid)!, fl = floorOf(rid), c = roomCenter(r);
    await place(page, fl, c.x, c.z); await sleep(2500);
    let sp: any = null;
    for (let w = 0; w < 20 && !sp; w++) { sp = await page.evaluate(`window.__sehwa.world.puzzleSpot('${q.id}|${rid}')`); if (!sp) await sleep(800); }
    if (!sp) { sayRow('prop', { id: q.id, result: 'no spot' }); continue; }
    const d = Math.hypot(c.x - sp.x, c.z - sp.z) || 1;
    const sx = sp.x + ((c.x - sp.x) / d) * 1.6, sz = sp.z + ((c.z - sp.z) / d) * 1.6;
    await place(page, fl, sx, sz, 0); await look(page, Math.atan2(-(sp.x - sx), -(sp.z - sz)), -0.1); await sleep(2500);
    await shot(page, `p-prop-${q.id}.png`);
    sayRow('prop', { id: q.id, room: rid });
  }
  void team;
  await ctx.close();
}

// ---------- m. remote walking direction (T5-49) + teacher QR (T5-47), private server ----------
if (parts.includes('m')) {
  const { createServer } = await import('vite');
  const { startServer } = await import('../server/src/index.ts');
  const { createChaser } = await import('../server/src/chaser.ts');
  const pin = randomBytes(6).toString('hex');
  const srv = await startServer({ port: 8799, teacherPin: pin, log: () => {} });
  const vite = await createServer({ root: join(import.meta.dirname, '..', 'client'), logLevel: 'silent', server: { host: '127.0.0.1', port: 5181, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const mbase = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}/`;
  try {
    const tab = async (q: string, w = 1280, h = 800) => {
      const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      p.on('pageerror', (e) => errors.push(String(e)));
      p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await p.route('**/config.json*', (r) => r.fulfill({ json: { serverUrl: 'ws://127.0.0.1:8799' } }));
      await p.addInitScript('window.__name = (f) => f;');
      await p.goto(mbase + q);
      return p;
    };
    // --- teacher lobby QR at three sizes; ?pin= on the URL must not reach the QR address
    const teacher = await tab(`?teacher=1&pin=${pin}`, 1920, 1080);
    await teacher.fill('[name=pin]', pin);
    await teacher.click('form .key');
    await teacher.waitForSelector('.desk');
    await sleep(1500);
    const qrRows: any[] = [];
    for (const [w, h] of [[1920, 1080], [1366, 768], [1024, 700]] as const) {
      await teacher.setViewportSize({ width: w, height: h }); await sleep(600);
      const lay = await teacher.evaluate(() => {
        const box = (q: string) => { const e = document.querySelector(q) as HTMLElement | null; if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
        const m: Record<string, any> = { qr: box('.join-qr'), art: box('.qr-art'), setup: box('.setup'), board: box('.lobby-board'), head: box('.lobbyboard h2'), sheet: box('.lobbyboard') };
        const hit = (a: any, b: any) => a && b && !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
        const ov = ['setup', 'board', 'head'].filter((k) => hit(m.qr, m[k]));
        const off = Object.keys(m).filter((k) => m[k] && (m[k].r > innerWidth || m[k].b > innerHeight));
        const sc = document.querySelector('.desk-sheets') as HTMLElement | null;
        return { m, overlapsWithQr: ov, offscreen: off, qrVisible: !!m.art && (document.querySelector('.join-qr') as HTMLElement).offsetWidth > 0, scrollH: sc ? sc.scrollHeight : null, clientH: sc ? sc.clientHeight : null };
      });
      qrRows.push({ size: `${w}x${h}`, ...lay });
      await teacher.screenshot({ path: join(out, `m2-teacher-${w}.png`) });
    }
    const artBox = (await teacher.locator('.qr-art').boundingBox())!;
    await teacher.setViewportSize({ width: 1920, height: 1080 }); await sleep(500);
    await teacher.locator('.qr-art').screenshot({ path: join(out, 'm2-qr-art.png') });
    report.teacherQr = qrRows; report.qrBoxAt1920 = artBox;
    for (const r of qrRows) sayRow('qr-layout', { size: r.size, overlapsWithQr: r.overlapsWithQr, offscreen: r.offscreen, qrVisible: r.qrVisible, art: r.m.art });
    // --- two students, one team: A walks toward B (B sees face) and away (B sees back)
    const enter = async (name: string) => {
      const p = await tab('?mode=lobby&debug=1');
      await p.fill('[name=nickname]', name);
      await p.click('form .key');
      await p.waitForSelector('.wait2d');
      await pickTeam(p, 1);
      return p;
    };
    const A = await enter('A'), B = await enter('B');
    await sleep(500);
    await startAll(teacher);
    const active = (p: Page) => p.evaluate(() => (window as any).__sehwa?.night?.active === true);
    for (let i = 0; i < 240 && !((await active(A)) && (await active(B))); i++) await sleep(250);
    await sleep(3000);
    const room = [...srv.hub.rooms.values()][0] as any;
    const pa = [...room.players.values()].find((p: any) => p.name === 'A') as any, pb = [...room.players.values()].find((p: any) => p.name === 'B') as any;
    room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0));
    const sr = getRoom(LAYOUT, '3-1')!, c = roomCenter(sr);
    // B stands at the room's west side looking east; A starts 5 m east looking west (toward B) and walks forward
    const fl = '5F';
    const walk = async (label: string, ax: number, ayaw: number, byaw: number, key: string) => {
      room.place(pb, { f: fl, x: c.x - 3, z: c.z, yaw: byaw }, 'spawn', Date.now());
      room.place(pa, { f: fl, x: ax, z: c.z, yaw: ayaw }, 'spawn', Date.now());
      await sleep(1500);
      await A.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${ayaw}; p.pitch = 0; })()`);
      await B.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${byaw}; p.pitch = -0.08; })()`);
      await A.keyboard.down(key);
      const samples: any[] = [];
      for (let i = 0; i < 10; i++) {
        await sleep(300);
        const s = await B.evaluate((id) => { const t = (window as any).__sehwa.remote.snapshot?.p.find((q: number[]) => q[0] === id); return t ? { x: t[1], z: t[2], yaw: t[3] } : null; }, pa.id);
        if (s) samples.push(s);
        if (i === 4) await B.screenshot({ path: join(out, `m1-${label}.png`) });
      }
      await A.keyboard.up(key);
      const a = samples[1], z = samples[samples.length - 1];
      const vx = z.x - a.x, vz = z.z - a.z, sp = Math.hypot(vx, vz) || 1;
      const fwd = { x: -Math.sin(z.yaw), z: -Math.cos(z.yaw) };
      const dot = +((vx * fwd.x + vz * fwd.z) / sp).toFixed(2);
      return { label, moved: +sp.toFixed(2), forwardDotVelocity: dot, verdict: sp < 0.3 ? 'NO MOVEMENT' : dot > 0.9 ? 'face=walk dir' : 'MISMATCH' };
    };
    // yaw convention: forward = (-sin yaw, -cos yaw). Look toward -x (west) = yaw +PI/2 ; toward +x = -PI/2
    const w1 = await walk('A-walks-toward-B', c.x + 3, Math.PI / 2, -Math.PI / 2, 'KeyW');
    const w2 = await walk('A-walks-away-from-B', c.x - 1, -Math.PI / 2, -Math.PI / 2, 'KeyW');
    const w3 = await walk('A-backs-up', c.x + 3, Math.PI / 2, -Math.PI / 2, 'KeyS');
    report.remoteWalk = [w1, w2, w3]; for (const w of [w1, w2, w3]) sayRow('remote-walk', w);
  } finally {
    await vite.close(); await srv.close();
  }
}

await browser.close();
report.consoleErrors = errors.slice(0, 10);
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log('console errors:', errors.length, errors.slice(0, 5));
process.exit(0);
