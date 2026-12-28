// Scene scores (docs/SOUND.md "장면별 큐"): what each scene declares or plays. Screens call these one-liners; the engine decides
// whether this device may hear it (teacher speaker / student device / muted / effects only) and keeps declared loops true.
// Shared rule: a sound that was missed (file late, tab asleep) is never played in a rush afterwards.
//
// Music (T5-85, the teacher asked for it in every scene; the pieces are in manifest.ts, the reasons in docs/SOUND.md):
//   waiting = the title tune · day cut = the day tune · night = one piece per act · last five minutes · chase · office · after escaping ·
//   epilogue + morning = the day tune again. The checklist itself (B5, B6) stays without music: only the pen and the crickets.
// In a class every device plays the same piece at the same place (server clock), so thirty of them are one tune in the room. That is why
// the night's act follows the class clock there; alone it follows the floors.
import { RULES } from '@sehwa/shared/constants';
import { engine } from './engine';
import type { SampleName } from './manifest';
import { pianoRate } from '../ui/deviceLogic';
import { SONG_S, songOf } from './song';

type Cancel = () => void;
type Act = 1 | 2 | 3;
const later = (ms: number, fn: () => void): number => window.setTimeout(fn, Math.max(0, ms));

/** GDD 3막 구조: the act of the class by minutes into the night (0~10, 10~23, 23~; STORY 3막) */
const ACT_AT_S = [0, 10 * 60, 23 * 60] as const;
/** seconds into the day cut when its tune enters (the bell first), and how late the night's first piece comes in after B0 begins */
const DAY_IN_S = 1.8, NIGHT_IN_S = 5;
/** the chime of the five-minute warning rings out before the last piece starts */
const HURRY_IN_S = 2.4;

/** What the night plays under everything. `on` between B0 and the end; the office and the last five minutes come before the act. */
const night = { on: false, solo: false, common: false, began: 0, act: 1 as Act, actAt: 0, hurryAt: null as number | null, office: false };
const NIGHT_PIECE = { 1: 'bgm-night1', 2: 'bgm-night2', 3: 'bgm-night3' } as const satisfies Record<Act, SampleName>;

/** the server time the act's piece counts from */
const actStart = (act: Act, began: number): number => began + (act === 1 ? NIGHT_IN_S : ACT_AT_S[act - 1]!) * 1000;
function nightMusic(fade: number): void {
  if (!night.on) return;
  if (night.office) { engine.setLoop('music', { name: 'bgm-office', sync: !night.solo, fade }); return; }
  // alone nobody else has to be in step: a piece starts from its first note
  if (night.hurryAt !== null) { engine.setLoop('music', { name: 'bgm-last5', sync: night.solo ? false : night.hurryAt, fade }); return; }
  engine.setLoop('music', { name: NIGHT_PIECE[night.act], sync: night.solo ? false : night.actAt, fade });
  // the piece after this one, fetched early. Asked when the time comes: the act may have moved on meanwhile; the free class's tunes go round (3, then 1)
  later(20000, () => { const next = night.act < 3 ? night.act + 1 : night.common ? 1 : 0; if (night.on && next) engine.soon(NIGHT_PIECE[next as Act]); });
}

/** Waiting room (and the login screen before it): the title tune, everywhere at the same place, for as long as it is on. */
export function waitMusic(on: boolean): void {
  if (!on) { engine.clearLoop('music', .5); return; }
  engine.clearLoop('far', 1);     // a new round: the result sheet's crickets stop
  Object.assign(night, { on: false, act: 1, hurryAt: null, office: false });
  calm(0);
  engine.setLoop('music', { name: 'bgm-title', sync: true, fade: .25 });
  engine.soon('bgm-day');
}

let wall: boolean | null = null;
/** The classroom's own speaker: the teacher's desk and the front screen (T5-145). The title tune while nobody plays; while any room does, the night's air
 *  and the tune every tablet is on. Call about once a second. */
export function classroom(playing: boolean, now: number): void {
  if (!playing) {
    if (wall === false) return;
    if (wall) { engine.clearLoop('air', 1); engine.clearLoop('wind', 1); }
    wall = false; waitMusic(true); return;
  }
  const w = wallAct(now);
  if (!wall) {
    wall = true;
    engine.setLoop('air', { name: 'school', level: .55, fade: 2.5 });
    engine.setLoop('wind', { name: 'wind', level: .5, fade: 3 });
    Object.assign(night, { on: true, solo: false, common: true, began: now, hurryAt: null, office: false, ...w });
    nightMusic(3);
  } else if (w.actAt !== night.actAt) { Object.assign(night, w); nightMusic(4); }
}

