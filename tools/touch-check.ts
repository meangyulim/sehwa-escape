// T5-111 두 손 조작: 어떤 상황에서도 왼손은 걷고 오른손은 둘러본다(12/24 선생님: "왼쪽 오른쪽 동시 조작시 한쪽이 먹통", "지도나 작동키를 누르고 나면 또 먹통이돼").
// 종이를 펴 둔 채(노트·문제·붙은 단서) 밀 때, 단추를 누른 채 밀 때, 일시정지도 본다. 크롬에서 진짜 터치 두셋(CDP)으로 걸은 거리와 돈 각도를 재고, 아이폰 엔진(WebKit)에서는 종이를 톡 누른 뒤 조이스틱이 풀려 있는지 본다(그 엔진은 뗀 신호를 조이스틱이 아니라 종이로 보낸다).
//   npx tsx tools/touch-check.ts [--base http://localhost:5173/] [--size 844x390]      공용 5173 을 쓴다(켜거나 끄지 않음)
import { chromium, webkit, type Page } from 'playwright';
import { PUZZLES } from '../server/src/data';

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const base = arg('base', 'http://localhost:5173/'), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const errs: string[] = [];
const ok = (what: string, yes: boolean, note = '') => { if (!yes) bad++; console.log(yes ? 'PASS' : 'FAIL', what, note); };
const night = async (p: Page) => { await p.waitForFunction('window.__sehwa && window.__sehwa.night.active', null, { timeout: 120000 }); await p.addStyleTag({ content: '.coach{display:none!important}' }); await sleep(3000); };
type Pt = { x: number; y: number; id: number };

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
for (const [W, H] of (arg('size', '') ? [arg('size', '').split('x').map(Number) as [number, number]] : [[874, 293], [1180, 820]] as const)) {      // 앞은 사파리 막대가 떠 있는 아이폰
  const p = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true })).newPage(); await p.addInitScript('window.__name = (f) => f;'); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${base}?mode=solo&intro=0&debug=1&chaser=0&difficulty=easy&q=low`); await night(p);
  const cdp = await p.context().newCDPSession(p), ev = (s: string) => p.evaluate(s) as Promise<never>; let down = new Map<number, Pt>();
  const send = (type: 'touchStart' | 'touchMove') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down.values()] }), lift = (pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts });      // touchEnd 에는 떼는 손가락을 적는다(남는 손가락이 아니다)
  const put = async (id: number, x: number, y: number) => { down.set(id, { id, x: Math.round(x), y: Math.round(y) }); await send('touchStart'); };
  const mv = async (...a: [number, number, number][]) => { for (const [id, x, y] of a) down.set(id, { id, x: Math.round(x), y: Math.round(y) }); await send('touchMove'); };
  const up = async (id: number) => { const q = down.get(id); if (q) { down.delete(id); await lift([q]); } };
  const tap = async (x: number, y: number) => { await put(5, x, y); await sleep(70); await up(5); await sleep(350); };
  const reset = async () => { if (down.size) { const q = [...down.values()]; down = new Map(); await lift(q); } if (await ev('window.__sehwa.player.crouching')) { await ev('window.__sehwa.input.pressCrouch()'); await sleep(200); } await ev(`(() => { const r = window.__solo.room, q = [...r.players.values()][0], g = window.__sehwa; g.input.runLatched = false; r.place(q, { f: '5F', x: 60, z: 0, yaw: -1.57 }, 'spawn', Date.now()); g.player.pitch = 0; })()`); await sleep(700); };
  const at = () => ev(`(() => { const g = window.__sehwa, q = g.player; return { x: q.pos.x, z: q.pos.z, yaw: q.yaw, run: g.input.runLatched, cr: q.crouching }; })()`) as Promise<{ x: number; z: number; yaw: number; run: boolean; cr: boolean }>;
  const L = { x: W * .2, y: H * .74 }, R = { x: W * .6, y: H * .4 };
  /** 왼손(1)은 위로 밀고 오른손(2)은 옆으로 1초 */
  const both = async (what: string, o: { rx?: number; ry?: number; lx?: number } = {}) => {
    const { rx = R.x, ry = R.y, lx = L.x } = o, a = await at(); let turned = 0, last = a.yaw; await put(1, lx, L.y); await put(2, rx, ry);
    for (let i = 1; i <= 22; i++) { await mv([1, lx, L.y - Math.min(55, i * 9)], [2, rx - i * 8, ry]); await sleep(45); const c = await at(); turned += Math.abs(c.yaw - last); last = c.yaw; }
    const c = await at(); await up(1); await up(2); const m = Math.hypot(c.x - a.x, c.z - a.z), deg = turned * 57.3;
    ok(`${W}x${H} ${what}`, m > 2.4 && deg > 12 && c.run === a.run && c.cr === a.cr, `${m.toFixed(1)} m, ${deg.toFixed(0)}°`);
  };
  const mid = (s: string) => ev(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`) as Promise<[number, number]>;
  await reset(); await both('both hands');
  await reset(); await put(9, 6, H * .55); await sleep(200); await both('a palm resting on the left edge'); await up(9);
  await reset(); await put(9, W - 5, H * .3); await sleep(200); await both('a palm resting on the right edge'); await up(9);
  await reset(); await both('the left thumb lands near the middle', { lx: W * .47 });
  for (const s of ['.tc-run', '.tc-crouch', '.tc-act', '.minimap']) { await reset(); const [x, y] = await mid(s); await both(`the right thumb starts on ${s}`, { rx: x, ry: y }); }
  await reset(); await ev(`(() => { let n = 2; const eat = (e) => { e.stopImmediatePropagation(); if (!--n) removeEventListener('pointerup', eat, true); }; const w = window; w.addEventListener('pointerup', eat, true); })()`); await tap(R.x, R.y); await tap(L.x, L.y); await both('after two lifts nobody heard');
  await reset(); const [mx, my] = await mid('.minimap'); await tap(mx, my); ok(`${W}x${H} a tap opens the map`, await ev(`document.querySelector('.map-sheet').classList.contains('open')`)); const [fx, fy] = await mid('.map-floors button:nth-child(3)'); await tap(fx, fy); const [sx, sy] = await mid('.map-shut'); await tap(sx, sy); await both('after the map');
  // 그림 한 장 위에서 걷기 시작했는데 그 그림이 걷힌다: 엄지가 떠날 때까지 그림은 문서에 남고(아이폰), 계속 걷고, 떼면 선다
  await reset(); await ev(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.solve(q, ${JSON.stringify(PUZZLES.find((q) => q.id === 'p-5f-locker'))}); })()`); await p.waitForSelector('.st.on'); await sleep(700);
  const [ox, oy] = [W * .2, H * .62]; await put(1, ox, oy); await mv([1, ox, oy - 25]); await sleep(60); await mv([1, ox, oy]); await p.waitForFunction(`!document.querySelector('.st.on')`, null, { timeout: 20000 }); await sleep(1100);
  const kept = await ev(`document.querySelectorAll('.st').length`), o1 = await at(); for (let i = 1; i <= 20; i++) { await mv([1, ox, oy - Math.min(55, i * 9)]); await sleep(45); } const o2 = await at(); await up(1); await sleep(500); const o3 = await at(); await sleep(500); const o4 = await at();
  ok(`${W}x${H} walks on when the story page under the thumb closes, stops when it lifts`, Number(kept) === 1 && Math.hypot(o2.x - o1.x, o2.z - o1.z) > 2 && Math.hypot(o4.x - o3.x, o4.z - o3.z) < .2 && await ev(`!document.querySelector('.st') && !document.querySelector('.note-sheet.open')`), `${Math.hypot(o2.x - o1.x, o2.z - o1.z).toFixed(1)} m`);
  // 종이를 펴 둔 채: 왼손 엄지 자리에서 밀면 종이를 덮고 걷는다(폰에서는 종이가 조이스틱을 덮는다). 오른손은 종이가 덮인 뒤 둘러본다
  const shut = () => ev(`!document.querySelector('.paper-sheet.open')`) as Promise<boolean>, push = async (what: string, need = 2.4) => {
    const a = await at(); let turned = 0, last = a.yaw; await put(1, L.x, L.y); await put(2, R.x, R.y);
    for (let i = 1; i <= 24; i++) { await mv([1, L.x, L.y - Math.min(55, i * 9)], [2, R.x - i * 8, R.y]); await sleep(45); const c = await at(); turned += Math.abs(c.yaw - last); last = c.yaw; }
    const joy = Number(await ev('window.__sehwa.input.joyY')), c = await at(), m = Math.hypot(c.x - a.x, c.z - a.z); await up(1); await up(2); ok(`${W}x${H} ${what}`, await shut() && joy > .9 && m > need && turned * 57.3 > 8, `${m.toFixed(1)} m, ${(turned * 57.3).toFixed(0)}°`); await sleep(400);
  };
  await reset(); await p.locator('.memo-book').tap(); await sleep(500); await p.locator('.nb-chip:not(.on)').first().tap(); await sleep(400); await push('pushing with the notebook open, after a button in it');
  const spot = async (id: string, f: string, room: string, dx: number, dz: number) => {
    const go = (x: number, z: number) => ev(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.place(q, { f: '${f}', x: ${x}, z: ${z}, yaw: 0 }, 'spawn', Date.now()); })()`);
    await go(40, .5); await p.waitForFunction(`window.__sehwa.world.floorId === '${f}'`, null, { timeout: 30000 }); const s = await ev(`(() => { const q = window.__sehwa.world.puzzleSpot('${id}|${room}').at; return { x: q.x, z: q.z }; })()`) as { x: number; z: number };
    await go(s.x + dx, s.z + dz); await sleep(900); await ev(`(() => { const q = window.__sehwa.player; q.yaw = Math.atan2(-(${s.x} - q.pos.x), -(${s.z} - q.pos.z)); q.pitch = -.1; })()`); await sleep(700); await p.locator('.tc-act').tap(); await p.waitForSelector('.puzzle-sheet.open .dv', { timeout: 6000 }); await sleep(500);
  };
  const solve = (id: string) => ev(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.solve(q, ${JSON.stringify(PUZZLES.find((q) => q.id === id))}); })()`);
  await spot('p-b1-circuit', 'B1', 'b1-physics', -1.4, 0); { const [dx, dy] = await mid('.puzzle-sheet.open .dv canvas'); await put(1, dx, dy); for (let i = 1; i < 8; i++) { await mv([1, dx - i * 8, dy]); await sleep(30); } await up(1); await sleep(300); ok(`${W}x${H} a drag on the device keeps the paper`, !(await shut())); }
  await push('pushing with a puzzle open', .5);
  await solve('p-4f-piano'); await sleep(9500); await spot('p-4f-hall', '4F', 'm45-hall', 0, 1.0); { const [cx2, cy2] = await mid('.pz-pinned'); await tap(cx2, cy2); ok(`${W}x${H} a tap on the pinned clue makes it large`, await ev(`!!document.querySelector('.pz-pinned.big')`) && !(await shut())); await tap(cx2, cy2); }
  await push('pushing with a clue pinned over the stick', .3);
  // 멈춰 둔 동안 화면을 문질러도 이어 할 때 시점이 튀지 않는다
  await reset(); { const y0 = (await at()).yaw; await ev(`window.__solo.room.setPhase('paused')`); await sleep(500); await p.evaluate(`(() => { const i = window.__sehwa.input; for (let k = 0; k < 20; k++) i.addLook(.1, .05); i.pressCrouch(); })()`); await sleep(300); await ev(`window.__solo.room.setPhase('playing')`); await sleep(700); const y1 = await at(); ok(`${W}x${H} no jump after a pause`, Math.abs(y1.yaw - y0) < .02 && !y1.cr); }
  await reset(); const [rx, ry] = await mid('.tc-run'); await tap(rx, ry); ok(`${W}x${H} a tap on run`, (await at()).run); await tap(rx, ry); ok(`${W}x${H} and again`, !(await at()).run);
  await put(5, rx, ry); await sleep(1300); { const y0 = (await at()).yaw; for (let i = 1; i <= 10; i++) { await mv([5, rx - i * 7, ry]); await sleep(30); } const q = await at(); await up(5); ok(`${W}x${H} hold run, then slide to look: still running`, q.run && Math.abs(q.yaw - y0) > .1); } await sleep(300); if ((await at()).run) await tap(rx, ry);
  await put(5, rx, ry); await mv([5, rx - 14, ry + 6]); await mv([5, rx - 25, ry + 10]); await up(5); await sleep(300); ok(`${W}x${H} a tap that slips 27 px still presses`, (await at()).run); await tap(rx, ry);
  const [cx, cy] = await mid('.tc-crouch'); await put(5, cx, cy); await sleep(330); ok(`${W}x${H} crouch while the button is held`, (await at()).cr); await up(5); await sleep(250); ok(`${W}x${H} it stays`, (await at()).cr); await tap(cx, cy);
  await reset(); const [ax, ay] = await mid('.tc-act'); await p.evaluate(`(() => { const i = window.__sehwa.input, f = i.pressInteract.bind(i); window.__n = 0; i.pressInteract = () => { window.__n++; f(); }; })()`); await put(1, L.x, L.y); for (let i = 1; i < 6; i++) { await mv([1, L.x, L.y - i * 10]); await sleep(40); } const a = await at(); for (let k = 0; k < 5; k++) { await put(3, ax, ay); await sleep(60); await up(3); await sleep(140); } const c = await at(); await up(1); ok(`${W}x${H} five taps on the hand while walking`, await ev('window.__n === 5') && Math.hypot(c.x - a.x, c.z - a.z) > 1.6, `${await ev('window.__n')} presses, ${Math.hypot(c.x - a.x, c.z - a.z).toFixed(1)} m`);
  await p.close();
}
// 아이폰을 눕히면 카메라 쪽 여백(62px)이 생긴다(T5-123, 12/25 선생님: "ui 손전등이 겹쳐"): 오른손 단추와 구하기, 자막이 서로 겹치지 않는다
for (const [W, H, edge] of [[1028, 444, 62], [874, 402, 62], [844, 390, 47], [812, 266, 44], [740, 360, 0]] as const) {
  const p = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true })).newPage(); await p.addInitScript('window.__name = (f) => f;'); p.on('pageerror', (e) => errs.push(e.message));
  await (await p.context().newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, left: edge, right: edge, bottom: 21 } } as never);
  await p.goto(`${base}?mode=solo&intro=0&debug=1&chaser=0&difficulty=easy&q=low`); await night(p);
  await p.evaluate(`(() => { const r = window.__solo.room, q = [...r.players.values()][0]; r.prog(q.team).items.push('flashlight'); r.toTeam(q.team, { t: 'teamStatus', status: r.statusOf(q.team) }); r.send(q.sess, { t: 'loot', id: 'x', item: 'chalk' }); })()`); await sleep(1200);
  const near = await p.evaluate(`(() => { document.querySelector('.nt-rescue').classList.add('on'); const s = document.querySelector('.speech'); s.textContent = '교무부장님이 '.repeat(8);
    const box = (e) => { const b = e.getBoundingClientRect(); return { n: e.className.replace(/tc-btn |paper |tape /g, '').split(' ')[0], x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2, b }; }, l = [...document.querySelectorAll('.tc-btn, .nt-rescue')].map(box).filter((q) => q.r > 0), bad = [];
    l.forEach((a, i) => l.slice(i + 1).forEach((c) => { if (Math.hypot(a.x - c.x, a.y - c.y) < a.r + c.r + 2) bad.push(a.n + ' × ' + c.n); }));
    const g = document.createRange(); g.selectNodeContents(s); const t = g.getBoundingClientRect(); for (const a of l) if (a.n !== 'tc-throw' && t.right > a.b.left && t.left < a.b.right && t.bottom > a.b.top && t.top < a.b.bottom) bad.push(a.n + ' × 자막');
    if (l.some((a) => a.b.right > innerWidth - ${edge} + 1)) bad.push('여백 밖'); return { n: l.length, bad }; })()`) as { n: number; bad: string[] };
  ok(`${W}x${H}, 여백 ${edge}: 단추 ${near.n}개가 겹치지 않는다`, near.n === 6 && !near.bad.length, near.bad.join(', ')); await p.context().close();
}
await b.close();
{
  const w = await webkit.launch({ headless: true }), p = await (await w.newContext({ viewport: { width: 874, height: 350 }, hasTouch: true, isMobile: true })).newPage(); await p.addInitScript('window.__name = (f) => f;'); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${base}?mode=solo&intro=0&debug=1&chaser=0&q=low&difficulty=easy`); await sleep(2500); const g = p.locator('text=이대로 하기'); if (await g.count()) await g.first().tap().catch(() => 0); await night(p);
  const free = async (what: string) => { await sleep(300); ok(`iPhone engine: nothing holds the stick after ${what}`, !(await p.evaluate(`document.querySelector('.tc-base').classList.contains('held')`))); };
  await p.locator('.minimap').tap(); await free('opening the map'); await p.locator('.map-floors button').nth(2).tap(); await free('a floor button'); await p.locator('.map-shut').tap(); await free('closing it');
  await p.locator('.tc-act').tap(); await free('the hand button'); await p.locator('.memo-book').tap(); await free('the notebook'); await p.locator('.nb-shut').tap(); await free('closing the notebook'); await w.close();
}
console.log(bad ? `${bad} FAIL` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 4)); process.exit(bad || errs.length ? 1 : 0);
