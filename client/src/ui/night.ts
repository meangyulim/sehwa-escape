// Night game over the real net (T2-3c). The server owns positions, objects, the chaser, catching and rescuing;
// this module only shows what it is told and sends the player's own pose and button presses.
// Day (낮 대기실) stays in lobby.ts. Single-player practice (?mode=player) does not use this at all.
import { PLAYER, CHASER, NET, RULES, WAY_LEVEL, seatNo, type Difficulty } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, getFloor, hallTour, segmentsBlock } from '@sehwa/shared/layout';
import { startRoomOf } from '@sehwa/shared/memo';
import { CHASER_STATE, NO_TARGET, STATE_CODE, STYLE_MASK } from '@sehwa/shared/protocol';
import type { FloorId, ObjState, BuildingDef, RoomLayout } from '@sehwa/shared/types';
import type { PlayerInfo } from '@sehwa/shared/protocol';
import building from '../../../data/building.json';
import lines from '../../../data/lines.json';
import { actOf, type Art } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import { CocoaWait, EdgeSqueeze, FloorDip } from '../chaser/overlay';
import { Heart, heartMode } from '../chaser/heart';
import { HideOpenFx, SpotDoors } from '../chaser/hideOpen';
import { chaseStartDue } from './chaseLine';
import { hideProfile } from '../player/hideView';
import { surfaceAt } from '../audio/surface';
import { broadcastChime, caughtOffice, danger, dangerOver, escaped, hallSong, leaveOffice, nightClock, nightOpen, results } from '../audio/scenes';
import type { PlayerController } from '../player';
import { FEEL } from '../player/tuning';
import { pickRescueTarget } from './rescue';
import type { World } from '../world';
import type { RemoteView } from './remote';
import { clock as formatTime, duration, label as fillN, layout, rooms, solo, ui, type Message, type RoundNet } from './session';
import { noticeParts } from './particles';
import { createMemo } from './memo';
import { ChalkFlights } from './chalkFlight';
import * as THREE from 'three';
import { createNightStyle } from './styleUi';
import { createPuzzle } from './puzzle';
import { createExitAsk } from './exitAsk';
import { GUIDE_TRACE, LIST, canAnswer, learnMore, oneMore, type LearnRow, type OneMore } from '@sehwa/shared/story';
import { createCoach } from './coach';
import { createMoments } from './moment';
import { createStoryTime } from './storyTime';
import { createWay } from './way';
import { roomOf } from './wayGoal';
import { momentOf } from './storyScenes';
import story from '../../../data/story.json';
import { EXIT_ROOM } from './specialRooms';
import { edgeGlowOf, setEdgeGlow } from './paperSheet';
import type { InputState } from '../player';
import type { TouchControls } from './touchControls';
import type { createWorldPrompt } from './worldPrompt';
import { createHiddenTeachers } from './hiddenTeachers';

export interface NightCtx {
  root: HTMLElement;
  net: RoundNet;
  welcome: Message<'welcome'>;
  /** a school and a chaser of its own for every team (T5-104) */
  separate: boolean;
  art: Art;
  world: World;
  player: PlayerController;
  input: InputState;
  /** server chaserHint: the chaser's real floor (T4-2-2 amber edge) */
  chaserFloor(): FloorId | undefined;
  touch: TouchControls;
  remote: RemoteView;
  audio: GameAudio;
  hint: HTMLElement;
  /** T3-55 tags on objects; root class 'puzzle-open' hides them */
  worldPrompt: ReturnType<typeof createWorldPrompt>;
  camera: THREE.Camera;
  /** transition.hideStory: stop re-showing the prologue caption (after afterMs, 0 = now) */
  hideStory(afterMs?: number): void;
  /** transition.teamBoard: write my team's duty numbers on its start classroom's board (T5-74) */
  teamBoard(clue: string): void;
  players(): PlayerInfo[];
  stateOf(id: string): ObjState;
  /** 학교 지도(T5-110): 펴 둔 동안에는 그 위에 다른 종이를 띄우지 않는다 */
  map: { readonly isOpen: boolean; close(): void };
  /** 우리 조의 난이도(밤에 교사가 바꾸면 바로 바뀐다) */
  level(): Difficulty;
}

type Spawn = { f: FloorId; x: number; z: number; yaw: number | null };

const CSS = `
.nt-rescue{position:fixed;z-index:25;right:max(236px,calc(env(safe-area-inset-right) + 236px));bottom:max(34px,env(safe-area-inset-bottom));width:92px;height:92px;border-radius:50%;
 border:0;background:conic-gradient(#ffc878 calc(var(--p,0)*360deg),#d3c8b0 0);color:#1e2a44;
 font:700 15px/1.1 Pretendard,system-ui,"Malgun Gothic",sans-serif;display:none;align-items:center;justify-content:center;touch-action:none;user-select:none;
 box-shadow:0 4px 0 rgba(4,8,18,.62),0 9px 14px -6px rgba(4,8,18,.7);-webkit-tap-highlight-color:transparent}
.nt-rescue span{display:flex;align-items:center;justify-content:center;width:84px;height:84px;border-radius:50%;background:var(--grain),var(--paper);filter:brightness(.9)}
.nt-rescue.on{display:flex}
.nt-rescue span{flex-direction:column;gap:3px}.nt-rescue small{font:600 11px/1 Pretendard,system-ui,"Malgun Gothic",sans-serif;opacity:.65}
.nt-rescue.going span{filter:brightness(1.04)}
`;

const holdRoom: RoomLayout | undefined = layout.floors.flatMap(f => f.rooms).find(r => r.id === (building as BuildingDef).holdRoomId);
/** 메모의 잡힌 조원 줄 '2층 교무실: 별명'(Q-18 ①): 대기 방이 있는 층. 지하는 '지하' */
const holdFloor = holdRoom ? (holdRoom.floor === 'B1' ? ui.basement : fillN(ui.floorNumber, FLOOR_INDEX[holdRoom.floor] + 1)) : '';
/** 구하기 단추를 이보다 짧게 누르면 '톡 누름' = 손을 떼도 이어서 구한다(ms) */
const TAP_MS = 450;
const CHALK_HINT_S = 4;
const FLASH_HINT_S = 7;
const pick = (pool: readonly string[] | undefined) => pool?.length ? pool[Math.floor(Math.random() * pool.length)]! : '';
const chaserLines = lines.chaser as Record<string, string[] | undefined>;
/** Night hints live in the first minute; the corridor one goes away after this many seconds (or when hiding). */
/** 셋째 열쇠를 얻고 이만큼 지나도 명단(스토리 시간)이 오지 않으면 그냥 할 일 메모에 적는다: 강당이 셋째 열쇠면 교무부장님이 다녀가신 뒤에 온다 */
const LIST_WAIT_S = CHASER.VISIT_WAIT_S + CHASER.VISIT_S + 40;
/** 셋째 열쇠를 얻어 교무부장님이 달려오는 동안(T5-106): 다른 층에서 오는 데 걸리는 이만큼은 경보만 보인다. 이 층에 와서 찾고 있으면 RUSH_MAX_S 까지 다른 종이를 띄우지 않는다 */
const RUSH_QUIET_S = CHASER.RUSH_WAIT_S + 12, RUSH_MAX_S = CHASER.RUSH_WAIT_S + 32;
const HINT_WINDOW_S = 60, HINT_RUN_S = 6, HINT_HIDE_S = 15, HINT_WAY_S = 7, LATE_BLACK_MS = 700;
/** After the spot is opened on me, the light and the '찾았다~' line hold this long before the caught cut. */
const HOLD_FOUND_S = 1.6;   // T3-71: 다 열린 뒤 교무부장님이 빈손을 내미는 한 박자(ART 3-5)가 읽히게
const FIRST_SIGHT_COS = Math.cos(55 * Math.PI / 180);