/** 방송 차임: 330→440→550 Hz, 0.45초 간격 (SOUND.md). 같은 종 표본의 음높이만 바꾼다. */
export function broadcastChime(personal = false): void {
  // a lure broadcast opens with the mic pop (N10), then the chime
  if (personal) engine.play('mic-click');
  [.75, 1, 1.25].forEach((rate, i) => engine.play('bell', { rate, delay: (personal ? .3 : 0) + i * .45, length: .9, ch: personal ? 'both' : undefined }));
}

/** 낮 한 컷(A0, 20초). elapsed = 컷이 시작된 지 몇 초 지났나(늦게 들어오면 지난 소리는 틀지 않는다). at = 컷이 시작된 서버 시각(ms, 음악 박자 맞춤).
 *  돌려주는 함수가 컷을 끝낸다. */
export function dayCut(elapsed: number, at: number): Cancel {
  const timers: number[] = [];
  const cue = (t: number, fn: () => void) => { if (t >= elapsed - .3) timers.push(later((t - elapsed) * 1000, fn)); };
  // a state (air that is on, lights that hum) is joined at once when the cut is already past it; only one-shots are never played late
  const state = (from: number, until: number, fn: () => void) => { if (elapsed < until) timers.push(later((from - elapsed) * 1000, fn)); };
  // 0~1.6초: 종례 종 두 음 (440→330 Hz, 0.5초 간격)
  cue(0, () => engine.play('bell', { length: 1.1 }));
  cue(.5, () => engine.play('bell', { rate: .75, length: 1.1 }));
  // 1.8초부터 낮의 곡(파일이 해가 지는 동안 스스로 잦아든다), 2초부터 교실 공기. 종이·분필은 멀리 하나씩, 전등 소리는 소등까지
  engine.setLoop('music', { name: 'bgm-day', once: true, sync: at + DAY_IN_S * 1000, fade: .8 });
  state(1.6, 21, () => engine.setLoop('air', { name: 'school', level: .8, fade: 2 }));
  state(2, 12.9, () => engine.setLoop('lights', { name: 'fluor', level: .8, fade: .6 }));
  cue(3.2, () => engine.play('paper', { db: -6, length: .9, open: .5 }));
  cue(7.4, () => engine.play('chalk-mark', { db: -6, open: .5 }));
  // 13초: 소등. 전등 스위치와 함께 형광등을 끈다
  cue(12.9, () => { engine.play('switch-off'); engine.clearLoop('lights', .12); });
  timers.push(later(4000, () => engine.soon('bgm-night1', 'bgm-chase')));
  return () => { timers.forEach(clearTimeout); engine.clearLoop('lights', .2); };
}

