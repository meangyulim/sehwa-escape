// The ending (STORY 5절 B5~B7, 4-1절 아침, T4-3). All of it is paper and a pen - no ranking board:
//   B5 my team gets out: the door opens on the night air (ending.webp) and my team's names are checked off one by one.
//      The ending depends on what the team found out (shared/story.ts endingTier): out / noticed / answered (T5-102, texts in data/story.json).
//      Whoever answered draws the ✓ on the crescent moon's line - the last one in the school goes home with them.
//      Then that night in eight pictures, in the order it happened (recap.ts, T5-106): each team solved it in another order. The last team out (the class is
//      already on the checklist) and whoever never got out see them right before the credits instead: every device sees them once.
//   B6 the end of the round: one sheet of the chaser's checklist with everyone's name, the escape order in the margin,
//      a small "코코아 ✓" beside the ones who were caught, "다 같이 가자~" first if my team never got out, and the last line.
//   B7 the epilogue: the school's lights go off one by one, "□ 나도 퇴근" ✓, black. Then the 5 second morning (morning.ts) and the credits (credits.ts).
// Nothing here judges anything: the server says who escaped (teamStatus.escapedRank) and when it is over (S end).
import { RULES } from '@sehwa/shared/constants';
import { STYLE_SCORED, type PlayerInfo, type TeamStatus } from '@sehwa/shared/protocol';
import { endingTier } from '@sehwa/shared/story';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import type { GameAudio } from '../audio/gameAudio';
import { endingMusic } from '../audio/scenes';
import { appear, preload, whenReady } from './appear';
import { checkMark, penSound } from './check';
import { creditTeams, rollCredits, type CreditAct, type CreditTeam } from './credits';
import { mark, storyImage } from './notebook';
import { onPress } from './press';
import { playRecap } from './recap';
import { scenes, type Scene } from './storyScenes';
import { SHEET, epilogueAfterMs } from './sheetTime';
import { rooms, solo, teamCall, teamName, ui, type RoundNet } from './session';
import { findsText } from './teamBoard';
import type { DollId } from '../art/teacherDoll';
import './finale.css';

const E = lines.ending;
/** the title's "(n/N)" counts the boxes actually drawn on the sheet (T5-55) */
const titled = (n: number, total: number) => E.checklistTitle.replace(/\d+\s*\/\s*\d+/, `${n}/${total}`);
/** 'cocoaMark' is not in data/lines.json yet (asked of the 총괄): until then only the ✓ is drawn */
const COCOA = (E as { cocoaMark?: string }).cocoaMark ?? '';
const B5_STEP_MS = 800;         // between two ✓ at the door (fewer names, calmer)
const MORNING_MIN_NOTES = 3;    // STORY 4-1: buns on the desks from this many notes
const bg = `${import.meta.env.BASE_URL}img/ending.webp`;
const nightBg = `${import.meta.env.BASE_URL}img/title.webp`;   // B7: the same school as the title screen, its lights going off

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
interface Say { who: string; text: string }
/** one spoken line of an ending stays this long; the moon's line waits this long for a finger before the pen does it by itself */
const SAY_MS = 2700, TAP_MS = 9000;
/** the last picture (T5-127): what is behind it goes dark first, then the picture rises for about 2 s, its line comes after it, and it goes away as gently.
 *  hold = from the moment it starts to rise (finale.css .fin-photo), wait = at most this long for the file */
const PHOTO = { dark: 900, wait: 2500, hold: 7200, out: 1000 } as const;
/** the scene the answer at the door shows */
const LAST = story.diary.find(q => q.from === 'answer')!.id;
const EPI_MS = { photo: 5000, out: 8600, black: 1200 } as const;

export interface FinaleOpts {
  root: HTMLElement;
  net: RoundNet;
  audio: GameAudio;
  me: number;
  team(): number;
  players(): readonly PlayerInfo[];
  /** every team has a school and a chaser of its own (T5-104): what the other teams answered is another night */
  separate: boolean;
  /** play the morning cut; call done when its 5 seconds are over */
  morning(buns: boolean, done: () => void): void;
  /** T4-10: B5 is over and the round goes on without my team (not called when the round ends first) */
  afterDoor?(): void;
  /** buttons on the last card of the credits (solo: play again) */
  acts?: readonly CreditAct[];
  /** a free class (T5-143): no order of teams, how long it took instead; and the credits can be skipped, since the next game waits behind them */
  free?: boolean;
  /** 이 학생이 찾은 숨은 선생님들(T5-130): 크레딧 끝에서 손을 흔든다 */
  friends?(): readonly DollId[];
  signal: AbortSignal;
}

