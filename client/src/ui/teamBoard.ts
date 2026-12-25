// Team card board (GDD 3-1, P-26): one paper tag per team, 3 columns x 2 rows on a landscape screen.
// Shared by the student waiting screen (whole card = one button) and the teacher screen (member names = buttons).
// Pure DOM, drawn from data on every roster change; a card that shows the same as before stays where it is, so a finger already on it still counts (T5-118). No timers, no animation frames.
import type { PlayerInfo } from '@sehwa/shared/protocol';
import './lobby.css';
import { RULES, STARS } from '@sehwa/shared/constants';
import { colors, full, label, members, rooms, teamName, ui } from './session';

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
}

/** what each card on screen was drawn from */
const drawn = new WeakMap<Element, string>();

export function renderBoard(host: HTMLElement, o: BoardOptions) {
  host.classList.add('board');
  host.dataset.n = String(o.count);
  host.style.setProperty('--cols', String(o.count <= 3 ? o.count : o.count === 4 ? 2 : o.count <= 6 ? 3 : o.count <= 8 ? 4 : 5));
  host.classList.toggle('many', o.count > 6);
  const cap = RULES.MAX_PER_TEAM;
  const make = (n: number): HTMLElement => {
    const list = members(o.players, n), room = rooms.get(n);
    if (!room && !list.length) {      // nobody opened this place yet
      const empty = document.createElement(o.make ? 'button' : 'div');
      empty.className = 'team-tag open-place';
      empty.style.setProperty('--c', colors[n]!);
      empty.innerHTML = `<b>${o.make ? `＋ ${ui.room.make}` : ui.room.empty}</b><em>${label(ui.classOf, n)}</em>`;
      if (empty instanceof HTMLButtonElement) { empty.type = 'button'; empty.dataset.sfx = 'paper'; empty.dataset.make = String(n); empty.onclick = () => o.make!(n); }
      return empty;
    }
    const isFull = !o.ignoreLimit && full(o.players, n), lead = !!room && room.head !== 0 && room.head === o.me && o.mine === n;
    const card = document.createElement(o.pick ? 'button' : 'div');
    card.className = 'team-tag';
    card.style.setProperty('--c', colors[n]!);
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
    em.textContent = [label(ui.classOf, n), level].filter(Boolean).join(' · ');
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
  const cards = [...host.children];
  for (let n = 1; n <= o.count; n++) {
    const key = JSON.stringify([n, members(o.players, n).map((p) => [p.id, p.name, p.load !== undefined]), rooms.get(n) ?? null, o.mine === n, o.me, o.levels, o.ignoreLimit, !!o.pick, !!o.pickPlayer, !!o.edit, !!o.make]), old = cards[n - 1];
    if (old && drawn.get(old) === key) continue;
    const card = make(n);
    drawn.set(card, key);
    if (old) old.replaceWith(card); else host.append(card);
  }
  for (const extra of cards.slice(o.count)) extra.remove();
}
