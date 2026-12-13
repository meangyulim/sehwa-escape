// Team card board (GDD 3-1, P-26): one paper tag per team, 3 columns x 2 rows on a landscape screen.
// Shared by the student waiting screen (whole card = one button) and the teacher screen (member names = buttons).
// Pure DOM, rebuilt from data on every roster change. No timers, no animation frames.
import type { PlayerInfo } from '@sehwa/shared/protocol';
import './lobby.css';
import { capacity, colors, full, label, members, teamName, ui } from './session';

export interface BoardOptions {
  count: number;
  players: PlayerInfo[];
  /** Student: my team (0 = none). The card turns solid and gets a stamp. */
  mine?: number;
  /** Student: a card was pressed (full cards too: the caller shows ui.teamFull). */
  pick?: (team: number) => void;
  /** Teacher: a member name was pressed. */
  pickPlayer?: (id: number) => void;
  /** Teacher moves ignore the limit; students do not. */
  ignoreLimit?: boolean;
}

export function renderBoard(host: HTMLElement, o: BoardOptions) {
  host.classList.add('board');
  host.dataset.n = String(o.count);
  const cap = capacity(o.players, o.count);
  host.replaceChildren(...Array.from({ length: o.count }, (_, i) => {
    const n = i + 1, list = members(o.players, n);
    const isFull = !o.ignoreLimit && full(o.players, n, o.count);
    const card = document.createElement(o.pick ? 'button' : 'div');
    card.className = 'team-tag';
    card.style.setProperty('--c', colors[n]!);
    if (card instanceof HTMLButtonElement) {
      card.type = 'button';
      card.setAttribute('aria-pressed', String(o.mine === n));
      card.setAttribute('aria-disabled', String(isFull && o.mine !== n));
      card.dataset.sfx = 'paper';
      card.onclick = () => o.pick!(n);
    }
    if (isFull && o.mine !== n) card.classList.add('full');
    const head = document.createElement('span');
    head.className = 'tt-head';
    head.innerHTML = `<b>${teamName(n)}</b><em>${label(ui.classOf, n)}</em><i>${list.length}/${cap}</i>`;
    const names = document.createElement('span');
    names.className = 'tt-names';
    for (const p of list) {
      const el = document.createElement(o.pickPlayer ? 'button' : 'span');
      el.textContent = p.name;
      if (el instanceof HTMLButtonElement) { el.type = 'button'; el.onclick = () => o.pickPlayer!(p.id); }
      if (p.id === 0) el.className = 'me';
      names.append(el);
    }
    card.append(head, names);
    return card;
  }));
}
