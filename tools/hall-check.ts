// 강당(T5-119~122): 무대 옆 계단을 올라가 숨기, 숨으면 바로 오는 교무부장님, 다녀간 뒤 멀리 가기, '한 명 더 찾기'가 적히는 때를 혼자 하기 화면에서 눌러 본다.
//   npx tsx tools/hall-check.ts [--base http://localhost:5173/] [--size 874x293] [--shots DIR] [--pc] [--stairs]   (--stairs = 계단만)
// 공용 개발 서버 5173(또는 실제 주소)이 떠 있어야 한다.
import { mkdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, size: { type: 'string', default: '874x293' }, shots: { type: 'string' }, pc: { type: 'boolean' }, stairs: { type: 'boolean' } } });
const [W, H] = a.size.split('x').map(Number) as [number, number], errors: string[] = [], puzzles = (JSON.parse(readFileSync('data/puzzles.json', 'utf8')) as { puzzles: { id: string }[] }).puzzles;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); let fails = 0;
const check = (ok: boolean, what: string, x: unknown = '') => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', what, typeof x === 'string' ? x : JSON.stringify(x)); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const open = async (q: string) => {
  const page = await (await browser.newContext(a.pc ? { viewport: { width: 1280, height: 720 } } : { viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
  await page.addInitScript('window.__name = (f) => f;'); await page.goto(`${a.base}?mode=solo&intro=0&debug=1&q=low&${q}`);
  await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(2500);
  await page.evaluate(`window.__pz = ${JSON.stringify(puzzles)}`);
  const run = <T,>(js: string): Promise<T> => page.evaluate(`(() => { const S = window.__solo, r = S.room, now = performance.timeOrigin + performance.now(), p = [...r.players.values()][0], h = window.__sehwa, c = r.chasers.get(1); ${js} })()`) as Promise<T>;
  return { page, run, shot: async (n: string) => { if (a.shots) await page.screenshot({ path: `${a.shots}/${n}.png` }); },
    put: (f: string, x: number, z: number, yaw = 0) => run(`r.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: ${yaw} }, 'release', now); p.graceUntil = 0;`),
    solve: (id: string) => run(`r.solve(p, window.__pz.find((q) => q.id === '${id}'));`),
    walk: async (yaw: number, s: number, each?: () => Promise<void>) => { for (const end = Date.now() + s * 1000; Date.now() < end;) { await page.evaluate(`{ const p = window.__sehwa.player; p.yaw = ${yaw}; p.input.joyY = 1; }`); await sleep(40); await each?.(); } await page.evaluate('window.__sehwa.player.input.joyY = 0'); await sleep(200); } };
};
interface Me { x: number; z: number; y: number; on: boolean; hid: boolean }
const FOOT = -27.5 + 7.29, BASE = 3 * 3.9 + 1.8;

// ---------- 계단 ----------
{
  const g = await open('chaser=0'), me = () => g.run<Me>(`const q = h.player; return { x: +q.pos.x.toFixed(2), z: +q.pos.z.toFixed(2), y: +(q.footY).toFixed(2), on: q.prompt?.action === 'hide', hid: !!q.hiddenIn };`);
  await g.run(`h.night.tell.begin(); r.prog(p.team).items.push('flashlight'); r.toTeam(p.team, { t: 'teamStatus', status: r.statusOf(p.team) });`);
  await g.put('4F', 10, -13); await sleep(1500); const floor = (await me()).y; void BASE;
  for (const [name, x, side] of [['서쪽', 1.74, 1], ['동쪽', 30.15, -1]] as const) {
    await g.put('4F', x, -17); await sleep(1200); const rows: Me[] = []; await g.walk(0, 3.4, async () => { rows.push(await me()); });
    const near = rows.filter((q) => q.z < FOOT + 0.5), top = rows.at(-1)!;
    check(near.length > 5 && near.every((q) => q.on), `${name} 계단: 발치부터 막 앞까지 숨기 단추가 꺼지지 않는다`, `${near.filter((q) => q.on).length}/${near.length}`);
    check(top.y - floor > 1 && top.z < FOOT - 1.2, `${name}: 맨 위까지 걸어 올라간다`, top); await g.shot(`top-${side > 0 ? 'west' : 'east'}`);
    await g.walk(0, 0.8); check((await me()).z > -27.5 + 5.6, `${name}: 막을 뚫고 무대로 들어가지 않는다`, await me());
    await g.walk(side * -Math.PI / 2, 1); await g.walk(side * Math.PI / 2, 1); const slip = await me(); check(slip.y - floor > 0.95, `${name}: 맨 위에서 옆으로 밀어도 떨어지지 않는다`, slip);
    await g.page.evaluate('window.__sehwa.player.yaw = 0'); await sleep(250); await g.run('h.input.pressInteract();'); await sleep(1500); const inn = await me(), st = await g.run<string>('return p.state;'); check(inn.hid && st === 'hidden', `${name}: 숨는다`, st); await g.shot(`in-${side > 0 ? 'west' : 'east'}`);
    await sleep(2500); check(await g.run<string>('return p.state;') === 'hidden', `${name}: 숨은 채로 있다`);
    await g.run('h.input.pressInteract();'); await sleep(1300); const out = await me(); check(!out.hid && Math.abs(out.z - slip.z) < 0.5 && out.y - floor > 0.9, `${name}: 나오면 올라섰던 자리`, out);
    await g.walk(Math.PI, 2.2); const back = await me(); check(back.y - floor < 0.05 && back.z > FOOT, `${name}: 다시 내려온다`, back);
  }
  await g.put('4F', 1.74, FOOT + 0.45); await sleep(1000); await g.page.evaluate('window.__sehwa.player.yaw = 0'); await sleep(300); check((await me()).on, '계단을 안 올라가도 발치에서 숨을 수 있다'); await g.shot('foot'); await g.run('h.input.pressInteract();'); await sleep(1400); check((await me()).hid && await g.run<string>('return p.state;') === 'hidden', '  발치에서 눌러도 숨는다');
  await g.page.context().close();
}
// ---------- 숨으면 바로 온다 · 다녀가면 멀리 간다 · 할 일 ----------
if (!a.stairs) for (const third of [false, true]) {
  const g = await open('chaser=1&difficulty=easy'), tag = third ? '셋째 열쇠가 강당' : '강당'; await g.run('p.graceUntil = Infinity;');
  for (const id of ['p-5f-locker', 'p-4f-piano', ...(third ? ['p-3f-switch', 'p-2f-keybox', 'p-2f-tray', 'p-1f-indicator'] : [])]) { await g.solve(id); await sleep(400); } await g.run('r.tells.clear(); r.rushes.clear(); h.night.tell.clear();'); await sleep(4000);      // 앞 문제들의 이야기는 건너뛴다
  await g.run(`r.rushes.clear(); c.floor = 'B1'; c.pos = { x: 80, z: 0 }; c.lvl = 0; c.mode = 'PATROL'; c.tasks = []; c.lure = null; c.target = null; c.spot = null; c.open = null; c.door = null;`);
  await g.put('4F', 16, -16); await sleep(1500); await g.run(`r.world(r.worldKey(p)).states.set('m45-hall-door1', 'open');`); await g.solve('p-4f-hall'); const t0 = Date.now(); await sleep(3000); await g.put('4F', 1.74, -20.7); await sleep(700); await g.page.evaluate('window.__sehwa.player.yaw = 0'); await sleep(250); await g.run('h.input.pressInteract();'); await sleep(300); const hid = Date.now();
  check(await g.run<string>('return p.state;') === 'hidden', `${tag}: 숨었다`);
  const at = () => g.run<{ inn: boolean; f: string; st: string; two: boolean; page: string }>(`return { inn: c.floor === '4F' && c.pos.z < -7.5 && c.pos.x < 31.4, f: c.floor, st: p.state, two: !!document.querySelector('.mb-more:not([hidden])'), page: document.querySelector('.st.on')?.dataset.id ?? '' };`);
  let seen = false, come = 0, left = 0, again = 0, on4 = 0, two = 0, paper = 0, pic = 0, was = false, away = false; const floors = new Set<string>();
  while (Date.now() - hid < 130_000) { const q = await at(), t = (Date.now() - hid) / 1000; if (q.inn && !was) { if (!come) { come = t; await sleep(9000); await g.shot(third ? 'stage-third' : 'stage'); was = true; continue; } again++; } if (!q.inn && was && !left) left = t; was = q.inn; if (left) { floors.add(q.f); if (q.f === '4F') on4 += .25; if (['1F', '2F', 'B1', '6F'].includes(q.f)) away = true; } if (q.two && !two) { two = t; await sleep(700); await g.shot('todo'); seen = await g.run<boolean>(`const e = document.querySelector('.mb-more'), b = e.getBoundingClientRect(), top = document.elementFromPoint(b.left + 30, b.top + b.height / 2); return b.width > 40 && !!top?.closest('.memo-band');`); } if (q.page === 'p-4f-hall' && !pic) { pic = t; await g.shot('picture'); } if (q.page === 'list' && !paper) { paper = t; await sleep(3500); await g.shot('paper'); } if (q.st === 'caught') break; await sleep(250); if (left && t > left + 60) break; }
  check(come > 0 && come < 7, `${tag}: 숨은 뒤 곧 들어온다`, `${come.toFixed(1)}초`); check(left > 0 && left < 45, '  다 보고 나간다', `숨은 때부터 ${left.toFixed(0)}초`); check(again === 0, '  다시 들어오지 않는다', String(again)); check(away && on4 < 25, '  멀리 간다', `${[...floors].join('→')} · 4층에 ${on4.toFixed(0)}초`);
  check(pic > left - .5 && pic < left + 4, '  나가자마자 그 이야기가 화면 가득 뜬다(T5-125)', `나간 뒤 ${(pic - left).toFixed(1)}초`);
  if (third) check(paper > pic && two > paper && two < left + 22, "  이어서 명단, 명단이 닫히면 '한 명 더 찾기'가 적힌다", `나간 뒤 명단 ${(paper - left).toFixed(0)}초 · 할 일 ${(two - left).toFixed(0)}초 (셋째 열쇠부터 ${((hid - t0) / 1000 + two).toFixed(0)}초)`);
  if (third) check(seen, '  적힌 줄이 그림에 가리지 않고 보인다');
  await g.page.context().close();
}
await browser.close();
console.log(`${fails ? `${fails} FAILED` : 'ALL PASS'} | page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
process.exit(fails || errors.length ? 1 : 0);
