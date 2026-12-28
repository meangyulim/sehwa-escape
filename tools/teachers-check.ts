// 숨은 선생님(T5-130): 인형 앞에서 누르면 그림이 뜨고, 노트에 모이고, 새로고침해도 남고, 쫓기거나 숨을 때는 끼어들지 않고, 모두 찾으면 크레딧 끝에서 손을 흔드나.
//   npx tsx tools/teachers-check.ts [--base http://localhost:5173/] [--shots DIR] [--size 874x402] [--only finder|credits] [--got 3|1|0]
//   오래 걸리므로 나눠서 동시에 돌린다(메모리 때문에 셋까지): --only finder --size … / --only credits --got 3 / --got 1 / --got 0
import { mkdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import lines from '../data/lines.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, shots: { type: 'string' }, size: { type: 'string' }, only: { type: 'string' }, got: { type: 'string' } } });
const T = lines.ui.teachers, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), errs: string[] = []; let failed = 0;
const ok = (what: string, pass: boolean, x: unknown = '') => { if (!pass) failed++; console.log(pass ? 'PASS' : 'FAIL', what, x); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const locker = (JSON.parse(readFileSync('data/puzzles.json', 'utf8')) as { puzzles: { id: string }[] }).puzzles.find((q) => q.id === 'p-5f-locker');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const SIZES = a.only === 'credits' ? [] : a.size ? [a.size.split('x').map(Number) as [number, number]] : [[874, 402], [667, 331], [1180, 820], [1366, 768]] as const;
/** 서는 자리: 인형에서 방 안쪽으로 1m 남짓 */
const STAND = { chem: ['1F', 120.15, 7.25], pe: ['B1', 61.0, 7.35], geo: ['B1', 49.17, 5.35] } as const, ALL = Object.keys(STAND).length, PITCH = { chem: -0.42, pe: -0.42, geo: -0.17 } as const;      // 인형이 놓인 높이만큼 내려다본다

for (const [W, H] of SIZES) {
  const tag = `${W}x${H}`, pc = W === 1366, edge = W === 874 ? 62 : 0;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, ...(pc ? {} : { hasTouch: true, isMobile: true }), deviceScaleFactor: 2 }), p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript('window.__name = (f) => f;');
  if (edge) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, left: edge, right: edge, bottom: 21 } } as never);
  const shot = async (n: string) => { if (a.shots) await p.screenshot({ path: `${a.shots}/${tag}-${n}.png` }); }, press = (s: string) => pc ? p.locator(s).click({ timeout: 5000 }) : p.locator(s).tap({ timeout: 5000 });
  const night = async (q: Page) => { await q.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(1200); await q.evaluate(`document.querySelector('.coach')?.remove()`); };
  await p.goto(`${a.base}?mode=solo&chaser=0&intro=0&debug=1&q=${W === 1180 ? 'low' : 'high'}`); await night(p);
  await p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.solve(q, ${JSON.stringify(locker)}); r.tells.clear(); r.rushes.clear(); window.__sehwa.night.tell.clear(); })()`);
  const go = async (id: keyof typeof STAND, turn = 0) => {
    const [f, x, z] = STAND[id];
    await p.evaluate(`(() => { const g = window.__sehwa, d = g.world.root.getObjectByName('doll-${id}').position, yaw = Math.atan2(${x} - d.x, ${z} - d.z), r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: '${f}', x: ${x}, z: ${z}, yaw }, 'spawn', performance.timeOrigin + performance.now()); window.__yaw = yaw; })()`);
    await sleep(3800); await p.evaluate(`(() => { const s = window.__sehwa.player; s.yaw = window.__yaw + ${turn}; s.pitch = ${PITCH[id]}; })()`); await sleep(700);
    await p.waitForFunction(`!!window.__sehwa.world.root.getObjectByName('doll-${id}').getObjectByName('figure')`, undefined, { timeout: 15000 }).catch(() => undefined); ok(`${tag} ${id}: the figure has come`, await p.evaluate(`!!window.__sehwa.world.root.getObjectByName('doll-${id}').getObjectByName('figure')`) as boolean);
  };
  /** 꼬리표가 얼굴(머리 자리)도 위쪽 띠(할 일·노트 단추)도 가리지 않나 */
  const tagClear = async (id: keyof typeof STAND) => {
    const r = await p.evaluate(`(() => { const g = window.__sehwa, d = g.world.root.getObjectByName('doll-${id}'), f = d.getObjectByName('figure'), c = g.player.camera, b = f.geometry.boundingBox ?? (f.geometry.computeBoundingBox(), f.geometry.boundingBox), v = f.position.clone(), xs = [], ys = []; f.updateWorldMatrix(true, false);
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y * 0.5 + b.max.y * 0.5, b.max.y]) for (const z of [b.min.z, b.max.z]) { v.set(x, y, z).applyMatrix4(f.matrixWorld).project(c); xs.push((v.x * 0.5 + 0.5) * innerWidth); ys.push((-v.y * 0.5 + 0.5) * innerHeight); }
      const t = document.querySelector('.wp-tag.on').getBoundingClientRect(), hit = (q) => !(t.right <= q.left || t.left >= q.right || t.bottom <= q.top || t.top >= q.bottom), head = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
      return { head: hit(head), bars: [...document.querySelectorAll('.memo-bar, .team, .floor-sign, .map')].filter((e) => hit(e.getBoundingClientRect())).map((e) => e.className), tag: [t.top, t.bottom].map(Math.round), at: [head.top, head.bottom].map(Math.round) }; })()`) as { head: boolean; bars: string[] };
    ok(`${tag} ${id}: the tag covers neither the face nor the bars above`, !r.head && r.bars.length === 0, JSON.stringify(r));
  };
  const label = () => p.locator('.tc-act').innerText().then((t) => t.replace(/\s+/g, ' ').trim()), open = () => p.locator('.who-sheet.open').count().then((n) => n === 1), who = () => p.evaluate('window.__sehwa.night.teachers.found.join()') as Promise<string>;

  await go('chem', 1.2); ok(`${tag} looking past it: the button is not taken`, (await label()) !== T.look, await label());
  await go('chem'); ok(`${tag} in front of it the button says '${T.look}'`, (await label()) === T.look, await label()); ok(`${tag} and so does the tag on it`, (await p.locator('.wp-tag.on').innerText()).trim() === T.look); await shot('chem-tag'); await tagClear('chem');
  await press('.tc-act'); await sleep(900); ok(`${tag} pressed: the picture`, await open() && await p.locator('.who-side h3').innerText() === T.list.chem.name, await p.locator('.who-count').innerText());
  const im = await p.evaluate(`(async () => { const i = document.querySelector('.who-sheet img'); await i.decode(); const r = i.getBoundingClientRect(), s = document.querySelector('.who-sheet').getBoundingClientRect(), btn = document.querySelector('.tc-act').getBoundingClientRect(); return { w: i.naturalWidth, inside: s.top >= 0 && s.bottom <= innerHeight && r.bottom <= s.bottom, clear: s.right <= btn.left || s.bottom <= btn.top, h: Math.round(r.height) }; })()`) as { w: number; inside: boolean; clear: boolean; h: number };
  ok(`${tag} it fits, and leaves the big button free`, im.w > 300 && im.inside && im.clear, JSON.stringify(im)); await sleep(500); await shot('chem-card');
  await press('.who-shut'); await sleep(400); ok(`${tag} ✕ closes it`, !(await open()));
  await press('.tc-act'); await sleep(500); ok(`${tag} it opens again`, await open()); await p.evaluate('window.__sehwa.input.kbY = 0'); await press('.tc-act'); await sleep(400); ok(`${tag} and the big button closes it`, !(await open()));
  await p.evaluate(`window.__sehwa.night.puzzle.showNotes(null)`); await sleep(600); const tabs = await p.locator('.nb-tab').allInnerTexts(); ok(`${tag} the notebook has the page`, tabs.some((t) => t.includes(`1/${ALL}`)), tabs.join(' | '));
  await press('.nb-tab:nth-of-type(3)'); await sleep(700); ok(`${tag} one found, the others still hidden`, await p.locator('.nb-who').count() === ALL && await p.locator('.nb-who.not').count() === ALL - 1 && (await p.locator('.nb-who.not').first().innerText()).includes(T.hidden)); await shot('book-1');
  await p.evaluate(`window.__sehwa.night.puzzle.close()`); for (const id of ['pe', 'geo'] as const) { await go(id); ok(`${tag} ${id}: the button`, (await label()) === T.look, await label()); await shot(`${id}-tag`); await tagClear(id); await press('.tc-act'); await sleep(900); ok(`${tag} ${id}: the picture`, await open() && await p.locator('.who-side h3').innerText() === T.list[id].name); const f = await p.evaluate(`(() => { const s = document.querySelector('.who-sheet').getBoundingClientRect(), d = document.querySelector('.who-side'); return s.top >= 0 && s.bottom <= innerHeight && d.scrollHeight <= d.clientHeight + 1; })()`); ok(`${tag} ${id}: the words fit`, f === true); await shot(`${id}-card`); if (id === 'pe') { await press('.who-shut'); await sleep(400); } }
  ok(`${tag} the last one: all found`, (await p.locator('.who-count').innerText()) === T.all);
  await p.evaluate(`window.__sehwa.night.puzzle.showNotes(null)`); await sleep(500); ok(`${tag} the notebook puts the picture away`, !(await open())); await press('.nb-tab:nth-of-type(3)'); await sleep(700); await shot('book-2'); const last = p.locator('.nb-who').last(); await last.scrollIntoViewIfNeeded(); await sleep(300); ok(`${tag} the last page entry can be reached`, await last.evaluate((e) => { const r = e.getBoundingClientRect(), m = e.closest('.nb-main')!.getBoundingClientRect(); return r.top >= m.top - 2 && r.bottom <= m.bottom + 2; })); await shot('book-3'); const over = await p.evaluate(`(() => { const box = (e) => e.getBoundingClientRect(), one = [...document.querySelectorAll('.nb-who')], m = box(document.querySelector('.nb-main.who')), text = (e) => { const r = document.createRange(); r.selectNodeContents(e); return box(r); }; return one.flatMap((w, i) => [...w.querySelectorAll('b, p')].filter((e) => { const r = text(e); return r.right > m.right + 1 || one.some((q, j) => { const im = box(q.querySelector('img, i')); return r.left < im.right - 1 && r.right > im.left + 1 && r.top < im.bottom - 1 && r.bottom > im.top + 1; }); }).map((e) => i + ' ' + e.textContent.slice(0, 12))); })()`) as string[]; ok(`${tag} no words on a picture or cut off`, over.length === 0, over.join(' | ')); await p.evaluate(`window.__sehwa.night.puzzle.close()`);
  // 지도에는 표시하지 않는다 · 숨는 자리를 가로채지 않는다
  await p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: '1F', x: 119.9, z: 5.25, yaw: -Math.PI / 2 }, 'spawn', performance.timeOrigin + performance.now()); })()`); await sleep(3500); await p.evaluate('window.__sehwa.player.yaw = -Math.PI / 2'); await sleep(400);
  ok(`${tag} the hiding place next to it still says hide`, (await label()) === (lines.ui.act as Record<string, string>)['hideSpot.enter'], await label());
  ok(`${tag} found`, (await who()) === 'chem,pe,geo', await who()); await ctx.close();
}
// 크레딧: 찾은 분은 손을 흔들고, 못 찾은 분은 그림자
for (const got of a.only === 'finder' ? [] : a.got ? [Number(a.got)] : [ALL, 1, 0]) {
  const ctx = await b.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript('window.__name = (f) => f;');
  await p.goto(`${a.base}?mode=story&end=full&debug=1`); await p.waitForFunction('window.__sehwa && window.__sehwa.night.teachers', undefined, { timeout: 90000 });
  await p.evaluate(`(() => { const t = window.__sehwa.night.teachers; ${got > 1 ? "t.show('chem'); t.show('geo');" : ''} ${got ? "t.show('pe');" : ''} t.close(); })()`);
  await p.waitForSelector('.fin.credits', { timeout: 200000 }); const wave = await p.locator('.cr-after figure:not(.not)').count(), dark = await p.locator('.cr-after figure.not').count(), said = await p.locator('.cr-left').allTextContents(), seen = () => p.locator('.cr-after').isVisible();
  ok(`credits, ${got} found: ${got} wave and ${ALL - got} stay a shadow`, wave === got && dark === ALL - got);
  ok(`credits, ${got} found: nothing of them in the roll`, await p.locator('.cr-roll .cr-wave').count() === 0 && !(await seen()));
  await p.evaluate(`(() => { for (const x of document.querySelector('.fin.credits').getAnimations({ subtree: true })) if (x.effect.target.matches('.cr-roll, .cr-director')) x.finish(); })()`); await sleep(1500); ok(`credits, ${got} found: the last card stands first`, !(await seen())); if (a.shots) await p.screenshot({ path: `${a.shots}/credits-${got}-card.png` });
  if (got === 1) { await p.touchscreen.tap(437, 200); await sleep(300); ok('credits: a touch brings them at once', await seen()); } else { await sleep(2600); ok(`credits, ${got} found: then they come by themselves`, await seen()); }
  await sleep(5200); ok(`credits, ${got} found: the line above and under`, (await p.locator('.cr-after h3').allInnerTexts()).join() === (got ? T.count.replace('{n}', String(got)).replace('{all}', String(ALL)) : '') && said.join() === (got === ALL ? '' : got ? T.some.replace('{n}', String(ALL - got)) : T.none), said.join());
  if (!got) ok('credits: nobody is named', !/화학|체육|지리/.test(await p.locator('.cr-after').innerText())); ok(`credits, ${got} found: the last card has gone`, await p.evaluate(`getComputedStyle(document.querySelector('.cr-roll')).opacity`) === '0');
  for (const [w, h] of [[874, 402], [667, 331], [1180, 820], [402, 780]] as const) { await p.setViewportSize({ width: w, height: h }); await sleep(500); ok(`credits, ${got} found: whole on ${w}x${h}`, await p.evaluate(`(() => { const box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.cr-after :is(img, svg, h3, .cr-left)')], home = document.querySelector('.cr-after .cr-home'); return all.every((i) => { const r = box(i), q = home && box(home); return r.width > 30 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && !(q && r.right > q.left && r.bottom > q.top); }); })()`) as boolean); if (a.shots) await p.screenshot({ path: `${a.shots}/credits-${got}-${w}.png` }); }
  await ctx.close();
}
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 3)); process.exit(failed || errs.length ? 1 : 0);
