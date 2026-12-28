// ?mode=sound : the sound test page (T3-22 H-24b). Every file and every scene cue can be heard one at a time, on the real engine
// (same limiter, same modes). The list on top is for the teacher (T5-85): which piece plays where, one tap each. Below it is a developer
// tool: labels are file/scene ids, not game text.
import { RULES } from '@sehwa/shared/constants';
import { engine, type Mode } from './engine';
import { SAMPLES, SAMPLE_NAMES, type SampleName } from './manifest';
import { GameAudio, HUM_SECONDS } from './gameAudio';
import * as scenes from './scenes';

const css = `
body{margin:0;background:#101826;color:#f3eee2;font:15px/1.4 system-ui,"Malgun Gothic",sans-serif}
main{padding:12px max(12px,env(safe-area-inset-right)) 40px max(12px,env(safe-area-inset-left))}
h1{font-size:18px;margin:6px 0}h2{font-size:14px;margin:18px 0 6px;color:#ffc878}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{min-height:44px;min-width:44px;padding:0 14px;border:2px solid #f3eee2aa;border-radius:10px;background:#1c2a44;color:#f3eee2;font:inherit;touch-action:manipulation}
button.on{background:#ffc878;color:#10182a;border-color:#ffc878}
button.dim{opacity:.45}
button small{display:block;font-size:10px;color:#ffc878}
.meta{font-size:12px;color:#c9c3b3}
#log{position:fixed;right:8px;bottom:8px;background:#0008;padding:6px 10px;border-radius:8px;font:12px/1.4 ui-monospace,monospace}
`;
/** the pieces in the order a round plays them; the names are the composer's own (docs/LICENSES.md) */
const PIECES: [SampleName, string, string][] = [
  ['bgm-title', '첫 화면·대기실', 'Tale on the Late (Main Theme)'],
  ['bgm-day', '낮 한 컷 (해가 지며 잦아듦)', 'Friends, 2018'],
  ['bgm-night1', '밤 1막 — 두려움', 'Ambiant Wait'],
  ['bgm-night2', '밤 2막 — 의심 (대기실 곡의 선율이 돌아옴)', 'Is everything of this is true ?'],
  ['bgm-night3', '밤 3막 — 이해', "Rosa's Theme"],
  ['bgm-last5', '마지막 5분', 'Get Ready'],
  ['bgm-chase', '쫓길 때', 'Run ! Because !'],
  ['bgm-office', '교무실 코코아', 'Tea with Granma'],
  ['bgm-away', '먼저 탈출한 뒤 돌아보는 학교', 'The road we use to travel when we were kids'],
  ['bgm-ending', '에필로그와 아침 (낮의 선율이 돌아옴)', 'Friends, 2068'],
];
const ga = new GameAudio();
const q = new URLSearchParams(location.search);

function btn(label: string, fn: (b: HTMLButtonElement) => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label; b.className = cls;
  b.onclick = () => { engine.unlock(); fn(b); };
  return b;
}
const section = (root: HTMLElement, title: string) => {
  const h = document.createElement('h2'); h.textContent = title;
  const row = document.createElement('div'); row.className = 'row';
  root.append(h, row);
  return row;
};

/** Render a looping file through OfflineAudioContext for 2.5 loop lengths and measure the seam (first wrap) with and without the loop window.
 *  jump = |sample step| at the seam; ref = largest step in the 50ms before it; silent = longest run of |x|<1e-4 around the seam (ms). */
export async function seamReport(names: SampleName[] = SAMPLE_NAMES.filter(n => SAMPLES[n].loop)) {
  const out: Record<string, unknown> = {};
  for (const n of names) {
    const buf = engine.buffer(n);
    if (!buf) { out[n] = 'not loaded'; continue; }
    const sr = buf.sampleRate, lp = engine.loopPoints(n);
    const run = async (start: number, end: number) => {
      const len = end - start, total = Math.ceil((lp.end + len * 1.5) * sr);
      const oc = new OfflineAudioContext(1, total, sr), s = oc.createBufferSource();
      s.buffer = buf; s.loop = true; s.loopStart = start; s.loopEnd = end; s.connect(oc.destination); s.start(0);
      const d0 = (await oc.startRendering()).getChannelData(0), d = (i: number) => d0[i] ?? 0, seam = Math.round(end * sr), w = Math.round(.05 * sr);
      let ref = 0, jump = Math.abs(d(seam) - d(seam - 1)), zero = 0, best = 0;
      for (let i = seam - w; i < seam - 1; i++) ref = Math.max(ref, Math.abs(d(i + 1) - d(i)));
      for (let i = seam - w; i < seam + w; i++) { if (Math.abs(d(i)) < 1e-4) { zero++; best = Math.max(best, zero); } else zero = 0; }
      for (let i = seam - 3; i <= seam + 3; i++) jump = Math.max(jump, Math.abs(d(i + 1) - d(i)));
      return { jump: +jump.toFixed(5), ref: +ref.toFixed(5), ratio: +(jump / Math.max(ref, 1e-6)).toFixed(2), silentMs: +(best / sr * 1000).toFixed(2) };
    };
    out[n] = { startMs: +(lp.start * 1000).toFixed(2), decodedSec: +buf.duration.toFixed(4), manifestSec: SAMPLES[n].sec,
      whole: await run(0, buf.duration), windowed: await run(lp.start, lp.end) };
  }
  return out;
}

