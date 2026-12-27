/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 엔딩 아트 검수 캡처 (T4-3 art-director 확인): 가짜 네트워크(학생 여러 명)로 밤까지 간 뒤 디버그 훅으로
// B5 문(✓ 다 그은 뒤) / B6 체크리스트(6조·코코아) / B6 한 조 / B7 불 끄기(전·후) / 아침 컷을 찍는다. 공용 5173 을 쓴다(꺼져 있으면 멈춘다).
//   npx tsx tools/finale-art-capture.ts [--out tools/out/finale-art] [--size 1280x800]
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'finale-art')));
const [vw, vh] = arg('size', '1280x800').split('x').map(Number) as [number, number];
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
try { await fetch(base, { signal: AbortSignal.timeout(2000) }); } catch { console.error('5173 is down - ask the 총괄'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
try {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  const teacher = await ctx.newPage();
  await teacher.goto(`${base}?teacher=1&fake=1`);
  await sleep(700);
  await teacher.fill('[name=pin]', '0000');
  const student = await ctx.newPage();
  student.on('pageerror', e => errors.push(String(e)));
  student.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await student.goto(`${base}?mode=lobby&fake=1&debug=1`);
  await student.waitForSelector('.wait2d');
  await sleep(1200);
  await pickTeam(student, 3);
  await sleep(600);
  await student.screenshot({ path: join(out, 'lobby.png') });
  await teacher.bringToFront();
  for (let i = 0; i < 5 && !(await teacher.locator('.start-all').isVisible()); i++) { await teacher.fill('[name=pin]', '0000').catch(() => {}); await teacher.click('form .key').catch(() => {}); await sleep(1500); }
  await startAll(teacher);
  await student.bringToFront();
  await student.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
  await sleep(1500);
  const shot = (n: string) => student.screenshot({ path: join(out, `${n}.png`) });
  const team = (t: number, rank: number | null, notes: number) => ({ team: t, keys: [], solved: [], score: 0, escapedRank: rank, notes: Array.from({ length: notes }, (_, i) => `n${i + 1}`) });
  const teams = [team(1, 2, 3), team(2, 3, 1), team(3, 1, 4), team(4, null, 0), team(5, 4, 2), team(6, null, 0)];
  await student.evaluate((ts) => {
    const f = (window as any).__sehwa.finale.debug;
    f.setTeams(ts);
    // a few caught students for the "코코아 ✓"
    for (const id of [2, 5, 9, 14]) f.caught.add(id);
  }, teams);
  // B5
  await student.evaluate((ts) => (window as any).__sehwa.finale.debug.door(ts[2]), teams);
  await sleep(1600 + 5 * 800 + 3600);
  await shot('b5-door');
  // B6 (all teams)
  await student.evaluate((ts) => (window as any).__sehwa.finale.debug.sheet(ts), teams);
  await student.waitForSelector('.fin-last .chk', { timeout: 30000 });
  await sleep(400);
  await shot('b6-sheet');
  // B7
  await student.waitForSelector('.fin-night', { timeout: 30000 });   // the sheet hands over to B7 by itself
  await sleep(1300);
  await shot('b7-lit');
  await sleep(3500);
  await shot('b7-dark');
  await sleep(2400);
  await shot('b7-check');
  // morning: the epilogue hands over to the morning cut by itself
  for (let t = 0; t < 30; t++) { await sleep(300); if (await student.evaluate(() => (window as any).__sehwa.morning.active)) break; }
  await sleep(1500); await shot('morning-1');
  await sleep(1300); await shot('morning-2');
  console.log('errors', JSON.stringify(errors));
} finally { await browser.close(); }
