import { RULES } from '@sehwa/shared/constants';
import { label, ui, type Net, type Hello } from './session';
import type { fakeNet } from './fakeNet';
import { school } from './school';
import './stage.css';

type Preview = ReturnType<typeof fakeNet>;

// The production module is supplied separately by server-dev (count = welcome.teams, move = setTeam).
const modules = import.meta.glob<{ net: Preview }>('../net/index.ts');

export async function enter(mode: 'teacher' | 'lobby', query: URLSearchParams) {
  const teacher = mode === 'teacher';
  const fake = query.get('fake') === '1';
  const root = document.createElement('main');
  root.className = 'stage';
  const rotate = document.createElement('div');
  rotate.className = 'stage-rotate';
  rotate.textContent = ui.rotate;
  document.body.append(root, rotate);

  const room = `<label>${ui.room}<input name="room" autocomplete="off" ${teacher ? `placeholder="${ui.newRoom}"` : 'required'}></label>`;
  const choice = (name: string, values: string[], texts: string[], initial: string) =>
    values.map((v,i) => `<label><input type="radio" name="${name}" value="${v}" ${v === initial ? 'checked' : ''}><span>${texts[i]}</span></label>`).join('');
  const counts = ['4','5','6'];
  root.innerHTML = `<div class="entry">${school()}
    <div class="brand"><h1>${ui.title}</h1></div>
    <form class="paper ruled tape two gate" autocomplete="off">
      <h2>${teacher ? ui.teacher : ui.student}</h2><span class="stamp" aria-hidden="true">${ui.stamp}</span>
      ${teacher ? `<label>${ui.pin}<input type="password" name="pin" inputmode="numeric" required autocomplete="off"></label>${room}
      <div class="options"><fieldset><legend>${ui.mode}</legend>${choice('mode',['shared','separate'],[ui.shared,ui.separate],'shared')}</fieldset>
      <fieldset><legend>${ui.teamCount}</legend>${choice('count', counts, counts.map(n => label(ui.teamName,+n)), '6')}</fieldset></div>`
      : `${room}<label>${ui.name}<input required name="nickname" autocomplete="off"></label>`}
      <p role="alert"></p><button class="key ink" data-sfx="paper">${teacher ? ui.create : ui.enter} <span>→</span></button>
    </form></div>`;
  const form = root.querySelector('form')!;
  const code = form.querySelector<HTMLInputElement>('[name=room]')!;
  const button = form.querySelector('button')!;
  const error = form.querySelector('p')!;
  code.oninput = () => {
    button.firstChild!.textContent = (teacher && !code.value.trim() ? ui.create : ui.enter) + ' ';
    form.querySelectorAll('fieldset').forEach(f => f.disabled = !!code.value.trim());
  };
  function fail(text: string) {
    error.textContent = text;
    button.disabled = false;
  }
  async function login() {
    button.disabled = true;
    error.textContent = '';
    const data = new FormData(form);
    const hello: Hello = teacher
      ? { t: 'hello', role: 'teacher', room: code.value.trim(), name: ui.teacher,
          mode: data.get('mode') === 'separate' ? 'separate' : 'shared', pin: String(data.get('pin')),
          teams: Number(data.get('count') || RULES.MAX_TEAMS) }
      : { t: 'hello', role: 'student', room: code.value.trim(), name: String(data.get('nickname') || label(ui.demoStudent,1)).trim() };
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
        url = (await (await fetch('./config.json', { cache: 'no-store' })).json()).serverUrl;
      }
      net.on('error', m => { if (form.isConnected) fail(ui[m.code]); });
      net.on('welcome', m => {
        if (m.role !== (teacher ? 'teacher' : 'student') || !form.isConnected) return;
        root.replaceChildren();
        mount(root, net, m, demo);
      });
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
