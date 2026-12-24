// 방 만들기·고치기 종이 한 장(T5-105): 조 이름과 난이도. 학생 대기 화면과 교사 화면이 같이 쓴다.
// 보낸 뒤의 일(이름이 겹침·방이 참)은 서버가 정한다 → fail(글)로 같은 종이에 적고, 되면 done()으로 닫는다.
import { DIFFICULTIES, STARS, TEAM_NAME_MAX, WAY_LEVEL, type Difficulty } from '@sehwa/shared/constants';
import type { TeamRoom } from '@sehwa/shared/protocol';
import './roomForm.css';
import { colors, label, ui } from './session';

const R = ui.room;
export interface RoomForm { readonly open: boolean; done(): void; fail(text: string): void }
export interface RoomFormOptions {
  host: HTMLElement; signal: AbortSignal; title: string; ok: string;
  team: number; name: string; level: Difficulty;
  /** 한 건물 방식에서는 난이도가 모두 같아 고르지 않는다 */
  levels: boolean;
  submit(name: string, level: Difficulty): void;
}

/** 보낸 것이 받아들여졌나: 서버가 정리하는 대로 맞춰 본 이름과 난이도가 그 방에 들어와 있다(다른 학생의 변화로 온 setup 에 종이가 닫히지 않게) */
export function landed(r: TeamRoom | undefined, name: string, level: Difficulty | null): boolean {
  if (!r) return false;
  const want = name.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return r.name === (want.replace(/\s/g, '') === `${r.team}조` ? '' : want) && (!level || r.level === level);
}

/** 난이도 한 칸(T5-110 설명): 이름과 별, 누구에게 맞는지, 무엇이 다른지. 별은 그 난이도로 나갔을 때 결과 종이에 붙는 것 */
const levelCard = (d: Difficulty, stars = true): string => `<span><b>${ui[d]}${stars && STARS[d] ? ` <i>${'★'.repeat(STARS[d]!)}</i>` : ''}</b><small>${R.info[d].for}</small><ul>${R.info[d].facts.map((t, i) => `<li${d === WAY_LEVEL && !i ? ' class="way"' : ''}>${t}</li>`).join('')}</ul></span>`;
/** 난이도 네 칸(라디오) */
export function levelChoices(name: string, level: Difficulty): string {
  return DIFFICULTIES.map(d => `<label class="rf-level"><input type="radio" name="${name}" value="${d}" ${d === level ? 'checked' : ''}>${levelCard(d)}</label>`).join('');
}
/** 난이도마다 무엇이 다른지 한 장(교사 화면): 고르지 않고 읽기만 한다. 교사 화면의 단추는 누르면 바로 바뀌어서 눌러 보며 읽을 수 없다 */
export function levelHelp(host: HTMLElement, signal: AbortSignal, perTeam: boolean, on?: Difficulty): void {
  const dlg = document.createElement('dialog');
  dlg.className = 'paper room-form level-help';
  dlg.setAttribute('aria-label', R.info.title);
  dlg.innerHTML = `<h2>${R.info.title}<button type="button" class="rf-x" aria-label="${ui.close}">×</button></h2>
    <div class="rf-levels">${DIFFICULTIES.map(d => `<div class="rf-level${d === on ? ' on' : ''}">${levelCard(d, perTeam)}</div>`).join('')}</div>
    <p class="rf-star">${R.info.same}${perTeam ? ` ${R.stars}` : ''}</p>${perTeam ? `<p class="rf-star">${R.info.night}</p>` : ''}`;      // 한 건물에서는 별이 없고, 밤에도 조마다 바꿀 수 없다
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.onclose = () => dlg.remove();
  dlg.onclick = e => { if (e.target === dlg || (e.target as Element).closest('.rf-x')) close(); };
  signal.addEventListener('abort', close, { once: true });
  host.append(dlg);
  dlg.showModal();
}

export function roomForm(o: RoomFormOptions): RoomForm {
  const dlg = document.createElement('dialog');
  dlg.className = 'paper room-form';
  dlg.setAttribute('aria-label', o.title);
  dlg.style.setProperty('--c', colors[o.team] ?? colors[0]!);
  dlg.innerHTML = `<form method="dialog" autocomplete="off"><h2>${o.title}<button type="button" class="rf-x" aria-label="${ui.close}">×</button></h2>
    <label class="rf-name">${R.name}<input name="team" id="room-name" maxlength="${TEAM_NAME_MAX * 2}" placeholder="${label(R.placeholder, o.team)}" enterkeyhint="done"></label>
    ${o.levels ? `<fieldset><legend>${R.level}</legend><div class="rf-levels">${levelChoices('level', o.level)}</div><p class="rf-star">${R.info.same} ${R.stars}</p></fieldset>` : ''}
    <p role="alert"></p><button class="key ink" data-sfx="paper">${o.ok}</button></form>`;
  const form = dlg.querySelector('form')!, input = dlg.querySelector<HTMLInputElement>('#room-name')!, alert = dlg.querySelector<HTMLElement>('[role=alert]')!, go = dlg.querySelector<HTMLButtonElement>('.key')!;
  input.value = o.name;
  // 글자 수는 사람이 세는 대로(한글 조합 중에는 자르지 않는다)
  input.oninput = e => { alert.textContent = ''; if (!(e as InputEvent).isComposing && [...input.value].length > TEAM_NAME_MAX) input.value = [...input.value].slice(0, TEAM_NAME_MAX).join(''); };
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.onclose = () => dlg.remove();
  dlg.querySelector<HTMLButtonElement>('.rf-x')!.onclick = close;
  dlg.onclick = e => { if (e.target === dlg) close(); };
  form.onsubmit = e => {
    e.preventDefault();
    if ([...input.value.trim()].length > TEAM_NAME_MAX) { alert.textContent = R.bad; return; }
    go.disabled = true;
    o.submit(input.value.trim(), (new FormData(form).get('level') as Difficulty | null) ?? o.level);
    setTimeout(() => { go.disabled = false; }, 1500);
  };
  o.signal.addEventListener('abort', close, { once: true });
  o.host.append(dlg);
  dlg.showModal();
  if (matchMedia('(pointer: fine)').matches) input.focus(); else go.focus({ preventScroll: true });      // 태블릿에서는 키보드가 난이도를 가리지 않게
  return { get open() { return dlg.isConnected && dlg.open; }, done: close, fail(text) { go.disabled = false; alert.textContent = text; } };
}
