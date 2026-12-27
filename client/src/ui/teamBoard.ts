// Team card board (GDD 3-1, P-26): one paper tag per team, 3 columns x 2 rows on a landscape screen.
// Shared by the student waiting screen (whole card = one button) and the teacher screen (member names = buttons).
// Pure DOM, drawn from data on every roster change; a card that shows the same as before stays where it is, so a finger already on it still counts (T5-118). No timers, no animation frames.
import type { PlayerInfo, TeamRoom } from '@sehwa/shared/protocol';
import { SCENES } from '@sehwa/shared/story';
import './lobby.css';
import { RULES, STARS } from '@sehwa/shared/constants';
import { classOf, colorOf, full, klass, label, members, rooms, teamName, ui } from './session';
import { TEACHERS } from './teacherList';

export interface BoardOptions {
  count: number;
  players: PlayerInfo[];
  /** Student: my team (0 = none). The card gets an amber outline, a marked name and a stamp. */
  mine?: number;
  /** Student: a card was pressed (full cards too: the caller shows ui.teamFull). */
  pick?: (team: number) => void;
  /** Teacher: a member name was pressed. */
  pickPlayer?: (id: number) => void;
  /** Teacher moves ignore the limit; students do not. */
  ignoreLimit?: boolean;
  /** An empty place was pressed: make a room there (T5-105). Without it the place only says 'empty'. */
  make?: (team: number) => void;
  /** The head of a card was pressed: change its name and difficulty (the teacher any, a student only the room they lead) */
  edit?: (team: number) => void;
  /** every room has its own difficulty (a school per team) */
  levels?: boolean;
  /** Student: my player id, to know whether I lead the room */
  me?: number;
  /** a free class (T5-143): only the rooms that exist, in this order; 'make' = the one place that makes a new room. Without it: places 1..count */
  order?: readonly (number | 'make')[];
  /** a free class: the server's clock, for 'n minutes in' */
  now?: number;
}

const F = ui.free;
/** what a free class writes on a room: how far its game is (T5-143) */
export function liveText(r: TeamRoom | undefined, now: number): string {
  const l = r?.live;
  if (!l) return '';
  if (l.phase === 'paused') return F.paused;
  return l.phase === 'playing' && l.at !== null ? label(F.mins, Math.max(1, Math.floor((now - l.at) / 60000) + 1)) : F.soon;
}
/** what the room has found so far, of all there is */
export const findsText = (r: TeamRoom | undefined): string => r?.found
  ? F.finds.replace('{n}', String(r.found.s.length)).replace('{max}', String(SCENES.length)).replace('{t}', String(r.found.t.length)).replace('{all}', String(TEACHERS.length)) : '';
/** The waiting room of a free class: my room, then those I can still join (before they start, then under way), a place for a new room, and last the full and the resting ones */
export function freeOrder(players: PlayerInfo[], mine: number, make: boolean): (number | 'make')[] {
  const rank = (r: TeamRoom) => r.team === mine ? 0 : r.kept ? 5 : full(players, r.team) ? 4 : r.live ? 2 : 1;
  const list = [...rooms.values()].sort((a, b) => rank(a) - rank(b) || a.team - b.team), after = list.findIndex(r => rank(r) > 3);
  const out: (number | 'make')[] = list.map(r => r.team);
  if (make) out.splice(after < 0 ? out.length : after, 0, 'make');
  return out;
}

/** what each card on screen was drawn from */
const drawn = new WeakMap<Element, string>();

