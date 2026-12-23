/* eslint-disable @typescript-eslint/no-explicit-any -- QA script pokes the in-tab solo server and debug globals */
// T5-66 (QA only, no game code touched): patch-ma screen checks. Shared dev server 5173 is only used, never started/stopped.
//   npx tsx tools/t566-check.ts [--out tools/out/t566] [--parts mirror,circuit,clue,band,lobby,intro,hall]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const LAYOUT = buildLayout(building as unknown as BuildingDef);
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(import.meta.dirname, 'out', 't566')));
const parts = arg('parts', 'mirror,circuit,clue,band,lobby,intro,hall').split(',');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const report: Record<string, any> = {};
const errors: string[] = [];
const say = (k: string, v: unknown) => console.log(k, typeof v === 'string' ? v : JSON.stringify(v));
if (!(await fetch(base, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false))) { console.error('5173 down'); process.exit(2); }

const NOHMR = `(() => { const W = window.WebSocket; const F = function (u, p) { if (p === 'vite-hmr' || (Array.isArray(p) && p.includes('vite-hmr'))) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 1 }; return new W(u, p); }; F.prototype = W.prototype; Object.assign(F, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = F; })();`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
async function mk(w: number, h: number, touch: boolean) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript('window.__name = (f) => f;');
  await ctx.addInitScript(NOHMR);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { ctx, page };
}
const solo = async (page: Page, q = 'mode=solo&chaser=0&intro=0&debug=1') => {
  await page.goto(`${base}?${q}`);
  await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(2500);
};
const place = (page: Page, f: string, x: number, z: number, yaw = 0) => page.evaluate(`(() => { var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'spawn', Date.now()); })()`);
const look = (page: Page, yaw: number, pitch = 0) => page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = ${pitch}; })()`);
const setSolved = (page: Page, solved: string[], notes: string[] = []) => page.evaluate(`(() => { for (var t = 0; t <= 8; t++) { var st = { team: t, keys: [], solved: ${JSON.stringify(solved)}, score: 0, escapedRank: null, notes: ${JSON.stringify(notes)} }; window.__sehwa.night.puzzle.setStatus(st); window.__sehwa.night.memo.setStatus(st); } })()`);
const spotOf = (page: Page, key: string): Promise<{ x: number; z: number; r: number; h?: number } | null> => page.evaluate(`window.__sehwa.world.puzzleSpot(${JSON.stringify(key)})`) as any;
const waitSpot = async (page: Page, key: string, ms = 8000) => { for (let t = 0; t < ms; t += 250) { const s = await spotOf(page, key); if (s) return s; await sleep(250); } return null; };
/** hand button text (what the player sees) + tag text on the wall */
const hand = (page: Page) => page.evaluate(`(() => { var b = document.querySelector('.tc-act'); var t = document.querySelector('.wp-tag.on'); var pl = window.__sehwa.player; return { btn: b ? b.textContent : null, dim: b ? b.classList.contains('dim') : null, tag: t ? t.textContent : null, room: window.__sehwa.world.roomAt(pl.pos.x, pl.pos.z).id }; })()`) as Promise<{ btn: string | null; dim: boolean | null; tag: string | null; room: string }>;
const roomOf = (id: string) => LAYOUT.floors.flatMap((f) => f.rooms.map((r) => ({ f: f.id, r }))).find((x) => x.r.id === id)!;
const shot = async (page: Page, name: string) => { await page.screenshot({ path: join(out, name) }); return name; };

try {
  // ---------------- ① restroom mirror: inside yes, stairs/next room no (walls run is in t566/walls) ----------------
  if (parts.includes('mirror')) {
    const { ctx, page } = await mk(960, 600, false);
    await solo(page);
    const rows: any[] = [];
    for (const f of LAYOUT.floors) for (const o of f.objects) {
      if (o.kind !== 'faucet') continue;
      const room = f.rooms.find((r) => r.id === o.roomId); if (!room || room.type !== 'wc') continue;
      const cx = (room.rect.x0 + room.rect.x1) / 2, cz = (room.rect.z0 + room.rect.z1) / 2;
      // stand 0.8 m from the faucet toward the room centre, looking at it
      const dx = cx - o.pos.x, dz = cz - o.pos.z, l = Math.hypot(dx, dz) || 1;
      const x = o.pos.x + (dx / l) * 0.8, z = o.pos.z + (dz / l) * 0.8;
      await place(page, f.id, x, z, Math.atan2(-(o.pos.x - x), -(o.pos.z - z)));
      await sleep(2000);
      const on = await page.evaluate(`!!document.querySelector('.sty-mirror.on')`);
      const prm = await hand(page);
      rows.push({ floor: f.id, faucet: o.id, stoodIn: prm.room, panelOn: on });
      if (rows.length === 1) await shot(page, 'mirror-inside-1f.png');
      say('mirror-inside', rows[rows.length - 1]);
    }
    report.mirrorInside = rows;
    await ctx.close();
  }

  // ---------------- ② B1 physics circuit hand button ----------------
  if (parts.includes('circuit')) {
    const { ctx, page } = await mk(960, 600, true);
    await solo(page);
    await setSolved(page, []);
    const sp = await waitSpot(page, 'p-b1-circuit|b1-physics') ?? (await (async () => { await place(page, 'B1', 100, 5, 0); return waitSpot(page, 'p-b1-circuit|b1-physics'); })());
    const res: any[] = [];
    if (sp) {
      await place(page, 'B1', sp.x, sp.z + 1.0, 0);
      await sleep(1800);
      for (let k = 0; k < 4; k++) {
        await look(page, (k * Math.PI) / 2, -0.02); await sleep(600);
        const h = await hand(page); res.push({ heading: k, ...h });
        if (k === 0 || k === 2) await shot(page, `circuit-h${k}.png`);
      }
    }
    report.circuit = { spot: sp, views: res };
    say('circuit', report.circuit);
    await ctx.close();
  }

  // ---------------- ④ clue spots: label only in front of the prop (team 1, steps unlocked) ----------------
  if (parts.includes('clue')) {
    const { ctx, page } = await mk(960, 600, true);
    await solo(page);
    const team = 1;
    void team;
    const cases = [
      { name: 'council-memo', puzzle: 'p-4f-piano', room: '4f-council', req: ['p-5f-locker'], want: '학생회 메모' },
      { name: 'physics-board', puzzle: 'p-b1-circuit', room: 'b1-physics', req: [], want: '칠판' },
      { name: 'laid-tray', puzzle: 'p-2f-tray', room: 'm35-cafeteria', req: ['p-5f-locker'], want: '차려진 식판' },
      { name: 'main-office-calendar', puzzle: 'p-2f-keybox', room: '2f-main-office', req: ['p-5f-locker', 'p-3f-switch'], want: '달력' },
    ];
    const settle = async (req: string[], yaw = 0) => { await sleep(3000); await setSolved(page, req); await look(page, yaw, -0.02); await sleep(1000); };
    const rows: any[] = [];
    for (const c of cases) {
      const R = roomOf(c.room), rect = R.r.rect;
      await setSolved(page, c.req);
      await place(page, R.f, (rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, 0); await settle(c.req);
      const cs = await waitSpot(page, `${c.puzzle}|${c.room}|clue`);
      const row: any = { ...c, spot: cs };
      if (cs) {
        // at the prop: face the nearest wall like the capture tools do
        const walls = LAYOUT.floors.find((x) => x.id === R.f)!.walls; let best = 1e9, yaw = 0, sx = cs.x, sz = cs.z;
        for (const w of walls) { const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((cs.x - w.a.x) * dx + (cs.z - w.a.z) * dz) / l2)); const px = w.a.x + dx * t - cs.x, pz = w.a.z + dz * t - cs.z, d = Math.hypot(px, pz); if (d < best && d > 0.05) { best = d; yaw = Math.atan2(-px, -pz); sx = cs.x - px / d; sz = cs.z - pz / d; } }
        await place(page, R.f, sx, sz, yaw); await look(page, yaw, -0.02); await settle(c.req, yaw);
        row.atProp = await hand(page);
        await shot(page, `clue-${c.name}-at.png`);
        { const fx = cs.x + (sx - cs.x) * 1.8, fz = cs.z + (sz - cs.z) * 1.8; await place(page, R.f, fx, fz, yaw); await settle(c.req, yaw); row.at18 = await hand(page); await shot(page, `clue-${c.name}-at18.png`); }
        // away in the same room: farthest room corner region (> spot r + 1 m from the spot, inside the room)
        let away: { x: number; z: number } | null = null, bd = 0;
        for (let x = rect.x0 + 0.6; x <= rect.x1 - 0.6; x += 0.6) for (let z = rect.z0 + 0.6; z <= rect.z1 - 0.6; z += 0.6) { const d = Math.hypot(x - cs.x, z - cs.z); if (d > bd) { bd = d; away = { x, z }; } }
        if (away) {
          await place(page, R.f, away.x, away.z, yaw); await look(page, yaw, -0.02); await settle(c.req, yaw);
          row.awayInRoom = { ...(await hand(page)), dist: +bd.toFixed(1), spotR: cs.r };
          await shot(page, `clue-${c.name}-away.png`);
        }
        // other room next to it (center of the first different room on the floor)
        const other = LAYOUT.floors.find((x) => x.id === R.f)!.rooms.find((r) => r.id !== c.room && r.type !== 'wc' && r.rect.x1 - r.rect.x0 > 4);
        if (other) {
          await place(page, R.f, (other.rect.x0 + other.rect.x1) / 2, (other.rect.z0 + other.rect.z1) / 2, 0); await settle(c.req);
          row.otherRoom = { id: other.id, ...(await hand(page)) };
        }
      }
      rows.push(row);
      say('clue', { name: c.name, spot: !!cs, atProp: row.atProp, at18: row.at18, awayInRoom: row.awayInRoom, otherRoom: row.otherRoom });
    }
    // locked case: council memo with nothing solved ('조사' is normal)
    await place(page, '4F', 60, 0.4, 0); await sleep(3000); await setSolved(page, []);
    const cs = await waitSpot(page, 'p-4f-piano|4f-council|clue');
    if (cs) { await place(page, '4F', cs.x, cs.z + 1.2, 0); await settle([]); report.clueLocked = await hand(page); say('clue-locked', report.clueLocked); }
    report.clue = rows;
    // piano button radius (T5-62 note: shown as '조사')
    await setSolved(page, ['p-5f-locker']);
    const ps = await waitSpot(page, 'p-4f-piano|4f-music');
    if (ps) {
      const pr: any[] = [];
      for (const d of [0.4, 1.0, 1.6, 2.2]) { await place(page, '4F', ps.x, ps.z + d, 0); await settle(['p-5f-locker']); pr.push({ dist: d, ...(await hand(page)) }); }
      report.pianoRadius = { spot: ps, rows: pr }; say('piano', report.pianoRadius);
      await place(page, '4F', ps.x, ps.z + 1.2, 0); await look(page, 0, -0.05); await sleep(1300); await shot(page, 'piano-1.2m.png');
    }
    await ctx.close();
  }

  // ---------------- ⑤ H-46 text on the memo band and puzzle papers, phone landscape 844x390 ----------------
  if (parts.includes('band')) {
    const { ctx, page } = await mk(844, 390, true);
    await solo(page);
    const order = ['p-5f-locker', 'p-4f-piano', 'p-4f-hall', 'p-3f-switch', 'p-2f-keybox', 'p-2f-tray', 'p-1f-indicator', 'p-1f-library', 'p-2f-pc', 'p-b1-circuit', 'p-b1-earth', 'p-6f-cafe'];
    const bandRows: any[] = [];
    const overflow = `(() => { var vw = innerWidth, vh = innerHeight; var bad = []; var els = document.querySelectorAll('.memo-band:not([hidden]) .mb-text, .memo-band .mb-tail, .puzzle-sheet .pz-text, .puzzle-sheet .pz-prompt, .puzzle-sheet .pz-clue, .puzzle-sheet .pz-body, .puzzle-sheet .paper, .memo-sheet, .memo-sheet .paper'); els.forEach(function (e) { var r = e.getBoundingClientRect(); if (!r.width) return; var cs = getComputedStyle(e); var clipped = (e.scrollWidth > e.clientWidth + 1 && cs.overflowX !== 'visible') || (e.scrollHeight > e.clientHeight + 1 && cs.overflowY !== 'visible' && cs.overflowY !== 'auto' && cs.overflowY !== 'scroll'); var out = r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1; if (clipped || out) bad.push({ cls: e.className, clipped: clipped, out: out, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ch: e.clientHeight }); }); var band = document.querySelector('.memo-band'); var txt = band ? band.textContent : ''; var br = band ? band.getBoundingClientRect() : null; return { band: txt, bandRect: br ? [Math.round(br.left), Math.round(br.top), Math.round(br.right), Math.round(br.bottom)] : null, bad: bad }; })()`;
    await place(page, '5F', 30.05, 3.0, 0); await sleep(4500);
    for (let i = 0; i <= order.length; i++) {
      await setSolved(page, order.slice(0, i), []); await sleep(900);
      const r: any = await page.evaluate(overflow);
      bandRows.push({ solved: i, ...r });
      if ([0, 1, 2, 4, 6, 7].includes(i)) await shot(page, `band-${String(i).padStart(2, '0')}.png`);
    }
    report.band = bandRows; say('band', bandRows.map((b) => ({ s: b.solved, band: b.band, bad: b.bad.length })));
    // puzzle papers: open each (puzzle prop and clue prop) with the hand button and measure
    await solo(page);
    const PUZ = (JSON.parse(readFileSync(join(import.meta.dirname, '..', 'data/puzzles.json'), 'utf8')).puzzles as { id: string }[]);
    const done = new Set<string>();
    const realSolve = async (ids: string[]) => { for (const id of ids) { if (done.has(id)) continue; done.add(id); await page.evaluate(`(() => { var s = window.__solo; var q = s.room.players.values().next().value; s.room.solve(q, ${JSON.stringify(PUZ.find((p) => p.id === id))}); })()`); await sleep(600); } await page.evaluate(`window.__sehwa.night.puzzle.close(); window.__sehwa.night.puzzle.closePuzzle && window.__sehwa.night.puzzle.closePuzzle()`).catch(() => 0); };
    const papers: any[] = [];
    const defs = [
      { puzzle: 'p-5f-locker', room: '3-1', req: [] as string[], clue: false },
      { puzzle: 'p-4f-piano', room: '4f-council', req: ['p-5f-locker'], clue: true },
      { puzzle: 'p-4f-piano', room: '4f-music', req: ['p-5f-locker'], clue: false },
      { puzzle: 'p-4f-hall', room: 'm45-hall', req: ['p-5f-locker', 'p-4f-piano'], clue: false },
      { puzzle: 'p-2f-tray', room: 'm35-cafeteria', req: ['p-5f-locker'], clue: true },
      { puzzle: 'p-2f-tray', room: 'm25-cafeteria', req: ['p-5f-locker'], clue: false },
      { puzzle: 'p-1f-indicator', room: '1f-chem', req: ['p-5f-locker', 'p-2f-tray'], clue: false },
      { puzzle: 'p-b1-circuit', room: 'b1-physics', req: [], clue: true },
      { puzzle: 'p-b1-circuit', room: 'b1-physics', req: [], clue: false },
      { puzzle: 'p-2f-pc', room: '2f-computer', req: ['p-5f-locker'], clue: false },
      { puzzle: 'p-2f-keybox', room: '2f-main-office', req: ['p-5f-locker', 'p-3f-switch'], clue: true },
      { puzzle: 'p-2f-keybox', room: '2f-main-office', req: ['p-5f-locker', 'p-3f-switch'], clue: false },
      { puzzle: 'p-b1-earth', room: 'b1-earth', req: ['p-b1-circuit'], clue: false },
      { puzzle: 'p-6f-cafe', room: '6f-study', req: [], clue: false },
      { puzzle: 'p-1f-library', room: '1f-library', req: [], clue: false },
    ];
    for (const d of defs) {
      const R = roomOf(d.room), rect = R.r.rect;
      await realSolve(d.req);
      await place(page, R.f, (rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, 0); await sleep(1400);
      const sp = await waitSpot(page, d.clue ? `${d.puzzle}|${d.room}|clue` : `${d.puzzle}|${d.room}`, 2500);
      const pos = sp ?? { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 };
      await place(page, R.f, pos.x, pos.z + 1.0, 0); await sleep(3000); await look(page, 0, -0.03); await sleep(1000);
      await page.evaluate(`window.__sehwa.night.puzzle.close && window.__sehwa.night.puzzle.close()`).catch(() => 0);
      await page.locator('.tc-act').click({ timeout: 3000 }).catch(() => 0);
      await sleep(1800);
      const open = await page.evaluate(`document.querySelector('.puzzle-sheet.open') ? 1 : 0`);
      await page.evaluate(overflow);
      const text = await page.evaluate(`(function(){ var e = document.querySelector('.puzzle-sheet.open'); return e ? e.innerText.replace(/\\n+/g,' / ').slice(0, 220) : ''; })()`);
      const sheet: any = await page.evaluate(`(function(){ var e = document.querySelector('.puzzle-sheet.open'); if (!e) return null; var r = e.getBoundingClientRect(); var c = e.querySelector('.pz-clue'); var cr = c ? c.getBoundingClientRect() : null; var kids = Array.from(e.querySelectorAll('.pz-prompt, .pz-clue, .pz-feedback, h3, .pz-bar, .pz-pad, .pz-code')).map(function(k){ var b = k.getBoundingClientRect(); return { cls: k.className || k.tagName, below: b.bottom > r.bottom + 1 || b.top < r.top - 1 }; }); return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], scrollNeeded: e.scrollHeight > e.clientHeight + 1, sh: e.scrollHeight, ch: e.clientHeight, clueHidden: cr ? (cr.bottom > r.bottom + 1) : null, hasClue: !!c, hiddenKids: kids.filter(function(k){return k.below;}).map(function(k){return k.cls;}), inViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 }; })()`);
      const f = `paper-${d.puzzle}-${d.clue ? 'clue' : 'prop'}.png`;
      await shot(page, f);
      papers.push({ ...d, spot: !!sp, sheetOpen: open, text, sheet, file: f });
      say('paper', { id: d.puzzle, clue: d.clue, open, text: String(text).slice(0, 40), sheet });
      await page.evaluate(`window.__sehwa.night.puzzle.close && window.__sehwa.night.puzzle.close()`).catch(() => 0);
      await page.keyboard.press('Escape').catch(() => 0); await sleep(300);
    }
    report.papers = papers;
    await ctx.close();
  }

  // ---------------- lobby / waiting screen, phone landscape 400 px etc. ----------------
  if (parts.includes('lobby')) {
    const res: any[] = [];
    for (const [w, h, touch] of [[844, 400, true], [740, 360, true], [932, 430, true], [1180, 820, true]] as [number, number, boolean][]) {
      const { ctx, page } = await mk(w, h, touch);
      await page.goto(`${base}?mode=solo&debug=1&chaser=0&teams=5`, { waitUntil: 'load' });
      await page.waitForSelector('.sty-toggles:not([hidden])', { timeout: 40000 });
      await sleep(900);
      const m = await page.evaluate(() => {
        const wv = document.querySelector('.wait2d') as HTMLElement, s = document.querySelector('.sty-toggles') as HTMLElement, r = s.getBoundingClientRect();
        const bad: string[] = []; s.querySelectorAll('*').forEach((e) => { const b = (e as HTMLElement).getBoundingClientRect(); if (b.width && (b.bottom > innerHeight + 1 || b.right > innerWidth + 1)) bad.push((e as HTMLElement).className + ':' + Math.round(b.bottom)); });
        return { scroll: wv.scrollHeight - wv.clientHeight, paper: [Math.round(r.top), Math.round(r.bottom), Math.round(r.width)], vh: innerHeight, tags: [...document.querySelectorAll('.sty-tag')].map((t) => t.textContent), cost: !!document.querySelector('.sty-cost'), gain: document.querySelector('.sty-gain')?.textContent ?? null, outside: bad.slice(0, 5) };
      });
      res.push({ size: `${w}x${h}`, ...m });
      await shot(page, `lobby-${w}x${h}.png`);
      say('lobby', { size: `${w}x${h}`, scroll: m.scroll, paper: m.paper, tags: m.tags.length, outside: m.outside.length });
      await ctx.close();
    }
    report.lobby = res;
  }

  // ---------------- classroom start cut: chaser colour (frames during the cut, 1280x720) ----------------
  if (parts.includes('intro')) {
    mkdirSync(join(out, 'chaser'), { recursive: true });
    const { ctx, page } = await mk(1280, 720, false);
    await page.goto(`${base}?mode=solo&debug=1&difficulty=easy`, { waitUntil: 'load' });
    await sleep(2000);
    const t0 = Date.now(); let n = 0;
    while (Date.now() - t0 < 42000) {
      await page.screenshot({ path: join(out, 'chaser', `cut-${String(n).padStart(2, '0')}.png`) }); n++;
      await sleep(900);
    }
    report.introFrames = n; say('intro-frames', n);
    await ctx.close();
  }

  // ---------------- central entrance (1f-door-main, x 76..80, z 1.5..9; south wall = glass) ----------------
  if (parts.includes('hall')) {
    mkdirSync(join(out, 'hall'), { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await ctx.addInitScript('window.__name = (f) => f;'); await ctx.addInitScript(NOHMR);
    const views: [string, number, number, number, number, string?][] = [
      ['in-to-door', 78.4, 3.2, Math.PI, -0.05], ['at-door-out', 78.4, 8.1, Math.PI, -0.03],
      ['out-to-door', 78.4, 17.0, 0, 0.0, '1.6'], ['hall-to-glass-back', 78.4, 8.3, 0, -0.05], ['junction', 78.4, 0.5, Math.PI, -0.05],
    ];
    const rows: any[] = [];
    for (const tod of ['day', 'night']) for (const [nm, x, z, yaw, pitch] of views) {
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on('pageerror', (e) => errs.push(`${e}`)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      const q = new URLSearchParams({ mode: 'world', floor: '1F', x: String(x), z: String(z), yaw: String(yaw), pitch: String(pitch), q: 'high', shot: '1', tod });
      await page.goto(`${base}?${q}`, { waitUntil: 'load' });
      try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 120000 }); } catch { errs.push('timeout'); }
      await sleep(1500);
      const f = `hall/${tod}-${nm}.png`; await page.screenshot({ path: join(out, f) });
      const st = await page.evaluate(() => (window as any).__stats ?? null);
      rows.push({ file: f, calls: st?.calls, errs: errs.length }); errors.push(...errs);
      say('hall', rows[rows.length - 1]);
      await page.close();
    }
    report.hall = rows;
    await ctx.close();
  }
} catch (e) {
  report.fatal = String((e as Error).stack ?? e);
  console.error('FATAL', report.fatal);
} finally {
  report.consoleErrors = errors.slice(0, 30);
  writeFileSync(join(out, `report-${parts.join('+')}.json`), JSON.stringify(report, null, 2));
  console.log('console errors:', errors.length, errors.slice(0, 5));
  await browser.close().catch(() => {});
  process.exit(0);
}
