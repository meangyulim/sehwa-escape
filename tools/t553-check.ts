/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-process server room and debug globals */
// T5-53 rehearsal (QA only, touches no game code). Private server 8799 + Vite 5181 (never 8787/5173). Finds bugs; fixes nothing.
//   npx tsx tools/t553-check.ts [--out tools/out/t553] [--parts m,a,h,s]
//   m = multi rehearsal: teacher + 4 Playwright students (3 on team 1, 1 on team 2) + 26 bots (tools/bots.ts --room). Rescue hand (1), re-catch timing (2), fps, errors, end of round
//   a = solo start classrooms: locker hand button / name tag (4)
//   h = solo hiding in storage / cleaning cabinet (3)   s = solo caught + stand up (solo variant of 1)
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't553')));
const parts = arg('parts', 'm,a,h,s').split(',');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const serverLog: string[] = [];
const report: Record<string, unknown> = {};
mkdirSync(out, { recursive: true });
const floorOf = (rid: string) => LAYOUT.floors.find((f) => f.rooms.some((x) => x.id === rid))!.id;
const sayRow = (k: string, v: unknown) => console.log(k, JSON.stringify(v));

const { createServer } = await import('vite');
const { startServer } = await import('../server/src/index.ts');
const { createChaser } = await import('../server/src/chaser.ts');
const roomMod = await import('../server/src/room.ts');
const HOLD = (roomMod as any).HOLD, releaseSpotFn = (roomMod as any).releaseSpot as (i: number) => { f: string; x: number; z: number };
const pin = randomBytes(6).toString('hex');
const srv = await startServer({ port: 8799, teacherPin: pin, log: (s: string) => { serverLog.push(s); } });
const vite = await createServer({ root: join(import.meta.dirname, '..', 'client'), logLevel: 'silent', server: { host: '127.0.0.1', port: 5181, strictPort: false, hmr: false, watch: null } });
await vite.listen();
const mbase = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
let botChild: ReturnType<typeof spawn> | null = null;