export function soundTest() {
  // the test page starts on the widest setting so nothing is silent by default (overwrites the saved choice: dev page)
  engine.setMode('on');
  (window as unknown as { __seam?: typeof seamReport }).__seam = seamReport;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const root = document.createElement('main'); document.body.append(root);
  const title = document.createElement('h1'); title.textContent = 'sound test'; root.append(title);
  const log = document.createElement('div'); log.id = 'log'; document.body.append(log);
  const tick = () => {
    const loaded = SAMPLE_NAMES.filter(n => engine.has(n)).length;
    log.textContent = `${engine.role} ${engine.mode}${engine.silent ? ' (silent)' : ''} | files ${loaded}/${SAMPLE_NAMES.length} | played ${engine.stats.played} dropped ${engine.stats.dropped} | ctx ${engine.ctx?.state ?? 'none'}`;
  };
  setInterval(tick, 400); tick();

  const list = section(root, '게임 음악 — 눌러서 들어 보기 (다시 누르면 멈춤)');
  list.style.flexDirection = 'column'; list.style.alignItems = 'stretch';
  for (const [name, where, piece] of PIECES) {
    const b = btn('', () => {
      const on = !b.classList.contains('on');
      list.querySelectorAll('button').forEach(q => q.classList.remove('on'));
      b.classList.toggle('on', on);
      engine.setLoop('music-test', on ? { name, once: !SAMPLES[name].loop, fade: .1 } : null);
    });
    b.style.textAlign = 'left'; b.style.padding = '8px 14px';
    b.innerHTML = `<b></b><br><span style="font-size:12px;opacity:.75"></span>`;
    b.querySelector('b')!.textContent = where; b.querySelector('span')!.textContent = `${piece} — Komiku`;
    list.append(b);
  }

  const dev = section(root, 'device');
  for (const m of ['on', 'fx', 'off'] as Mode[]) dev.append(btn(m, () => engine.setMode(m)));
  dev.append(btn('role: student', () => engine.setRole('student')), btn('role: teacher', () => engine.setRole('teacher')),
    btn('teacher speaker on/off', () => engine.setTeacherOn(!engine.teacherOn)),
    btn('load all', () => void engine.preload()), btn('stop all', () => { scenes.stopAllScenes(); }));
  if (q.get('role') === 'teacher') engine.setRole('teacher');

  const sc = section(root, 'scenes');
  sc.append(
    btn('waiting', b => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); scenes.waitMusic(on); }),
    btn('day cut 20s', () => { scenes.dayCut(0, Date.now()); }),
    btn('night (alone)', () => scenes.nightOpen({ late: false, solo: true, now: Date.now(), endsAt: Date.now() + RULES.GAME_MIN * 60_000 })),
    btn('act 2', () => scenes.nightFloor(2)), btn('act 3', () => scenes.nightFloor(3)),
    btn('last 5 min', () => scenes.nightClock(Date.now(), Date.now() + 5 * 60_000 - 1)),
    btn('chaser 14 m', () => scenes.danger(false, false, 14)), btn('6 m', () => scenes.danger(false, false, 6)),
    btn('chased', () => scenes.danger(false, true, 6)), btn('lost me', () => scenes.danger(false, false, 20)), btn('hidden', () => scenes.danger(true, false, 8)),
    btn('caught (office)', () => scenes.caughtOffice()), btn('freed', () => scenes.leaveOffice()),
    btn('5-min chime', () => scenes.broadcastChime()), btn('lure broadcast', () => scenes.broadcastChime(true)),
    btn('escaped', () => scenes.escaped()), btn('looking back', () => scenes.awayMusic()), btn('results (3 checks)', () => scenes.results(3)), btn('epilogue', () => scenes.endingMusic(Date.now())),
    btn(`chaser hum (${HUM_SECONDS}s)`, () => ga.play('chaserHum')),
  );
  const near = section(root, 'chaser shoes by distance (listener at 0,0 facing -z; steps at 3 / 10 / 20 m, left and right)');
  for (const d of [3, 10, 20]) for (const side of [-1, 1]) near.append(btn(`${d}m ${side < 0 ? 'L' : 'R'}`, () => {
    ga.setListener({ x: 0, z: 0 }, 0);
    ga.play('chaserStep', { x: side * d * .6, z: -d * .8 }, { surface: 'tile' });
  }));
  for (const s of ['tile', 'wood', 'stair'] as const) near.append(btn(`step ${s}`, () => ga.play('step', undefined, { surface: s, self: true })));
  for (const s of ['tile', 'wood', 'stair'] as const) near.append(btn(`heel ${s}`, () => ga.play('chaserStep', undefined, { surface: s })));
  near.append(btn('cocoa chime', () => ga.play('cocoaChime')));

  const groups: Record<string, SampleName[]> = {};
  for (const n of SAMPLE_NAMES) (groups[`${SAMPLES[n].bus} / ${SAMPLES[n].ch}`] ??= []).push(n);
  for (const [g, names] of Object.entries(groups)) {
    const row = section(root, g);
    for (const n of names) {
      const def = SAMPLES[n];
      const nb = btn(`${n} ${def.sec.toFixed(1)}s`, b => {
        if (def.loop || def.bus !== 'sfx') {
          const on = !b.classList.contains('on'); b.classList.toggle('on', on);
          engine.setLoop(`test:${n}`, on ? { name: n, once: !def.loop, fade: .3 } : null);
        } else engine.playSoon(n);
      }, ''); nb.dataset.n = n; row.append(nb);
    }
  }
  // dim a button that is not audible on the current device setting, with the reason underneath
  const mark = () => root.querySelectorAll<HTMLButtonElement>('button[data-n]').forEach(b => {
    const why = engine.whyMuted(b.dataset.n as SampleName);
    b.classList.toggle('dim', !!why);
    let small = b.querySelector('small');
    if (why) { if (!small) small = b.appendChild(document.createElement('small')); small.textContent = why; } else small?.remove();
  });
  mark(); engine.onChange(mark); setInterval(mark, 800);
}