export interface NightSound {
  late: boolean;
  /** one player alone (?mode=solo): the acts follow the floors, nothing has to be in step */
  solo: boolean;
  /** the server clock now, and when this night ends (ms; null = not known yet) */
  now: number;
  endsAt: number | null;
  /** a free class (T5-143): the rooms of one classroom began at different times. The act goes by the clock on the wall, so they still play one tune together */
  common?: boolean;
}
/** how long each night piece stays in a free class */
const WALL_MS = 8 * 60_000;
const wallAct = (now: number): { act: Act; actAt: number } => { const slot = Math.floor(now / WALL_MS); return { act: (slot % 3 + 1) as Act, actAt: slot * WALL_MS }; };
/** B0: 어깨에 가방의 천 한 번, 공기는 school 만 낮게 + 창가 바람. 몇 초 조용히 두었다가 1막 곡이 낮게 들어온다. */
export function nightOpen(o: NightSound): void {
  engine.clearLoop('lights', .1);
  if (!o.late) engine.play('fabric', { delay: .2 });
  engine.setLoop('air', { name: 'school', level: .55, fade: 2.5 });
  engine.setLoop('wind', { name: 'wind', level: .5, fade: 3 });
  const began = o.endsAt === null ? o.now : o.endsAt - RULES.GAME_MIN * 60_000;
  Object.assign(night, { on: true, solo: o.solo, common: !!o.common, began, act: 1, actAt: actStart(1, began), hurryAt: null, office: false, ...(o.common ? wallAct(o.now) : {}) });
  engine.clearLoop('music', 1.5);     // the end of the day tune, if the cut was cut short
  const quiet = NIGHT_IN_S * 1000 - (o.now - began);     // what is left of the quiet opening; none for whoever comes (back) into a running night
  if (quiet <= 0) { nightClock(o.now, o.endsAt); nightMusic(3); } else later(quiet, () => nightMusic(6));
  engine.soon('bgm-chase');
}
/** The class clock moved on (call about once a second): the act and the last five minutes of a class follow it. */
export function nightClock(now: number, endsAt: number | null): void {
  if (!night.on || endsAt === null) return;
  const began = endsAt - RULES.GAME_MIN * 60_000, s = (now - began) / 1000;
  const warnAt = endsAt - RULES.TIME_WARN_MIN * 60_000;
  if (Math.abs(began - night.began) > 1000) {     // the teacher paused: the whole night moved, and its music with it (whoever joins later counts from here too)
    night.began = began; if (!night.common) night.actAt = actStart(night.act, began);
    if (night.hurryAt !== null) night.hurryAt = warnAt + HURRY_IN_S * 1000;
    if (!night.common || night.hurryAt !== null) nightMusic(1);
  }
  if (night.hurryAt === null && now >= warnAt) { night.hurryAt = warnAt + HURRY_IN_S * 1000; nightMusic(2.5); return; }
  if (night.solo || night.hurryAt !== null) return;
  if (night.common) { const w = wallAct(now); if (w.actAt !== night.actAt) { Object.assign(night, w); nightMusic(4); } return; }
  const act: Act = s >= ACT_AT_S[2] ? 3 : s >= ACT_AT_S[1] ? 2 : 1;
  if (act !== night.act) { night.act = act; night.actAt = actStart(act, began); nightMusic(4); }
}
/** Alone: the floor's act (6~4F 1, 3~2F 2, 1F~B1 3). It only moves forward — going back up does not take the story back. */
export function nightFloor(act: Act): void {
  if (!night.on || !night.solo || act <= night.act) return;
  night.act = act;
  nightMusic(4);
}

/** 강당에 그날 못 한 곡이 흐른다(T5-102): 우리 조가 음악실에서 친 네 음으로 시작해 끝까지. 그동안 밤의 곡은 비켜 있다 */
export function hallSong(first: readonly string[]): void {
  if (!night.on || night.office) return;
  engine.clearLoop('music', .6);
  // 한꺼번에 걸면 동시에 낼 수 있는 소리 수(12)를 넘는다: 음마다 조금 앞서 하나씩 건다
  const t0 = performance.now() + HALL_IN_S * 1000;
  for (const n of songOf(first)) later(t0 + n.at * 1000 - 120 - performance.now(), () => { if (night.on && !night.office) engine.play('piano-g', { rate: pianoRate(n.semi), delay: Math.max(0, (t0 + n.at * 1000 - performance.now()) / 1000), db: n.db, length: n.len }); });
  later((HALL_IN_S + SONG_S) * 1000, () => { if (night.on) nightMusic(5); });
}
/** 막이 갈라지기 시작한 뒤 첫 음까지 */
const HALL_IN_S = 1.6;

/** 일시정지: 모든 소리를 바로 내린다. 재개하면 지금 장면의 반복음만 이어지고 놓친 일회음은 틀지 않는다. */
export function pauseSound(on: boolean): void { engine.setPaused(on); }