export function createFinale(o: FinaleOpts) {
  const { root, net, audio } = o;
  const caught = new Set<number>();
  let teams: TeamStatus[] = [];
  let layer: HTMLElement | null = null;
  let escapedShown = false, resultsShown = false, doorOpen = false, afterDoors: (() => void) | null = null;
  let cast: CreditTeam[] = [];    // names for the credits, taken when the sheet opens
  let nightSeen = false;          // that night's pictures have passed on this device
  let skipped = false, jump = () => {}, skip: HTMLButtonElement | null = null;      // T5-143: straight to the last card
  let dimAt = 0;                  // when this layer began to go dark for the last picture (0 = it has not)
  let endedAt = 0;                // server time of S end: the epilogue's tune is in step for the whole class, whatever each device showed in between
  const clock = () => net.live?.serverTime() ?? Date.now();
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); if (!o.signal.aborted) fn(); }, ms); timers.add(id); };
  o.signal.addEventListener('abort', () => { timers.forEach(clearTimeout); layer?.remove(); skip?.remove(); document.body.classList.remove('ending'); }, { once: true });

  const mine = () => teams.find(t => t.team === o.team());
  const notesOf = (t?: TeamStatus) => new Set(t?.notes ?? []).size;
  const markCaught = (ps: readonly PlayerInfo[]) => { for (const p of ps) if (p.state === 'caught') caught.add(p.id); };
  markCaught(o.players());
  net.on('caught', m => { caught.add(m.id); });
  net.on('roster', m => markCaught(m.players));
  /** the door can open from now on: have its pictures here before they are needed (a phone used to show white paper first) */
  let fetched = false;
  const fetchPictures = (t?: TeamStatus) => {
    if (fetched || !t || t.keys.length < RULES.KEYS_TO_WIN) return;
    fetched = true; preload([bg, storyImage('d8'), ...nightOf(t).flatMap(s => (s.art ? [storyImage(s.art)] : []))]);
  };
  net.on('board', m => { teams = m.teams; fetchPictures(mine()); });
  net.on('teamStatus', ({ status }) => {
    if (status.team === o.team()) fetchPictures(status);
    const i = teams.findIndex(t => t.team === status.team);
    if (i >= 0) teams[i] = status; else teams.push(status);
    if (status.team === o.team() && status.escapedRank != null && !escapedShown && !resultsShown) {
      escapedShown = true; doorOpen = true;      // the last team out gets S end in the same tick: B5 still plays to its end before B6 (doorDone)
      later(900, () => door(status));
    }
  });
  net.on('end', m => {
    teams = m.teams; preload([bg, nightBg]);
    if (resultsShown) return;
    resultsShown = true;
    endedAt = clock();
    // alone nobody else has to be in step: the closing tune counts from when the sheet really opens
    if (doorOpen) afterDoors = () => { if (solo) endedAt = clock(); sheet(m.teams); }; else later(0, () => sheet(m.teams));
  });

  function open(): HTMLElement {
    document.body.classList.add('ending');     // the fullscreen / sound buttons would sit on the paper (phone)
    // the new layer fades in over the old one (never over the last game frame and its HUD), then the old one goes
    const prev = layer;
    if (prev) window.setTimeout(() => prev.remove(), 1300);
    layer = el('section', 'fin');
    layer.setAttribute('aria-live', 'polite');
    root.append(layer); dimAt = 0;
    appear(layer);
    return layer;
  }
  function backdrop(l: HTMLElement) {
    const img = el('img', 'fin-bg');
    img.src = bg; img.alt = ''; img.draggable = false;
    l.append(img); whenReady(img, 5000, () => appear(img, 'in'));
  }

  const styled = (p: PlayerInfo) => p.state === 'escaped' && (p.style & STYLE_SCORED) !== 0;

