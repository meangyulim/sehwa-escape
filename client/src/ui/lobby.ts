// Student waiting screen (GDD 3-1, P-26): 2D only, no 3D canvas, no render loop. Team cards -> the teacher presses start -> game.ts.
// Only the hand-over at the bottom is load-bearing for the start flow: when the class starts, call startGame(root, net, welcome, {...}).
import type { fakeNet } from './fakeNet';
import type { GameStart } from './game';
import { full, label, ui, type Message, type RoundNet } from './session';
import { renderBoard } from './teamBoard';
import { createStyleToggles } from './styleUi';
import { waitMusic } from '../audio/scenes';

export function showLobby(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  const { signal } = net;
  let players = welcome.players, phase = welcome.phase, teams = welcome.teams, note = '', noteTimer = 0;
  let difficulty = welcome.difficulty;   // T3-28: the latest S setup wins; the game reads its stamina values
  const count = () => net.live?.count ?? demo?.count ?? teams;
  const mine = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const cover = document.createElement('div');
  cover.className = 'wait2d';
  cover.innerHTML = '<header><h2></h2><span class="count"></span></header><p class="wait-note" role="status"></p><div></div><div class="sty"></div>';
  root.replaceChildren(cover);
  const title = cover.querySelector('h2')!;
  const people = cover.querySelector<HTMLElement>('.count')!;
  const noteEl = cover.querySelector<HTMLElement>('.wait-note')!;
  const board = cover.querySelector<HTMLElement>('.wait-note + div')!;
  const styleHost = cover.querySelector<HTMLElement>('.sty')!;
  const toggles = createStyleToggles(styleHost, bits => net.send({ t: 'style', style: bits }));
  signal.addEventListener('abort', () => { clearTimeout(noteTimer); waitMusic(false); }, { once: true });
  function say(text: string) {
    note = text; noteEl.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => { note = ''; noteEl.textContent = ''; }, 2600);
  }
  function render() {
    waitMusic(phase === 'lobby');     // SOUND.md: wait music only for the earphone copy (the class speaker is the teacher screen)
    title.textContent = phase === 'ended' ? ui.phase.ended : mine() ? ui.waitStart : ui.pickTeam;
    people.textContent = label(ui.connected, players.length);
    noteEl.textContent = note;
    toggles.render(players.find(p => p.id === welcome.you)?.style ?? 0, phase === 'lobby');
    renderBoard(board, {
      count: count(), players, mine: mine(),
      pick: n => {
        if (phase !== 'lobby') return;
        if (mine() !== n && full(players, n, count())) { say(ui.teamFull); return; }
        if (mine() !== n) net.send({ t: 'team', team: n });
      },
    });
  }
  render();
  net.on('roster', m => { players = m.players; render(); });
  net.on('setup', m => { teams = m.teams; difficulty = m.difficulty ?? difficulty; render(); });
  net.on('error', m => { if (m.code === 'full') say(ui.teamFull); });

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
    const start: GameStart = { demo, cover, firstSeen, phase, players, intro, seat, story, difficulty };
    game.startGame(root, net, welcome, start);
  }
  net.on('phase', m => { phase = m.phase; render(); void begin(); });
  net.on('end', () => { phase = 'ended'; render(); });
  void begin();
}
