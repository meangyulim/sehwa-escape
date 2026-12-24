// 푼 순간의 그림 한 장(ui/moment.ts)이 낮은 폰 화면에서 잘리거나 가려지지 않는지 잰다(T5-113): 모든 그림 × 화면 크기 × 할 일 띠의 모습(한 줄 · 두 줄 · 잡힌 조원 명찰), 그리고 대기석.
//   npx tsx tools/card-check.ts [--base http://localhost:5173/] [--webkit] [--all] [--shots DIR]
// 아이폰 사파리는 도구막대가 보이면 화면 높이가 266~331px 뿐이다. --all = 통과한 것도 한 줄씩. 도는 동안 client/src 를 고치지 않는다.
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, webkit } from 'playwright';
import puzzles from '../data/puzzles.json';
import story from '../data/story.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, webkit: { type: 'boolean', default: false }, all: { type: 'boolean', default: false }, shots: { type: 'string' } } });
/** 도구막대가 보이는 아이폰(mini · 14 · 15 · 16 Pro · 11 · Pro Max · SE), 도구막대를 가린 아이폰, 안드로이드 폰, 태블릿 */
const SIZES = [[812, 266], [667, 266], [844, 281], [852, 284], [874, 293], [896, 305], [667, 331], [956, 331], [812, 323], [844, 338], [874, 350], [740, 304], [800, 360], [874, 402], [667, 375], [1180, 820]] as const;
const DEF = Object.fromEntries((puzzles as unknown as { puzzles: { id: string; variants?: { card?: unknown }[] }[] }).puzzles.map((q) => [q.id, q]));
const PICTURES = Object.entries(story.moments as Record<string, { art?: string }>).flatMap(([id, m]) => (m.art ? [id] : [])), CLUES = Object.values(DEF).flatMap((q) => (q.variants?.some((v) => v.card) ? [q.id] : []));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fails = 0, measured = 0; const errors: string[] = [];
if (a.shots) mkdirSync(a.shots, { recursive: true });

const browser = a.webkit ? await webkit.launch({ headless: true }) : await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, ...(a.webkit ? {} : { isMobile: true }) })).newPage();
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.addInitScript('window.__name = (f) => f;');
const run = <T>(js: string) => page.evaluate(`(() => { const r = window.__solo.room, p = [...r.players.values()][0], tell = window.__sehwa.night.tell; ${js} })()`) as Promise<T>;

await page.goto(`${a.base}?mode=solo&chaser=0&intro=0&debug=1&q=low`);
await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 });
if (await page.locator('.iv button').count()) await page.locator('.iv button').last().tap().catch(() => undefined);
await run('tell.begin();');      // 그림이 저절로 들어가지 않는다: 크기를 바꿔 가며 잰다
await page.waitForSelector('.memo-band', { timeout: 20000 }); await sleep(800);

