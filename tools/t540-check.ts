/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-40 wave-1 screen check (QA only, touches no game code). Needs the shared dev server on 5173 (never started/stopped here).
//   npx tsx tools/t540-check.ts [--out tools/out/t540] [--parts 1,2,3,4]
// 1 = ten puzzle props (hand button + sheet opens), 2 = tint caught -> wipe visible, 3 = iPad/iPhone-size layout (Chromium emulation, NOT WebKit),
// 4 = seat wait-time sentence counts down and 'stand up' at 0.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { buildLayout, getRoom, roomCenter } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';
import puzzles from '../data/puzzles.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't540')));
const parts = arg('parts', '1,2,3,4').split(',');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors: string[] = [];
const report: Record<string, unknown> = {};
mkdirSync(out, { recursive: true });
if (!(await fetch(base, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false))) { console.error('5173 is down (tell the lead)'); process.exit(1); }

const engine = arg('browser', 'webkit');   // part 3 only: webkit (default) or chromium
const browserC = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
let browser: Browser = browserC;
async function open(w: number, h: number, extra: { ua?: string; touch?: boolean } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!extra.touch, isMobile: !!extra.touch, ...(extra.ua ? { userAgent: extra.ua } : {}) });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?mode=solo&chaser=0&intro=0&debug=1`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
  return { ctx, page };
}
const text = (page: Page, sel: string) => page.locator(sel).first().innerText().catch(() => '');
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);

// ---------- 1. ten puzzle props ----------
if (parts.includes('1')) {
  const { ctx, page } = await open(1280, 800);
  const rows: any[] = [];
  const startRoom = await page.evaluate(`window.__sehwa.world.roomAt(window.__sehwa.player.pos.x, window.__sehwa.player.pos.z).id`) as string;
  const team = await page.evaluate(`Array.from(window.__solo.room.players.values())[0].team`) as number;
  for (const q of (puzzles as any).puzzles.filter((x: any) => x.kind && !x.id.startsWith('s-') && (!arg('only', '') || x.id === arg('only', ''))) as any[]) {
    const rid: string = q.roomId === '@start' ? startRoom : q.roomId;
    const r = getRoom(LAYOUT, rid);
    const row: any = { id: q.id, room: rid, memo: q.goal };
    if (!r) { row.result = 'FAIL no room'; rows.push(row); continue; }
    const floor = LAYOUT.floors.find((f) => f.rooms.some((x) => x.id === rid))!.id;
    // unlock: mark required puzzles solved on server + client
    const req: string[] = q.requires ?? [];
    await page.evaluate(`(() => { var room = window.__solo.room; var pr = room.prog(${team}); var s = Array.from(new Set(pr.solved.concat(${JSON.stringify(req)}))); room.progress.set(${team}, Object.assign({}, pr, { solved: s })); window.__sehwa.night.puzzle.setStatus({ team: ${team}, solved: s, keys: pr.keys, score: 0, escapedRank: 0 }); })()`);
    const c = roomCenter(r);
    await place(page, floor, c.x, c.z);
    await sleep(2500);
    let sp: { x: number; z: number; r: number } | null = null;
    if (q.kind === 'sync') {
      const sw = LAYOUT.floors.flatMap((f) => f.objects).find((o: any) => o.kind === 'lightSwitch' && o.roomId === rid) as any;
      sp = sw ? { x: sw.pos.x + sw.dir.x * 0.7, z: sw.pos.z + sw.dir.z * 0.7, r: 2.4 } : null;
      row.spot = 'lightSwitch';
    } else {
      for (let w = 0; w < 20 && !sp; w++) { sp = await page.evaluate(`window.__sehwa.world.puzzleSpot('${q.id}|${rid}')`) as any; if (!sp) await sleep(1000); }
      row.spot = sp ? `puzzleSpot r=${sp.r}` : 'NONE';
    }
    if (!sp) { row.result = 'FAIL no spot'; rows.push(row); console.log(JSON.stringify(row)); continue; }
    let found: any = null;
    for (let k = 0; k < 8 && !found; k++) {
      const yaw = (k * Math.PI) / 4;
      await place(page, floor, sp.x + 0.3, sp.z, yaw);
      await sleep(500);
      const st = await page.evaluate(`(() => { var pl = window.__sehwa.player; var pr = pl.prompt; return { label: window.__sehwa.night.puzzle.label(pr, false), prompt: pr ? pr.key : null, floor: pl.floorId }; })()`) as any;
      if (st.label) found = { ...st, yaw };
    }
    row.hand = found ? `${found.label} (nearest prompt: ${found.prompt ?? 'none'})` : 'NO HAND BUTTON';
    if (found) {
      await sleep(300);
      await page.screenshot({ path: join(out, `p1-${q.id}.png`) });
      await page.keyboard.press('KeyE');
      const opened = await page.waitForSelector('.puzzle-sheet.open', { timeout: 3500 }).then(() => true, () => false);
      row.sheetOpens = opened;
      if (opened) { row.sheetTitle = (await text(page, '.puzzle-sheet .pz-title, .puzzle-sheet h3')).slice(0, 30); await page.keyboard.press('Escape'); await sleep(300); }
    }
    row.result = found && row.sheetOpens ? 'PASS' : 'FAIL';
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  report.puzzles = rows;
  await ctx.close();
}

// ---------- 2. tint + caught -> wipe visible ----------
if (parts.includes('2')) {
  const { ctx, page } = await open(1280, 800);
  await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; me.style = 1; room.catchPlayer(me, Date.now()); })()`);
  await sleep(6000);
  const info: any = {};
  info.styleAfterCatch = await page.evaluate(`Array.from(window.__solo.room.players.values())[0].style`);
  const w = page.locator('.sty-wipe');
  info.wipeButton = { count: await w.count(), visible: await w.isVisible().catch(() => false), onClass: await w.evaluate((e) => e.className).catch(() => null), box: await w.boundingBox().catch(() => null) };
  await page.screenshot({ path: join(out, 'p2-seat-before.png') });
  if (info.wipeButton.visible) {
    const b = info.wipeButton.box;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await sleep(1200);
    info.fxDuring = await page.evaluate(() => { const f = document.querySelector('.sty-wipe-fx') as HTMLElement | null; if (!f) return null; const r = f.getBoundingClientRect(); return { cls: f.className, w: Math.round(r.width), h: Math.round(r.height), opacity: getComputedStyle(f).opacity, display: getComputedStyle(f).display }; });
    info.wipeClassDuring = await w.evaluate((e) => e.className);
    await page.screenshot({ path: join(out, 'p2-wiping.png') });
    await sleep(2600);
    await page.mouse.up();
    await sleep(800);
    info.styleAfterWipe = await page.evaluate(`Array.from(window.__solo.room.players.values())[0].style`);
    info.releasedStanding = await page.evaluate(`!document.body.classList.contains('seated')`);
    await page.screenshot({ path: join(out, 'p2-after.png') });
  }
  report.wipe = info;
  console.log('wipe', JSON.stringify(info));
  await ctx.close();
}