export function renderBoard(host: HTMLElement, o: BoardOptions) {
  const slots: readonly (number | 'make')[] = o.order ?? Array.from({ length: o.count }, (_, i) => i + 1), size = slots.length;
  host.classList.add('board');
  host.dataset.n = String(size);
  host.style.setProperty('--cols', String(o.order ? (size <= 2 ? Math.max(1, size) : size <= 6 ? 3 : size <= 8 ? 4 : 5) : size <= 3 ? size : size === 4 ? 2 : size <= 6 ? 3 : size <= 8 ? 4 : 5));
  host.classList.toggle('many', size > 6);
  host.classList.toggle('free', !!o.order);
  const cap = RULES.MAX_PER_TEAM;
  const make = (slot: number | 'make'): HTMLElement => {
    if (slot === 'make') {
      const add = document.createElement('button');
      add.type = 'button'; add.className = 'team-tag open-place'; add.dataset.sfx = 'paper'; add.dataset.make = 'new';
      add.innerHTML = `<b>＋ ${ui.room.make}</b>`; add.onclick = () => o.make?.(0);
      return add;
    }
    const n = slot;
    const list = members(o.players, n), room = rooms.get(n);
    if (!room && !list.length) {      // nobody opened this place yet
      const empty = document.createElement(o.make ? 'button' : 'div');
      empty.className = 'team-tag open-place';
      empty.style.setProperty('--c', colorOf(n));
      empty.innerHTML = `<b>${o.make ? `＋ ${ui.room.make}` : ui.room.empty}</b><em>${classOf(n)}</em>`;
      if (empty instanceof HTMLButtonElement) { empty.type = 'button'; empty.dataset.sfx = 'paper'; empty.dataset.make = String(n); empty.onclick = () => o.make!(n); }
      return empty;
    }
    const isFull = !o.ignoreLimit && full(o.players, n), lead = !!room && room.head !== 0 && room.head === o.me && o.mine === n;
    const card = document.createElement(o.pick ? 'button' : 'div');
    card.className = 'team-tag';
    card.style.setProperty('--c', colorOf(n));
    if (card instanceof HTMLButtonElement) {
      card.type = 'button';
      card.setAttribute('aria-pressed', String(o.mine === n));
      card.setAttribute('aria-disabled', String(isFull && o.mine !== n));
      card.dataset.sfx = 'paper';
      card.onclick = () => { if (lead && o.edit) o.edit(n); else o.pick!(n); };
    }
    if (isFull && o.mine !== n) card.classList.add('full');
    const head = document.createElement(o.edit && !o.pick ? 'button' : 'span');
    head.className = 'tt-head';
    const b = document.createElement('b'), em = document.createElement('em'), num = document.createElement('i');
    b.textContent = teamName(n); if ([...teamName(n)].length > 3) b.classList.add('long');      // every made-up name in one size, 'N조' bigger
    const level = o.levels && room ? `${ui[room.level]}${STARS[room.level] ? ` ${'★'.repeat(STARS[room.level]!)}` : ''}` : '';
    em.textContent = [classOf(n), room?.kept ? '' : level].filter(Boolean).join(' · ');
    num.textContent = `${list.length}/${cap}`;
    head.append(b, em, num);
    if (head instanceof HTMLButtonElement) { head.type = 'button'; head.title = ui.room.edit; head.onclick = () => o.edit!(n); }
    const names = document.createElement('span');
    names.className = 'tt-names';
    for (const p of list) {
      const el = document.createElement(o.pickPlayer ? 'button' : 'span');
      el.textContent = p.name;
      if (el instanceof HTMLButtonElement) { el.type = 'button'; el.onclick = () => o.pickPlayer!(p.id); }
      if (p.id === 0) el.className = 'me';
      if (room?.head === p.id) { const h = document.createElement('small'); h.textContent = ui.room.head; el.append(h); }
      if (p.load !== undefined) el.classList.add('busy');     // still building the 3D (T5-85)
      if (p.after) { const a = document.createElement('small'); a.className = 'after'; a.textContent = F.after; el.append(a); }      // the credits of the last game are still on that screen
      names.append(el);
    }
    // Empty seats up to the capacity: the card reads as a roster with room left, not as an empty box.
    for (let k = list.length; k < cap; k++) {
      const seat = document.createElement('span');
      seat.className = 'seat';
      seat.setAttribute('aria-hidden', 'true');
      names.append(seat);
    }
    card.append(head, names);
    if (o.order && room) {      // how far they are, and what they have found (T5-143)
      const run = room.kept ? (klass.state === 'done' ? '' : F.kept) : liveText(room, o.now ?? 0), got = findsText(room), foot = document.createElement('span');
      foot.className = 'tt-foot';
      if (got) foot.append(Object.assign(document.createElement('small'), { className: 'tt-found', textContent: got }));
      if (run) foot.append(Object.assign(document.createElement('b'), { className: room.kept ? 'tt-live kept' : 'tt-live', textContent: run }));
      if (foot.childElementCount) card.append(foot);
      if (room.kept) card.classList.add('kept');
    }
    if (lead) { const tap = document.createElement('span'); tap.className = 'tt-tap'; tap.textContent = ui.room.tap; card.append(tap); }
    else if (o.mine === n) {
      const stamp = document.createElement('span');
      stamp.className = 'stamp tt-stamp';
      stamp.setAttribute('aria-hidden', 'true');
      stamp.textContent = ui.stamp;
      card.append(stamp);
    }
    return card;
  };
  // a card keeps its element while its room stays (T5-118); a free class only moves elements whose place really changed (T5-143)
  const cards = new Map([...host.children].map((c) => [(c as HTMLElement).dataset.slot, c]));
  for (const [slot, card] of cards) if (!slots.some((s) => String(s) === slot)) { card.remove(); cards.delete(slot); }
  slots.forEach((slot, i) => {
    const n = slot === 'make' ? 0 : slot, room = rooms.get(n);
    const key = JSON.stringify([slot, n ? members(o.players, n).map((p) => [p.id, p.name, p.load !== undefined, p.after]) : 0, room ? { ...room, live: undefined } : null, o.order ? liveText(room, o.now ?? 0) : '', o.order ? klass.state : '', o.mine === n, o.me, o.levels, o.ignoreLimit, !!o.pick, !!o.pickPlayer, !!o.edit, !!o.make]);
    let card = cards.get(String(slot));
    if (!card || drawn.get(card) !== key) {
      const fresh = make(slot);
      fresh.dataset.slot = String(slot);
      drawn.set(fresh, key);
      card?.replaceWith(fresh);
      card = fresh;
    }
    if (host.children[i] !== card) host.insertBefore(card, host.children[i] ?? null);
  });
}