/** 글 한 줄 한 줄의 왼쪽·가운데·오른쪽이 화면 안에 있고 다른 것에 덮이지 않았나 */
const MEASURE = `(() => {
  const c = document.querySelector('.mo.on'); if (!c) return null;
  const box = c.getBoundingClientRect(), bad = [], walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const g = document.createRange(); g.selectNodeContents(n);
    for (const b of g.getClientRects()) { if (b.width < 2) continue;
      for (const k of [.06, .5, .94]) { const x = b.left + b.width * k, y = b.top + b.height / 2, t = document.elementFromPoint(x, y);
        if (b.bottom > innerHeight || b.top < 0 || !t || !c.contains(t)) { bad.push(n.textContent.trim().slice(0, 14) + (t && !c.contains(t) ? ' under .' + String(t.className?.baseVal ?? t.className).split(' ')[0] : ' cut')); break; } } }
  }
  const side = [...document.querySelectorAll('.tc-btn')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.left < box.right && b.top < box.bottom && b.bottom > box.top).length;
  return { top: Math.round(box.top), bottom: Math.round(box.bottom), right: Math.round(box.right), text: parseFloat(getComputedStyle(c.querySelector('.mo-text') ?? c).fontSize), bad: [...new Set(bad)], side };
})()`;
/** 띠의 모습만 바꾼다(게임은 값이 바뀔 때만 그린다): 둘째 줄과 명찰 */
const STRIPS = { one: [false, false], two: [true, false], chip: [false, true], 'two+chip': [true, true] } as const;
const strip = (k: keyof typeof STRIPS) => page.evaluate(`(() => { const b = document.querySelector('.memo-band'), m = b.querySelector('.mb-more'), c = b.querySelector('.mb-chip'); b.classList.toggle('two', ${STRIPS[k][0]}); m.hidden = ${!STRIPS[k][0]}; c.hidden = ${!STRIPS[k][1]}; if (${STRIPS[k][1]}) c.textContent = '교무실에 1명'; })()`);
async function sweep(id: string, where: '' | 'clue ' | 'seat ') {
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    for (const k of Object.keys(STRIPS) as (keyof typeof STRIPS)[]) {
      await strip(k); await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const m = await page.evaluate(MEASURE) as { top: number; bottom: number; right: number; text: number; bad: string[]; side: number } | null;
      const ok = !!m && m.bottom <= h && !m.bad.length && (!m.side || where === 'seat '); measured++;      // 대기석에서는 넓은 '열어 보기' 단추 위에 잠깐 겹쳐도 된다
      if (!ok) fails++;
      if (!ok || a.all) console.log(`${ok ? 'PASS' : 'FAIL'} ${where}${id} ${w}x${h} ${k}: ${m ? `${m.top}..${m.bottom} of ${h}, text ${m.text}px${m.side ? ', over a button' : ''}${m.bad.length ? ` [${m.bad.join(' / ')}]` : ''}` : 'no card'}`);
      if (a.shots && ((w === 812 && h === 266) || (w === 874 && h === 293) || (w === 667 && h === 331)) && (k === 'one' || k === 'two')) await page.screenshot({ path: `${a.shots}/${where.trim() || 'walk'}-${id}-${w}x${h}-${k}.png` });
    }
  }
  await strip('one'); await page.setViewportSize({ width: 874, height: 402 });
}
/** 아무것도 안 푼 조로 되돌린 뒤 그 문제 하나를 푼다 */
async function picture(id: string, where: '' | 'seat ' = '') {
  await run('r.progress.set(p.team, { solved: [], keys: [], items: [], notes: [], clues: [], escapedRank: null }); r.toTeam(p.team, { t: "teamStatus", status: r.statusOf(p.team) });'); await sleep(250);
  await run('tell.clear();'); await page.waitForSelector('.mo', { state: 'detached', timeout: 5000 }).catch(() => undefined);
  await run(`r.solve(p, ${JSON.stringify(DEF[id])});`);
  if (await page.waitForSelector('.mo.on', { timeout: 9000 }).then(() => true, () => false)) { await sleep(700); await sweep(id, where); } else { fails++; console.log(`FAIL ${where}${id}: no picture`); }
}
for (const id of PICTURES) await picture(id);
await run('tell.clear();');
for (const id of CLUES) {
  await run('r.progress.set(p.team, { solved: [], keys: [], items: [], notes: [], clues: [], escapedRank: null });'); await run(`tell.clear(); r.shareClue(p.team, ${JSON.stringify(id)});`);
  if (await page.waitForSelector('.mo.on', { timeout: 9000 }).then(() => true, () => false)) { await sleep(700); await sweep(id, 'clue '); } else console.log(`---- clue ${id}: not shown to a team mate`);
  await run('tell.clear();'); await sleep(600);
}
// 대기석: 코코아 쪽지 오른쪽에 뜬다
await run('r.catchPlayer(p, performance.timeOrigin + performance.now());'); await page.waitForSelector('body.seated', { timeout: 30000 }); await sleep(1500);
for (const id of ['p-5f-locker', 'p-1f-library', 'p-b1-earth']) await picture(id, 'seat ');

console.log(`${fails ? `${fails} FAILED` : 'ALL PASS'} of ${measured} (${PICTURES.length} pictures, ${CLUES.length} clues, ${SIZES.length} sizes) | page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