export function createNight(c: NightCtx) {
  const { net, welcome, world, player, remote, art } = c;
  const me = welcome.you;
  let active = false;
  let offset: number | null = null;      // server ms - performance.now()
  let skew = 0;                           // corrected when the server says standUp came too early
  let caught: { releaseAt: number } | null = null;
  let spareUntil = 0;      // 틴트 봐주기 끝나는 서버 시각(ms, T5-34), 0 = 아님
  let standPending = false;
  let lastSent = 0;
  let clock = 0;
  const sayAt: Record<string, number> = {};
  let humAt = 8, seenOnce = false, prevMode = -1, prevTarget = 0;
  let rescueTarget = 0, holding = 0, holdSince = 0, pressedAt = 0, latched = false, holdSentAt = 0;
  // first-60-seconds hints (GDD 3-2, ui.nightHints): walk/look -> investigate -> (first time in the corridor) running makes noise
  let lockerDone = false, hintStep = 0, nightT = 0, openedAt = 0, corridorAt = -1, corridorDone = false, noting = false;
  // T5-110: 길 찾는 법 한 줄. 아주 쉬움은 사물함을 푼 뒤 화살표가 그려지는 순간, 다른 난이도는 처음 복도로 나선 순간 '지도를 누르면 …'. 지도를 한 번 펴 보면 끝. 다른 안내는 그 뒤로 미룬다
  let wayHint: 'idle' | 'on' | 'done' = 'idle', wayHintEnd = 0, mapSeen = false;
  // T5-44: 사물함을 푼 뒤 종이를 내리면 '숨어 보세요' 한 줄(hints[3-1]) — 처음 숨거나, 복도로 나서거나, 15초 뒤 사라진다. 권유지 관문이 아니다
  let hideHintAt = -1, everHid = false;
  // 손에 든 것(GDD 4-1): 분필 하나. 서버의 loot 가 정하고(재접속 때도 다시 온다), 던지면 비운다. 처음 주웠을 때만 한 줄
  let held = false, throwSentAt = 0, lastInteractAt = -99;
  let chalkHint: 'idle' | 'pending' | 'shown' | 'done' = 'idle', chalkHintEnd = 0;
  // 손전등(T5-89): 조가 얻었는가 · 내가 켜 두었는가. 처음 얻었을 때만 한 줄 안내, 한 번 눌러 보면 사라진다
  let flashHave = false, flashOn = welcome.flash !== false;
  let flashHint: 'idle' | 'pending' | 'shown' | 'done' = 'idle', flashHintEnd = 0;
  // own footsteps (SOUND.md): one step per stride, none while crouching, hidden or in the air; tension music while hiding or chased
  let stepAt: { x: number; z: number } | null = null, stepAcc = 0, wasCrouch = false, escapedHeard = false;

  const serverNow = () => offset === null ? Date.now() + skew : performance.now() + offset + skew;
  const team = () => c.players().find(p => p.id === me)?.team ?? 0;
  const nameOf = (id: number | null) => (id === null ? '' : c.players().find(p => p.id === id)?.name ?? '');

  const speech = c.root.querySelector<HTMLElement>('.speech')!;
  let speechTimer = 0, noteTimer = 0;
  function speak(text: string) {
    clearTimeout(speechTimer);
    speech.textContent = text;
    speechTimer = window.setTimeout(() => { speech.textContent = ''; }, FEEL.SUBTITLE_MS);
  }
  function notify(text: string | ReturnType<typeof noticeParts>, length = 1.5) {
    clearTimeout(noteTimer);
    if (typeof text === 'string') c.hint.textContent = text;
    else c.hint.replaceChildren(...text.map(part => {
      if (typeof part === 'string') return part;
      const name = document.createElement('span');
      name.className = 'nickname';
      name.textContent = part.nickname;
      return name;
    }));
    noting = true;
    noteTimer = window.setTimeout(() => { noting = false; c.hint.textContent = ''; }, FEEL.SUBTITLE_MS * length);
  }
  const hints = (ui as { nightHints: string[] }).nightHints;
  // T5-109: 걷기·둘러보기는 손가락 그림과 함께 직접 해 봐야 끝난다. 이 판에서 이미 해 본 학생(새로고침)은 건너뛴다
  const COACH = 'sehwa.coach', played = `${welcome.room}:${me}`;
  const coach = createCoach({ root: c.root, audio: c.audio, signal: net.signal, touch: matchMedia('(pointer: coarse)').matches });
  try { if (sessionStorage.getItem(COACH) === played) { coach.skip(); hintStep = 1; } } catch { /* private mode */ }
  let coachKept = false, hintsAt = 0;      // 연습이 끝난 때: 다음 안내의 60초는 여기부터
  /** The one hint line that should be on screen right now ('' = none). Each goes away when its action is done. */
  function hintWanted() {
    if (caught || nightT < openedAt) return '';
    if (wayHint === 'on') return player.hiddenIn ? '' : led() ? hints[5] ?? '' : (hints[4] ?? '') + (matchMedia('(pointer: fine)').matches ? lines.ui.map.key : '');
    if (corridorAt >= 0 && !player.hiddenIn && nightT - corridorAt < HINT_RUN_S) return hints[3] ?? '';
    if (hideHintAt >= 0 && !everHid && !corridorDone && nightT - hideHintAt < HINT_HIDE_S) return hints[2] ?? '';
    if (hintStep === 0) return coach.both ? hints[0] ?? '' : '';
    if (nightT > HINT_WINDOW_S + Math.max(openedAt, hintsAt)) return '';
    return hintStep === 1 && !lockerDone ? hints[1] ?? '' : '';     // ② 는 사물함 종이가 열리거나, 조원이 먼저 풀거나, 복도로 나서면 사라진다(시간으로는 안 사라짐). 이미 풀렸으면 건너뜀
  }
  // T3-48: pushing at a closed door for 0.4s+ -> pulse the act button + a short note (3 times a round)
  let pushT = 0, pushNotes = 0, pushX = 0, pushZ = 0;
  function doorPushStep(dt: number) {
    const p = player.prompt, moved = Math.hypot(player.pos.x - pushX, player.pos.z - pushZ);
    pushX = player.pos.x; pushZ = player.pos.z;
    const isDoor = !!p && p.def.kind === 'door' && (p.key === 'door.open' || p.key === 'door.locked');
    if (!isDoor || c.touch.pushMag < .3 || moved > .4 * dt * 2) { pushT = 0; return; }
    pushT += dt;
    if (pushT < .4) return;
    pushT = -1.5;
    if (p!.key === 'door.open') {
      c.touch.pulseAct((ui.act as Record<string, string>)['door.open'] ?? '');
      if (pushNotes < 3 && !noting) { pushNotes++; notify((ui as { doorPush: string }).doorPush, 1.2); }
    } else if (!noting) notify((ui as { doorLocked: string }).doorLocked, 1);
  }
  /** '스토리만 보기'(T5-112)로 보는 중: 연습과 안내 줄이 없다 */
  let told = false;
  function hintsStep(dt: number) {
    nightT += dt;
    if (told) { if (!noting && c.hint.textContent !== '') c.hint.textContent = ''; return; }
    coach.step(dt, c.touch.pushMag, player.yaw, nightT >= openedAt && !ended && !player.hiddenIn && !c.map.isOpen && !puzzle.open && !moments.open && !telling.busy && !exitAsk.open && !(remote.chaserInfo?.mode === CHASER_STATE.CHASE && remote.chaserInfo.target === me));
    if (hintStep === 0 && coach.phase === 'done') { hintStep = 1; hintsAt = nightT; }
    if (coach.phase === 'done' && !coachKept) { coachKept = true; try { sessionStorage.setItem(COACH, played); } catch { /* private mode */ } }
    if (!corridorDone && world.roomAt(player.pos.x, player.pos.z).type === 'corridor') { corridorDone = true; corridorAt = nightT; if (hintStep < 2) hintStep = 2; }
    if (corridorAt >= 0 && player.hiddenIn) corridorAt = -1;
    if (player.hiddenIn) everHid = true;
    if (hideHintAt < 0 && lockerDone && !puzzle.open && !showing()) hideHintAt = nightT;
    if (c.map.isOpen) mapSeen = true;
    if (showing() || c.map.isOpen) { if (corridorAt >= 0) corridorAt += dt; wayHintEnd += dt; }      // 그림이나 지도를 보는 동안은 안내가 기다린다(T5-106: 첫 문제를 푼 순간 넷이 한꺼번에 떴다)
    if (wayHint === 'idle' && (led() ? !showing() && !c.map.isOpen && !puzzle.open && way.inView() : corridorAt >= 0)) { wayHint = mapSeen && !led() ? 'done' : 'on'; wayHintEnd = nightT + HINT_WAY_S; }
    if (wayHint === 'on' && (nightT >= wayHintEnd || mapSeen && !led())) { wayHint = 'done'; if (hideHintAt >= 0) hideHintAt = nightT; if (corridorAt >= 0) corridorAt = nightT; }
    if (noting) return;
    if (showing() || c.map.isOpen) { if (c.hint.textContent !== '') c.hint.textContent = ''; return; }
    let want = hintWanted();
    if (chalkHint === 'pending' && want === '') { chalkHint = 'shown'; chalkHintEnd = nightT + CHALK_HINT_S; }
    if (chalkHint === 'shown') {
      if (!held || nightT >= chalkHintEnd) chalkHint = 'done';
      else if (want === '') want = lines.ui.puzzle.itemHint.chalk;
    } else if (chalkHint === 'pending' && !held) chalkHint = 'done';
    if (flashHint === 'pending' && want === '' && !puzzle.open && !player.hiddenIn && (corridorAt >= 0 || hideHintAt >= 0 && nightT - hideHintAt > HINT_HIDE_S)) { flashHint = 'shown'; flashHintEnd = nightT + FLASH_HINT_S; }
    if (flashHint === 'shown') { if (want !== '') flashHintEnd = nightT + FLASH_HINT_S; else if (nightT >= flashHintEnd) flashHint = 'done'; else want = lines.ui.puzzle.itemHint.flashlight + (matchMedia('(pointer: fine)').matches ? lines.ui.puzzle.itemHint.flashKey : ''); }
    if (c.hint.textContent !== want) c.hint.textContent = want;
  }

  const timer = document.createElement('time');
  timer.className = 'night-clock';
  timer.textContent = formatTime(duration);
  c.root.append(timer);
  let endsAt = welcome.endsAt, lastSecond = -1;
  net.on('phase', m => { endsAt = m.endsAt; });

  const keys = document.createElement('span');
  keys.className = 'keyring';
  keys.setAttribute('role', 'img');
  const icons = Array.from({ length: RULES.KEYS_TO_WIN }, () => {
    const icon = document.createElement('i');
    icon.className = 'ico';
    keys.append(icon);
    return icon;
  });
  c.root.querySelector('.team')!.append(keys);
  function setKeys(n: number) {
    keys.setAttribute('aria-label', `${ui.keys} ${n} / ${icons.length}`);
    icons.forEach((icon, i) => icon.classList.toggle('got', i < n));
  }
  setKeys(0);
  net.on('teamStatus', ({ status }) => { if (status.team === team()) setKeys(status.keys.length); });
  net.on('board', m => setKeys(m.teams.find(t => t.team === team())?.keys.length ?? 0));

  // T4-2a: 할 일 메모 = 띠 + 줄 노트. welcome.memo(뼈대) + 내 조 TeamStatus 로만 그린다(서버 판정 없음)
  let refreshBook = () => { /* 노트는 아래에서 */ }, freshScenes = 0;
  const memo = createMemo({ root: c.root, audio: c.audio, team, signal: net.signal, onOpen: book => puzzle.toggleBook(book), onChange: () => refreshBook() });
  memo.load(welcome.memo);
  // T4-7: mirror (re-apply tint / earring in a restroom), wipe (the tissue after being caught), and the memo's star line
  const mineStyle = () => c.players().find(p => p.id === me)?.style ?? 0;
  const styleUi = createNightStyle({ root: c.root, net, audio: c.audio, me, players: c.players, speak: t => speak(t), serverNow: () => serverNow() });
  memo.setStyle(mineStyle());
  net.on('roster', () => memo.setStyle(mineStyle()));
  net.signal.addEventListener('abort', () => styleUi.dispose(), { once: true });
  // T4-2-1: 퍼즐 종이 4종 + 쪽지 뷰어. 어느 방에서 열 수 있는지는 welcome.memo, 판정은 서버
  // T5-130: 숨은 선생님 인형. 이 기기에서만, 탈출과 상관없이
  const teachers = createHiddenTeachers({ root: c.root, world, audio: c.audio, signal: net.signal, round: played, compile: obj => c.art.compileObject(obj), onFind: id => { puzzle.refresh(); if (welcome.free) net.send({ t: 'found', who: id }); }, before: () => rooms.get(team())?.found?.t ?? [] });
  const puzzle = createPuzzle({
    root: c.root, net, audio: c.audio, team, signal: net.signal, now: serverNow,
    mates: () => mates(), stage: lights => c.world.setStage(lights),
    roomId: () => world.roomAt(player.pos.x, player.pos.z).id,
    pos: () => player.pos, yaw: () => player.yaw, spot: key => world.puzzleSpot(key), onCard: (id, card) => c.world.setClueCard(id, card), onStartClue: clue => c.teamBoard(clue),
    onOpen: () => { teachers.close(); if (hintStep < 2) hintStep = 2; }, teachers: () => teachers.found, wanted: id => (more === 'find' ? id === GUIDE_TRACE : learn.some(r => r.id === id && !r.done)),
    todo: () => memo.todo(), keep: () => [...memo.keep(), document.querySelector('.after-book'), document.querySelector('.cv-cut.cw'), caught ? document.querySelector('.tc-act') : null], onFresh: n => { freshScenes = n; memo.setFresh(n); }, onClue: (id, name, card) => moments.clue(id, name, card),
  });
  puzzle.load(welcome.memo); refreshBook = () => puzzle.refresh();
  const mates = () => c.players().filter(p => p.team === team() && team() > 0).map(p => p.name);
  // T5-106: 조원이 찾은 단서는 걸으며 볼 수 있게 작게
  const moments = createMoments({ root: c.root, audio: c.audio, signal: net.signal, speak: t => speak(t), open: () => puzzle.showNotes(null) });
  // T5-125: 푼 순간의 이야기는 조원 모두에게 같은 때 화면 가득. 언제 떠서 언제 닫히는지는 서버가 정한다
  const telling = createStoryTime({ root: c.root, audio: c.audio, signal: net.signal, mates, keys: id => (givesKey.get(id) ? allKeys() : null), allKeys: () => allKeys(), found: () => canAnswer(lastStatus.get(team())?.solved ?? []),
    on: id => { clearTimeout(speechTimer); speech.textContent = ''; moments.aside(); if (id === HALL) hallOver(); }, off: id => { if (id === LIST) listAt = -1; } });
  net.on('story', m => { if (!ended) telling.show(m); });
  const allKeys = () => lastStatus.get(team())?.keys ?? [];
  /** 그림이 떠 있거나 곧 뜬다: 다른 안내는 그 뒤에 */
  const showing = () => moments.busy || telling.busy;
  // T5-110 길: 지금 할 일이 있는 방까지. 아주 쉬움(WAY_LEVEL)에서는 바닥에 분필 화살표로 그리고, 다른 난이도에서는 큰 지도를 펴 둔 동안만 찾는다(지도의 노란 방과 타야 할 계단).
  // 그 방에 들어서면 방 안 이름표(guide)가 이어받는다
  const way = createWay(world.root, (x, z, y) => world.groundAt(x, z, y), () => world.colliders(), () => world.walls(), c.camera);
  net.signal.addEventListener('abort', () => way.dispose(), { once: true });
  const led = () => c.level() === WAY_LEVEL;
  let matesAt: Message<'team'>['mates'] = [], goals: string[] = [], goalsAt = -9, wasLed = led(), hereGoal: string | null = null;
  net.on('team', m => { matesAt = m.mates; });
  function wayStep(dt: number, show: boolean) {
    if (led() !== wasLed) { wasLed = led(); if (wasLed) wayHint = 'idle'; }      // 밤에 교사가 아주 쉬움으로 내렸다: 화살표가 눈에 띄는 순간 한 줄(잡혀 앉아 있었으면 일어난 뒤에)
    if (!wasLed && !c.map.isOpen) { goals = []; goalsAt = -9; hereGoal = null; }
    else if (clock - goalsAt > .4) {
      goalsAt = clock;
      // 동시 스위치는 조원이 없는 교실로. 소식에는 나도 들어 있고(나를 조원으로 세서 방금 들어온 교실에서 나가라고 했다), 자는 조원은 스위치를 못 누른다. 같은 교실에 둘이 들어왔으면 번호가 작은 쪽이 남는다
      const here = world.roomAt(player.pos.x, player.pos.z).id, awake = new Set(c.players().filter(p => p.state !== 'asleep').map(p => p.id));
      const g = puzzle.goals(new Set(matesAt.filter(([id]) => id !== me && awake.has(id)).map(([id, f, x, z]) => { const r = roomOf(layout, f, x, z); return r === here && id > me ? null : r; }).filter(r => r !== null)));
      hereGoal = g.includes(here) ? here : null; goals = hereGoal ? [] : g;
    }
    const y = world.groundAt(player.pos.x, player.pos.z, player.camY() - 1.6);
    way.step(dt, { floor: player.floorId, pos: player.pos, y, dy: y - world.floorY }, goals, show && wasLed);
  }
  const givesKey = new Map((welcome.memo ?? []).map(s => [s.id, !!s.key]));
  let solvedSeen: Set<string> | null = null;
  function newlySolved(st: { solved: readonly string[] }) {
    const fresh = solvedSeen ? st.solved.filter(id => !solvedSeen!.has(id)) : [];
    solvedSeen = new Set(st.solved);
    if (!active || ended) return;
    for (const id of fresh) {
      const now = momentOf(id)?.now;
      if (now && id === HALL && inHall()) speak(now);      // 강당: 먼저 숨고, 그림은 교무부장님이 나간 뒤에
      moments.solved(id);
    }
  }
  // T5-102: 현관에서 부르는 목소리에 대답하기
  const exitAsk = createExitAsk({ root: c.root, net, audio: c.audio, signal: net.signal, now: serverNow, here: () => !caught && world.roomAt(player.pos.x, player.pos.z).id === EXIT_ROOM,
    keys: () => lastStatus.get(team())?.keys ?? [], away: t => notify(t, 2), onOpen: () => { puzzle.close(); c.map.close(); } });
  // T5-103·125: 열쇠 셋이 모이면 '명단에 한 명이 더 있다'(셋째 그림 바로 뒤의 스토리 시간) → 그 종이가 닫히는 순간 할 일 메모의 둘째 줄. 그 뒤에 교무부장님이 달려온다. 시간이 모자라면 말하지 않는다
  /** listAt = 셋째 열쇠를 얻은 때(clock), 명단이 닫히면 -1 */
  let more: OneMore = null, learn: readonly LearnRow[] = [], foundFrom = 0, keysSeen = -1, listAt = -1;
  function oneMoreStep() {
    const st = lastStatus.get(team());
    if (!st || endsAt === null || ended || st.escapedRank != null) return;
    const left = (endsAt - serverNow()) / 1000, want = oneMore(st.solved, st.keys.length, left, more !== null);
    if (listAt >= 0 && want && more === null && (told || clock < listAt + LIST_WAIT_S)) return;
    if (want !== more) foundFrom = clock;
    listAt = -1; more = want; memo.setOneMore(want);
    // T5-128: 그 한 명이 누군지 안 뒤에는 남은 이야기가 있는 곳들. 도서관 그림이 닫힌 뒤에 적는다(그림 소식은 푼 소식보다 조금 늦게 온다)
    const rows = learnMore(st.solved, st.keys.length, left, learn.length > 0);
    if (learn.length || (clock > foundFrom + 1 && !showing())) { learn = rows; memo.setLearn(rows); }
  }
  // T5-57: 판에 없는 조(혼자하기·조 수가 적을 때)의 시작 교실 자물쇠·단서 불빛은 끈다. 조마다 학교가 따로면(T5-104) 남의 조 교실도 다
  const dimOthers = () => { for (let k = 1; k <= RULES.MAX_TEAMS; k++) if (k > (welcome.teams || RULES.MAX_TEAMS) || (c.separate && k !== (team() && seatNo(team())))) c.world.setLockerSolved(startRoomOf(k), true); };
  dimOthers();
  let hadFlash: boolean | null = null;
  // 강당(T5-102): 조명 퍼즐을 푼 뒤 교무부장님이 보러 오면 하는 말 둘(한 번씩). 커튼 뒤에서도 들린다
  const HALL = 'p-4f-hall', HALL_ROOM = 'm45-hall', HALL_HEAR = 18;
  const inHall = () => world.roomAt(player.pos.x, player.pos.z).id === HALL_ROOM;
  /** 불을 켠 뒤 교무부장님이 들어올 때까지 숨을 커튼을 가리킨다: 어두운 강당에서 '커튼 뒤로 숨자'가 어디인지. 좌우 막 틈 가운데 가까운 쪽(T5-106) */
  const CURTAINS = getFloor(layout, '4F').hideSpots.filter(s => s.roomId === HALL_ROOM);
  const slitAt = () => CURTAINS.map(s => world.puzzleSpot(`tag|${s.id}`)?.at).filter(a => !!a).sort((a, b) => Math.hypot(a.x - player.pos.x, a.z - player.pos.z) - Math.hypot(b.x - player.pos.x, b.z - player.pos.z))[0];
  let hideCueEnd = -1;
  /** 강당에서 교무부장님이 서는 자리(shared/layout.ts hallTour, 서버 두뇌와 같은 곳): 무대 앞에서 첫마디, 숨은 막 앞에서 둘째 마디(T5-106) */
  const TOUR = hallTour(layout, HALL_ROOM);
  /** 불을 켠 뒤의 방문: wait = 숨어 기다리는 중, in = 강당 안, null = 끝났다(나갔거나 못 왔거나 내가 강당을 떠났다). 끝나야 그림 한 장이 뜬다 */
  let hallVisit: 'wait' | 'in' | null = null, hallGone = 0, hallCame = false, hushed = false;
  function hallVisitStep(dt: number) {
    if (!hallVisit) return;
    const ci = remote.chaserInfo, here = !!ci && world.roomAt(ci.x, ci.z).id === HALL_ROOM;
    if (here) { hallVisit = 'in'; hallGone = 0; hallCame = true; } else if (hallVisit === 'in' && (hallGone += dt) > 1.2) hallVisit = null;
    // 숨기는 했는데 아무 일도 없다: 몇 초 뒤에 온다. 멀리서 뛰어올 때는 스무 초쯤 걸려, 처음 하는 학생은 다 끝난 줄 알고 나왔다
    if (hallVisit === 'wait' && player.hiddenIn && !hushed) { hushed = true; speak(lines.place.hush); }
    if (!inHall() || (hallVisit === 'wait' && hideCueEnd < 0)) hallVisit = null;
    if (!hallVisit) c.world.setHallSeat(true);      // 다녀간 뒤에야 의자 하나에 빛이 떨어진다. 전에는 숨으러 뛸 때 조작대 앞을 비춰 그리로 불러냈다
  }
  /** 강당의 이야기가 뜬다(서버가 다녀가신 것을 안다): 기다림을 끝낸다 */
  function hallOver() { hideCueEnd = -1; if (hallVisit) { hallVisit = null; c.world.setHallSeat(true); } }
  /** 바빠서 못 왔을 때(다른 조를 쫓는 중): 숨어 기다린 조에게 끝을 알려 준다(T5-104). 이 층에 와서 다가오는 중이면 조금 더 기다린다 */
  const hallPassed = () => {
    if (hideCueEnd < 0 || clock < hideCueEnd || hallVisit === 'in' || (remote.chaserInfo?.mode === CHASER_STATE.SUSPECT && clock < hideCueEnd + 25)) return;
    hideCueEnd = -1; if (!hallCame && inHall()) speak(lines.place.passed);
  };
  /** 손이 닿는 데까지 갔으면 '숨기' 이름표가 이어받는다 */
  const atSlit = () => CURTAINS.some(s => Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z) < (s.reach ?? PLAYER.REACH));
  const hideCue = () => { const at = clock < hideCueEnd && hallSaid === 0 && !player.hiddenIn && inHall() && !atSlit() ? slitAt() : undefined; return at ? [{ text: lines.place.hideHere, at, n: 0, now: true, done: false }] : []; };
  let hallSolved: boolean | null = null, hallSaid = 0, hallAt = 0, cafeAt = -99, cocoaSayAt = 0, seatTipAt = 0;
  type Status = Parameters<typeof memo.setStatus>[0] & Parameters<typeof puzzle.setStatus>[0];
  /** the last status of every team seen, and the team whose status is on screen */
  const lastStatus = new Map<number, Status>();
  let statusTeam = team();
  const status = (st: Status) => {
    lastStatus.set(st.team, st);
    memo.setStatus(st); puzzle.setStatus(st);
    if (st.team !== team()) return;
    newlySolved(st);
    if (keysSeen >= 0 && keysSeen < RULES.KEYS_TO_WIN && st.keys.length >= RULES.KEYS_TO_WIN) listAt = clock;
    keysSeen = st.keys.length;
    // 첫 퍼즐(사물함 자물쇠)을 푼 조는 시작 교실의 번호 자물쇠와 단서 빛을 거둔다(T5-15). 재접속도 teamStatus 가 다시 와서 같다
    lockerDone = st.solved.includes('p-5f-locker');
    if (hallSolved === false && st.solved.includes(HALL) && active && inHall()) { hallSong(puzzle.tune()); hideCueEnd = clock + CHASER.VISIT_WAIT_S + CHASER.VISIT_S; hallVisit = 'wait'; hallCame = hushed = false; c.world.setHallSeat(false); }      // 그날 못 한 곡(T5-102): 강당에 있는 조원에게
    hallSolved = st.solved.includes(HALL);
    c.world.setPuzzlesSolved(st.solved);        // T5-46: 푼 퍼즐의 단서 빛을 끈다(재접속도 teamStatus 가 다시 와서 같다)
    if (team()) c.world.setLockerSolved(startRoomOf(team()), st.solved.includes('p-5f-locker'));
    // 손전등 = 조 공동 보상(TeamStatus.items). items 가 없으면 옛 서버라 그대로 켜 둔다
    const on = st.items ? st.items.includes('flashlight') : true;
    if (on !== hadFlash) {
      const fresh = on && (hadFlash === false || nightT > 3);      // 방금 얻었다. 첫 진행 상황이 화면보다 먼저 와서 놓쳤어도(hadFlash = null) 밤이 3초 넘게 흘렀으면 새로 얻은 것(재접속은 바로 온다)
      if (fresh) { c.audio.sample('switch-on', undefined, { db: -4 }); flashHint = 'pending'; }
      hadFlash = on; flashHave = on; flashApply();
    }
  };
  /** 숨어 있는 동안은 저절로 꺼지고, 나오면 켜 두었던 대로 돌아온다(T5-106): 막 안쪽 천만 하얗게 비췄다 */
  let hidDark = false;
  function flashApply() { c.art.setFlashlight(flashHave && flashOn && !hidDark && lastStatus.get(team())?.escapedRank == null); c.touch.setFlash(flashHave && !hidDark ? (flashOn ? 'on' : 'off') : 'none'); }
  function flashStep() { if (!!player.hiddenIn !== hidDark) { hidDark = !hidDark; flashApply(); } }
  function toggleFlash() {      // 켜면 잘 보이고, 끄면 교무부장님이 조금 더 가까이 와야 알아본다(서버, CHASER.DARK_SIGHT)
    if (!flashHave || ended || hidDark) return;
    flashOn = !flashOn; c.audio.sample(flashOn ? 'switch-on' : 'switch-off', undefined, { db: -4 }); net.send({ t: 'flash', on: flashOn }); flashApply(); flashHint = 'done';
  }
  if (welcome.memo?.length) c.art.setFlashlight(false);     // 새 서버: 첫 퍼즐(사물함)을 풀어 손전등을 얻기 전까지 꺼져 있다
  net.on('teamStatus', ({ status: st }) => status(st));
  net.on('board', m => { const t = m.teams.find(x => x.team === team()); if (t) status(t); });
  let ended = false, caughtAt = -9;
  /** 종이를 편 동안 같은 층 9m 안 교무부장님 쪽 가장자리를 호박색으로(GDD 7절) */
  let glowing = false;
  function edgeStep() {
    const ci = remote.chaserInfo;
    let l = 0, r = 0;
    if ((puzzle.open || teachers.open || c.map.isOpen || player.hiddenIn) && ci && (c.chaserFloor() ?? player.floorId) === player.floorId) {
      const eye = player.hiddenIn ? player.eyeAt : player.pos, dx = ci.x - eye.x, dz = ci.z - eye.z, d = Math.hypot(dx, dz);      // 숨은 곳의 눈 자리에서 잰다
      if (d < 9) { const g = edgeGlowOf(d, dx * Math.cos(player.yaw) + dz * -Math.sin(player.yaw)); l = g.left; r = g.right; }
    }
    if (puzzle.open || teachers.open || c.map.isOpen) { glowing = true; setEdgeGlow(c.root, l, r); } else if (glowing) { glowing = false; setEdgeGlow(c.root, 0, 0); }
    player.hideView.light(l, r);
  }
  /** ids just freed (clock s): the interpolated snapshot still says 'caught' for a moment, so the "office N" chip must not count them (T5-55) */
  const freed = new Map<number, number>();
  function memoStep() {
    const sitting = !!caught && cocoa.isShown;     // 잡힘 연출 중에는 숨기고, 대기석에 앉아 있는 동안은 보인다
    memo.setShown(!ended && nightT >= openedAt && (!caught || sitting));
    if (caught) puzzle.closePuzzle();
    if (teachers.open && (caught || ended || player.hiddenIn || puzzle.open || c.map.isOpen || telling.open || exitAsk.open)) teachers.close();
    if (ended) puzzle.close();
    if (c.map.isOpen && (ended || puzzle.open)) c.map.close();
    if (team() !== statusTeam) { statusTeam = team(); keysSeen = -1; solvedSeen = null; moments.clear(); telling.clear(); dimOthers(); const st = lastStatus.get(statusTeam); if (st) status(st); }   // the teacher moved me: the new team's status can arrive before the roster that says so (H-54)
    if (!ended) puzzle.update();
    if (clock - caughtAt < .5) return;
    caughtAt = clock;
    const names: string[] = [], snap = remote.snapshot;
    for (const p of c.players()) {
      if (p.team !== team() || !p.team) continue;
      const isCaught = p.id === me ? !!caught : clock - (freed.get(p.id) ?? -99) > 2 && !!snap?.p.some(q => q[0] === p.id && q[4] === STATE_CODE.caught);
      if (isCaught) names.push(p.name);
    }
    memo.setCaught(names, holdRoom?.name ?? '', holdFloor);
  }

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const edge = new EdgeSqueeze();
  const floorDip = new FloorDip();
  // T3-70: the heartbeat (own device only) and the opening hide spot (STORY B1a)
  const heart = new Heart(vol => c.audio.play('heartBeat', undefined, { level: vol }));
  const hideFx = new HideOpenFx({ latch: () => c.audio.sample('hide-latch') });
  // T3-71: the spot's 3D door opens over the same 1.5 s for everyone on the floor; the chaser leans in with the lantern, then offers a hand
  const doors = new SpotDoors(spot => player.hiddenIn === spot ? 'closed' : 'ajar');
  let pendingPlace: Spawn | null = null;     // the move to the office waits until the found-beat has read
  let foundAt = -99;     // clock time the hide spot finished opening on me: the caught cut waits a beat so the line and the light read
  const cocoa = new CocoaWait(
    { lines: lines.caughtSelf, ready: ui.cocoaReady, leave: ui.cocoaLeave, wait: ui.cocoaWait, waitSolo: (ui as unknown as Record<string, string>)['cocoaWaitSolo'] },
    () => { standPending = true; net.send({ t: 'standUp' }); },
    () => c.audio.play('cocoaChime'),
  );
  const rescue = document.createElement('button');
  rescue.className = 'nt-rescue'; rescue.type = 'button';
  rescue.innerHTML = `<span>${(ui.act as Record<string, string>)['rescue.hold']}${matchMedia('(pointer: fine)').matches ? '<small>R 키</small>' : ''}</span>`;
  c.root.append(rescue);

  function place(s: Spawn) {
    if (s.f !== player.floorId) { floorDip.play(); doors.clear(); world.setFloor(s.f); art.setFloorY(world.floorY); art.setAct(actOf(s.f)); }
    player.teleport(s.f, { x: s.x, z: s.z });
    if (s.yaw !== null) { player.yaw = s.yaw; player.pitch = caught ? 0.15 : 0; }     // seated: the calendar sits just below the cocoa note (T5-82)
    player.update(0);
  }

  function say(key: string, near: boolean) {
    if (!near || clock - (sayAt[key] ?? -99) < CHASER.LINE_GAP_S) return;
    sayAt[key] = clock;
    speak(pick(chaserLines[key]));
  }

  // ---------- network ----------
  net.on('correct', m => {
    if (!active) return;
    if (m.why === 'caught' && clock - foundAt < HOLD_FOUND_S) { pendingPlace = m; return; }
    place(m);
  });
  net.on('hideOpen', m => {
    if (!active || m.f !== player.floorId) return;
    if (m.step === 'start') {
      doors.start(m.spot, m.doneAt, serverNow());
      const fl = getFloor(layout, m.f), def = fl.objects.find(o => o.id === m.spot);
      if (def) {
        const hp = hideProfile(def, fl.rooms.find(r => r.id === def.roomId));
        // 화장실 칸: 시선은 경첩 틈 쪽으로 비껴 있고 그 옆은 칸막이라, 서는 방향은 틈에서 문 가운데 쪽으로 조금(0.16rad) 돌린다
        const fy = hp.kind === 'stall' ? hp.yaw - 0.16 : hp.yaw;
        remote.openSpot(hp.x, hp.z, -Math.sin(fy), -Math.cos(fy), hp.kind === 'podium' || hp.kind === 'bench' || hp.kind === 'table',
          m.why === 'seen' ? Math.max(0, (m.doneAt - serverNow()) / 1000 - 0.25) : Infinity, hp.stand ?? (hp.kind === 'stall' ? 1.85 : undefined));
      }
    } else {
      doors.end(m.spot, serverNow());
      remote.openEnd(m.found !== NO_TARGET);
    }
    if (caught || player.hiddenIn !== m.spot) return;
    if (m.step === 'start') { hideFx.start(m.spot, m.why, m.doneAt, serverNow(), player.hideView.kind === 'cabinet' || player.hideView.kind === 'stall'); return; }
    const mine = m.found === me;
    if (mine) { foundAt = clock; remote.holdScene(HOLD_FOUND_S); }
    hideFx.end(m.spot, mine);
  });
  net.on('caught', m => {
    if (m.id === me) {
      caught = { releaseAt: m.releaseAt };
      standPending = false; moments.aside(); puzzle.close(); c.map.close(); rushOff();
      if (glowing) { glowing = false; setEdgeGlow(c.root, 0, 0); }
      heart.stop(); player.hideLocked = false;
      if (hideFx.opening || clock - foundAt < 1) { speak(m.line); foundAt = clock; } else hideFx.clear();
      stepAt = null;
      caughtOffice();
      cocoa.setRelease(m.releaseAt);
      if (m.clue) puzzle.card('p-2f-keybox', { kind: 'calendar', days: [...m.clue.matchAll(/(\d+)일/g)].map(x => Number(x[1])) });     // 교무실 달력에 동그라미(대기석에서 읽힌다)
      return;
    }
    if (!active) return;
    const info = c.players().find(p => p.id === m.id);
    if (info && info.team === team()) {
      notify(noticeParts(lines.teamCaught[0] ?? '', { name: info.name, room: holdRoom?.name ?? '' }));
    } else {
      const ci = remote.chaserInfo;
      if (ci && Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) <= CHASER.SIGHT) speak(m.line);
    }
  });
  net.on('rescued', m => {
    freed.set(m.id, clock); caughtAt = -99;
    if (m.id === me) {
      caught = null; standPending = false;
      puzzle.close();
      cocoa.hide();
      leaveOffice();
      c.audio.sample(m.by !== null ? 'freed' : 'mug');     // freed by a teammate = the little rising strings; stood up alone after the full wait = the empty mug
      if (active && m.by !== null) speak(lines.rescueTalk[0]?.rescued ?? '');
      return;
    }
    if (!active || m.by === null) return;
    const info = c.players().find(p => p.id === m.id);
    if (m.by === me) { speak(lines.rescueTalk[0]?.rescuer ?? ''); c.audio.sample('freed'); }
    else if (info && info.team === team()) {
      notify(noticeParts(lines.rescued[0] ?? '', { by: nameOf(m.by), name: info.name }));
    }
  });
  // 틴트 봐주기(T5-34): 서버가 그 자리에서 3초 닦아 주고 풀어 준다(state free, 제자리 고정). 숨어 있었으면 나오고, 그동안 걷기·조작 없음
  net.on('spared', m => {
    if (m.id !== me) return;
    spareUntil = m.until;
    hideFx.cancel(); heart.stop(); dangerOver(); stepAt = null;
    player.stepOut();
    if (active) speak(m.line);
  });
  net.on('chaserSay', m => {
    if (m.f !== player.floorId) return;
    const ci = remote.chaserInfo;
    if (m.key === 'dayBow') remote.bow(CHASER.DAY_BOW_S);
    if (!ci || Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) > CHASER.SIGHT) return;
    speak(m.line);
  });
  /** 열쇠 셋이 모였다(T5-96): 화면 가장자리가 붉게 두근거리는 동안(RUSH_WAIT_S + 2초) 먼저 움직일 틈이 있다. 북 두 번 */
  const rushEdge = document.createElement('div'); rushEdge.className = 'nt-rush'; rushEdge.setAttribute('aria-hidden', 'true'); rushEdge.append(Object.assign(document.createElement('b'), { textContent: (ui as { rushShout: string }).rushShout })); rescue.before(rushEdge);
  let rushTimer = 0, rushAt = -99;
  const rushOff = () => { clearTimeout(rushTimer); rushEdge.classList.remove('on'); };
  /** 달려오는 중이다: 숨을 몇 초를 그림과 명단이 가렸다(T5-106). 이 층에서 찾고 있으면 끝날 때까지 */
  const rushing = () => { const t = clock - rushAt, ci = remote.chaserInfo; return t < RUSH_QUIET_S || (t < RUSH_MAX_S && !!ci && ci.mode !== CHASER_STATE.PATROL); };
  function rushAlert() {
    rushOff(); rushAt = clock; rushEdge.classList.add('on');
    rushTimer = window.setTimeout(rushOff, (CHASER.RUSH_WAIT_S + 2) * 1000);
    c.audio.sample('drum', undefined, { delay: 1.1 }); c.audio.sample('drum', undefined, { delay: 1.7 });
  }
  net.on('announce', m => {
    if (!active || m.kind === 'story') return;
    notify(m.text, m.kind === 'rush' ? 3 : 2);
    if (m.kind === 'rush') rushAlert();
    // B4 five-minute chime = common (class speaker / earphone). A lure broadcast rings only on the devices of the floor it names.
    if (m.kind === 'timeWarn') broadcastChime();
    else if (m.kind === 'broadcast' && (!m.floor || m.floor === player.floorId)) broadcastChime(true);
  });
  // right: a key piece rings as metal (its tune is the team's, memo.ts), anything else is the short rising strings; both after the device's own opening sound.
  // A wrong answer is the drum at the object (server noise puzzleFail); the right sound never teaches the answer
  net.on('puzzleResult', m => { if (m.ok) c.audio.sample(m.reward?.key ? 'key' : 'solve', undefined, { delay: .45 }); });
  net.on('teamStatus', ({ status }) => {
    if (status.team !== team() || status.escapedRank == null || escapedHeard) return;
    escapedHeard = true; rushOff(); way.hide(); c.map.close(); puzzle.close(); moments.clear(); telling.clear(); exitAsk.close(); c.worldPrompt.hide(); escaped();
  });
  net.on('end', () => { if (ended) return; ended = true; rushOff(); way.hide(); c.map.close(); cocoa.hide(); c.worldPrompt.hide(); puzzle.close(); moments.clear(); telling.clear(); exitAsk.close(); held = false; player.hasChalk = false; memo.setShown(false); if (active) results(0); });     // the pen sounds belong to the ✓ on the sheet (finale.ts)
  net.on('error', m => {
    if (throwSentAt && performance.now() - throwSentAt < 1500) { throwSentAt = 0; held = true; player.hasChalk = true; }     // 던질 수 없었다: 서버는 아직 들고 있다
    if (!active) return;
    if (caught && standPending && m.code === 'notAllowed') {
      standPending = false; skew -= 300; cocoa.retry();
      return;
    }
    // the server's own line first (hide spot full = lines.ui.hideFull), else the generic text for the code
    notify(m.msg || ui[m.code], .75);
  });

  // ---------- 손에 든 것: 분필 ----------
  net.on('loot', m => {
    if (m.item !== 'chalk') return;
    held = true; player.hasChalk = true; throwSentAt = 0;
    if (active && chalkHint === 'idle' && clock - lastInteractAt < 2) chalkHint = 'pending';     // 재접속으로 다시 온 loot 에는 안내하지 않는다
  });
  const flights = new ChalkFlights(c.world.root);
  function throwChalk() {
    if (!held || caught || ended || player.hiddenIn) return;
    const to = player.throwTarget();
    net.send({ t: 'throw', x: to.x, z: to.z });
    held = false; player.hasChalk = false; throwSentAt = performance.now();
    if (chalkHint === 'shown' || chalkHint === 'pending') chalkHint = 'done';
    c.audio.sample('chalk-throw');
    const gy = c.world.groundAt(to.x, to.z, c.world.floorY);
    flights.launch(new THREE.Vector3(player.pos.x, c.world.groundAt(player.pos.x, player.pos.z, c.world.floorY) + 1.2, player.pos.z), new THREE.Vector3(to.x, gy, to.z), player.floorId);
  }
  function throwState(): 'none' | 'ready' | 'dim' { return !held || ended ? 'none' : caught || player.hiddenIn ? 'dim' : 'ready'; }

  // ---------- rescue button (hold) ----------
  function sendHold(target: number, down: boolean) { if (target) net.send({ t: 'rescue', target, hold: down }); }
  function press() {
    if (holding) { if (latched) stopHold(); return; }      // 톡 눌러 이어 가던 것을 다시 누르면 그만둔다
    if (!rescueTarget) return;
    holding = rescueTarget; holdSince = pressedAt = holdSentAt = performance.now(); latched = false;
    sendHold(holding, true);
  }
  /** 손을 뗐다: 짧게 톡 눌렀으면 계속 구한다(T5-92, 12/23 선생님: "구하기가 안눌리는 버그" — 5초를 꾹 눌러야 하는 줄 모르고 한 번 누르면 아무 일도 없었다) */
  function release() { if (holding && performance.now() - pressedAt < TAP_MS) latched = true; else stopHold(); }
  function stopHold() {
    if (!holding) return;
    sendHold(holding, false);
    holding = 0; latched = false; rescue.classList.remove('going');
    rescue.style.setProperty('--p', '0');
  }
  rescue.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); rescue.setPointerCapture(e.pointerId); press(); });
  rescue.addEventListener('pointerup', release);
  rescue.addEventListener('pointercancel', release);
  const { signal } = net;
  addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.repeat && active) press(); }, { signal });
  addEventListener('keyup', e => { if (e.code === 'KeyR') release(); }, { signal });
  signal.addEventListener('abort', () => {
    clearTimeout(speechTimer);
    clearTimeout(noteTimer);
    style.remove();
    document.body.classList.remove('seated', 'caught');
    hideFx.dispose();
    cocoa.hide();
    edge.set(false);
  }, { once:true });

  /** The player's own shoes: one sample per stride on the floor they are on (the server never needs to know). */
  function ownSteps() {
    const p = player.pos, last = stepAt;
    stepAt = { x: p.x, z: p.z };
    if (!last || player.hiddenIn || player.crouching) { stepAcc = 0; return; }
    const moved = Math.hypot(p.x - last.x, p.z - last.z);
    if (moved > 2) { stepAcc = 0; return; }       // teleport (server correction, floor change)
    stepAcc += moved;
    const stride = player.running ? .95 : .72;
    if (stepAcc < stride) return;
    stepAcc -= stride;
    const room = world.roomAt(p.x, p.z);
    c.audio.play('step', undefined, { surface: room.type === 'stair' ? 'stair' : surfaceAt(player.floorId, p.x, p.z), self: true, extraDb: player.running ? 0 : -3 });
  }

  /** Crouching or standing up: a short rustle of cloth (SOUND.md: fabric, 0.3 s, quiet). Hiding has its own sound. */
  function crouchCloth() {
    if (player.crouching === wasCrouch) return;
    wasCrouch = player.crouching;
    if (!player.hiddenIn) c.audio.sample('fabric', undefined, { db: -10, length: .3 });
  }

  /** The nearest caught teammate, while I stand free in the waiting room — any distance inside the room (T5-56; ui/rescue.ts). */
  function findRescueTarget(): number {
    const snap = remote.snapshot;
    if (!active || caught || !snap || !holdRoom || player.floorId !== holdRoom.floor || player.hiddenIn) return 0;
    const inRoom = world.roomAt(player.pos.x, player.pos.z).id === holdRoom.id;
    return pickRescueTarget(snap.p, me, team(), id => c.players().find(p => p.id === id)?.team, player.pos, inRoom, holding);
  }

  // ---------- chaser lines, first sight ----------
  function chaserLinesStep() {
    const ci = remote.chaserInfo;
    if (!ci || ci.mode === CHASER_STATE.DAY) { prevMode = ci?.mode ?? -1; return; }
    const d = Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z);
    const near = d <= CHASER.SIGHT;
    // 장소에 맞는 말(T5-102): 처음엔 무섭고, 알고 나면 다르게 들린다. 쫓는 중에는 하지 않는다
    if (ci.mode !== CHASER_STATE.CHASE && (c.chaserFloor() ?? player.floorId) === player.floorId) {
      const room = world.roomAt(player.pos.x, player.pos.z);
      const stands = (q: { pos: { x: number; z: number } }) => Math.hypot(ci.x - q.pos.x, ci.z - q.pos.z) < 0.8;
      if (hallSolved && hallSaid < 2 && room.id === HALL_ROOM && d <= HALL_HEAR && clock >= hallAt && TOUR && (hallSaid === 0 ? stands(TOUR.stage) : TOUR.spots.some(q => stands(q.at)))) {
        speak(hallSaid === 0 ? lines.place.song : lines.place.curtain);
        hallSaid++; hallAt = clock + 3; humAt = Math.max(humAt, clock + 14); prevMode = ci.mode;
        return;
      }
      if (room.type === 'cafeteria' && near && world.roomAt(ci.x, ci.z).id === room.id && clock - cafeAt > 45) { cafeAt = clock; humAt = Math.max(humAt, clock + 10); prevMode = ci.mode; speak(lines.place.cafe); return; }
    }
    if (chaseStartDue(prevMode, ci.mode, prevTarget, ci.target)) say('chaseStart', near);
    prevTarget = ci.target;
    if (ci.mode !== prevMode) {
      if (ci.mode === CHASER_STATE.SUSPECT) say('suspect', near);
      else if (ci.mode === CHASER_STATE.SEARCH && prevMode === CHASER_STATE.CHASE) say('lost', near);
      prevMode = ci.mode;
    }
    if (ci.mode === CHASER_STATE.PATROL && near && clock >= humAt) {
      humAt = clock + 12 + Math.random() * 8;
      speak(pick(chaserLines.patrolHum));
      c.audio.play('chaserHum', { x: ci.x, z: ci.z });
    }
    if (!seenOnce && near && d > 0.01) {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const facing = ((ci.x - player.pos.x) * fx + (ci.z - player.pos.z) * fz) / d;
      if (facing >= FIRST_SIGHT_COS && !segmentsBlock(sightWalls(getFloor(layout, player.floorId), c.stateOf), player.pos, { x: ci.x, z: ci.z })) {
        seenOnce = true;
        speak(lines.firstSight[0] ?? '');
      }
    }
  }

  return {
    get active() { return active; },
    get caught() { return caught !== null; },
    /** T4-2a memo handle (debug / captures: load(skeleton), setStatus(fake team status)) */
    memo,
    puzzle, teachers,
    /** '스토리만 보기'(?mode=story, solo/story.ts, T5-112)가 장면을 넘기는 손잡이. 수업에서는 아무도 부르지 않는다 */
    tell: {
      begin() { told = true; coach.skip(); moments.keep(); telling.keep(); },
      /** 밤 화면이 열렸나(암전과 프롤로그가 끝났나) */
      get ready() { return active && nightT >= openedAt; },
      /** 떠 있는 것을 모두 거둔다: 다음 장면은 빈 화면에서 시작한다 */
      clear() {
        moments.clear(); telling.clear(); exitAsk.close(); puzzle.close(); c.map.close(); clearTimeout(speechTimer); speech.textContent = '';
        listAt = -1; hallSaid = 0; hallAt = 0; this.passed();
      },
      /** 강당에 불을 켜고 교무부장님이 다녀가기를 기다리는 중인가. passed = 기다림을 끝낸다 → 그림 한 장이 뜬다 */
      get visiting() { return hallVisit !== null; },
      passed: hallOver,
    },
    /** 지금 할 일이 있는 방까지의 길(지도가 쓴다). goal = 그 방, 안에 들어와 있어도 */
    way, get goal() { return way.room ?? hereGoal; },
    /** 노트에 아직 안 본 장면 수(나간 뒤 기다리는 화면의 노트 단추) */
    get fresh() { return freshScenes; },
    /** Put the player at a server-style spot (also used by the net test to walk routes). */
    place,
    /** The player pressed 'interact' (any object): the investigate hint has done its job. */
    noteInteract() { lastInteractAt = clock; },
    /** B0 reached (screen is black): enter the night at the server's spawn. */
    start(spawn: Spawn | null | undefined, late = false) {
      if (active) return;
      active = true; pushNotes = 0;
      c.root.classList.add('night');
      speech.textContent = '';
      c.art.setTimeOfDay('night', true);
      const s = spawn ?? (welcome.pos ? { ...welcome.pos } : null);
      if (s) place(s);
      c.hint.textContent = '';
      const back = welcome.phase === 'playing' || welcome.phase === 'paused';      // reloaded in the middle of the night: no prologue again, six black seconds are long with her on the floor (T5-104)
      nightOpen({ late: late || back, solo, common: !!welcome.free, now: serverNow(), endsAt });
      // B0 keeps the screen black while the prologue is read; a late joiner just opens from black with one line (lines.lateJoin).
      const black = late || back ? LATE_BLACK_MS : FEEL.NIGHT_FADE_MS;
      openedAt = (black + 600) / 1000;
      setTimeout(() => {
        if (signal.aborted || ended) return;
        c.root.classList.remove('blackout', 'dismissed');
        if (late) {
          c.root.querySelector('.caption')!.textContent = lines.lateJoin[0] ?? '';
          c.hideStory(FEEL.SUBTITLE_MS);
        } else c.hideStory();
      }, black);
    },
    /** 교사가 멈춘 동안에도 지도는 펴 볼 수 있다: 갈 방만 다시 본다 */
    still() { wayStep(0, true); },
    /** Every frame while the night runs. smooth = net.getInterpolated() result (or null). */
    update(dt: number, now: number, serverTs: number | null) {
      if (!active) return;
      clock += dt;
      if (serverTs !== null) offset = serverTs + NET.INTERP_MS - now;
      if (endsAt !== null) {
        const seconds = Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
        if (seconds !== lastSecond) { timer.textContent = formatTime(seconds); nightClock(serverNow(), endsAt); }
        lastSecond = seconds;
      }
      doors.update(serverNow()); telling.step(now); telling.aside(puzzle.open || c.map.isOpen || teachers.open);
      document.body.classList.toggle('seated', !!caught && cocoa.isShown);     // 대기석: 이동 버튼·걷기 안내 숨김
      document.body.classList.toggle('caught', !!caught);                     // 잡힌 동안: 일반 조작(조이스틱·달리기·웅크리기·조사) 숨김, 잡힘 전용만
      if (caught) {
        c.worldPrompt.hide(); coach.step(0, 0, player.yaw, false); wayStep(dt, false);
        if (pendingPlace && clock - foundAt >= HOLD_FOUND_S) { const s = pendingPlace; pendingPlace = null; place(s); }
        player.seated = cocoa.isShown;
        if (telling.open) c.input.drop(); else if (player.seated) player.lookAround(dt);
        memoStep();
        styleUi.update({ floor: getFloor(layout, player.floorId), pos: player.pos, free: false, caught: true, seated: cocoa.isShown });
        c.touch.sync(1, false);
        c.input.takeThrow(); c.input.takeFlash(); c.touch.setThrow(throwState());
        // 기다리는 1분은 읽을 시간이다: 큰 단추로 노트를 편다(T5-116). 전에는 게임과 상관없는 분실물 상자의 글이 나와, 왜 뜨는지 알 수 없었다
        c.touch.setPrompt(cocoa.isShown ? (puzzle.bookOpen ? story.cover.close : ui.puzzle.seatNote) : null);
        if (c.input.takeEdges().interact && cocoa.isShown) puzzle.toggleBook(true);
        if (!cocoa.isShown && clock - foundAt >= HOLD_FOUND_S) { cocoa.setSolo(!c.players().some(p => p.id !== me && !!p.team && p.team === team())); cocoa.show(caught.releaseAt, RULES.SELF_RELEASE_S * 1000); hideFx.cancel(); }
        if (cocoa.isShown && !cocoaSayAt) cocoaSayAt = clock + 5;                       // 코코아를 건네며 한마디(T5-102)
        if (cocoaSayAt > 0 && clock >= cocoaSayAt) { cocoaSayAt = -1; seatTipAt = clock + 5; speak(lines.place.cocoa); }
        if (seatTipAt && clock >= seatTipAt) { seatTipAt = 0; if (!puzzle.open) speak(story.cover.seat); }      // 앉아 있는 동안이 읽을 시간이다(T5-106)
        moments.step(dt, cocoa.isShown && !puzzle.open && !c.map.isOpen && !telling.busy, speech.textContent === '');
        cocoa.setWiping(styleUi.wiping);
        cocoa.update(serverNow());
        edge.set(false);
        rescue.classList.remove('on');
        return;
      }
      if (spareUntil > serverNow()) {      // 틴트 봐주기 중: 제자리에서 닦는 중
        c.input.takeThrow(); c.input.takeFlash(); player.frozen = true; player.update(dt); c.worldPrompt.hide();
        styleUi.update({ floor: getFloor(layout, player.floorId), pos: player.pos, free: false, caught: false });
        c.touch.sync(player.stamina, false, c.audio.volume); c.touch.setThrow('dim'); c.touch.setPrompt(null);
        rescue.classList.remove('on');
        return;
      }
      if (telling.open) c.input.drop();
      player.frozen = exitAsk.open || telling.open; player.seated = false; cocoaSayAt = 0; seatTipAt = 0;
      if (c.input.takeThrow()) throwChalk();
      flashStep(); if (c.input.takeFlash()) toggleFlash();
      flights.update(dt, player.floorId);
      player.update(dt);
      hintsStep(dt);
      memoStep();
      styleUi.update({ floor: getFloor(layout, player.floorId), pos: player.pos, free: !ended && !player.hiddenIn && !puzzle.open && !c.map.isOpen, caught: false });
      edgeStep();
      doorPushStep(dt);
      if (now - lastSent >= 1000 / NET.POSE_HZ) {
        net.send({ t: 'pose', ...player.getPose() });
        lastSent = now;
      }
      const key = player.prompt?.key;
      const at = remote.chaserInfo, chased = !!at && at.mode === CHASER_STATE.CHASE && at.target === me;      // 쫓기는 동안 단추는 숨기와 문의 것이다
      if (chased) teachers.close();
      const puzzled = puzzle.label(player.prompt, !!player.hiddenIn), free = !puzzled && !chased && !player.hiddenIn && !puzzle.open && !c.map.isOpen && !telling.open && !exitAsk.open && !ended && !escapedHeard;
      teachers.update(dt, { floor: player.floorId, pos: player.pos, yaw: player.yaw, eyeY: player.camY(), room: world.roomAt(player.pos.x, player.pos.z).id, walls: world.walls() }, free);
      const claim = puzzled ?? teachers.label;
      c.hint.style.opacity = claim ? '0' : '';     // T5-55: at the puzzle prop the bottom note would cover it
      c.touch.setPrompt(claim ?? (key && !player.hideLocked ? (ui.act as Record<string, string>)[key] ?? null : null));
      c.worldPrompt.update({
        guides: [...puzzle.guide(), ...hideCue()],
        floor: getFloor(layout, player.floorId), stateOf: id => c.stateOf(id), groundAt: (x, z, y) => c.world.groundAt(x, z, y),
        prompt: player.prompt, label: claim, labelAt: puzzled ? puzzle.labelSpot(player.prompt, !!player.hiddenIn) : teachers.spot, anchor: id => c.world.puzzleSpot(`tag|${id}`)?.at ?? null, pos: player.pos, holdingChalk: held, suppressed: !!player.hiddenIn || teachers.open || c.root.classList.contains('puzzle-open') || exitAsk.open || ended || escapedHeard,
      });
      c.touch.sync(player.stamina, player.crouching, c.audio.volume, !!player.hiddenIn);
      c.touch.setThrow(throwState());

      const ci = remote.chaserInfo;
      // T3-70: the opening spot (B1a). The light pushes the blue squeeze away; controls stay locked until the spot is open (and a beat after, until the caught cut)
      hideFx.update(serverNow());
      if (!player.hiddenIn && hideFx.opening) hideFx.cancel();
      player.hideLocked = hideFx.opening || clock - foundAt < HOLD_FOUND_S;
      const chasedMe = !telling.open && !!ci && ci.mode === CHASER_STATE.CHASE && ci.target === me;      // 읽는 동안은 쫓기지 않는다
      const mode = heartMode(telling.open ? null : ci, me, !!player.hiddenIn);
      const depth = heart.update(dt, mode, ci ? Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) : Infinity);
      edge.set(chasedMe && !player.hideLocked);
      edge.depth(depth);
      hallVisitStep(dt); hallPassed();
      wayStep(dt, nightT >= openedAt && !player.hiddenIn && !chasedMe && !ended && !escapedHeard);
      const calm = !chasedMe && !puzzle.open && !teachers.open && !c.map.isOpen && !exitAsk.open && !rushing() && !telling.busy && nightT >= openedAt, quiet = speech.textContent === '';
      moments.step(dt, calm && !hallVisit, quiet);
      oneMoreStep();
      danger(!!player.hiddenIn, chasedMe, ci ? Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) : Infinity);
      ownSteps();
      crouchCloth();
      if (!telling.open) chaserLinesStep();

      const target = findRescueTarget();
      if (holding && holding !== target) stopHold();
      rescueTarget = target;
      rescue.classList.toggle('on', !!target);
      if (holding) {
        const t = performance.now();
        if ((c.players().find(p => p.id === holding)?.style ?? 0) & STYLE_MASK) holdSince = t;      // 아직 화장을 지우는 중: 다 지우면 그때부터 센다(서버와 같다)
        if (t - holdSentAt > 700) { holdSentAt = t; sendHold(holding, true); }      // 문턱에서 눌러 서버가 아직 방 밖으로 알았거나 메시지가 빠졌어도 이어지게 다시 알린다(이미 세고 있으면 그대로)
        rescue.classList.toggle('going', latched);
      }
      if (holding) rescue.style.setProperty('--p', String(Math.min(1, (performance.now() - holdSince) / (RULES.RESCUE_HOLD_S * 1000))));
    },
  };
}
