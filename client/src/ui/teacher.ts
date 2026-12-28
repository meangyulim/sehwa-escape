// The teacher's desk for a free class (T5-143): every room starts and ends by itself, so the desk is a list of rooms, each with its own
// minutes, keys, finds and pause / end. Above it what concerns the whole class: the class's name (its finds go on next time), holding new
// starts, finishing for today, and the picture for the classroom TV (?screen=1, frontScreen.ts), which never shows positions or these buttons.
import { CLASS_NAME_MAX, DIFFICULTIES, RULES, STARS } from '@sehwa/shared/constants';
import type { TeamRoom, TeamStatus } from '@sehwa/shared/protocol';
import { memoView } from '@sehwa/shared/memo';
import { canAnswer } from '@sehwa/shared/story';
import { classOf, colorOf, esc, klass, label, members, rooms, teamName, ui, type Message, type RoundNet } from './session';
import { landed, levelHelp, roomForm, type RoomForm } from './roomForm';
import { forgetDevice, remembered } from './entry';
import { findsText, liveText } from './teamBoard';
import { engine } from '../audio/engine';
import { RANK, oneVoice } from '../audio/oneVoice';
import { classroom, stopAllScenes } from '../audio/scenes';
import { joinUrl, qrSvg, typedUrl } from './qr';
import { teacherMap } from './teacherMap';
import { teacherWatch } from './teacherWatch';
import './desk.css';

const F = ui.free, D = F.desk;
const badge = (n: number) => `<span class="chip" style="--color:${colorOf(n)}">${esc(teamName(n))}</span>`;
const MOON = `<svg class="moon" viewBox="0 0 24 24" role="img" aria-label="${ui.desk.one}"><title>${ui.desk.one}</title><path d="M15 3a9.5 9.5 0 1 0 6 13A8 8 0 0 1 15 3z"/></svg>`;
/** a room that solved nothing for this long is marked: it may need a word from the teacher */
const STUCK_MIN = 4;
/** more rooms than this: no tabs above the map, a press on the room picks it */
const TABS_MAX = 10;
/** 카메라를 못 쓰는 디벗이 치는 주소(T5-145). 좁으면 / 앞에서만 줄을 바꾼다 */
const joinAddress = () => `<b class="join-url">${esc(typedUrl(joinUrl())).replace(/(?=\/[^/])/, '<wbr>')}</b>`;
const keyIcons = (n: number) => Array.from({ length: RULES.KEYS_TO_WIN }, (_, i) => `<i class="ico${i < n ? ' got' : ''}" style="--i:var(--i-key)"></i>`).join('');
const button = (cls: string, text: string, run: () => void): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = run; return b; };

