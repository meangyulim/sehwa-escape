/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// B6 귀가 명단 30명 한 장 검수 (T5-8): 6조x5명, 두 조 미탈출, 코코아 ✓ 포함. 보통 별명 / 최대 길이(8자) 별명 두 번, 태블릿·폰 크기로 찍고
// 스크롤·잘림(scrollHeight, 이름 글자 크기)을 숫자로 낸다. 공용 5173 을 쓴다(꺼져 있으면 멈춘다).
//   npx tsx tools/finale-sheet-capture.ts [--out tools/out/t58]
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 't58')));
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
try { await fetch(base, { signal: AbortSignal.timeout(2000) }); } catch { console.error('5173 is down - ask the 총괄'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
const short = ['하늘', '민트', '도토리', '구름', '별이', '나비', '초코', '바다', '감자', '토끼', '여름', '라떼', '모찌', '솔이', '단풍', '콩이', '호수', '푸른', '달무리', '새벽', '소라', '지우', '해바라기', '노을', '봄비', '시나', '보리', '누리', '아침', '은하'];
const long8 = (i: number) => `가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허`.slice(i % 20, (i % 20) + 8);
const team = (t: number, rank: number | null) => ({ team: t, keys: [], solved: [], score: 0, escapedRank: rank, notes: [] as string[] });
const teams = [team(1, 2), team(2, 4), team(3, 1), team(4, null), team(5, 3), team(6, null)];
try {
  for (const [label, vw, vh] of [['tablet', 1280, 800], ['phone', 844, 390]] as const) for (const [kind, cocoaAll] of [['normal', false], ['long', true]] as const) {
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
    await sleep(500);
    await teacher.bringToFront();
    for (let i = 0; i < 5 && !(await teacher.locator('.start-all').isVisible()); i++) { await teacher.fill('[name=pin]', '0000').catch(() => {}); await teacher.click('form .key').catch(() => {}); await sleep(1500); }
    await startAll(teacher);
    await student.bringToFront();
    await student.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
    await sleep(1500);
    {
      const ps = Array.from({ length: 30 }, (_, i) => ({ id: 100 + i, name: kind === 'long' ? long8(i) : short[i]!, team: (i % 6) + 1, state: i % 6 === 3 || i % 6 === 5 ? 'alive' : 'escaped', style: i % 7 === 0 ? 1 : 0 }));
      await student.evaluate(async ([ts, players, all]) => {
        const f = (window as any).__sehwa.finale.debug;
        f.setTeams(ts);
        for (let i = 0; i < 30; i++) if (all || i % 3 === 0) f.caught.add(100 + i);
        f.sheet(ts, players);
      }, [teams, ps, cocoaAll] as const);
      await student.waitForSelector('.fin-last .chk', { timeout: 60000 });
      await sleep(500);
      const res = await student.evaluate(() => {
        const p = document.querySelector('.fin-paper.fin-sheet') as HTMLElement;
        const r = p.getBoundingClientRect();
        const n = document.querySelector('.fr-name') as HTMLElement;
        const names = Array.from(document.querySelectorAll('.fin-names .fr-name')) as HTMLElement[];
        return { scrollH: p.scrollHeight, clientH: p.clientHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, namepx: getComputedStyle(n).fontSize, cut: names.filter(e => e.scrollWidth > e.clientWidth + 1).length, rows: names.length };
      });
      console.log(label, kind, JSON.stringify(res));
      await sleep(300);
      await student.screenshot({ path: join(out, `${label}-${kind}-checked.png`) });
    }
    await ctx.close();
  }
  console.log('errors', JSON.stringify(errors));
} finally { await browser.close(); }
