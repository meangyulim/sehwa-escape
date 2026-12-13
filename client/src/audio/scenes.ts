// Scene scores (docs/SOUND.md "장면별 큐"): what each scene declares or plays. Screens call these one-liners; the engine decides
// whether this device may hear it (teacher speaker / student speaker / earphone / muted) and keeps declared loops true.
// Shared rule: a sound that was missed (file late, tab asleep) is never played in a rush afterwards.
import { engine } from './engine';

type Cancel = () => void;
const later = (ms: number, fn: () => void): number => window.setTimeout(fn, Math.max(0, ms));

/** 대기: 교사·이어폰에서 `wait` 10초 두 바퀴 + 20초 쉼을 벽시계에 맞춰 반복(30대가 어긋나지 않게). 시작 신호에 0.2초 안에 내린다. */
export function waitMusic(on: boolean): void {
  engine.setLoop('music', on ? { name: 'wait', sync: true, cycle: { on: 20, off: 20 }, level: 1, fade: 1.2 } : null);
  if (!on) engine.clearLoop('music', .2);
  else { engine.clearLoop('far', 1); actsHeard.clear(); }     // a new round: the result sheet's crickets stop, the acts can be heard again
}

/** 방송 차임: 330→440→550 Hz, 0.45초 간격 (SOUND.md). 같은 종 표본의 음높이만 바꾼다. */
export function broadcastChime(personal = false): void {
  // a lure broadcast opens with the mic pop (N10), then the chime
  if (personal) engine.play('mic-click');
  [.75, 1, 1.25].forEach((rate, i) => engine.play('bell', { rate, delay: (personal ? .3 : 0) + i * .45, length: .9, ch: personal ? 'both' : undefined }));
}

/** 낮 한 컷(A0, 20초). elapsed = 컷이 시작된 지 몇 초 지났나(늦게 들어오면 지난 소리는 틀지 않는다). 돌려주는 함수가 컷을 끝낸다. */
export function dayCut(elapsed: number): Cancel {
  const timers: number[] = [];
  const at = (t: number, fn: () => void) => { if (t >= elapsed - .3) timers.push(later((t - elapsed) * 1000, fn)); };
  // a state (air that is on, lights that hum) is joined at once when the cut is already past it; only one-shots are never played late
  const state = (from: number, until: number, fn: () => void) => { if (elapsed < until) timers.push(later((from - elapsed) * 1000, fn)); };
  // 0~1.6초: 종례 종 두 음 (440→330 Hz, 0.5초 간격)
  at(0, () => engine.play('bell', { length: 1.1 }));
  at(.5, () => engine.play('bell', { rate: .75, length: 1.1 }));
  // 2초부터 교실 공기. 종이·분필은 멀리 하나씩, 전등 소리는 소등까지
  state(1.6, 21, () => engine.setLoop('air', { name: 'school', level: .8, fade: 2 }));
  state(2, 12.9, () => engine.setLoop('lights', { name: 'fluor', level: .8, fade: .6 }));
  at(3.2, () => engine.play('paper', { db: -6, length: .9, open: .5 }));
  at(7.4, () => engine.play('chalk-mark', { db: -6, open: .5 }));
  // 13초: 소등. 전등 스위치와 함께 형광등을 끈다
  at(12.9, () => { engine.play('switch-off'); engine.clearLoop('lights', .12); });
  return () => { timers.forEach(clearTimeout); engine.clearLoop('lights', .2); };
}

/** B0: 어깨에 가방의 천 한 번, 공기는 school 만 낮게 + 창가 바람. 첫 60초 뒤 night 앞 5초를 한 번 낮게 연다. */
export function nightOpen(late: boolean): void {
  engine.clearLoop('lights', .1);
  if (!late) engine.play('fabric', { delay: .2 });
  engine.setLoop('air', { name: 'school', level: .55, fade: 2.5 });
  engine.setLoop('wind', { name: 'wind', level: .5, fade: 3 });
  later(60000, () => engine.setLoop('motif', { name: 'night', once: true, length: 5, level: .55, fade: 1.5 }));
}

/** 막이 처음 바뀔 때 개인 음악 한 차례: 2막 `night` 11.71초, 3막 `home` 15초. 되짚어도 다시 틀지 않는다. */
const actsHeard = new Set<number>();
export function actMusic(act: 1 | 2 | 3): void {
  if (actsHeard.has(act)) return;
  actsHeard.add(act);
  if (act === 2) engine.setLoop('music', { name: 'night', once: true, level: .8, fade: 1.5 });
  if (act === 3) engine.setLoop('music', { name: 'home', once: true, level: .8, fade: 1.5 });
}

/** 일시정지: 모든 소리를 바로 내린다. 재개하면 지금 장면의 반복음만 이어지고 놓친 일회음은 틀지 않는다. */
export function pauseSound(on: boolean): void { engine.setPaused(on); }

/** 숨었거나 추격당하는 동안 개인 음악·공기를 걷는다(놓치면 1초에 걸쳐 원래대로). */
export function tension(on: boolean): void { engine.duckTo(on ? .2 : 1, on ? .6 : 1); }

/** B2 잡힘 → 2층 교무실: 머그와 전기포트. 이어폰은 `wait` 한 주기를 작게 회상한다. */
export function caughtOffice(): void {
  engine.clearLoop('wind', .6);
  engine.clearLoop('music', .4);
  engine.duckTo(1, .1);
  engine.play('mug', { delay: .9 });
  engine.setLoop('kettle', { name: 'kettle', level: .7, fade: 1.5 });
}
/** B3 풀려남: 포트와 음악을 0.4초에 내리고 복도 소리로 돌아간다. */
export function leaveOffice(): void {
  engine.clearLoop('kettle', .4);
  engine.clearLoop('music', .4);
  engine.setLoop('wind', { name: 'wind', level: .5, fade: 1.5 });
}

/** B5 조 탈출: 열쇠 → 문 → 밤바람. 음악과 바람은 ✓가 보이기 전에 모두 끈다(endCredits). */
export function escaped(): void {
  engine.play('key');
  engine.play('slam', { delay: .5, db: -6 });
  engine.setLoop('wind', { name: 'wind', level: 1, fade: 1 });
}

/** B5·B6 귀가 명단: 음악 없음. 펜과 먼 귀뚜라미만. 나머지 소리는 모두 끈다. rows = 펜으로 ✓를 칠 횟수 */
export function results(rows: number): void {
  engine.stopAll(.4);
  for (const k of ['air', 'wind', 'music', 'motif', 'lights', 'roomhum', 'kettle']) engine.clearLoop(k, .8);
  engine.setLoop('far', { name: 'crickets', level: 1, fade: 2 });
  const n = Math.min(Math.max(rows, 0), 8);
  for (let i = 0; i < n; i++) later(1200 + i * 950, () => engine.play(i % 2 ? 'check-b' : 'check-a', { db: -2 }));
}

/** 아침 컷(STORY 아침, 5초): 귀뚜라미를 걷고 아침 학교 소리(`school` 고리)만 작게 1.5초에 걸쳐 올린다. 대사·음악 없음. morningEnd()로 끈다. */
export function morningOpen(): void {
  engine.clearLoop('far', .4);
  engine.setLoop('air', { name: 'school', level: .35, fade: 1.5 });
}
export function morningEnd(): void { engine.clearLoop('air', .4); }

export function stopAllScenes(): void { engine.clearAllLoops(.4); engine.stopAll(.2); }