export function showTeacher(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>) {
  let players = welcome.players, board: TeamStatus[] = [], difficulty = welcome.difficulty ?? 'normal';
  let only = 0;      // the room whose school is on the map; 0 = everybody
  const skel = welcome.memo ?? [], since = new Map<number, { n: number; at: number }>();      // when each room last solved something in this game
  const serverNow = () => net.live?.serverTime() ?? Date.now();
  engine.setClock(() => net.live?.serverTime() ?? null);
  const list = () => [...rooms.values()].sort((a, b) => a.team - b.team);
  const night = (r: TeamRoom | undefined) => !!r?.live && r.live.phase !== 'lobby' && r.live.phase !== 'ended';
  const running = () => list().filter(night);

  root.innerHTML = `<div class="desk free">
    <header><strong class="stamp"></strong><button type="button" class="class-name"></button><span class="attendance"></span>
      <div><button type="button" class="key qr" data-sfx="paper">${D.qr}</button><button type="button" class="key screen" data-sfx="paper">${D.screen}</button><button type="button" class="key hold" data-sfx="paper"></button><button type="button" class="key amber finish" data-sfx="paper"></button></div>
    </header>
    <p class="desk-alert" role="alert"></p>
    <div class="desk-sheets">
    <section class="paper tape two rooms">
      <h2>${D.rooms}<span class="loading"></span><button type="button" class="move-team" aria-pressed="false">${D.moveTab}</button></h2>
      <div class="class-shut" hidden><button type="button" class="key amber open-class" data-sfx="paper">${D.openClass}</button><p></p></div>
      <div class="all-tools"><button type="button" class="key start-all" data-sfx="paper">${D.all}</button><button type="button" class="key pause-all" data-sfx="paper"></button>
        <fieldset class="difficulty"><legend>${D.level}</legend>${DIFFICULTIES.map(d => `<button type="button" class="lv" data-difficulty="${d}">${ui[d]}</button>`).join('')}<button type="button" class="level-info">${ui.room.info.help}</button></fieldset></div>
      <p class="unassigned" hidden></p>
      <div class="room-rows"></div>
      <p class="none">${D.none}</p>
      <p class="resting" hidden></p>
      <p class="barred" hidden></p>
      <p class="device"><button type="button" class="forget">${ui.who.forget}</button></p>
    </section>
    <section class="paper join"><aside class="join-qr" aria-label="${ui.joinQr.label}"><strong>${ui.joinQr.title}</strong><div class="qr-art">${qrSvg(joinUrl())}</div>${joinAddress()}<small>${ui.joinQr.hint}</small></aside></section>
    <section class="paper tape two map" hidden>
      <h2>${ui.section}<span class="status">${ui.noPositions}</span></h2>
      <div class="team-tabs" role="group" aria-label="${ui.desk.pick}" hidden></div>
      <div class="team-tools" hidden></div>
      <div class="storeys"></div>
    </section></div><dialog class="paper"></dialog></div>`;
  const get = <E extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<E>(selector)!;
  const admin = (cmd: Extract<Parameters<RoundNet['send']>[0], { t: 'admin' }>['cmd'], arg?: string | number) => net.send({ t: 'admin', cmd, ...(arg === undefined ? {} : { arg }) });
  const alert = (text: string) => { get('.desk-alert').textContent = text; };
  const dialog = get<HTMLDialogElement>('dialog');
  const spectator = net.live ? teacherWatch(get('.desk'), net.live, net, () => players, () => (running().length ? 'playing' : 'lobby'), () => only, () => { voiced(); }) : null;
  // The classroom speaker: off until switched on, but following a student sounds by itself. The front screen may be open on this computer too: one of them sounds (T5-145)
  const voiced = oneVoice(() => engine.running_ && engine.teacherOn && !document.hidden ? (engine.showing ? RANK.watch : RANK.desk) : 0, on => { engine.setQuiet(on); }, net.signal);
  net.signal.addEventListener('abort', engine.onChange(voiced), { once: true });
  const speaker = () => { classroom(running().length > 0, net.live?.serverTime() ?? Date.now()); };
  const move = get<HTMLButtonElement>('.move-team');
  move.onclick = () => move.setAttribute('aria-pressed', String(move.getAttribute('aria-pressed') !== 'true'));
  dialog.onclose = () => move.setAttribute('aria-pressed', 'false');

  // ---------- the paper dialogs ----------
  function heading(text: string, name = '') {
    dialog.innerHTML = `<h2>${text}<span></span><button type="button" class="key" aria-label="${ui.close}">×</button></h2>`;
    dialog.querySelector('span')!.textContent = name;
    dialog.querySelector('button')!.onclick = () => dialog.close();
  }
  const open = () => { if (!dialog.open) dialog.showModal(); };
  const say = (text: string, cls = 'note') => { const p = document.createElement('p'); p.className = cls; p.textContent = text; return p; };
  function ask(title: string, name: string, note: string, go: string, run: () => void) {
    heading(title, name);
    dialog.append(say(note), button('key', D.no, () => dialog.close()), button('key ink', go, () => { dialog.close(); run(); }));
    open();
  }
  /** a student's name: follow them while their game runs, else (or with the move tab on) the paper that moves them or sends them out */
  function student(id: number) {
    const p = players.find(q => q.id === id);
    if (!p) return;
    if (!spectator || move.getAttribute('aria-pressed') === 'true' || !night(rooms.get(p.team)) || p.after) choose(id); else spectator.watch({ p: id });
  }
  function choose(id: number) {
    const player = players.find(p => p.id === id);
    if (!player) return;
    heading(D.move, player.name);
    let next = 1;
    while (rooms.has(next)) next++;
    for (const r of list().filter(q => !q.kept)) {
      const opt = button('key', '', () => { dialog.close(); net.live?.move(id, r.team); });
      opt.innerHTML = badge(r.team); opt.disabled = player.team === r.team;
      dialog.append(opt);
    }
    dialog.append(button('key', `＋ ${D.newRoom}`, () => { dialog.close(); net.live?.move(id, next); }), button('send-out', ui.out.button, () => sendOut(id, player.name)));
    open();
  }
  function sendOut(id: number, name: string) {
    heading(ui.out.ask, name);
    for (const [cmd, text, note] of [['kick', ui.out.go, ui.out.goNote], ['bar', ui.out.bar, ui.out.barNote]] as const) {
      const row = document.createElement('div'), small = document.createElement('small');
      row.className = 'out-row'; small.textContent = note;
      row.append(button('key out', text, () => { dialog.close(); admin(cmd, id); }), small); dialog.append(row);
    }
    dialog.append(button('key', ui.out.stay, () => dialog.close()));
  }
  /** the class's name (its finds go on from last time), or the next class. A class that already has its own finds is not renamed: another name means another class */
  function classPaper(kind: 'name' | 'open' | 'next') {
    const next = kind === 'next', opening = kind === 'open';
    heading(next ? D.nextTitle : opening ? D.openClass : D.classTitle);
    const form = document.createElement('form'), input = document.createElement('input'), pick = document.createElement('div');
    form.className = 'class-form'; pick.className = 'names';
    input.name = 'class'; input.id = 'class-name'; input.maxLength = CLASS_NAME_MAX * 2; input.placeholder = D.classHint; input.setAttribute('aria-label', D.classTitle); input.autocomplete = 'off';
    if (!next) input.value = klass.name;
    pick.append(...klass.names.filter(n => n !== klass.name || !next).map(n => button('lv', n, () => { input.value = n; })));
    form.append(input, pick, say(next ? D.nextNote : opening ? D.openNote : D.classNote));
    if (next && !klass.name && list().some(r => r.found)) form.append(say(D.nextLost, 'warn'));
    const go = button('key ink', kind === 'name' ? D.classGo : D.nextGo, () => { /* submit */ }); go.type = 'submit'; go.onclick = null;
    form.append(go);
    form.onsubmit = e => {
      e.preventDefault();
      const name = input.value.trim();
      if ([...name].length > CLASS_NAME_MAX) return;
      dialog.close();
      if (next) admin('new', name || undefined); else if (opening) admin('open', name || undefined); else if (name && name !== klass.name) admin('class', name);
    };
    dialog.append(form); open();
    if (matchMedia('(pointer: fine)').matches) input.focus(); else go.focus({ preventScroll: true });
  }
  const named = () => !!klass.name && list().some(r => r.found);
  const shut = () => klass.state === 'closed' || klass.state === 'done';      // nobody can come in (T5-146): entering the desk opens nothing, the button does
  get('.class-name').onclick = () => classPaper(named() ? 'next' : 'name');
  get('.hold').onclick = () => admin(klass.state === 'open' ? 'hold' : 'open');
  get('.open-class').onclick = () => { if (klass.state === 'done') admin('open'); else classPaper('open'); };
  get('.finish').onclick = () => { if (klass.state === 'closed') classPaper('open'); else if (klass.state === 'done') classPaper('next'); else ask(D.finishAsk, '', D.finishNote, D.finish, () => admin('finish')); };
  get('.screen').onclick = () => { window.open(`${location.pathname}?screen=1`, 'sehwa-screen'); };      // the new tab takes this tab's seat token along (sessionStorage), so it asks no PIN
  get('.qr').onclick = () => { heading(ui.joinQr.title); const a = document.createElement('div'); a.className = 'qr-art big'; a.innerHTML = qrSvg(joinUrl()); dialog.append(a); a.insertAdjacentHTML('afterend', joinAddress()); open(); };
  get('.start-all').onclick = () => admin('start');
  get('.pause-all').onclick = () => admin(running().some(r => r.live!.phase === 'playing') ? 'pause' : 'resume');
  get('.level-info').onclick = () => levelHelp(root, net.signal, true);
  root.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b => { b.onclick = () => admin('difficulty', b.dataset.difficulty!); });
  get('.forget').onclick = () => { forgetDevice(); get('.device').textContent = ui.who.forgot; };

  // ---------- one row per room ----------
  /** what the room is doing now, and for how long nothing was solved. No answers in it: the same words the room reads on its own memo */
  function nowText(r: TeamRoom): { text: string; stuck: boolean } {
    const s = board.find(b => b.team === r.team);
    if (!night(r) || r.live!.phase === 'intro') return { text: '', stuck: false };
    if (s?.escapedRank != null) return { text: ui.desk.out, stuck: false };
    const v = skel.length ? memoView(s ?? { team: r.team, solved: [], keys: [] }, skel).now : null;
    const what = v?.kind === 'exit' ? ui.desk.exit : v?.kind === 'row' ? v.row.goal.split(' \u2014 ')[0]! : '';
    const min = r.live!.phase === 'paused' ? 0 : Math.floor((serverNow() - Math.max(since.get(r.team)?.at ?? serverNow(), r.live!.at ?? 0)) / 60000);
    return { text: what && [what, min >= 1 ? label(ui.desk.mins, min) : ''].filter(Boolean).join(' · '), stuck: min >= STUCK_MIN };
  }
  function count() {
    for (const r of list()) {
      const n = board.find(b => b.team === r.team)?.solved.length ?? 0;
      if (!r.live) since.delete(r.team); else if (since.get(r.team)?.n !== n) since.set(r.team, { n, at: serverNow() });
    }
  }
  let form: RoomForm | null = null, sent: (() => boolean) | null = null;
  function edit(team: number) {
    const r = rooms.get(team);
    if (form?.open || !r || r.kept) return;
    form = roomForm({ host: root, signal: net.signal, team, title: ui.room.edit, ok: ui.room.save, name: r.name, level: r.level, levels: true,
      submit: (name, level) => { sent = () => landed(rooms.get(team), name, level); if (sent()) { sent = null; form?.done(); return; } net.send({ t: 'editTeam', team, name, level }); } });
  }
  const drawn = new Map<number, string>(), rows = new Map<number, HTMLElement>();
  function row(r: TeamRoom): HTMLElement {
    const el = document.createElement('article'), s = board.find(b => b.team === r.team), people = members(players, r.team), on = night(r), phase = r.live?.phase;
    el.className = `rm${r.team === only ? ' picked' : ''}`; el.style.setProperty('--c', colorOf(r.team)); el.dataset.team = String(r.team);
    const head = document.createElement('div'), who = document.createElement('div'), got = document.createElement('div'), act = document.createElement('div');
    head.className = 'rm-head'; who.className = 'rm-who'; got.className = 'rm-got'; act.className = 'rm-act';
    const name = button('rm-name', teamName(r.team), () => { if (on) pick(only === r.team ? 0 : r.team); else edit(r.team); }), info = document.createElement('small');
    info.textContent = `${classOf(r.team)} · ${ui[r.level]}${STARS[r.level] ? ` ${'★'.repeat(STARS[r.level]!)}` : ''}`;
    head.append(name, info, button('rm-edit', ui.room.edit, () => edit(r.team)));
    for (const p of people) {
      const b = button('', p.name, () => student(p.id));
      const mark = p.after ? ['after', F.after] : p.state === 'caught' ? ['caught', ui.watchState[2]!] : p.state === 'asleep' ? ['asleep', ui.desk.away] : p.load !== undefined ? ['asleep', D.loading] : null;
      if (mark) { const m = document.createElement('i'); m.className = mark[0]!; m.textContent = mark[1]!; b.append(m); }
      who.append(b);
    }
    const now = document.createElement('p'); now.className = 'now-task'; now.title = ui.desk.now; who.append(now);
    got.innerHTML = `<b class="rm-live"></b><span class="keys" aria-label="${s?.keys.length ?? 0} / ${RULES.KEYS_TO_WIN}">${on ? keyIcons(s?.keys.length ?? 0) : ''}${on && s && canAnswer(s.solved) ? MOON : ''}</span><small>${findsText(r)}</small>`;
    if (!r.live) { if (people.some(p => !p.after && p.state !== 'asleep') && !shut()) act.append(button('key', ui.start, () => admin('start', r.team))); }
    else if (phase === 'lobby') act.append(button('key', F.now, () => admin('start', r.team)));
    else {
      const stop = button('key', phase === 'paused' ? D.resume : D.pause, () => admin(phase === 'paused' ? 'resume' : 'pause', r.team));
      stop.disabled = phase === 'intro';
      act.append(stop, button('key', D.end, () => ask(D.endAsk, teamName(r.team), D.endNote, D.end, () => admin('end', r.team))));
    }
    el.append(head, got, who, act);
    return el;
  }
  function paintRows() {
    const box = get('.room-rows'), all = list().filter(r => !r.kept);
    for (const [t, el] of rows) if (!all.some(r => r.team === t)) { el.remove(); rows.delete(t); drawn.delete(t); }
    all.forEach((r, i) => {
      const s = board.find(b => b.team === r.team);
      const key = JSON.stringify([{ ...r, live: r.live?.phase }, s && [s.keys.length, s.solved.length, s.escapedRank], r.team === only, klass.state, members(players, r.team).map(p => [p.id, p.name, p.after, p.load !== undefined, p.state === 'caught' || p.state === 'asleep' ? p.state : ''])]);
      if (drawn.get(r.team) !== key) { const el = row(r); rows.get(r.team)?.replaceWith(el); rows.set(r.team, el); drawn.set(r.team, key); }      // names are pressed: a row is not rebuilt for nothing
      const el = rows.get(r.team)!;
      if (box.children[i] !== el) box.insertBefore(el, box.children[i] ?? null);
    });
    get('.none').hidden = all.length > 0 || shut();
    const rest = list().filter(r => r.kept), line = get('.resting');
    line.hidden = !rest.length;
    line.innerHTML = `${D.resting} ${rest.map(r => `${badge(r.team)}<small>${findsText(r)}</small>`).join('')}`;
    minutes();
  }
  function minutes() {
    for (const [t, el] of rows) {
      const r = rooms.get(t);
      if (!r) continue;
      const { text, stuck } = nowText(r), live = liveText(r, serverNow()), now = el.querySelector<HTMLElement>('.now-task')!, m = el.querySelector<HTMLElement>('.rm-live')!;
      if (now.textContent !== text) now.textContent = text;
      if (m.textContent !== live) m.textContent = live;
      now.classList.toggle('stuck', stuck);
    }
  }
  // ---------- the map: only while somebody plays ----------
  let map: ReturnType<typeof teacherMap> | null = null;
  function pick(team: number) { only = team; tabs(); map?.draw(); paintRows(); }
  function tabs() {
    const live = running().map(r => r.team), box = get('.team-tabs'), tools = get('.team-tools'), r = rooms.get(only);
    if (only && !live.includes(only)) only = 0;
    box.hidden = live.length < 2 || live.length > TABS_MAX;
    const key = `${live.map(teamName).join('\n')}|${only}`;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.replaceChildren(...[0, ...live].map(t => { const b = button('tab', t ? teamName(t) : ui.allTeams, () => pick(t)); b.setAttribute('aria-pressed', String(t === only)); b.style.setProperty('--color', t ? colorOf(t) : 'var(--ink-soft)'); return b; }));
    }
    // the picked room's difficulty, changed at once even in the night
    tools.hidden = !only || !r;
    const lv = tools.hidden ? '' : `${only}|${r!.level}`;
    if (tools.dataset.key === lv) return;
    tools.dataset.key = lv;
    if (tools.hidden) { tools.replaceChildren(); return; }
    tools.replaceChildren(Object.assign(document.createElement('span'), { textContent: `${teamName(only)} ${ui.difficulty}` }), ...DIFFICULTIES.map(d => {
      const b = button('lv', ui[d], () => { if (d !== r!.level) net.send({ t: 'editTeam', team: r!.team, level: d }); });
      b.setAttribute('aria-pressed', String(d === r!.level)); return b;
    }));
  }
  // ---------- everything ----------
  function render() {
    const live = running(), state = klass.state;
    speaker();
    get('header .stamp').textContent = D.state[state];
    get('.class-name').textContent = klass.name || D.classNone; get('.class-name').classList.toggle('empty', !klass.name);
    get('.attendance').textContent = [label(ui.connected, players.filter(p => p.state !== 'asleep').length), live.length ? label(D.playing, live.length) : ''].filter(Boolean).join(' · ');
    get('header .stamp').classList.toggle('off', shut());
    get('.hold').hidden = shut(); get('.hold').textContent = state === 'open' ? D.hold : D.open;
    get('.finish').hidden = state === 'closed'; get('.finish').textContent = state === 'done' ? D.next : D.finish;
    get('.class-shut').hidden = !shut(); get('.open-class').textContent = state === 'done' ? D.reopen : D.openClass; get('.class-shut p').textContent = state === 'done' ? D.doneDesk : D.closedNote;
    const waiting = list().filter(r => !r.live && !r.kept && members(players, r.team).some(p => !p.after && p.state !== 'asleep')).length;
    get<HTMLButtonElement>('.start-all').disabled = shut() || (!waiting && !members(players, 0).length);
    const stop = get<HTMLButtonElement>('.pause-all'), moving = live.some(r => r.live!.phase === 'playing');
    stop.textContent = !moving && live.some(r => r.live!.phase === 'paused') ? D.resumeAll : D.pauseAll;
    stop.disabled = !live.some(r => r.live!.phase === 'playing' || r.live!.phase === 'paused');
    root.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.difficulty === difficulty)));
    const busy = players.filter(p => p.load !== undefined).length;
    get('.loading').textContent = busy ? label(ui.ready.devices, busy) : '';
    const none = members(players, 0), line = get('.unassigned');
    line.hidden = !none.length;
    const key = JSON.stringify(none.map(p => [p.id, p.name]));
    if (line.dataset.key !== key) { line.dataset.key = key; line.replaceChildren(label(D.unset, none.length), ...none.map(p => button('', p.name, () => student(p.id)))); }
    get('.device').hidden = !remembered();
    get('.join').hidden = live.length > 0; get('.map').hidden = live.length === 0;
    if (live.length) { map ??= teacherMap(get('.map'), welcome.teams, 'playing', () => players, spectator?.watch, () => only); spectator?.prepare(); }
    tabs();
    paintRows();
  }
  const timer = setInterval(() => { minutes(); speaker(); }, 1000);
  net.signal.addEventListener('abort', () => { clearInterval(timer); stopAllScenes(); engine.setShow(''); }, { once: true });
  net.on('klass', render);
  net.on('setup', m => { difficulty = m.difficulty ?? difficulty; if (sent?.()) { sent = null; form?.done(); } alert(''); count(); render(); map?.draw(); });
  net.on('roster', m => { players = m.players; map?.draw(); render(); });
  net.on('board', m => { board = m.teams; count(); render(); });
  net.on('overview', m => map?.update(m));
  net.on('barred', m => {
    const p = get('.barred');
    p.hidden = !m.names.length;
    p.replaceChildren(`${label(ui.out.list, m.names.length)} `, button('', ui.out.free, () => admin('unbar')));      // no names: this screen may be on the TV
  });
  net.on('error', m => { if (form?.open && sent) { sent = null; form.fail(m.code === 'notAllowed' ? ui.room.gone : ui[m.code]); } else alert(ui[m.code]); });
  render();
}
