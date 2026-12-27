import './fonts/names.css';
import { klass, label, roundNet, setRooms, ui, type Net, type Hello } from './session';
import type { GameNet } from '../net';
import type { fakeNet } from './fakeNet';
import type { Stage } from './game';
import { fullscreenGuideClosed, mountFullscreenButton, showFullscreenGuide, tryFullscreen } from './fullscreen';
import { mountSoundButton, wireButtonSounds } from './soundButton';
import { waitMusic } from '../audio/scenes';
import { engine } from '../audio/engine';
import './stage.css';
import './entry.css';

type Preview = ReturnType<typeof fakeNet>;

// The production module is supplied separately by server-dev (count = welcome.teams, move = setTeam).
const modules = import.meta.glob<{ net: GameNet }>('../net/index.ts');

const serverKey = 'sehwa.serverUrl';

function validServer(value: string) {
  if (!/^wss?:\/\/[^/\\\s?#@]+(?:[/?][^\\\s#]*)?$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'wss:' || url.hostname === 'localhost';
  } catch {
    return false;
  }
}

function setupServer(form: HTMLFormElement) {
  const details = form.querySelector('details')!;
  const input = details.querySelector('input')!;
  const hint = details.querySelector<HTMLElement>('[role=alert]')!;
  const host = details.querySelector('small')!;
  let saved = '';
  try {
    saved = localStorage.getItem(serverKey) ?? '';
    if (validServer(saved)) input.value = saved;
  } catch {
    // Storage may be unavailable. The default connection still works.
  }
  function showHost() {
    host.textContent = input.value ? new URL(input.value).host : '';
  }
  showHost();
  function validate() {
    const value = input.value.trim();
    const valid = !value || validServer(value);
    hint.textContent = valid ? '' : ui.serverInvalid;
    input.setAttribute('aria-invalid', String(!valid));
    if (!valid && details.open) hint.scrollIntoView({ block: 'nearest' });
    return valid;
  }
  function save() {
    if (!validate()) return false;
    const value = input.value.trim();
    input.value = value;
    showHost();
    if (value !== saved) {
      try {
        if (value) localStorage.setItem(serverKey, value);
        else localStorage.removeItem(serverKey);
        saved = value;
      } catch {
        hint.textContent = ui.serverStorageError;
      }
    }
    return true;
  }
  input.oninput = validate;
  input.onchange = save;
  details.ontoggle = () => {
    if (details.open) details.scrollIntoView({ block: 'nearest' });
  };
  details.querySelector('button')!.onclick = () => {
    input.value = '';
    save();
  };
  return () => {
    if (save()) return input.value;
    details.open = true;
    input.focus();
    return null;
  };
}

/** The stage root with the rotate notice, fullscreen and sound buttons (login screen and solo play). */
function mountStage(teacher: boolean, query: URLSearchParams): HTMLElement {
  const root = document.createElement('main');
  root.className = 'stage';
  document.documentElement.dataset.hand = query.get('hand') === 'pen' ? 'pen' : 'gaegu';
  const rotate = document.createElement('div');
  rotate.className = 'stage-rotate';
  rotate.textContent = ui.rotate;
  document.body.append(root, rotate);
  mountFullscreenButton();
  engine.setRole(teacher ? 'teacher' : 'student');
  if (!teacher) engine.startOn();    // T5-107: sound from the start; the browser lets it out with the first touch
  mountSoundButton();
  wireButtonSounds();
  // the title tune, right after the page itself (never before the title picture: it is not part of the first load)
  const tune = () => { setTimeout(() => { void engine.warmUp(); }, 250); };
  if (document.readyState === 'complete') tune(); else addEventListener('load', tune, { once: true });
  return root;
}

/** Student screen on a given network with no login form (T3-45 ?mode=solo): same waiting screen → day cut → night as a class. stage = whoever turns the scenes (T5-112) */
export async function enterWith(net: GameNet, hello: Hello, query: URLSearchParams, stage?: Stage) {
  const root = mountStage(false, query);
  showFullscreenGuide();
  const { showLobby } = await import('./lobby');
  await fullscreenGuideClosed();      // alone nobody waits: the day must not start behind the card (T5-108)
  let round: AbortController | undefined;
  let room: string | undefined;
  net.on('setup', m => setRooms(m.rooms));
  net.on('welcome', m => {
    setRooms(m.rooms);
    if (m.role !== 'student' || room === m.room) return;
    round?.abort();
    round = new AbortController();
    room = m.room;
    root.className = 'stage';
    root.replaceChildren();
    showLobby(root, roundNet(net, round.signal), m, net, stage);
  });
  await net.connect('');
  net.send(hello);
}

// ---------- 이 기기(T5-105): PIN 잠금은 기기마다, 선생님이 고르면 기억 표를 둔다 ----------
/** why this tab is back at the form: 'kicked' | 'barred' (T5-117), 'over' = the next class was opened (T5-143) */
const OUT = 'sehwa.out';
const DEVICE = 'sehwa.device', PASS = 'sehwa.teacher';
const stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저: 기억만 안 된다 */ } };
function deviceId(): string {
  let v = stored(DEVICE);
  if (!v) { v = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store(DEVICE, v); }
  return v;
}
export const remembered = () => !!stored(PASS);
export const forgetDevice = () => store(PASS, null);
/** 같은 주소에서 학생 ↔ 선생님. 새로고침해도 그 화면이 남게 주소에 적는다 */
function otherDoor(teacher: boolean): string {
  const q = new URLSearchParams(location.search);
  for (const k of ['mode', 'teacher', 'screen']) q.delete(k);
  if (teacher) q.set('teacher', '1');
  return `${location.pathname}${q.size ? `?${q}` : ''}`;
}

