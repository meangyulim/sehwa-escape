// The picture for the classroom TV during a free class (T5-143, ?screen=1): what the class has found together. Eight pictures of that night, the
// hidden teachers, how each room is doing, and one line for whoever finds the last one. It shows no student names, no positions and no buttons;
// the server sends it an empty roster (hall.ts addScreen). It never says how to get the last picture, nor that a game can end in more than one way.
// Drawn on a fixed 1920 x 1080 sheet that is scaled to the window, so it looks the same on every projector.
import { SCENES } from '@sehwa/shared/story';
import { RULES } from '@sehwa/shared/constants';
import type { News, TeamRoom, TeamStatus } from '@sehwa/shared/protocol';
import story from '../../../data/story.json';
import { colorOf, esc, klass, label, rooms, teamName, ui, type RoundNet } from './session';
import { TEACHERS, teacherImage, teacherText } from './teacherList';
import { liveText } from './teamBoard';
import { storyImage } from './notebook';
import { joinUrl, qrSvg, typedUrl } from './qr';
import { doneText, hints, newsText, pages, PER_PAGE, timesLeft } from './frontText';
import { engine } from '../audio/engine';
import { RANK, oneVoice } from '../audio/oneVoice';
import { classroom, stopAllScenes } from '../audio/scenes';
import './frontScreen.css';

const S = ui.free.screen;
const W = 1920, H = 1080;
/** the room list turns, a fresh find glows, nothing new for this long = small hints instead of the news (ms) */
const PAGE_MS = 8000, FRESH_MS = 7000, QUIET_MS = 75_000, HINT_MS = 12_000;
/** more stamps than this on one picture: '+n' */
const STAMPS = 6;
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3a9.5 9.5 0 1 0 6 13A8 8 0 0 1 15 3z"/></svg>';
const time = new Map(story.diary.map(d => [d.id, d.time]));
/** One short sound for what a room has just done. ch: these belong to a student's own device otherwise, and were never heard here (T5-145) */
function newsSound(kind: News['kind']): void {
  if (kind === 'start') engine.playSoon('bell', { db: -8 });
  else if (kind === 'home') engine.playSoon('freed', { ch: 'both' });
  else if (kind === 'moon') [1, 1.26, 1.5].forEach((rate, i) => { engine.playSoon('xylo', { ch: 'both', db: -4, rate, delay: i * .16 }); });
  else engine.playSoon('xylo', { ch: 'both', db: -6 });
}
const fill = (text: string, n: number, max: number) => label(text, n).replace('{max}', String(max));