// ---------- 추격·숨기·가까워짐: 음악이 물러나고 구두 소리가 앞으로 나온다 ----------
const CHASE_HOLD_MS = 2500, CHASE_FADE_S = 1.8;
const NEAR_M = 5, FAR_M = 16, NEAR_LEVEL = .3, HIDDEN_LEVEL = .18;
let level = 1, chaseOff = 0, chasing = false;
function calm(seconds: number): void {
  clearTimeout(chaseOff); chaseOff = 0;
  if (chasing) { chasing = false; engine.clearLoop('chase', Math.max(.2, seconds)); }
  if (level !== 1) { level = 1; engine.duckTo(1, Math.max(.1, seconds)); }
}
/** Call often while the night runs. hidden = I am in a hide spot, chased = she is after me, distance = metres to her on this floor (Infinity = not here). */
export function danger(hidden: boolean, chased: boolean, distance: number): void {
  if (chased) {
    clearTimeout(chaseOff); chaseOff = 0;
    if (!chasing) { chasing = true; engine.setLoop('chase', { name: 'bgm-chase', fade: .15 }); engine.soon('bgm-office'); }
  } else if (chasing && !chaseOff) {
    // she lost me: the tune holds on a little (chases flicker at corners), then lets go
    chaseOff = later(CHASE_HOLD_MS, () => { chaseOff = 0; chasing = false; engine.clearLoop('chase', CHASE_FADE_S); });
  }
  const near = Math.max(0, Math.min(1, (distance - NEAR_M) / (FAR_M - NEAR_M)));
  const want = chasing ? 0 : hidden ? HIDDEN_LEVEL : NEAR_LEVEL + (1 - NEAR_LEVEL) * near;
  if (Math.abs(want - level) < .06 && !(want === 1 && level !== 1) && !(want === 0 && level !== 0)) return;
  engine.duckTo(want, want < level ? .6 : 2.2);
  level = want;
}
/** nothing is after me any more (caught, spared, out): the chase tune ends now */
export function dangerOver(): void { calm(.4); }

/** B2 잡힘 → 2층 교무실: 머그와 전기포트, 그리고 교무실의 곡. */
export function caughtOffice(): void {
  engine.clearLoop('wind', .6);
  calm(.4);
  engine.play('mug', { delay: .9 });
  engine.setLoop('kettle', { name: 'kettle', level: .7, fade: 1.5 });
  engine.clearLoop('music', .5);
  night.office = true;
  later(1100, () => { if (night.office) nightMusic(1.5); });
}
/** B3 풀려남: 포트와 곡을 내리고 복도 소리로 돌아간다. */
export function leaveOffice(): void {
  engine.clearLoop('kettle', .4);
  if (night.on) engine.setLoop('wind', { name: 'wind', level: .5, fade: 1.5 });
  night.office = false;
  nightMusic(2);
}

/** B5 조 탈출: 열쇠 → 문 → 밤바람. 음악과 바람은 ✓가 보이기 전에 모두 끈다(endCredits). */
export function escaped(): void {
  night.on = false;
  calm(.4);
  engine.clearLoop('music', 1.2);
  engine.play('key');
  engine.play('slam', { delay: .5, db: -6 });
  engine.setLoop('wind', { name: 'wind', level: 1, fade: 1 });
  engine.soon('bgm-away');
}
/** B5a 돌아보는 학교: 먼저 나온 조가 교무부장님을 따라가 보는 동안. */
export function awayMusic(): void { engine.setLoop('music', { name: 'bgm-away', sync: !night.solo, fade: 3 }); }

/** B5·B6 귀가 명단: 음악 없음. 펜과 먼 귀뚜라미만. 나머지 소리는 모두 끈다. rows = 펜으로 ✓를 칠 횟수 */
export function results(rows: number): void {
  night.on = false;
  calm(.4);
  engine.stopAll(.4);
  for (const k of ['air', 'wind', 'music', 'lights', 'roomhum', 'kettle']) engine.clearLoop(k, .8);
  engine.setLoop('far', { name: 'crickets', level: 1, fade: 2 });
  engine.soon('bgm-ending');
  const n = Math.min(Math.max(rows, 0), 8);
  for (let i = 0; i < n; i++) later(1200 + i * 950, () => engine.play(i % 2 ? 'check-b' : 'check-a', { db: -2 }));
}

/** B7 에필로그: 낮의 곡이 돌아온다(같은 선율, 긴 여백). since = 곡의 첫 음에 해당하는 서버 시각(ms): 조마다 명단이 끝나는 때가 몇 초씩 달라도 한 박자로 */
export function endingMusic(since: number): void { engine.setLoop('music', { name: 'bgm-ending', once: true, sync: since, fade: 1 }); }

/** 아침 컷(STORY 아침, 5초): 귀뚜라미를 걷고 아침 학교 소리(`school` 고리)를 작게 1.5초에 걸쳐 올린다. 대사 없음, 에필로그의 곡이 그대로 이어진다. morningEnd()로 끈다. */
export function morningOpen(): void {
  engine.clearLoop('far', .4);
  engine.setLoop('air', { name: 'school', level: .35, fade: 1.5 });
}
export function morningEnd(): void { engine.clearLoop('air', .4); }

export function stopAllScenes(): void { night.on = false; wall = null; calm(.2); engine.clearAllLoops(.4); engine.stopAll(.2); }
