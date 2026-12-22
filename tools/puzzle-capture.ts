// 퍼즐 종이 캡처 (T4-2-1): ?mode=solo(서버가 이 탭 안에서 돈다)로 칠판 → 사물함 첫 퍼즐을 실제로 풀고, 나머지 종이(순서·퀴즈·스위치·쪽지)는 가짜 메시지로 그려 찍는다.
//   npx tsx tools/puzzle-capture.ts [--out tools/out/puzzle] [--sizes tablet,phone]
// 확인: 조사 → 종이(단서가 같이 보임) → 틀린 답 → 맞는 답 → 보상 종이 + lead → 띠에 ✓ → 다음 할 일, 종이 밖을 누르면 내려감, 다른 HUD와 겹침 없음, 콘솔 에러.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { PUZZLES } from '../server/src/data';
import { pickVariant } from '../server/src/puzzles';
import { chromium, type Page } from 'playwright';
import { buildLayout } from '../shared/layout';
import type { BuildingDef } from '../shared/types';
import building from '../data/building.json';
const LAYOUT = buildLayout(building as unknown as BuildingDef);
const switchOf = (room: string) => { for (const f of LAYOUT.floors) { const o = f.objects.find(x => x.kind === 'lightSwitch' && x.roomId === room); if (o) return { f: f.id, x: o.pos.x + o.dir.x * 0.7, z: o.pos.z + o.dir.z * 0.7 }; } throw new Error(room); };

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'puzzle')));
const base = 'http://localhost:5173/';
const sizes = arg('sizes', 'tablet,phone').split(',');
const SIZE: Record<string, { width: number; height: number; touch: boolean }> = { tablet: { width: 1280, height: 800, touch: false }, phone: { width: 844, height: 390, touch: true } };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