export function showScreen(root: HTMLElement, net: RoundNet) {
  let board: TeamStatus[] = [], news: News | null = null, page = 0, turnedAt = performance.now(), first = true, named = klass.name;
  const serverNow = () => net.live?.serverTime() ?? Date.now();
  engine.setClock(() => net.live?.serverTime() ?? null);
  // This is the picture for whoever only watches: it sounds until it is switched off, and keeps quiet while the desk on the same computer follows somebody (T5-145)
  engine.setShow('front');
  net.signal.addEventListener('abort', engine.onChange(oneVoice(() => engine.running_ && engine.teacherOn && !document.hidden ? RANK.front : 0, on => { engine.setQuiet(on); }, net.signal)), { once: true });
  const known = new Set<string>(), freshAt = new Map<string, number>();      // 'd1', 'chem': found by the class; and 'd1:3' = that room's stamp on it
  root.innerHTML = `<div class="front"><div class="fs">
    <header><div class="fs-name"><h1>${ui.title}</h1><p></p></div><div class="fs-join"><div class="fs-way"><span></span><strong>${esc(typedUrl(joinUrl()))}</strong></div><div class="fs-qr">${qrSvg(joinUrl())}</div></div></header>
    <section class="fs-sheet fs-night"><h2>${S.night} <small></small></h2><div class="fs-grid"></div></section>
    <section class="fs-sheet fs-who"><h2>${S.teachers} <small></small></h2><div class="fs-people"></div></section>
    <section class="fs-rooms"></section>
    <div class="fs-news" role="status"><b></b><span></span><u></u></div>
    <p class="fs-tap" hidden>${S.tap}</p></div></div>`;
  const get = (s: string) => root.querySelector<HTMLElement>(s)!;
  const sheet = get('.fs'), put = (el: HTMLElement, html: string) => { if (el.dataset.key !== html) { el.dataset.key = html; el.innerHTML = html; } };

  const fit = () => { sheet.style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  fit(); addEventListener('resize', fit, { signal: net.signal });
  // the two round buttons (full screen, sound) are for the teacher's mouse, not for the class to look at
  let still = 0;
  const wake = () => { clearTimeout(still); document.documentElement.classList.remove('front-still'); still = window.setTimeout(() => document.documentElement.classList.add('front-still'), 4000); };
  wake(); addEventListener('pointermove', wake, { signal: net.signal });
  const awake = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').catch(() => undefined); };
  awake(); document.addEventListener('visibilitychange', awake, { signal: net.signal });

  const list = () => [...rooms.values()].sort((a, b) => a.team - b.team);
  /** the rooms that found it, by their number */
  const by = (id: string) => list().filter(r => r.found?.s.includes(id) || r.found?.t.includes(id)).map(r => r.team);
  const glows = (key: string) => performance.now() - (freshAt.get(key) ?? -FRESH_MS) < FRESH_MS;
  const stamps = (id: string, teams: number[]) => `<span class="fs-st">${teams.slice(-STAMPS).map(t => `<i class="${glows(`${id}:${t}`) ? 'new' : ''}" style="--c:${colorOf(t)}"></i>`).join('')}${teams.length > STAMPS ? `<em>+${teams.length - STAMPS}</em>` : ''}</span>`;
  /** what is new since the last look: it glows for a while. On the first look nothing is new */
  function notice() {
    const now = performance.now();
    for (const r of list()) for (const id of [...(r.found?.s ?? []), ...(r.found?.t ?? [])]) for (const key of [id, `${id}:${r.team}`]) if (!known.has(key)) { known.add(key); if (!first) freshAt.set(key, now); }
    first = false;
  }
  function card(r: TeamRoom): string {
    const keys = board.find(b => b.team === r.team)?.keys.length ?? 0, on = !!r.live && r.live.phase !== 'lobby';
    const state = klass.state === 'done' ? '' : r.live ? liveText(r, serverNow()).replace(/^.* · /, '') : r.kept ? S.resting : S.waiting;
    const part = (name: string, n: number, max: number) => `<span>${name} <em>${n}/${max}</em></span>`;
    return `<div class="fs-room${r.kept ? ' kept' : ''}" style="--c:${colorOf(r.team)}"><p><b>${esc(teamName(r.team))}</b><i>${state}</i></p><div>${part(S.scene, r.found?.s.length ?? 0, SCENES.length)}${part(S.teacher, r.found?.t.length ?? 0, TEACHERS.length)}${on ? part(S.key, keys, RULES.KEYS_TO_WIN) : ''}</div></div>`;
  }
  let shown = -1;      // which page of rooms is up; a turned page slides in
  function drawRooms() {
    const all = pages([...list()].sort((a, b) => Number(!!a.kept) - Number(!!b.kept) || a.team - b.team)), now = performance.now();
    if (all.length > 1 && now - turnedAt > PAGE_MS) { page++; turnedAt = now; }
    page = all.length ? page % all.length : 0;
    const cards = all[page] ?? [], empty = PER_PAGE - cards.length, moon = list().filter(r => r.found?.moon), name = moon.length ? teamName(moon.at(-1)!.team) : '';
    const box = get('.fs-rooms');
    put(box, cards.map(card).join('')
      + (empty && all.length < 2 && klass.state !== 'done' ? `<div class="fs-room ghost" style="grid-column:span ${empty}">${S.ghost}</div>` : empty ? `<i style="grid-column:span ${empty}"></i>` : '')
      + `<div class="fs-moon${name ? ' on' : ''}">${MOON}<p>${S.moon}<u>${esc(name)}</u>${moon.length > 1 ? `<small>${label(S.more, moon.length - 1)}</small>` : ''}</p></div>`
      + (all.length > 1 ? `<nav>${all.map((_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('')}</nav>` : ''));
    if (shown !== page) { shown = page; box.classList.remove('turn'); void box.offsetWidth; box.classList.add('turn'); }
  }
  function drawNews() {
    const found = SCENES.filter(([id]) => by(id).length).map(([id]) => id), people = TEACHERS.filter(id => by(id).length), done = klass.state === 'done';
    const left = SCENES.filter(([id]) => !found.includes(id)).map(([id]) => ({ id, time: time.get(id)! }));
    const quiet = !news || serverNow() - news.at > QUIET_MS, ways = hints(left, TEACHERS.length - people.length);
    const [tag, text] = done ? [S.sofar, doneText(found.length, people.map(id => teacherText(id).name))]
      : quiet ? [S.hint, ways[Math.floor(performance.now() / HINT_MS) % ways.length]!] : [S.now, newsText(news!, time)];
    const bar = get('.fs-news'), b = bar.querySelector('b')!, line = bar.querySelector('span')!, u = bar.querySelector('u')!, rest = done ? timesLeft(left, true) : quiet ? '' : timesLeft(left, false);
    if (b.textContent !== tag) b.textContent = tag;
    if (line.textContent !== text) { line.textContent = text; line.classList.remove('in'); void line.offsetWidth; line.classList.add('in'); }
    if (u.textContent !== rest) u.textContent = rest;
  }
  function draw() {
    const done = klass.state === 'done', scenes = SCENES.filter(([id]) => by(id).length).length, people = TEACHERS.filter(id => by(id).length);
    sheet.classList.toggle('done', done);
    put(get('header p'), [klass.name ? esc(klass.name) : '', done ? S.foundDone : S.found].filter(Boolean).join(' · '));
    const [a, b] = S.join[klass.state] as [string, string];
    put(get('.fs-join span'), `${a} <b>${b}</b>`);
    put(get('.fs-night small'), fill(S.scenes, scenes, SCENES.length));
    put(get('.fs-who small'), fill(S.people, people.length, TEACHERS.length));
    put(get('.fs-grid'), SCENES.map(([id]) => {
      const teams = by(id), on = teams.length > 0;
      return `<div class="fs-f${on ? ' on' : ''}${id === 'd8' ? ' last' : ''}${glows(id) ? ' new' : ''}"><div>${on ? `<i style="background-image:url(${storyImage(id)})"></i>${stamps(id, teams)}` : '<b>?</b>'}</div><p>${time.get(id)}</p></div>`;
    }).join(''));
    put(get('.fs-people'), TEACHERS.map(id => {
      const teams = by(id), on = teams.length > 0;
      return `<div class="fs-d${on ? ' on' : ''}${glows(id) ? ' new' : ''}"><div><img src="${on ? teacherImage(id) : teacherImage(`sil-${id}`)}" alt="">${on ? stamps(id, teams) : ''}</div><p>${on ? teacherText(id).name : S.somewhere}</p></div>`;
    }).join(''));
    drawRooms(); drawNews();
    classroom(list().some(r => r.live && r.live.phase !== 'lobby' && r.live.phase !== 'ended'), serverNow());
    get('.fs-tap').hidden = engine.running_ || !engine.teacherOn;
  }
  const timer = setInterval(() => { draw(); }, 1000);
  net.signal.addEventListener('abort', () => { clearInterval(timer); clearTimeout(still); stopAllScenes(); engine.setShow(''); }, { once: true });
  net.on('setup', () => { notice(); draw(); });
  net.on('klass', m => { if (m.name !== named) { named = m.name; first = true; freshAt.clear(); } draw(); });      // another class's finds come back: old ones do not glow
  net.on('board', m => { board = m.teams; draw(); });
  net.on('news', m => {
    news = m.news;
    if (serverNow() - m.news.at < 5000) newsSound(m.news.kind);
    draw();
  });
  notice(); draw();
}
