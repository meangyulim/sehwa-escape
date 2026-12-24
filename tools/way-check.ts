/* eslint-disable @typescript-eslint/no-explicit-any -- pokes the in-tab solo server and debug globals */
// T5-110 길 안내: ① 아주 쉬움에서만 바닥에 화살표 ② 화살표만 따라 걸으면(문은 손 버튼) 정말 그 방에 닿고, 들어온 뒤 다시 나가라고 하지 않는다 ③ 큰 지도는 모든 난이도에서 펴지고 갈 방·계단을 말해 준다
//   ④ 지도를 덮으면 길도 찾지 않는다 ⑤ 화장실 열아홉 곳·강당 구석에서도 벽을 뚫거나 되돌아가지 않는다 ⑥ 안내 한 줄은 화살표가 눈에 보일 때 ⑦ 지도 위에서 밀면 걷고, 톡 누르면 크게, 멈춘 동안에도 펴진다
//   npx tsx tools/way-check.ts [--base http://localhost:5173/] [--out tools/out/way-check]      공용 5173 을 쓴다(켜거나 끄지 않음)
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { DIFFICULTIES, WAY_LEVEL } from '../shared/constants';
import { buildLayout } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const base = arg('base', 'http://localhost:5173/'), out = resolve(arg('out', 'tools/out/way-check')); mkdirSync(out, { recursive: true });
const PUZ = JSON.parse(readFileSync(resolve('data/puzzles.json'), 'utf8')).puzzles as any[];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), layout = buildLayout(building as unknown as BuildingDef);
let bad = 0; const errs: string[] = [];
const ok = (what: string, yes: boolean, note = '') => { if (!yes) bad++; console.log(yes ? 'PASS' : 'FAIL', what, note); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const open = async (level: string, w: number, h: number, touch: boolean): Promise<Page> => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })).newPage(); await p.addInitScript('window.__name = (f) => f;');
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  await p.goto(`${base}?mode=solo&intro=0&debug=1&chaser=0&difficulty=${level}`); await p.waitForFunction('window.__sehwa && window.__sehwa.night.active', null, { timeout: 90000 }); await p.waitForSelector('.lobby.memo-on', { timeout: 30000 }); await sleep(600);
  await p.addStyleTag({ content: '.coach{display:none!important}' }); return p;
};
const solve = (p: Page, id: string) => p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.solve(q, ${JSON.stringify(PUZ.find((x) => x.id === id))}); })()`);
const way = (p: Page) => p.evaluate(`(() => { const s = window.__sehwa, w = s.night.way; return { shown: w.shown, room: w.room, path: w.path.length, here: s.world.roomAt(s.player.pos.x, s.player.pos.z).id, floor: s.player.floorId }; })()`) as Promise<{ shown: number; room: string | null; path: number; here: string; floor: string }>;
/** 화살표만 보고 걷기: 다음 점을 바라보고 W 를 누른다. 문 앞이면 E */
async function follow(p: Page, seconds: number): Promise<{ s: number; here: string; doors: number }> {
  const t0 = Date.now(), trail: string[] = []; let doors = 0, still = 0, last = '';
  await p.keyboard.down('KeyW');
  while (Date.now() - t0 < seconds * 1000) {
    const s = await p.evaluate(`(() => { const g = window.__sehwa, q = g.player, w = g.night.way.path; let i = 1; while (i < w.length - 1 && Math.hypot(w[i].pos.x - q.pos.x, w[i].pos.z - q.pos.z) < .35) i++; const t = w[i]; if (t) q.yaw = Math.atan2(-(t.pos.x - q.pos.x), -(t.pos.z - q.pos.z)); return { done: !w.length, door: q.prompt && q.prompt.key === 'door.open', at: q.floorId + q.pos.x.toFixed(1) + ',' + q.pos.z.toFixed(1), to: t ? t.floor + t.pos.x.toFixed(1) + ',' + t.pos.z.toFixed(1) : '' }; })()`) as { done: boolean; door: boolean; at: string; to: string };
    trail.push(`${s.at}>${s.to}`); if (trail.length > 400) trail.shift();
    if (s.done) break;
    if (s.door) { await p.keyboard.press('KeyE'); doors++; await sleep(250); }
    still = s.at === last ? still + 1 : 0; last = s.at; if (still > 60) { console.log('  stuck at', s.at); break; }
    await sleep(45);
  }
  await p.keyboard.up('KeyW'); await sleep(300);
  if (Date.now() - t0 > seconds * 990) console.log('  the last steps:', [...new Set(trail)].slice(-24).join('  '));
  return { s: (Date.now() - t0) / 1000, here: (await way(p)).here, doors };
}
for (const level of DIFFICULTIES) {
  const p = await open(level, 844, 390, true); await solve(p, 'p-5f-locker'); for (let i = 0; i < 40 && (i < 6 || await p.locator('.mo').count()); i++) await sleep(300); await sleep(700);
  const s = await way(p); ok(`${level}: arrows ${level === WAY_LEVEL ? 'are' : 'are not'} on the floor`, level === WAY_LEVEL ? s.shown > 3 && s.room === '4f-council' : s.shown === 0 && s.path === 0, JSON.stringify(s));
  await p.locator('.minimap').tap(); await sleep(700);
  const m = await p.evaluate(`(() => { const e = document.querySelector('.map-sheet'), r = e.getBoundingClientRect(); return { open: e.classList.contains('open'), head: e.querySelector('.map-head').innerText, goal: [...e.querySelectorAll('.map-floors .goal')].map((k) => k.textContent).join(), box: [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map(Math.round) }; })()`) as { open: boolean; head: string; goal: string; box: number[] };
  ok(`${level}: the map opens and tells where to go`, m.open && /4층 학생회실/.test(m.head) && /계단으로 한 층 내려가요/.test(m.head) && m.goal === '4층' && m.box.every((v) => v >= 0), JSON.stringify(m)); await p.screenshot({ path: join(out, `map-${level}.png`) });
  await p.locator('.map-sheet .map-plan').tap(); await sleep(500); const z = await p.evaluate(`document.querySelector('.map-lens').style.transform`); await p.screenshot({ path: join(out, `map-${level}-zoom.png`) }); ok(`${level}: a tap shows that part large`, z === 'scale(2.2)', String(z));
  await p.locator('.map-shut').tap(); await sleep(500); const c = await way(p); ok(`${level}: closed again`, !(await p.evaluate(`document.querySelector('.map-sheet').classList.contains('open')`)) && (level === WAY_LEVEL || c.path === 0));
  await p.close();
}
{
  const p = await open(WAY_LEVEL, 1366, 768, false); await solve(p, 'p-5f-locker'); for (let i = 0; i < 40 && (i < 6 || await p.locator('.mo').count()); i++) await sleep(300); await sleep(500);
  // 조원 하나가 화살표만 따라 앞의 여섯 단계를 돈다(문제는 서버가 풀어 준다)
  const steps: [string, string | null][] = [['4f-council', null], ['4f-music', 'clue'], ['m45-hall', 'p-4f-piano'], ['2-3|1-5', 'p-4f-hall'], ['2f-main-office', 'p-3f-switch'], ['m35-cafeteria', 'p-2f-keybox'], ['m25-cafeteria', 'clue'], ['1f-chem', 'p-2f-tray'], ['1f-door-main', 'p-1f-indicator']];
  for (const [room, before] of steps) {
    if (before === 'clue') { await p.keyboard.press('Escape'); await p.evaluate(`(() => { const g = window.__sehwa, id = g.night.way.room; })()`); const spot = await p.evaluate(`(() => { const g = window.__sehwa, me = g.world.roomAt(g.player.pos.x, g.player.pos.z).id, id = me === '4f-council' ? 'p-4f-piano' : 'p-2f-tray'; return g.world.puzzleSpot(id + '|' + me + '|clue'); })()`) as any;
      if (!spot) { ok(`the clue in the room before ${room}`, false); break; } await p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: window.__sehwa.player.floorId, x: ${spot.x}, z: ${spot.z}, yaw: ${Math.atan2(-(spot.at.x - spot.x), -(spot.at.z - spot.z))} }, 'spawn', Date.now()); })()`); await sleep(900); await p.keyboard.press('KeyE'); await sleep(900); await p.keyboard.press('Escape'); await sleep(300); }
    else if (before) { await solve(p, before); await sleep(900); }
    await sleep(900); const from = await way(p), r = await follow(p, 150); ok(`following only the arrows leads to ${room}`, room.split('|').includes(r.here), `${from.floor} → ${r.here} in ${r.s.toFixed(0)} s, ${r.doors} doors`); await sleep(1700); const stay = await way(p); ok('  and does not send her out again', stay.shown === 0 && stay.path === 0, JSON.stringify(stay)); if (!room.split('|').includes(r.here)) { await p.screenshot({ path: join(out, `lost-${room.replace('|', '-')}.png`) }); break; }
  }
  await p.keyboard.press('KeyM'); await sleep(500); ok('M opens the map', await p.evaluate(`document.querySelector('.map-sheet').classList.contains('open')`)); await p.keyboard.press('KeyM'); await sleep(400); ok('and closes it', !(await p.evaluate(`document.querySelector('.map-sheet').classList.contains('open')`)));
  await p.close();
}
{      // 화장실: 가림벽을 뚫고 가리키지 않는다. 강당 먼 구석: 되돌아가지 않고 나온다
  const p = await open(WAY_LEVEL, 1000, 600, false); await solve(p, 'p-5f-locker'); await sleep(8000);
  const put = (f: string, x: number, z: number) => p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: '${f}', x: ${x}, z: ${z}, yaw: 0 }, 'spawn', Date.now()); })()`);
  const wc = layout.floors.flatMap((f) => f.rooms.filter((r) => r.type === 'wc').map((r) => ({ f: f.id, r }))), through: string[] = [];
  for (const { f, r } of wc) {
    await put(f, (r.rect.x0 + r.rect.x1) / 2, r.rect.z0 + (r.rect.z1 - r.rect.z0) * .35); await sleep(1600);
    const hit = await p.evaluate(`(() => { const g = window.__sehwa, w = g.night.way.path, R = ${JSON.stringify(r.rect)}, cr = (a, b, c, d) => { const o = (p, q, s) => (q.x - p.x) * (s.z - p.z) - (q.z - p.z) * (s.x - p.x); return o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9; }; const ins = (q) => q.x >= R.x0 && q.x <= R.x1 && q.z >= R.z0 && q.z <= R.z1; if (w.length < 2) return 'no path'; for (let i = 1; i < w.length; i++) { if (!ins(w[i - 1].pos)) break; for (const s of g.world.walls()) if (cr(w[i - 1].pos, w[i].pos, s.a, s.b)) return w[i - 1].pos.x.toFixed(1) + ',' + w[i - 1].pos.z.toFixed(1); } return ''; })()`) as string;
    if (hit) through.push(`${r.id} ${hit}`);
  }
  ok(`out of all ${wc.length} toilets without pointing through a wall`, !through.length, through.join(' | '));
  await solve(p, 'p-4f-piano'); await solve(p, 'p-4f-hall'); await put('4F', 28.5, -25.5); await sleep(3000); const h = await follow(p, 90); ok('from the far corner of the auditorium', ['2-3', '1-5'].includes(h.here), `${h.here} in ${h.s.toFixed(0)} s`); await p.close();
}
{      // 안내 한 줄은 화살표가 보일 때 · 지도 위에서 밀면 걷는다 · 멈춘 동안
  const p = await open(WAY_LEVEL, 844, 390, true); await solve(p, 'p-5f-locker'); for (let i = 0; i < 40 && (i < 6 || await p.locator('.mo').count()); i++) await sleep(300); await sleep(1200);
  const hint = () => p.evaluate(`document.querySelector('.hint').textContent`) as Promise<string>;
  const first = await hint(); await p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: '5F', x: 42, z: 0, yaw: -1.57 }, 'spawn', Date.now()); })()`); await sleep(2500); const then = await hint(); ok('the line about the arrows comes when they are in sight', !/화살표/.test(first) && /화살표/.test(then), `"${first}" → "${then}"`); await p.screenshot({ path: join(out, 'hint.png') });
  await p.locator('.minimap').tap(); await sleep(600); const cdp = await p.context().newCDPSession(p), at = () => p.evaluate(`window.__sehwa.player.pos.x`) as Promise<number>, x0 = await at(), pt = (x: number, y: number) => [{ x, y, id: 7 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(170, 280) }); for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(170, 280 - i * 5) }); await sleep(120); } const x1 = await at(), open2 = await p.evaluate(`document.querySelector('.map-sheet').classList.contains('open')`); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok('pushing on the open map walks and puts it away', Math.abs(x1 - x0) > 1 && !open2, `${(x1 - x0).toFixed(1)} m`); await p.close();
  const q = await open('easy', 667, 331, true); await q.evaluate(`(() => { const r = window.__solo.room; (r.pause ? r.pause(Date.now()) : r.admin && r.admin('pause')); })()`).catch(() => 0); await sleep(600); await q.locator('.minimap').tap(); await sleep(900);
  const m = await q.evaluate(`(() => { const e = document.querySelector('.map-sheet'), c = e.querySelector('canvas'), r = e.getBoundingClientRect(), k = [...e.querySelectorAll('.map-floors button')].at(-1).getBoundingClientRect(); return { drawn: c.width, last: Math.round(r.bottom - k.bottom), h: Math.round(k.height) }; })()`) as { drawn: number; last: number; h: number }; ok('the smallest phone: every floor button fits', m.drawn === 1800 && m.last >= 2 && m.h >= 30, JSON.stringify(m)); await q.screenshot({ path: join(out, 'map-667x331.png') }); await q.close();
}
console.log(bad ? `${bad} FAIL` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 4)); await b.close(); process.exit(bad || errs.length ? 1 : 0);
