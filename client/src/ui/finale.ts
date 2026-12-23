// The ending (STORY 5절 B5~B7, 4-1절 아침, T4-3). All of it is paper and a pen - no ranking board:
//   B5 my team gets out: the door opens on the night air (ending.webp) and my team's names are checked off one by one.
//      The ending lines depend on how many notes the team found (lines.ending low / mid / full).
//   B6 the end of the round: one sheet of the chaser's checklist with everyone's name, the escape order in the margin,
//      a small "코코아 ✓" beside the ones who were caught, "다 같이 가자~" first if my team never got out, and the last line.
//   B7 the epilogue: the school's lights go off one by one, "□ 나도 퇴근" ✓, black. Then the 5 second morning (morning.ts) and the credits (credits.ts).
// Nothing here judges anything: the server says who escaped (teamStatus.escapedRank) and when it is over (S end).
import { STYLE_SCORED, type PlayerInfo, type TeamStatus } from '@sehwa/shared/protocol';
import lines from '../../../data/lines.json';
import type { GameAudio } from '../audio/gameAudio';
import { endingMusic } from '../audio/scenes';
import { checkMark, penSound } from './check';
import { creditTeams, rollCredits, type CreditTeam } from './credits';
import { SHEET, epilogueAfterMs } from './sheetTime';
import { ui, label, type RoundNet } from './session';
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
export type Tier = 'low' | 'mid' | 'full';
/** STORY 8절: 0~2 low, 3~6 mid, all notes = full */
export function tierOf(notes: number, max: number): Tier { return notes >= max && max > 0 ? 'full' : notes >= 3 ? 'mid' : 'low'; }

export interface FinaleOpts {
  root: HTMLElement;
  net: RoundNet;
  audio: GameAudio;
  me: number;
  team(): number;
  players(): readonly PlayerInfo[];
  /** how many kinds of notes exist (welcome.memo) */
  notesMax: number;
  /** play the morning cut; call done when its 5 seconds are over */
  morning(buns: boolean, done: () => void): void;
  /** T4-10: B5 is over and the round goes on without my team (not called when the round ends first) */
  afterDoor?(): void;
  /** button on the last card of the credits (solo: back to the first screen) */
  home?(): void;
  signal: AbortSignal;
}

export function createFinale(o: FinaleOpts) {
  const { root, net, audio } = o;
  const caught = new Set<number>();
  let teams: TeamStatus[] = [];
  let layer: HTMLElement | null = null;
  let escapedShown = false, resultsShown = false, doorUntil = 0;
  let cast: CreditTeam[] = [];    // names for the credits, taken when the sheet opens
  let endedAt = 0;                // server time of S end: the epilogue's tune is in step for the whole class, whatever each device showed in between
  const clock = () => net.live?.serverTime() ?? Date.now();
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); if (!o.signal.aborted) fn(); }, ms); timers.add(id); };
  o.signal.addEventListener('abort', () => { timers.forEach(clearTimeout); layer?.remove(); document.body.classList.remove('ending'); }, { once: true });

  const mine = () => teams.find(t => t.team === o.team());
  const notesOf = (t?: TeamStatus) => new Set(t?.notes ?? []).size;
  const markCaught = (ps: readonly PlayerInfo[]) => { for (const p of ps) if (p.state === 'caught') caught.add(p.id); };
  markCaught(o.players());
  net.on('caught', m => { caught.add(m.id); });
  net.on('roster', m => markCaught(m.players));
  net.on('board', m => { teams = m.teams; });
  net.on('teamStatus', ({ status }) => {
    const i = teams.findIndex(t => t.team === status.team);
    if (i >= 0) teams[i] = status; else teams.push(status);
    if (status.team === o.team() && status.escapedRank != null && !escapedShown && !resultsShown) {
      escapedShown = true; later(900, () => door(status));
      // the last team out gets S end in the same tick: B5 still plays to its end before B6 (door: 1.6 s + 0.8 s per name + 3 s lines + 2.5 s hold)
      doorUntil = performance.now() + 900 + 1600 + o.players().filter(p => p.team === o.team()).length * B5_STEP_MS + 3000 + 2500;
    }
  });
  net.on('end', m => {
    teams = m.teams;
    if (resultsShown) return;
    resultsShown = true;
    endedAt = clock();
    later(Math.max(0, doorUntil - performance.now()), () => sheet(m.teams));
  });

  function open(): HTMLElement {
    document.body.classList.add('ending');     // the fullscreen / sound buttons would sit on the paper (phone)
    // the new layer fades in over the old one (never over the last game frame and its HUD), then the old one goes
    const prev = layer;
    if (prev) window.setTimeout(() => prev.remove(), 1300);
    layer = el('section', 'fin');
    layer.setAttribute('aria-live', 'polite');
    root.append(layer);
    requestAnimationFrame(() => layer?.classList.add('on'));
    return layer;
  }
  function backdrop(l: HTMLElement) {
    const img = el('img', 'fin-bg');
    img.src = bg; img.alt = ''; img.draggable = false;
    l.append(img);
  }

  const styled = (p: PlayerInfo) => p.state === 'escaped' && (p.style & STYLE_SCORED) !== 0;