const watch = (p: Page, tag: string) => {
  p.on('pageerror', (e) => errors.push(`[${tag}] ${String(e)}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag}] ${m.text()}`); });
};
async function soloOpen(query = 'chaser=0&intro=0', w = 1280, h = 800) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  watch(page, 'solo');
  await page.route('**/config.json*', (r) => r.fulfill({ json: { serverUrl: 'ws://127.0.0.1:8799' } }));
  await page.goto(`${mbase}?mode=solo&${query}&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
  return { ctx, page };
}
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (page: Page, yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, name) });

try {
  // ---------- m. multi rehearsal ----------
  if (parts.includes('m')) {
    const tab = async (q: string) => {
      const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      watch(p, q.slice(0, 14));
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
    const S1 = await enter('A', 0), S2 = await enter('B', 0), S3 = await enter('C', 0), S4 = await enter('D', 1);
    const room = [...srv.hub.rooms.values()][0] as any;
    const code = room.code as string;
    // 26 bots (tools/bots.ts, existing room). Killed by PID at the end.
    botChild = spawn(process.execPath, [...process.execArgv, 'tools/bots.ts', '--url', 'ws://127.0.0.1:8799', '--room', code, '--count', '26', '--minutes', '30', '--out', join(out, 'bots')], { cwd: resolve(import.meta.dirname, '..'), stdio: 'ignore' });
    report.botPid = botChild.pid;
    await sleep(9000);
    const roster = () => [...room.players.values()].map((p: any) => ({ n: p.name, t: p.team }));
    report.rosterBeforeStart = { total: roster().length, teamed: roster().filter((r: any) => r.t > 0).length };
    sayRow('roster', report.rosterBeforeStart);
    await startAll(teacher);
    const active = (p: Page) => p.evaluate(() => (window as any).__sehwa?.night?.active === true);
    const t0 = Date.now();
    for (let i = 0; i < 400 && !((await active(S1)) && (await active(S2)) && (await active(S3)) && (await active(S4))); i++) await sleep(250);
    report.nightActiveAfterS = +((Date.now() - t0) / 1000).toFixed(1);
    for (const pg of [S1, S2, S3, S4]) for (let i = 0; i < 160; i++) { if (!(await pg.evaluate(() => ((document.querySelector('.caption') as HTMLElement | null)?.innerText ?? '').length > 0))) break; await sleep(500); }
    await sleep(2000);
    const pl = (n: string) => [...room.players.values()].find((p: any) => p.name === n) as any;
    const pa = pl('A'), pb = pl('B'), pc = pl('C'), pd = pl('D');
    report.teams = { a: pa.team, b: pb.team, c: pc.team, d: pd.team, phase: room.phase };
    sayRow('teams', report.teams);
    const wk = [...room.chasers.keys()][0] as number;
    const far = () => room.chasers.set(wk, createChaser('B1', { x: 60, z: 0 }, 1, 0));
    const away = (p: any, k: number) => room.place(p, { f: '5F', x: 30 + k * 6, z: 0.4, yaw: 0 }, 'spawn', Date.now());
    const handInfo = (pg: Page) => pg.evaluate(() => { const b = document.querySelector('.nt-rescue') as HTMLElement | null; if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { on: b.classList.contains('on'), display: cs.display, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width) }; });

    // ---- (1) rescue hand button, several rescuers ----
    far(); away(pb, 1); away(pc, 2); away(pd, 3);
    room.catchPlayer(pa, Date.now());
    await sleep(1200);
    report.aSeat = { x: pa.x, z: pa.z, seat: pa.seat };
    room.place(pb, { f: HOLD.floor, x: pa.x + 0.7, z: pa.z + 0.5, yaw: 0 }, 'spawn', Date.now());
    room.place(pc, { f: HOLD.floor, x: pa.x - 0.7, z: pa.z + 0.5, yaw: 0 }, 'spawn', Date.now());
    room.place(pd, { f: HOLD.floor, x: pa.x, z: pa.z + 1.0, yaw: 0 }, 'spawn', Date.now());   // other team
    for (let k = 0; k < 16; k++) { await sleep(500); if (((await handInfo(S2)) as any)?.on && ((await handInfo(S3)) as any)?.on) break; }   // four clients on one PC: the floor may still be loading
    const hb = await handInfo(S2), hc = await handInfo(S3), hd = await handInfo(S4);
    report.rescueHand = { B: hb, C: hc, D_otherTeam: hd, aState: pa.state };
    sayRow('hand', report.rescueHand);
    await S2.screenshot({ path: join(out, 'm1-rescue-hand-B.png') });
    await S4.screenshot({ path: join(out, 'm1-rescue-hand-otherteam-D.png') });
    const press = async (pg: Page, h: any) => { await pg.mouse.move(h.x, h.y); await pg.mouse.down(); };
    const rel = async (pg: Page) => { await pg.mouse.up(); };
    const freeAfter = async (maxS: number) => { const s = Date.now(); while (Date.now() - s < maxS * 1000) { if (pa.state === 'free') return +((Date.now() - s) / 1000).toFixed(1); await sleep(100); } return null; };
    if (hb && hb.on) {
      // early release: hold 2 s, let go -> must not free
      await press(S2, hb); await sleep(2000); await rel(S2); await sleep(800);
      report.earlyRelease = { aStateAfter: pa.state, rescueSet: !!pb.rescue };
      sayRow('early', report.earlyRelease);
      // two rescuers hold at once
      const score0 = JSON.stringify(room.teamStatus?.().map((t: any) => t.score ?? t));
      await press(S2, hb); if (hc && hc.on) await press(S3, hc);
      await S2.mouse.move(hb.x, hb.y);
      const tFree = await freeAfter(9);
      await sleep(300);
      await S2.screenshot({ path: join(out, 'm1-after-rescue-B.png') });
      await rel(S2); if (hc && hc.on) await rel(S3);
      report.rescueResult = { holdToFreeS: tFree, aState: pa.state, scoreBefore: score0, scoreAfter: JSON.stringify(room.teamStatus?.().map((t: any) => t.score ?? t)) };
      sayRow('rescue', report.rescueResult);
    } else {
      report.rescueResult = 'FAIL no hand button on B (same team, in hold room)';
      room.release(pa, pb.id, Date.now());
    }

    // ---- (1b) T5-56: rescue from the far corner of the waiting room (distance no longer matters) ----
    {
      far(); away(pb, 1); away(pc, 2); away(pd, 3);
      if (pa.state !== 'caught') { room.catchPlayer(pa, Date.now()); await sleep(1200); }
      const R = HOLD.rect as { x0: number; x1: number; z0: number; z1: number };
      const corners = [[R.x0 + 0.4, R.z0 + 0.4], [R.x1 - 0.4, R.z1 - 0.4]] as const;
      const farRows: any[] = [];
      for (const [cx, cz] of corners) {
        room.place(pb, { f: HOLD.floor, x: cx, z: cz, yaw: 0 }, 'spawn', Date.now());
        await sleep(1500);
        const dist = +Math.hypot(pb.x - pa.x, pb.z - pa.z).toFixed(1);
        // a cross-floor teleport (pb was on another floor) needs the floor load + first snap before the hand can show: poll up to 8 s
        const t0 = Date.now(); let h = await handInfo(S2);
        while (!(h && h.on) && Date.now() - t0 < 8000) { await sleep(200); h = await handInfo(S2); }
        const handAfterS = +((Date.now() - t0) / 1000 + 1.5).toFixed(1);
        const where = await S2.evaluate('(() => { var p = window.__sehwa.player; return { f: p.floorId, x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), room: window.__sehwa.world.roomAt(p.pos.x, p.pos.z).id }; })()');
        let freed: number | null = null;
        if (h && h.on) { await press(S2, h); freed = await freeAfter(8); await rel(S2); }
        farRows.push({ corner: [+cx.toFixed(1), +cz.toFixed(1)], distFromCaughtM: dist, clientAt: where, serverPb: { x: pb.x, z: pb.z, state: pb.state }, hand: !!(h && h.on), handAfterS, freedAfterS: freed, aState: pa.state });
        sayRow('farRescue', farRows[farRows.length - 1]);
        if (pa.state !== 'caught') { room.catchPlayer(pa, Date.now()); await sleep(1200); }
      }
      await S2.screenshot({ path: join(out, 'm1b-far-rescue-B.png') });
      report.farRescue = farRows;
      if (pa.state === 'caught') room.release(pa, null, Date.now());
    }

    // ---- (2) re-catch timing ----
    const spot = releaseSpotFn(pa.id);
    const rows: any[] = [];
    const recatch = async (via: 'rescue' | 'stand' | 'spare', D: number) => {
      far(); away(pb, 1); away(pc, 2); away(pd, 3);
      if (pa.state === 'caught') room.release(pa, null, Date.now());
      pa.style = via === 'spare' ? 1 : 0; pa.spares = 0; pa.spare = null; room.rosterDue = true;
      room.place(pa, { f: '5F', x: 30, z: 0.4, yaw: 0 }, 'spawn', Date.now());
      await sleep(600);
      const now = Date.now();
      if (via === 'spare') {
        room.place(pa, { f: HOLD.floor, x: spot.x, z: spot.z, yaw: 0 }, 'spawn', now);
        room.chasers.set(wk, createChaser(HOLD.floor, { x: spot.x + D, z: spot.z }, 1, Math.PI / 2));
        room.sparePlayer(pa, now);
      } else {
        room.catchPlayer(pa, now);
        await sleep(600);
        room.chasers.set(wk, createChaser(HOLD.floor, { x: spot.x + D, z: spot.z }, 1, Math.PI / 2));
        const t1 = Date.now();
        if (via === 'rescue') room.release(pa, pb.id, t1); else { pa.caught.releaseAt = t1; room.onStandUp(pa, t1); }
      }
      const tStart = Date.now();
      let lastSec = -1; const trace: string[] = []; let reCatch: number | null = null, minDist = 999, tgtAt: number | null = null, immuneS: number | null = null;
      while (Date.now() - tStart < 45000) {
        const c = room.chasers.get(wk);
        if (c && Math.floor((Date.now() - tStart) / 1000) !== lastSec) { lastSec = Math.floor((Date.now() - tStart) / 1000); if (lastSec % 2 === 0 && lastSec <= 20) trace.push(`${lastSec}s m=${c.mode} f=${c.floor} d=${Math.hypot(c.pos.x - pa.x, c.pos.z - pa.z).toFixed(1)} tgt=${c.target} ign=${c.ignore[pa.id] !== undefined ? 'Y' : 'n'} grace=${Math.max(0, Math.round((pa.graceUntil - Date.now()) / 1000))} st=${pa.state}`); }
        if (c) { const d = Math.hypot(c.pos.x - pa.x, c.pos.z - pa.z); if (c.floor === pa.f) minDist = Math.min(minDist, d); if (c.target === pa.id && tgtAt === null) tgtAt = +((Date.now() - tStart) / 1000).toFixed(1); }
        if (immuneS === null && Date.now() >= pa.graceUntil) immuneS = +((Date.now() - tStart) / 1000).toFixed(1);
        if (pa.state === 'caught') { reCatch = +((Date.now() - tStart) / 1000).toFixed(1); break; }
        await sleep(100);
      }
      const row = { via, chaserStartDistM: D, graceEndsAfterS: immuneS, chaserTargetsAAfterS: tgtAt, recaughtAfterS: reCatch, minDistM: +minDist.toFixed(1), spares: pa.spares, trace };
      rows.push(row); sayRow('recatch', row);
      room.release(pa, null, Date.now());
    };
    if (!process.argv.includes('--norecatch')) {
      for (const D of [3, 8, 20]) await recatch('rescue', D);
      for (const D of [3, 8]) await recatch('stand', D);
      for (const D of [3, 8]) await recatch('spare', D);
    }
    report.recatch = rows;
    pa.style = 0; room.rosterDue = true; far();

    // ---- fps / perf with 30 in the room ----
    const fps = async (pg: Page) => pg.evaluate(() => new Promise<any>((res) => { let n = 0, worst = 0, last = performance.now(); const t0 = last; const tick = (t: number) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 5000) requestAnimationFrame(tick); else res({ fps: +(n / ((t - t0) / 1000)).toFixed(1), worstMs: +worst.toFixed(0) }); }; requestAnimationFrame(tick); }));
    for (const nm of ['A', 'C']) { room.place(pl(nm), { f: '5F', x: 40, z: 0.4, yaw: 0 }, 'spawn', Date.now()); }
    await sleep(1500);
    report.fpsWith30 = { A_5F: await fps(S1), C_5F: await fps(S3) };
    sayRow('fps', report.fpsWith30);
    report.counts = { players: room.players.size, caughtNow: [...room.players.values()].filter((p: any) => p.state === 'caught').length, bots: [...room.players.values()].filter((p: any) => String(p.name).startsWith('봇')).length };
    await S1.screenshot({ path: join(out, 'm2-A-5F-30players.png') });
    await teacher.screenshot({ path: join(out, 'm3-teacher-mid.png') });

    // ---- run a while with everything live, then end the round (teacher) ----
    await sleep(Number(arg('mid', '40')) * 1000);
    await teacher.evaluate(() => 0);
    report.midRound = { phase: room.phase, caught: [...room.players.values()].filter((p: any) => p.state === 'caught').length, hidden: [...room.players.values()].filter((p: any) => p.state === 'hidden').length };
    sayRow('mid', report.midRound);
    const endBtn = teacher.locator('button', { hasText: /끝내기|종료/ }).first();
    if (await endBtn.count()) { await endBtn.click({ timeout: 3000 }).catch(() => {}); await sleep(800); await teacher.keyboard.press('Enter').catch(() => {}); }
    for (let i = 0; i < 20 && room.phase !== 'ended'; i++) await sleep(500);
    if (room.phase !== 'ended') (room as any).onAdmin?.({ sess: null }, { t: 'admin', cmd: 'end' });
    await sleep(6000);
    report.endPhase = room.phase;
    await S1.screenshot({ path: join(out, 'm4-end-student.png') });
    await teacher.screenshot({ path: join(out, 'm4-end-teacher.png') });
    report.serverLogErrors = serverLog.filter((s) => /error|warn|fail|exception/i.test(s)).slice(0, 10);
    const tickLines = serverLog.filter((s) => s.startsWith('{')).slice(-1);
    report.lastServerStat = tickLines[0] ?? null;
  }

  // ---------- a. start classrooms: locker hand button + name tag ----------
  if (parts.includes('a')) {
    const { ctx, page } = await soloOpen();
    const rows: any[] = [];
    const ids = LAYOUT.floors.flatMap((f) => f.rooms).map((r) => r.id).filter((id) => /^3-\d+$/.test(id));
    for (const id of ids) {
      const r = getRoom(LAYOUT, id)!;
      const cz = (r.rect.z0 + r.rect.z1) / 2, c = roomCenter(r);
      await place(page, floorOf(id), c.x, c.z);
      let sp: { x: number; z: number; r: number } | null = null;
      for (let w = 0; w < 10 && !sp; w++) { await sleep(700); sp = await page.evaluate(`window.__sehwa.world.puzzleSpot('p-5f-locker|${id}')`) as any; }
      const row: any = { room: id, spot: sp && { x: +sp.x.toFixed(2), z: +sp.z.toFixed(2) } };
      if (sp) {
        let found: any = null;
        for (let k = 0; k < 8 && !found; k++) {
          await place(page, floorOf(id), sp.x + 0.3, sp.z, (k * Math.PI) / 4); await sleep(450);
          const st = await page.evaluate(`(() => { var pr = window.__sehwa.player.prompt; return { key: pr ? pr.key : null, label: window.__sehwa.night.puzzle.label(pr, false) }; })()`) as any;
          if (st.label) found = st;
        }
        row.hand = found ? found.label : 'no hand button (not own team start room?)';
        await place(page, floorOf(id), sp.x - 1.1, sp.z, 0); await look(page, -Math.PI / 2, -0.05); await sleep(2800);
        await shot(page, `a-locker-${id}.png`);
      }
      void cz;
      rows.push(row); sayRow('locker', row);
    }
    report.lockers = rows;
    await ctx.close();
  }

  // ---------- h. hiding in storage / cleaning cabinet ----------
  if (parts.includes('h')) {
    const rows: any[] = [];
    const spots = LAYOUT.floors.flatMap((f) => f.hideSpots.map((h) => ({ f, h, room: f.rooms.find((r) => r.id === h.roomId)! })));
    const wants: [string, typeof spots][] = [
      ['lab', spots.filter((s) => s.room?.type === 'lab')],
      ['cabinet', spots.filter((s) => s.room?.type === 'classroom' && s.h.id.endsWith('-h2')).slice(0, 2)],
      ['library', spots.filter((s) => s.room?.type === 'library')],
      ['hall', spots.filter((s) => s.room?.type === 'hall')],
    ];
    for (const [nm, list] of wants) {
      sayRow('hidespots', { nm, n: list.length, sample: list.slice(0, 3).map((s) => `${s.f.id}/${s.room?.id}/${s.h.id}/${(s.h as any).kind}`) });
      for (const t of list.slice(0, nm === 'lab' ? 4 : 2)) {
        const row: any = { kind: nm, floor: t.f.id, room: t.room.id, spot: t.h.id, hideKind: (t.h as any).kind };
        const { ctx, page } = await soloOpen(`chaser=0&intro=0&floor=${t.f.id}`);
        const cx = (t.room.rect.x0 + t.room.rect.x1) / 2, cz = (t.room.rect.z0 + t.room.rect.z1) / 2;
        const d = Math.hypot(cx - t.h.pos.x, cz - t.h.pos.z) || 1;
        const sx = t.h.pos.x + ((cx - t.h.pos.x) / d) * 0.7, sz = t.h.pos.z + ((cz - t.h.pos.z) / d) * 0.7;
        await place(page, t.f.id, sx, sz, 0); await sleep(1200);
        await look(page, Math.atan2(-(t.h.pos.x - sx), -(t.h.pos.z - sz)), -0.1); await sleep(500);
        await shot(page, `h-${nm}-${t.room.id}-${t.h.id}-0before.png`);
        row.prompt = await page.evaluate('window.__sehwa.player.prompt && window.__sehwa.player.prompt.key');
        await page.evaluate('window.__sehwa.input.pressInteract()'); await sleep(2200);
        row.hidden = await page.evaluate('(() => { const p = window.__sehwa.player; return { hid: p.hiddenIn, w: +p.hideView.w.toFixed(2), kind: p.hideView.kind, yaw: +p.yaw.toFixed(2) }; })()');
        await shot(page, `h-${nm}-${t.room.id}-${t.h.id}-1hidden.png`);
        rows.push(row); sayRow('hide', row);
        await ctx.close();
      }
    }
    report.hide = rows;
  }

  // ---------- s. solo caught ----------
  if (parts.includes('s')) {
    const { ctx, page } = await soloOpen('chaser=0&intro=0');
    await place(page, '5F', 40, 0.4);
    await sleep(800);
    await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; room.catchPlayer(me, Date.now()); })()`);
    await sleep(3000);
    const row: any = {};
    row.hand = await page.evaluate(() => { const b = document.querySelector('.nt-rescue') as HTMLElement | null; return b ? { on: b.classList.contains('on') } : null; });
    row.text = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(일어날 수|코코아|대기)[^\n]*/g) ?? []).slice(0, 4));
    row.members = await page.evaluate(`Array.from(window.__solo.room.players.values()).map(p => p.name + ':' + p.team + ':' + p.state)`);
    await shot(page, 's-solo-caught.png');
    await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; me.caught.releaseAt = Date.now(); })()`);
    await sleep(2500);
    row.afterReleaseAt = await page.evaluate(`(() => { var me = Array.from(window.__solo.room.players.values())[0]; return me.state; })()`);
    await page.keyboard.press('Space').catch(() => {}); await sleep(1500);
    row.afterSpace = await page.evaluate(`(() => { var me = Array.from(window.__solo.room.players.values())[0]; return me.state; })()`);
    await shot(page, 's-solo-after.png');
    report.soloCaught = row; sayRow('solo', row);
    await ctx.close();
  }
} catch (e) {
  report.fatal = String((e as Error).stack ?? e);
  console.error('FATAL', report.fatal);
} finally {
  if (botChild?.pid) { try { botChild.kill(); } catch { /* gone */ } }
  await browser.close().catch(() => {});
  await vite.close().catch(() => {});
  await srv.close().catch(() => {});
  report.consoleErrors = errors.slice(0, 25);
  report.consoleErrorCount = errors.length;
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log('console errors:', errors.length, errors.slice(0, 8));
  process.exit(0);
}