export async function enter(mode: 'teacher' | 'lobby', query: URLSearchParams) {
  const teacher = mode === 'teacher', screen = teacher && query.get('screen') === '1';      // the picture for the classroom TV (T5-143)
  const fake = query.get('fake') === '1';
  const root = mountStage(teacher, query);
  const seat = (() => { try { return sessionStorage.getItem('sehwa.session') !== null; } catch { return false; } })();      // net/index.ts TOKEN_KEY: this tab goes straight back to its seat
  if (!teacher && !fake && !seat) showFullscreenGuide();
  // The title tune is declared from the start; the engine plays it as soon as this device may be heard (the first touch, T5-107) — at once,
  // because its file is fetched and decoded ahead (T5-85: it used to load only after the press and then wait for its turn on a 40 s cycle).
  // The lobby keeps the same declaration, so moving on to the waiting screen neither cuts it nor restarts it.
  waitMusic(true);

  const titleLines = ui.title.split(' ').map(w => `<span aria-hidden="true">${w}</span>`).join('');
  root.innerHTML = `<div class="entry">
    <div class="scene" aria-hidden="true"><img src="${import.meta.env.BASE_URL}img/title.webp" alt="" fetchpriority="high" draggable="false"><i class="lit"></i></div>
    <div class="brand"><h1 aria-label="${ui.title}">${titleLines}<svg class="swash" viewBox="0 0 240 26" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" stroke-width="8" d="M5 17C48 9 120 6 200 9"/><path pathLength="1" d="M150 18C178 15 208 15 234 17"/></svg></h1></div>
    <div class="gate-wrap"><form class="paper ruled tape two gate" autocomplete="off">
      <h2>${screen ? ui.free.screen.door : teacher ? ui.teacher : ui.student}</h2><span class="stamp" aria-hidden="true">${ui.stamp}</span>
      ${teacher ? `<label>${ui.pin}<input type="password" name="pin" inputmode="numeric" required autocomplete="off"></label>
      <label class="keep"><input type="checkbox" name="keep" id="keep-device"><span>${ui.who.keep}<small>${ui.who.keepNote}</small></span></label>`
      : `<label>${ui.name}<input required name="nickname" autocomplete="off"></label>`}
      <p role="alert"></p><p role="status"></p><button class="key ink" data-sfx="paper">${ui.enter} <span>→</span></button>
      <a class="other-door" href="${otherDoor(!teacher)}">${teacher ? ui.who.student : ui.who.teacher}</a>
      <details>
        <summary>${ui.serverOverride}<small></small></summary>
        <div>
          <input name="serverUrl" aria-label="${ui.serverOverride}" aria-describedby="server-hint"
            placeholder="wss://" inputmode="url" autocapitalize="none" spellcheck="false" autocomplete="off">
          <button type="button" class="key" data-sfx="paper">${ui.serverDefault}</button>
        </div>
        <span id="server-hint" role="alert"></span>
      </details>
    </form></div></div>`;
  // T5-85: fetch the waiting screen and the 3D code while the name is being typed, once the title picture is in (on a busy school network it took
  // 2~3 s after joining). Code only: nothing is built or drawn before the waiting screen.
  if (!teacher) {
    let codeIn = () => { /* set below */ };
    engine.holdPreload(new Promise<void>(r => { codeIn = r; setTimeout(r, 15000); }));      // the touch on the name field opens the sound: sixty small files must not get in the way of the code
    const ahead = () => { setTimeout(() => { void import('./lobby').then(() => import('./game')).catch(() => undefined).then(codeIn); }, 600); };
    if (document.readyState === 'complete') ahead(); else addEventListener('load', ahead, { once: true });
  }
  const form = root.querySelector('form')!;
  const readServer = setupServer(form);
  const button = form.querySelector('button')!;
  const error = form.querySelector('p[role=alert]')!;
  const status = form.querySelector('p[role=status]')!;
  const nickname = form.querySelector<HTMLInputElement>('[name=nickname]');
  if (!teacher) try { const why = sessionStorage.getItem(OUT); sessionStorage.removeItem(OUT); if (why === 'kicked' || why === 'barred' || why === 'over') error.textContent = ui[why]; } catch { /* private mode */ }
  let stopLogin = () => {};
  let auto = false;   // T5-3: this attempt came from a saved seat, not from the form
  function fail(text: string) {
    stopLogin();
    form.classList.remove('waiting');
    status.textContent = '';
    if (nickname) nickname.readOnly = false;
    button.innerHTML = `${ui.enter} <span>→</span>`;
    error.textContent = text;
    button.disabled = false;
    if (!teacher) showFullscreenGuide();      // the saved seat was gone after all
  }
  async function login() {
    if (button.disabled) return;
    void tryFullscreen();
    const override = readServer();
    if (override === null) return;
    button.disabled = true;
    error.textContent = '';
    const data = new FormData(form);
    if (nickname) nickname.readOnly = true;
    const hello: Hello = teacher
      ? { t: 'hello', role: 'teacher', name: ui.teacher,
          mode: 'free', ...(screen ? { screen: true as const } : {}), ...(data.get('pin') ? { pin: String(data.get('pin')) } : {}),
          device: deviceId(), ...(data.get('keep') ? { keep: true as const } : {}), ...(auto && stored(PASS) ? { pass: stored(PASS)! } : {}) }
      : { t: 'hello', role: 'student', name: fake ? label(ui.demoStudent,1) : String(data.get('nickname')).trim(), device: deviceId() };
    if (teacher) (form.elements.namedItem('pin') as HTMLInputElement).value = '';
    try {
      const mount = screen ? (await import('./frontScreen')).showScreen : teacher ? (await import('./teacher')).showTeacher : (await import('./lobby')).showLobby;
      let demo: Preview | undefined;
      let net: Net;
      let url = '';
      if (fake) {
        demo = (await import('./fakeNet')).fakeNet();
        net = demo;
      } else {
        const mod = await modules['../net/index.ts']?.();
        if (!mod?.net) return fail(ui.connectionError);
        net = demo = mod.net;
        url = override || (await (await fetch('./config.json', { cache: 'no-store' })).json()).serverUrl;
      }
      const offError = net.on('error', m => {
        // a dead teacher token tried without a pin (server restarted): just show the form, no "wrong PIN" scolding
        if (teacher && auto && m.code === 'badPin') forgetDevice();      // 기한이 지났거나 PIN 이 바뀌었다: 다시 PIN 을 묻는다
        if (m.code !== 'noClass' || teacher) return fail(auto && m.code === 'badPin' ? '' : ui[m.code]);
        // The network layer keeps retrying hello. Announce the wait just once.
        if (!status.textContent) {
          status.textContent = ui.noClass;
          button.textContent = ui.waitingForClass;
          form.classList.add('waiting');
        }
      });
      let round: AbortController | undefined;
      let room: string | undefined, seat: number | undefined;
      net.on('setup', m => setRooms(m.rooms));      // 조 이름은 어느 화면보다 먼저 바뀌어 있어야 한다
      // the teacher sent me out (T5-117), now or while this tab was asleep: back to this form with one line that says so. The seat is forgotten first, or the reload would walk straight back in
      const out = (why: 'kicked' | 'barred' | 'over') => { try { sessionStorage.removeItem('sehwa.session'); sessionStorage.setItem(OUT, why); } catch { /* private mode */ } location.reload(); };
      net.on('kicked', m => out(m.over ? 'over' : m.barred ? 'barred' : 'kicked'));
      net.on('klass', m => { klass.name = m.name; klass.state = m.state; klass.names = m.names ?? klass.names; });      // before every screen that draws it (T5-143)
      net.on('error', m => { if (room !== undefined && m.code === 'barred') out('barred'); });
      const offWelcome = net.on('welcome', m => {
        setRooms(m.rooms); klass.free = !!m.free;
        if (teacher && m.pass) store(PASS, m.pass);
        if (m.role !== hello.role || (room === m.room && seat === m.you)) return;      // the same seat again: a reconnect
        offError();
        round?.abort();
        round = new AbortController();
        room = m.room; seat = m.you;
        root.className = 'stage';
        root.replaceChildren();
        mount(root, roundNet(net, round.signal), m, demo);
      });
      stopLogin = () => { offError(); offWelcome(); };
      await net.connect(url);
      net.send(hello);
    } catch {
      fail(ui.connectionError);
    } finally {
      delete hello.pin; delete hello.pass;
      data.delete('pin');
    }
  }
  form.onsubmit = e => { e.preventDefault(); auto = false; void login(); };
  if (!teacher && fake) {
    form.hidden = true;
    await login();
  } else if (!fake) {
    // T5-3: a refresh or a restored tab takes its seat back with the token kept in this tab (net.savedSession), no form to fill
    const saved = (await modules['../net/index.ts']?.())?.net.savedSession();
    if ((saved && saved.role === (teacher ? 'teacher' : 'student')) || (teacher && remembered())) {
      if (nickname && saved) nickname.value = saved.name;
      auto = true;
      await login();
    }
  }
}