// ---------- 3. iPad / iPhone size with browser chrome showing (Chromium emulation, not WebKit) ----------
if (parts.includes('3')) {
  if (engine === 'webkit') browser = await webkit.launch();
  const IOS = 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const PH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const sizes = [{ n: 'ipad', w: 1180, h: 740, ua: IOS }, { n: 'ipad-small', w: 1024, h: 690, ua: IOS }, { n: 'iphone', w: 844, h: 340, ua: PH }, { n: 'iphone-small', w: 667, h: 300, ua: PH }];
  const res: any[] = [];
  for (const s of sizes) {
    const { ctx, page } = await open(s.w, s.h, { ua: s.ua, touch: true });
    const r = await page.evaluate(() => {
      const box = (q: string) => { const e = document.querySelector(q) as HTMLElement | null; if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), shown: cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 }; };
      const names = ['.tc-base', '.tc-btn.act', '.tc-btn', '.memo-band', '.minimap', '.fs-btn', '.team', '.night-clock'];
      const m: Record<string, any> = {}; for (const q of names) m[q] = box(q);
      const hit = (a: any, b: any) => !!a && !!b && a.shown && b.shown && !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
      const keys = Object.keys(m); const overlaps: string[] = [];
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { if ((keys[i] === '.tc-btn' && keys[j] === '.tc-btn.act') || (keys[j] === '.tc-btn' && keys[i] === '.tc-btn.act')) continue; if (hit(m[keys[i]!], m[keys[j]!])) overlaps.push(`${keys[i]} x ${keys[j]}`); }
      const off = keys.filter((k) => m[k] && m[k].shown && (m[k].r > innerWidth || m[k].b > innerHeight || m[k].l < 0 || m[k].t < 0));
      return { iw: innerWidth, ih: innerHeight, fsBtn: m['.fs-btn'], overlaps, offscreen: off };
    });
    await page.screenshot({ path: join(out, `p3-${s.n}.png`) });
    res.push({ size: s.n, ...r });
    console.log('ios', s.n, JSON.stringify(r));
    await ctx.close();
  }
  report.ios = res;
}

