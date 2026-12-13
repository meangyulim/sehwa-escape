// Student waiting screen (GDD 3-1, P-26): 2D only, no 3D canvas, no render loop. Team cards -> the teacher presses start -> game.ts.
// This is the minimum that makes the start flow work. H-23 (Astra) replaces the look of the cards and may rewrite everything
// inside showLobby() — keep only the hand-over at the bottom: when the class starts, call startGame(root, net, welcome, {...}).
import type { fakeNet } from './fakeNet';
import type { GameStart } from './game';
import { colors, full, label, teamName, ui, type Message, type RoundNet } from './session';

export function showLobby(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  const { signal } = net;
  let players = welcome.players, phase = welcome.phase;
  const count = () => net.live?.count ?? demo?.count ?? welcome.teams;
  const mine = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const cover = document.createElement('div');
  cover.className = 'wait2d';
  cover.innerHTML = `<style>
    .wait2d { position:absolute; inset:0; z-index:5; overflow:auto; padding:max(18px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) 18px max(18px,env(safe-area-inset-left));
      background:var(--night,#0e1626); color:var(--paper,#f3eee2); font:700 20px/1.4 var(--sans,system-ui) }
    .wait2d h2 { margin:0 0 14px; font:var(--hand-bold,700) 28px/1.2 var(--hand,var(--sans,system-ui)) }
    .wait2d .cards { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px }
    .wait2d button { min-height:72px; border:3px solid var(--c); border-radius:10px; background:rgba(243,238,226,.1); color:inherit; font:inherit; text-align:left; padding:8px 14px }
    .wait2d button[aria-pressed=true] { background:var(--c); color:#14203a }
    .wait2d button:disabled { opacity:.45 }
    .wait2d small { display:block; font-weight:400; opacity:.85 }
  </style><h2></h2><div class="cards"></div>`;
  root.replaceChildren(cover);
  const title = cover.querySelector('h2')!;
  const cards = cover.querySelector<HTMLElement>('.cards')!;
  function render() {
    title.textContent = phase === 'ended' ? ui.phase.ended : mine() ? ui.waitStart : ui.pickTeam;
    cards.replaceChildren(...Array.from({ length: count() }, (_, i) => {
      const n = i + 1, size = players.filter(p => p.team === n).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.style.setProperty('--c', colors[n]!);
      b.setAttribute('aria-pressed', String(mine() === n));
      b.disabled = phase !== 'lobby' || (mine() !== n && full(players, n, count()));
      b.innerHTML = `${teamName(n)}<small>${label(ui.people, size)}</small>`;
      b.onclick = () => net.send({ t: 'team', team: n });
      return b;
    }));
  }
  render();
  net.on('roster', m => { players = m.players; render(); });
  net.on('setup', () => render());
  net.on('error', () => render());

  // ---------- hand-over: the class started ----------
  const loading = import('./game');                 // fetch the 3D code while waiting; build nothing yet
  let seat: Message<'correct'> | undefined, intro: Message<'intro'> | undefined, story = '', started = false;
  net.on('correct', m => { if (m.why === 'spawn') seat = m; });
  net.on('intro', m => { intro = m; });
  net.on('announce', m => { if (m.kind === 'story') story = m.text; });
  async function begin() {
    if (started || phase === 'lobby' || phase === 'ended') return;
    started = true;
    const firstSeen = performance.now();
    const game = await loading;
    if (signal.aborted) return;
    const start: GameStart = { demo, cover, firstSeen, phase, players, intro, seat, story };
    game.startGame(root, net, welcome, start);
  }
  net.on('phase', m => { phase = m.phase; render(); void begin(); });
  net.on('end', () => { phase = 'ended'; render(); });
  void begin();
}