/** One team's block of names. Rows start unchecked; check(i) draws the ✓ of row i (and the pen). */
  function block(t: number, members: readonly PlayerInfo[], rank: number | null) {
    const b = el('div', 'fin-team');
    const head = el('div', 'fin-head');
    head.append(el('span', 'fin-rank', rank != null && !o.free ? String(rank) : ''), el('span', 'fin-tname', t ? teamName(t) : ui.unset));
    const stars = teams.find(q => q.team === t)?.stars;
    if (stars) head.append(el('span', 'fin-stars', '\u2605'.repeat(stars)));      // got out at a harder difficulty (T5-105)
    const took = o.free ? teams.find(q => q.team === t)?.outS : undefined;
    if (took !== undefined) head.append(el('small', 'fin-took', ui.free.time.replace('{m}', String(Math.floor(took / 60))).replace('{s}', String(Math.floor(took % 60)))));
    const ul = el('ul', 'fin-names');
    const boxes: HTMLElement[] = [];
    for (const p of members) {
      const li = el('li');
      const box = el('span', 'fr-box');
      boxes.push(box);
      li.append(box, el('span', 'fr-name', p.name));
      if (caught.has(p.id) && COCOA) { const c = el('small', 'fr-cocoa', COCOA); c.append(checkMark(false)); li.append(c); }   // "코코아 ✓" (STORY B5)
      if (styled(p)) li.append(el('small', 'fr-star', '\u2605'));     // kept the look all the way out (GDD 4-2)
      ul.append(li);
    }
    if (members.length > 0 && members.every(styled)) head.append(el('span', 'fr-title', lines.style.titleAllStyled));
    b.append(head, ul);
    return { el: b, count: boxes.length, check(i: number) { boxes[i]?.append(checkMark(true)); } };
  }

  /** what this team found out, hour by hour (without the notebook's first page) */
  /** plus the scenes this room found in its earlier games (T5-143); the last picture only on the night that ends with it */
  const nightOf = (t?: TeamStatus) => scenes({ solved: t?.solved ?? [], answered: !!t?.answered, noteOf: () => undefined, before: () => (rooms.get(t?.team ?? 0)?.found?.s ?? []).filter(id => id !== LAST) }).slice(1);

  // ---------- B5: my team gets out ----------
  function door(status: TeamStatus) {
    const l = open();
    l.classList.add('door');
    backdrop(l);
    const mates = o.players().filter(p => p.team === o.team());
    const tier = endingTier(status.solved, status.answered);
    const chaser = el('p', 'fin-line chaser'), students = el('p', 'fin-line students');
    l.append(chaser, students);
    /** the lines one after another; the speaker's own line changes, the other's stays */
    const talk = (ls: readonly Say[], done: () => void) => ls.reduceRight<() => void>((then, s) => () => {
      const at = s.who === 'chaser' ? chaser : students;
      at.classList.remove('show'); later(at.textContent ? 260 : 0, () => { at.textContent = s.text; appear(at, 'show'); });
      later(SAY_MS, then);
    }, done)();
    const hush = () => { for (const p of [chaser, students]) p.classList.remove('show'); };
    const doorDone = () => { doorOpen = false; if (afterDoors) afterDoors(); else o.afterDoor?.(); };
    /** the pictures in between; the last team out (the class is already on the checklist) goes straight on and sees them before the credits. Alone nobody waits */
    const recap = (list: readonly Scene[], then: () => void) => { const stop = () => !!afterDoors && !solo; if (stop()) then(); else playRecap({ layer: l, audio, signal: o.signal, scenes: list, stop, done: whole => { nightSeen = whole; then(); } }); };
    const nights = nightOf(status);
    const paper = el('div', 'paper fin-paper fin-small');
    const blk = block(o.team(), mates, status.escapedRank), moon = moonRow();
    const total = blk.count + 1, title = el('h3', 'fin-title', titled(0, total));
    paper.append(title, blk.el, moon.el);
    const names = (then: () => void) => {
      l.append(paper);
      let i = 0;
      const next = () => { if (i < blk.count) { blk.check(i++); title.textContent = titled(i, total); penSound(audio); later(B5_STEP_MS, next); return; } then(); };
      later(tier === 'full' ? 900 : 1600, next);
    };
    if (tier !== 'full') { names(() => later(700, () => talk(story.endings[tier].lines, () => later(700, () => recap(nights, doorDone))))); return; }
    // she stops, comes over, and this time nobody runs
    const T = story.endings.full, again = !o.separate && teams.some(t => t.team !== o.team() && t.answered);      // she says 'the first' only to the first (T5-103)
    talk(T.before.map((s, i) => (again && i === 1 ? { ...s, text: T.again } : s)), () => { hush(); names(() => {
      let drawn = false;
      const draw = () => { if (drawn) return; drawn = true; tip.remove(); moon.check(); title.textContent = titled(total, total); penSound(audio); later(1500, () => talk(T.after, () => { hush(); later(400, () => { dim(l); recap(nights.slice(0, -1), () => photo(l, doorDone)); }); })); };
      const tip = el('p', 'fin-tap', T.tap);
      moon.el.classList.add('tap'); moon.el.setAttribute('role', 'button'); moon.el.tabIndex = 0; onPress(moon.el, draw);
      paper.append(tip); later(TAP_MS, draw);
    }); });
  }
  /** the last box of tonight's list: a crescent moon instead of a name */
  function moonRow(by = '') {
    const p = el('p', 'fin-moon'), box = el('span', 'fr-box'), name = el('span', 'fr-name');
    name.append(mark('moon'), ` ${story.moonRow}`);
    p.append(box, name);
    if (by) p.append(el('small', 'fr-cocoa', by));
    return { el: p, check() { box.append(checkMark(true)); } };
  }
  /** what is behind the last picture goes dark; how long until it is dark (ms) */
  function dim(l: HTMLElement): number {
    if (!dimAt) { dimAt = performance.now(); const v = el('div', 'fin-dim'); l.append(v); appear(v); l.classList.add('dark'); }
    return Math.max(0, dimAt + PHOTO.dark - performance.now());
  }
  /** the last page of the picture diary: the row at the door has no gap any more */
  function photo(l: HTMLElement, done: () => void) {
    const d = story.diary.find(q => q.from === 'answer')!;
    const f = el('figure', 'fin-photo'), im = el('img');
    im.src = storyImage(d.id); im.alt = d.done ?? d.text; im.draggable = false;
    f.append(im, el('figcaption', undefined, d.done ?? '')); l.append(f);
    later(dim(l), () => whenReady(im, PHOTO.wait, () => {
      appear(f);
      later(PHOTO.hold, () => { f.classList.add('off'); later(PHOTO.out, done); });
    }));
  }

  // ---------- B6: the checklist ----------
  function sheet(final: TeamStatus[], ps?: readonly PlayerInfo[]) {
    const me = final.find(t => t.team === o.team());
    const got = me?.escapedRank != null;
    const players = ps ?? o.players();
    markCaught(players);
    cast = creditTeams(final, players);
    const order = [...new Set([...final.map(t => t.team), ...players.map(p => p.team)])]
      .sort((a, b) => {
        const ra = final.find(t => t.team === a)?.escapedRank ?? Infinity, rb = final.find(t => t.team === b)?.escapedRank ?? Infinity;
        return ra - rb || (a || 99) - (b || 99);
      });
    const l = open();
    l.classList.add('sheet');
    backdrop(l);
    const run = () => list(l, order, final, players);
    if (got) { l.classList.remove('door'); run(); return; }
    // my team never got out: the chaser opens the door and takes everyone along (ending.timeout)
    l.classList.add('door');
    const say = el('p', 'fin-line chaser show', E.timeout.chaser);
    l.append(say);
    later(3600, () => { say.remove(); l.classList.remove('door'); run(); });
  }

  function list(l: HTMLElement, order: number[], final: TeamStatus[], players: readonly PlayerInfo[]) {
    for (const e of Array.from(l.querySelectorAll('.fin-paper, .fin-line'))) e.remove();
    const paper = el('div', 'paper fin-paper fin-sheet');
    const grid = el('div', 'fin-grid');
    const blocks = order.map(t => block(t, players.filter(p => p.team === t), final.find(x => x.team === t)?.escapedRank ?? null)).filter(b => b.count > 0);
    for (const b of blocks) grid.append(b.el);
    if (blocks.length <= 2) paper.classList.add('few');
    grid.style.setProperty('--n', String(blocks.length > 6 ? 5 : Math.min(blocks.length, 6)));   // phone: one row of up to 6 columns (T5-8); seven to ten teams = two rows of five (T5-105)
    paper.classList.toggle('many', blocks.length > 6);
    const last = el('p', 'fin-last');
    const lastBox = el('span', 'fr-box');
    last.append(lastBox, el('span', 'fr-name', E.checklistLast.replace(/^□\s*/, '')));
    // the moon's box counts too: with nobody's answer the sheet stays one short until she fills it herself (B7)
    const kind = final.some(t => t.answered), moon = moonRow(kind ? story.moonBy.replace('{team}', () => final.filter(t => t.answered).map(t => t.team).sort((a, b) => a - b).map(teamCall).join('·')) : '');
    const total = blocks.reduce((n, b) => n + b.count, 0) + 2;
    const title = el('h3', 'fin-title', titled(0, total));
    paper.append(title, grid, last, moon.el);
    l.append(paper);
    const queue: Array<() => void> = [];
    for (const b of blocks) for (let i = 0; i < b.count; i++) queue.push(() => b.check(i));
    let k = 0;
    const next = () => {
      if (k < queue.length) { queue[k++]!(); title.textContent = titled(k, total); penSound(audio); later(SHEET.stepMs, next); return; }
      later(SHEET.lastMs, () => { lastBox.append(checkMark(true)); title.textContent = titled(total - 1, total); penSound(audio); });
      if (kind) later(SHEET.lastMs + 1100, () => { moon.check(); title.textContent = titled(total, total); penSound(audio); });
      later(SHEET.lastMs + SHEET.holdMs, () => epilogue(queue.length));
    };
    later(SHEET.firstMs, next);
  }

  // ---------- B7: epilogue, then the morning ----------
  function epilogue(names = 0) {
    endingMusic(endedAt ? endedAt + epilogueAfterMs(names) : clock());
    const l = open();
    if (o.free) offerSkip();
    l.classList.add('epilogue');
    // the school from outside: the corridor lights go off one by one (the picture dims), she takes her bag, then the office window goes dark
    const night = el('div', 'fin-night');
    const img = el('img');
    img.src = nightBg; img.alt = ''; img.draggable = false;
    night.append(img, el('i', 'fin-spill'), el('i', 'fin-win'));
    const strip = el('p', 'fin-strip');
    const box = el('span', 'fr-box');
    const name = el('span', 'fr-name'); name.append(mark('moon'), ` ${E.epilogue.replace(/^□\s*/, '')}`);
    strip.append(box, name);
    l.append(night, strip);
    [600, 1500, 2400].forEach((ms, i) => later(ms, () => { audio.sample('switch-off', undefined, { db: -6 }); night.dataset.off = String(i + 1); }));
    later(3200, () => audio.sample('fabric', undefined, { db: -6 }));
    later(4300, () => { audio.sample('switch-off', undefined, { db: -4 }); night.dataset.off = '4'; });
    // somebody answered: her line was already drawn by students, so the night ends on the picture of everyone leaving together
    // (my own team has just seen that picture at the door: for them the line simply shows, already checked)
    const theirs = !o.separate && teams.some(t => t.answered) && !mine()?.answered;
    if (theirs) later(EPI_MS.photo, () => photo(l, leave));
    else if (mine()?.answered) { box.append(checkMark(false)); later(5300, () => { strip.classList.add('show'); }); }
    else {
      later(5300, () => { strip.classList.add('show'); });
      later(6500, () => { box.append(checkMark(true)); penSound(audio); });
    }
    if (!theirs) later(EPI_MS.out, leave);
    function leave() {
      l.classList.add('out');      // to black (the layer itself stays black: no flash of the game below)
      later(EPI_MS.black, morning);
    }
    function morning() {
      l.remove(); layer = null;
      const buns = notesOf(mine()) >= MORNING_MIN_NOTES;
      o.morning(buns, () => later(300, () => {
        if (skipped) return;
        const list = nightOf(mine());
        if (nightSeen || !list.some(s => s.art)) { credits(); return; }
        const n = open(); n.classList.add('epilogue');
        playRecap({ layer: n, audio, signal: o.signal, scenes: list, stop: () => skipped, done: () => credits() });
      }));
    }
  }

  /** T5-143: from here on a small button leads straight to the last card, where the next game is chosen */
  function offerSkip() {
    skip = el('button', 'fin-skip', ui.free.skip); skip.type = 'button';
    onPress(skip, () => {
      const rolling = layer?.classList.contains('credits');
      skipped = true; skip?.remove(); skip = null;
      if (!rolling) { timers.forEach(clearTimeout); timers.clear(); credits(true); }
      jump();
    });
    root.append(skip);
  }
  /** T5-98: the roll over what used to stay black */
  function credits(now = false) { if (skipped && !now) return; const l = open(); l.classList.add('epilogue'); jump = rollCredits(l, cast.length ? cast : creditTeams(teams, o.players()), o.signal, o.acts, mine() ? nightOf(mine()) : [], o.friends?.(), () => { skip?.remove(); skip = null; audio.sample('xylo', undefined, { db: -8 }); }, o.free ? findsText(rooms.get(o.team())) : ''); }

  return {
    /** the door scene has started or the round is over: a tab that comes back after escaping must not start it (T4-10) */
    get shown() { return escapedShown || resultsShown; },
    /** this tab came back after my team got out: no B5 */
    skipDoor() { escapedShown = true; },
    /** ?debug=1 / captures: show the screens with fake data */
    debug: { door, sheet, epilogue, credits, setTeams(t: TeamStatus[]) { teams = t; }, caught },
  };
}