// ---------- 4. seat wait sentence ----------
if (parts.includes('4')) {
  const { ctx, page } = await open(1280, 800);
  await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; room.catchPlayer(me, Date.now()); })()`);
  const samples: { t: number; txt: string }[] = [];
  const t0 = Date.now();
  let shotFirst = false;
  for (let i = 0; i < 70; i++) {
    const txt = await page.evaluate(() => { const m = document.body.innerText.match(/[^\n]*(초 뒤 일어날 수|이제 일어날 수)[^\n]*/); return m ? m[0] : ''; });
    const t = Math.round((Date.now() - t0) / 1000);
    if (txt && (!samples.length || samples[samples.length - 1]!.txt !== txt)) samples.push({ t, txt });
    if (txt && !shotFirst) { shotFirst = true; await page.screenshot({ path: join(out, 'p4-wait-start.png') }); }
    if (txt.includes('이제')) break;
    await sleep(1000);
  }
  await page.screenshot({ path: join(out, 'p4-wait-end.png') });
  const act = await text(page, '.tc-btn.act, .tc-act');
  const nums = samples.map((s) => Number(s.txt.match(/(\d+)초/)?.[1])).filter((n) => !Number.isNaN(n));
  const decreasing = nums.length > 2 && nums.every((n, i) => i === 0 || n < nums[i - 1]!);
  const info = { first: samples[0], last: samples[samples.length - 1], count: samples.length, decreasing, actLabel: act.trim() };
  const btnBefore = await page.evaluate(() => { const b = document.querySelector('.cv-btn') as HTMLElement | null; return b ? { cls: b.className, text: b.textContent, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) } : null; });
  (info as any).standBtn = btnBefore;
  await page.screenshot({ path: join(out, 'p4-stand-btn.png') });
  await page.locator('.cv-btn').click({ timeout: 3000 }).catch((e) => { (info as any).clickErr = String(e).slice(0, 120); });
  await sleep(2500);
  (info as any).standingAfterClick = await page.evaluate(`!document.body.classList.contains('seated') && !document.body.classList.contains('caught')`);
  await page.screenshot({ path: join(out, 'p4-after-stand.png') });
  report.wait = info; console.log('wait', JSON.stringify(info));
  await ctx.close();
}

if (browser !== browserC) await browser.close();
await browserC.close();
report.consoleErrors = errors.slice(0, 10);
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log('console errors:', errors.length, errors.slice(0, 5));