/** One team's block of names. Rows start unchecked; check(i) draws the ✓ of row i (and the pen). */
  function block(t: number, members: readonly PlayerInfo[], rank: number | null) {
    const b = el('div', 'fin-team');
    const head = el('div', 'fin-head');
    head.append(el('span', 'fin-rank', rank != null ? String(rank) : ''), el('span', 'fin-tname', t ? label(ui.teamName, t) : ui.unset));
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

  // ---------- B5: my team gets out ----------
  function door(status: TeamStatus) {
    const l = open();
    l.classList.add('door');
    backdrop(l);
    const mates = o.players().filter(p => p.team === o.team());
    const paper = el('div', 'paper fin-paper fin-small');
    const blk = block(o.team(), mates, status.escapedRank);
    const title = el('h3', 'fin-title', titled(0, blk.count));
    paper.append(title, blk.el);
    l.append(paper);
    const tier = E[tierOf(notesOf(status), o.notesMax)];
    const chaser = el('p', 'fin-line chaser'), students = el('p', 'fin-line students');
    l.append(chaser, students);
    let i = 0;
    const next = () => {
      if (i < blk.count) { blk.check(i++); title.textContent = titled(i, blk.count); penSound(audio); later(B5_STEP_MS, next); return; }
      later(700, () => { chaser.textContent = tier.chaser; chaser.classList.add('show'); });
      later(3000, () => { students.textContent = tier.students; students.classList.add('show'); });
      later(3000 + 2500, () => { if (!resultsShown) o.afterDoor?.(); });
    };
    later(1600, next);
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
    grid.style.setProperty('--n', String(Math.min(blocks.length, 6)));   // phone: one row of up to 6 columns (T5-8)
    const last = el('p', 'fin-last');
    const lastBox = el('span', 'fr-box');
    last.append(lastBox, el('span', 'fr-name', E.checklistLast.replace(/^□\s*/, '')));
    const total = blocks.reduce((n, b) => n + b.count, 0) + 1;
    const title = el('h3', 'fin-title', titled(0, total));
    paper.append(title, grid, last);
    l.append(paper);
    const queue: Array<() => void> = [];
    for (const b of blocks) for (let i = 0; i < b.count; i++) queue.push(() => b.check(i));
    let k = 0;
    const next = () => {
      if (k < queue.length) { queue[k++]!(); title.textContent = titled(k, total); penSound(audio); later(SHEET.stepMs, next); return; }
      later(SHEET.lastMs, () => { lastBox.append(checkMark(true)); title.textContent = titled(total, total); penSound(audio); });
      later(SHEET.lastMs + SHEET.holdMs, () => epilogue(queue.length));
    };
    later(SHEET.firstMs, next);
  }

  // ---------- B7: epilogue, then the morning ----------
  function epilogue(names = 0) {
    endingMusic(endedAt ? endedAt + epilogueAfterMs(names) : clock());
    const l = open();
    l.classList.add('epilogue');
    // the school from outside: the corridor lights go off one by one (the picture dims), she takes her bag, then the office window goes dark
    const night = el('div', 'fin-night');
    const img = el('img');
    img.src = nightBg; img.alt = ''; img.draggable = false;
    night.append(img, el('i', 'fin-spill'), el('i', 'fin-win'));
    const strip = el('p', 'fin-strip');
    const box = el('span', 'fr-box');
    strip.append(box, el('span', 'fr-name', E.epilogue.replace(/^□\s*/, '')));
    l.append(night, strip);
    [600, 1500, 2400].forEach((ms, i) => later(ms, () => { audio.sample('switch-off', undefined, { db: -6 }); night.dataset.off = String(i + 1); }));
    later(3200, () => audio.sample('fabric', undefined, { db: -6 }));
    later(4300, () => { audio.sample('switch-off', undefined, { db: -4 }); night.dataset.off = '4'; });
    later(5300, () => { strip.classList.add('show'); });
    later(6500, () => { box.append(checkMark(true)); penSound(audio); });
    later(8600, () => l.classList.add('out'));      // to black (the layer itself stays black: no flash of the game below)
    later(9800, () => {
      l.remove(); layer = null;
      const buns = notesOf(mine()) >= MORNING_MIN_NOTES;
      o.morning(buns, () => later(300, credits));
    });
  }

  /** T5-98: the roll over what used to stay black */
  function credits() { const l = open(); l.classList.add('epilogue'); rollCredits(l, cast.length ? cast : creditTeams(teams, o.players()), o.signal, o.home?.bind(o)); }

  return {
    /** the door scene has started or the round is over: a tab that comes back after escaping must not start it (T4-10) */
    get shown() { return escapedShown || resultsShown; },
    /** this tab came back after my team got out: no B5 */
    skipDoor() { escapedShown = true; },
    /** ?debug=1 / captures: show the screens with fake data */
    debug: { door, sheet, epilogue, credits, setTeams(t: TeamStatus[]) { teams = t; }, caught },
  };
}