let dev: ChildProcess | null = null;
const isUp = async () => { try { return (await fetch(base, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev() { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);
if (!(await isUp())) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp()); i++) await sleep(200); }

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
const text = (page: Page, sel: string) => page.locator(sel).first().innerText().catch(() => '');
try {
  for (const size of sizes) {
    const s = SIZE[size]!;
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1, hasTouch: s.touch, isMobile: s.touch });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${size}: ${e}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${size}: ${m.text()}`); });
    const shot = (name: string) => page.screenshot({ path: join(out, `${size}-${name}.png`) });
    await page.goto(`${base}?mode=solo&chaser=0&intro=0&debug=1`);
    await page.waitForFunction(() => (window as unknown as { __sehwa?: { night?: { active: boolean } } }).__sehwa?.night?.active === true, null, { timeout: 90000 });
    await sleep(3000);
    await shot('night');
    console.log(size, 'act button:', await text(page, '.tc-btn.act, .tc-act'));
    // 0. 소품 앞이 아니면 열리지 않는다: 시작 자리에서 조사 → (자리에 따라) 열리지 않거나 열림을 기록
    const tp = (code: string) => page.evaluate(`(() => { var w = window.__sehwa.world, pl = window.__sehwa.player; var rid = w.roomAt(pl.pos.x, pl.pos.z).id; ${code}; })()`);
    const goSpot = (suffix: string, dx: number) => tp(`var sp = w.puzzleSpot('p-5f-locker|' + rid + '${suffix}'); var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '5F', x: sp.x + (${dx}), z: sp.z, yaw: ${suffix ? 'Math.PI / 2' : '-Math.PI / 2'} }, 'spawn', Date.now())`);
    await page.keyboard.press('KeyE');
    await sleep(500);
    console.log(size, 'open at the seat:', await page.locator('.puzzle-sheet.open').count());
    await page.keyboard.press('Escape');
    // 1a. (T5-60) 패치 라 뒤 시작 교실에는 칠판 단서 자리(|clue)가 없다: 사물함에서 떨어진 교실 가운데에서는 손 버튼이 퍼즐을 가리키지 않는다
    await tp(`var c = w.puzzleSpot('p-5f-locker|' + rid); var room = window.__solo.room; var p = Array.from(room.players.values())[0]; room.place(p, { f: '5F', x: c.x - 5, z: c.z, yaw: -Math.PI / 2 }, 'spawn', Date.now())`);
    await sleep(900);
    console.log(size, 'away from locker label:', await page.evaluate(`window.__sehwa.night.puzzle.label(window.__sehwa.player.prompt, false)`));
    await page.keyboard.press('KeyE');
    await sleep(400);
    console.log(size, 'open away from locker:', await page.locator('.puzzle-sheet.open').count());
    await page.keyboard.press('Escape');
    await shot('board-clue');
    // 1b. 사물함 앞: 답 칸
    await goSpot('', -0.3);
    await sleep(900);
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.puzzle-sheet.open', { timeout: 5000 });
    await sleep(400);
    await shot('locker-open');
    // T5-74: 자물쇠 종이에는 단서 글이 없다. 번호는 칠판에만 있으므로 그 판의 변형을 서버와 같은 함수로 고른다
    const paper = await text(page, '.puzzle-sheet.open');
    if (/주번|오늘/.test(paper)) throw new Error('자물쇠 종이에 단서가 그대로 나온다: ' + paper);
    const who = await page.evaluate(`(() => { var room = window.__solo.room; return { code: room.code, team: Array.from(room.players.values())[0].team }; })()`) as { code: string; team: number };
    const nums = String(pickVariant(PUZZLES.find(p => p.id === 'p-5f-locker')!, who.code, who.team)!.answer);
    console.log(size, 'answer on the board:', nums);
    // 2. 틀린 답 → 맞는 답
    const type = async (digits: string) => {   // 숫자 바퀴 자물쇠(T5-79): 바퀴 아래쪽을 눌러 한 칸씩
      for (let i = 0; i < 4; i++) {
        const wheel = page.locator('.dv-wheel').nth(i), n = (Number(digits[i]) - Number(await wheel.getAttribute('aria-valuenow')) + 10) % 10, b = (await wheel.locator('rect').last().boundingBox())!;
        for (let k = 0; k < n; k++) await page.mouse.click(b.x + b.width / 2, b.y + b.height * 0.8);
      }
    };
    await type('0000');
    await page.locator('.dv-go').click();
    await sleep(900);
    await shot('locker-wrong');
    console.log(size, 'feedback:', await text(page, '.pz-feedback'));
    await type(nums);
    await shot('locker-typed');
    await sleep(900);
    await page.locator('.dv-go').click();
    await page.waitForSelector('.pz-solved', { timeout: 5000 });
    await sleep(500);
    await shot('locker-reward');
    console.log(size, 'reward:', (await text(page, '.pz-reward')).replace(/\n/g, ' / '), '| lead:', await text(page, '.pz-lead'));
    // T5-78: 보상 손전등이 정말 켜졌나(카메라가 장면 밖이면 빛이 없다)
    await sleep(1200);
    const flash = await page.evaluate(`(() => { var s = window.__sehwa.world.root; while (s.parent) s = s.parent; var v = 0; s.traverse(function (o) { if (o.isSpotLight) v = o.intensity; }); return v; })()`) as number;
    if (!(flash > 1)) throw new Error('손전등이 켜지지 않았다: 세기 ' + flash);
    console.log(size, 'flashlight intensity:', flash.toFixed(1));
    // 3. 겹침·내려감
    const report = await page.evaluate(`(() => {
      var r = function (q) { var e = document.querySelector(q); return e && e.getBoundingClientRect(); };
      var hit = function (a, b) { return !!a && !!b && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); };
      var parts = ['.tc-base', '.tc-btn', '.night-clock', '.minimap', '.fs-btn', '.team'];
      var sheet = r('.puzzle-sheet');
      return { overlaps: parts.filter(function (q) { return hit(sheet, r(q)); }), box: sheet && { l: Math.round(sheet.left), r: Math.round(sheet.right), t: Math.round(sheet.top), b: Math.round(sheet.bottom), w: Math.round(sheet.width), h: Math.round(sheet.height) } };
    })()`);
    console.log(size, JSON.stringify(report));
    await page.mouse.click(40, s.height - 40);
    await sleep(250);
    console.log(size, 'sheet open after outside press:', await page.locator('.puzzle-sheet.open').count());
    await sleep(1600);
    await shot('after-solve');
    console.log(size, 'band now:', await text(page, '.memo-band .mb-text'));
    // 4. 쪽지 뷰어 (보상 쪽지 n1)
    await page.evaluate(`window.__sehwa.night.puzzle.showNotes()`);
    await sleep(500);
    await shot('notes');
    await page.keyboard.press('Escape');
    // 5. 나머지 종이: 가짜 메시지
    const fake = async (name: string, msg: object) => { await page.evaluate(`window.__sehwa.night.puzzle.debugOpen(${JSON.stringify({ t: 'puzzle', ...msg })})`); await sleep(400); await shot(name); await page.keyboard.press('Escape'); await sleep(250); };
    await fake('sequence', { id: 'p-4f-piano', prompt: '피아노 건반 네 개에 스티커가 붙어 있다.', hint: '줄과 칸을 번갈아 한 음씩 올라간다.', options: ['도', '레', '미', '솔'] });
    await page.evaluate(`window.__sehwa.night.puzzle.debugOpen({ t: 'puzzle', id: 'p-4f-piano', prompt: '건반', options: ['도', '레', '미', '솔'] })`);
    await page.locator('.dv-white').nth(2).click();
    await page.locator('.dv-white').nth(0).click();
    await sleep(300);
    await shot('sequence-picked');
    await page.keyboard.press('Escape');
    await fake('quiz', { id: 'p-2f-pc', prompt: '화면: 보안 질문 3개에 답하면 번호판이 켜집니다.', quiz: [{ q: '지구에서 가장 가까운 별은?', choices: ['태양', '시리우스', '북극성', '알파 센타우리'] }, { q: '물의 끓는점(1기압)은?', choices: ['50도', '80도', '100도', '120도'] }, { q: '빛의 삼원색이 아닌 것은?', choices: ['빨강', '초록', '파랑', '노랑'] }] });
    await page.evaluate(`window.__sehwa.night.puzzle.syncWait({ puzzle: 'p-3f-switch', room: '2-3', until: Date.now() + 2500 })`);
    await fake('quiz-rock', { id: 'p-b1-earth', prompt: "표본 상자의 디지털 자물쇠: '세 문제를 맞히면 열립니다.'", quiz: [{ q: '화강암처럼 마그마가 땅속 깊은 곳에서 천천히 식은 암석은?', choices: ['현무암', '화강암', '석회암', '편마암'] }, { q: '둘째', choices: ['가', '나'] }, { q: '셋째', choices: ['가', '나'] }] });
    await fake('sync', { id: 'p-3f-switch', prompt: "전등 스위치 옆에 쪽지: '2-3과 1-5에서 동시에 켜면 방화문 잠금이 풀림'." });
    // 6. 동시 스위치를 실제 서버 로직으로: 친구(같은 조)를 하나 더 만들어 다른 방 스위치를 누르게 한다
    const a = switchOf('2-3'), b = switchOf('1-5');
    const place = (who: 'me' | 'pal', at: { f: string; x: number; z: number }) => page.evaluate(`(() => { var room = window.__solo.room; var p = ${who === 'me' ? 'Array.from(room.players.values())[0]' : 'window.__pal.pal'}; room.place(p, { f: '${at.f}', x: ${at.x}, z: ${at.z}, yaw: 0 }, 'spawn', Date.now()); })()`);
    await page.evaluate(`(() => { var hub = window.__solo.hub, room = window.__solo.room; var sess = hub.open({ send: function () {}, close: function () {} }, Date.now());
      hub.message(sess, JSON.stringify({ t: 'hello', role: 'student', name: '친구' }), Date.now());
      var me = Array.from(room.players.values())[0]; var pal = room.players.get(sess.pid); pal.team = me.team; window.__pal = { sess: sess, pal: pal }; })()`);
    await place('pal', b);
    await place('me', a);
    await sleep(2500);
    console.log(size, 'at switch:', await page.evaluate(`JSON.stringify({ f: window.__sehwa.player.floorId, p: window.__sehwa.player.pos, room: window.__sehwa.world.roomAt(window.__sehwa.player.pos.x, window.__sehwa.player.pos.z).id, prompt: window.__sehwa.player.prompt && window.__sehwa.player.prompt.key, label: window.__sehwa.night.puzzle.label(window.__sehwa.player.prompt, false) })`));
    await page.waitForFunction(`window.__sehwa.night.puzzle.label(window.__sehwa.player.prompt, false) !== null`, null, { timeout: 15000 });
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.puzzle-sheet.open', { timeout: 8000 });
    await sleep(300);
    await shot('sync-open');
    await page.locator('.dv-rocker').waitFor({ timeout: 8000 }).catch(async () => { console.log(size, 'NO press key; sheet says:', (await text(page, '.puzzle-sheet')).replace(/\n/g, ' / ')); throw new Error('sync press key missing'); });
    await page.locator('.dv-rocker').click();
    await sleep(700);
    await shot('sync-wait');
    console.log(size, 'sync wait text:', await text(page, '.pz-wait'));
    await page.evaluate(`(() => { var h = window.__solo.hub, w = window.__pal; h.message(w.sess, JSON.stringify({ t: 'syncPress', id: 'p-3f-switch', roomId: '1-5', down: true }), Date.now()); })()`);
    await page.waitForSelector('.pz-solved', { timeout: 6000 });
    await sleep(400);
    await shot('sync-solved');
    console.log(size, 'sync solved:', (await text(page, '.pz-reward')).replace(/\n/g, ' / '));
    await page.keyboard.press('Escape');
    // 7. 잡힘: 대기석에서 달력(동그라미)과 분실물 상자
    await page.evaluate(`(() => { var room = window.__solo.room; var me = Array.from(room.players.values())[0]; room.catchPlayer(me, Date.now()); })()`);
    await page.waitForFunction(`document.body.classList.contains('seated')`, null, { timeout: 40000 }).catch(() => console.log(size, 'never seated; body class:', 'see shot'));
    await sleep(1500);
    await shot('seat');
    console.log(size, 'seat act label:', await text(page, '.tc-btn.act, .tc-act'));
    { const left = await page.evaluate(`document.querySelectorAll('.wp-tag.on').length`) as number; if (left) errors.push(`${size} wall tag still on screen while seated`); }   // T5-82
    await page.evaluate(`(() => { var pl = window.__sehwa.player; pl.yaw = Math.PI / 2; pl.pitch = 0; })()`);
    await sleep(500);
    await shot('calendar');
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.note-sheet.open', { timeout: 4000 });
    await sleep(300);
    await shot('lostbox');
    console.log(size, 'lostbox:', (await text(page, '.nt-page h3')), '|', (await text(page, '.nt-text')).slice(0, 30));
    await page.evaluate(`document.querySelector('.note-sheet').parentElement.style.setProperty('--edge-r', '0.9')`);
    await sleep(200);
    await shot('edge');
    await ctx.close();
    console.log(size, 'done');
  }
} finally {
  await browser.close();
  console.log(`console errors: ${errors.length}`, errors.slice(0, 5));
  stopDev();
}
