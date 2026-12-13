import { RULES } from '@sehwa/shared/constants';
import { label, roundNet, ui, type Net, type Hello } from './session';
import type { GameNet } from '../net';
import type { fakeNet } from './fakeNet';
import { mountFullscreenButton, tryFullscreen } from './fullscreen';
import './stage.css';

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

export async function enter(mode: 'teacher' | 'lobby', query: URLSearchParams) {
  const teacher = mode === 'teacher';
  const fake = query.get('fake') === '1';
  const root = document.createElement('main');
  root.className = 'stage';
  document.documentElement.dataset.hand = query.get('hand') === 'pen' ? 'pen' : 'gaegu';
  const rotate = document.createElement('div');
  rotate.className = 'stage-rotate';
  rotate.textContent = ui.rotate;
  document.body.append(root, rotate);
  mountFullscreenButton();

  const choice = (name: string, values: string[], texts: string[], initial: string) =>
    values.map((v,i) => `<label><input type="radio" name="${name}" value="${v}" ${v === initial ? 'checked' : ''}><span>${texts[i]}</span></label>`).join('');
  const counts = ['4','5','6'];
  root.innerHTML = `<div class="entry">
    <img class="school" src="${import.meta.env.BASE_URL}img/title.webp" alt="" fetchpriority="high" draggable="false">
    <style>
      .stage .entry { overflow-y:auto }
      .entry .school { object-fit:cover; object-position:36% 60%; pointer-events:none }
      /* Keep the moon and lit window clear of the form on wide screens. */
      @media (min-aspect-ratio:2/1) {
        .entry .school {
          width:200dvh; left:min(0px,calc(35vw - 101dvh));
          mask-image:linear-gradient(to right,var(--night) 65%,transparent);
        }
      }
      .gate-wrap { display:grid; min-height:100%; overflow:clip }
      .gate-wrap .gate { position:relative; place-self:end; bottom:auto; margin-bottom:-34px }
      @media (max-height:620px) { .gate-wrap .gate { margin-bottom:-26px } }
      .gate details { grid-column:1 / -1; min-width:0; margin-top:6px; color:var(--ink-soft); font:700 14px/1.4 var(--sans) }
      .gate summary { cursor:pointer; line-height:52px; white-space:nowrap }
      .gate summary:focus-visible { outline:3px solid var(--amber) }
      .gate summary small { display:inline-block; max-width:40%; overflow:hidden; text-overflow:ellipsis; vertical-align:middle; color:var(--ink); margin-left:8px; background:var(--marker); line-height:1.5 }
      .gate details[open] small { display:none }
      .gate details div { display:flex; align-items:center; gap:12px }
      .gate details input[name=serverUrl] { min-width:0; font-size:16px }
      .gate details .key { flex:none; width:auto; height:52px; margin:0; padding:0 12px; font-size:14px }
      .gate details [role=alert]:not(:empty) { display:block; margin-top:8px; scroll-margin-bottom:10px }
    </style>
    <div class="brand"><h1>${ui.title}</h1></div>
    <div class="gate-wrap"><form class="paper ruled tape two gate" autocomplete="off">
      <h2>${teacher ? ui.teacher : ui.student}</h2><span class="stamp" aria-hidden="true">${ui.stamp}</span>
      ${teacher ? `<label>${ui.pin}<input type="password" name="pin" inputmode="numeric" required autocomplete="off"></label>
      <div class="options"><fieldset><legend>${ui.mode}</legend>${choice('mode',['shared','separate'],[ui.shared,ui.separate],'shared')}</fieldset>
      <fieldset><legend>${ui.teamCount}</legend>${choice('count', counts, counts.map(n => label(ui.teamName,+n)), '6')}</fieldset></div>`
      : `<label>${ui.name}<input required name="nickname" autocomplete="off"></label>`}
      <p role="alert"></p><p role="status"></p><button class="key ink" data-sfx="paper">${ui.enter} <span>→</span></button>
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
  const form = root.querySelector('form')!;
  const readServer = setupServer(form);
  const button = form.querySelector('button')!;
  const error = form.querySelector('p[role=alert]')!;
  const status = form.querySelector('p[role=status]')!;
  const nickname = form.querySelector<HTMLInputElement>('[name=nickname]');
  let stopLogin = () => {};
  function fail(text: string) {
    stopLogin();
    status.textContent = '';
    if (nickname) nickname.readOnly = false;
    button.innerHTML = `${ui.enter} <span>→</span>`;
    error.textContent = text;
    button.disabled = false;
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
          mode: data.get('mode') === 'separate' ? 'separate' : 'shared', pin: String(data.get('pin')),
          teams: Number(data.get('count') || RULES.MAX_TEAMS) }
      : { t: 'hello', role: 'student', name: fake ? label(ui.demoStudent,1) : String(data.get('nickname')).trim() };
    if (teacher) (form.elements.namedItem('pin') as HTMLInputElement).value = '';
    try {
      const mount = teacher ? (await import('./teacher')).showTeacher : (await import('./lobby')).showLobby;
      let demo: Preview | undefined;
      let net: Net;
      let url = '';
      if (fake) {
        demo = (await import('./fakeNet')).fakeNet();
        demo.count = Number(data.get('count') || RULES.MAX_TEAMS);
        net = demo;
      } else {
        const mod = await modules['../net/index.ts']?.();
        if (!mod?.net) return fail(ui.connectionError);
        net = demo = mod.net;
        url = override || (await (await fetch('./config.json', { cache: 'no-store' })).json()).serverUrl;
      }
      const offError = net.on('error', m => {
        if (m.code !== 'noClass' || teacher) return fail(ui[m.code]);
        // The network layer keeps retrying hello. Announce the wait just once.
        if (!status.textContent) {
          status.textContent = ui.noClass;
          button.textContent = ui.waitingForClass;
        }
      });
      let round: AbortController | undefined;
      let room: string | undefined;
      const offWelcome = net.on('welcome', m => {
        if (m.role !== hello.role || room === m.room) return;
        offError();
        round?.abort();
        round = new AbortController();
        room = m.room;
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
      delete hello.pin;
      data.delete('pin');
    }
  }
  form.onsubmit = e => { e.preventDefault(); void login(); };
  if (!teacher && fake) {
    form.hidden = true;
    await login();
  }
}
