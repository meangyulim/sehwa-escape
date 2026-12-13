// 소리 창구 (CONTRACTS 1절: audio.play(name, pos?)). 실제 소리 파일(client/public/audio, 시작 뒤에 받음)을 engine.ts 로 틀고,
// 파일이 아직 없을 때의 구두·코코아 종소리와 순찰 콧노래만 WebAudio 로 합성한다.
// 위치가 있는 소리는 듣는 사람과의 거리로 작아지고(SOUND.md 믹싱 1: ((R-d)/(R-1))² ) 멀수록 먹먹해지며, 좌우로 치우친다.
// 브라우저 규칙상 첫 터치·키 입력 뒤에 소리가 난다(engine 이 입력 이벤트에서 자동 unlock).
import type { Vec2 } from '@sehwa/shared/types';
import { SAMPLES, dbToGain, type SampleName } from './manifest';
import { engine, type PlayOpts, type Voice } from './engine';

export type SoundName = 'chaserStep' | 'chaserStepRun' | 'cocoaChime' | 'chaserHum' | 'step' | 'heartBeat';
export type Surface = 'tile' | 'wood' | 'stair';
export interface GameSoundOpts {
  /** 바닥 재질: 구두·운동화 표본을 고른다. 기본 tile (복도) */
  surface?: Surface;
  /** step 에서 본인의 발인가(-4 dB) 남의 발인가(-8 dB) */
  self?: boolean;
  /** 같은 층 닫힌 문 너머 등으로 더 줄이는 양(dB) */
  extraDb?: number;
  /** heartBeat: 음량 0..1 (GDD 4-3 ③ 0.3~1.0) */
  level?: number;
}

/** 이 거리(m) 밖에서는 구두 소리가 들리지 않는다. 시야(14m)보다 조금 멀리서 들려야 "소리가 먼저 온다" */
export const HEAR_MAX = 24;

/** 최대 가청 거리 R 에 대한 이득 0..1 (1m 안은 1, R 에서 0) */
export function gainAt(d: number, range = HEAR_MAX): number {
  if (d <= 1) return 1;
  if (d >= range) return 0;
  const k = (range - d) / (range - 1);
  return k * k;
}

export class GameAudio {
  private lx = 0; private lz = 0; private lyaw = 0;
  private flip = 0;
  /** 교사의 관전 화면처럼 소리를 내면 안 되는 인스턴스 */
  private readonly mute: boolean;

  constructor(opts: { silent?: boolean } = {}) { this.mute = opts.silent === true; }

  get volume(): number { return engine.volume; }
  set volume(v: number) { engine.setVolume(v); }
  unlock(): void { engine.unlock(); }

  /** 듣는 사람 위치와 바라보는 방향(PlayerController.yaw 와 같은 값) */
  setListener(p: Vec2, yaw: number): void { this.lx = p.x; this.lz = p.z; this.lyaw = yaw; }

  /** 거리 감쇠 이득 0..1 (1m 안은 1, HEAR_MAX 에서 0) */
  static gainAt(d: number): number { return gainAt(d); }

  /** 듣는 사람 기준 거리·좌우를 PlayOpts 로. 안 들리면 null */
  private spatial(pos: Vec2 | undefined, range: number): Pick<PlayOpts, 'level' | 'pan' | 'open'> | null {
    if (!pos) return {};
    const dx = pos.x - this.lx, dz = pos.z - this.lz, d = Math.hypot(dx, dz);
    const level = gainAt(d, range);
    if (level < .005) return null;
    // 카메라 오른쪽 = (cos yaw, -sin yaw) (PlayerController 의 시점 규칙)
    const pan = d > .01 ? Math.max(-1, Math.min(1, ((dx * Math.cos(this.lyaw) - dz * Math.sin(this.lyaw)) / d) * .8)) * Math.min(1, d / 3) : 0;
    return { level, pan, open: Math.max(.2, 1 - d / range) };
  }

  /** 표본 이름으로 직접 (사물·방·UI 소리). pos 가 있으면 그 자리에서 나는 소리 */
  sample(name: SampleName, pos?: Vec2, o: PlayOpts = {}): Voice | null {
    if (this.mute) return null;
    const sp = this.spatial(pos, SAMPLES[name].range ?? 20);
    if (!sp) return null;
    return engine.play(name, { ...o, ...sp, level: (sp.level ?? 1) * (o.level ?? 1) });
  }

  play(name: SoundName, pos?: Vec2, o: GameSoundOpts = {}): void {
    if (this.mute) return;
    if (name === 'chaserStep' || name === 'chaserStepRun') {
      const run = name === 'chaserStepRun', surface = o.surface ?? 'tile';
      const pick: SampleName = surface === 'stair' ? 'heel-stair' : surface === 'wood' ? 'heel-wood' : (this.flip++ & 1) ? 'heel-hall-b' : 'heel-hall-a';
      const sp = this.spatial(pos, SAMPLES[pick].range ?? HEAR_MAX);
      if (!sp) return;
      // 달릴 때는 발 간격만 줄고 표본은 같다. 조금만 세게
      if (engine.has(pick)) { engine.play(pick, { ...sp, db: (run ? 1.5 : 0) + (o.extraDb ?? 0) }); return; }
      if (engine.running_ && engine.allows('personal')) this.heelSynth(sp, run ? 1.25 : 1);
      return;
    }
    if (name === 'step') {
      const surface = o.surface ?? 'tile';
      const pick: SampleName = surface === 'stair' ? 'step-stair' : `step-${surface}-${(this.flip++ & 1) ? 'b' : 'a'}`;
      const sp = this.spatial(pos, SAMPLES[pick].range ?? 12);
      if (!sp) return;
      engine.play(pick, { ...sp, db: (o.self === false ? -4 : 0) + (o.extraDb ?? 0) });
      return;
    }
    if (name === 'cocoaChime') {
      if (engine.has('mug')) engine.play('mug');
      else if (engine.running_ && engine.allows('personal')) this.chimeSynth();
      return;
    }
    if (name === 'heartBeat') {
      // 파일이 생기면 'heart-beat' 표본(SOUND_ASSETS 후보)을 먼저 쓰고, 없으면 낮은 두 박(쿵-쿵)을 합성한다
      const lv = Math.max(0, Math.min(1, o.level ?? 1));
      if (engine.has('heart-beat' as SampleName)) engine.play('heart-beat' as SampleName, { level: lv });
      else if (engine.running_ && engine.allows('personal')) this.heartSynth(lv);
      return;
    }
    if (name === 'chaserHum') {
      const sp = this.spatial(pos, 16);
      if (sp && engine.running_ && engine.allows('personal')) this.hum(sp);
    }
  }

  // ---------- 합성 (파일이 아직 없을 때의 구두·코코아, 순찰 콧노래) ----------
  private out(sp: Pick<PlayOpts, 'level' | 'pan'>): GainNode | null {
    const ctx = engine.ctx, bus = engine.synthOut;
    if (!ctx || !bus) return null;
    const g = ctx.createGain(); g.gain.value = sp.level ?? 1;
    if (sp.pan && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = sp.pan; g.connect(p); p.connect(bus);
    } else g.connect(bus);
    return g;
  }

  /** 구두 굽: 짧은 노이즈 딸깍(대역 통과) + 낮은 울림. 교무부장님은 일정한 리듬이라 매번 같은 소리 */
  private heelSynth(sp: Pick<PlayOpts, 'level' | 'pan' | 'open'>, k: number): void {
    const ctx = engine.ctx, out = this.out(sp);
    if (!ctx || !out || !engine.noise) return;
    const t0 = ctx.currentTime, muffle = sp.open ?? 1;
    const src = ctx.createBufferSource(); src.buffer = engine.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100 * muffle + 500; bp.Q.value = 1.1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600 + 5400 * muffle;
    const e = ctx.createGain();
    e.gain.setValueAtTime(.0001, t0);
    e.gain.exponentialRampToValueAtTime(.55 * k, t0 + .004);
    e.gain.exponentialRampToValueAtTime(.0001, t0 + .075);
    src.connect(bp); bp.connect(lp); lp.connect(e); e.connect(out);
    src.start(t0, Math.random() * .2, .09);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + .09);
    const oe = ctx.createGain();
    oe.gain.setValueAtTime(.0001, t0);
    oe.gain.exponentialRampToValueAtTime(.4 * k, t0 + .006);
    oe.gain.exponentialRampToValueAtTime(.0001, t0 + .11);
    o.connect(oe); oe.connect(out);
    o.start(t0); o.stop(t0 + .13);
  }

  /** 심장 한 박: 낮은 사인 두 번(쿵·쿵), 둘째가 조금 작다. 높은 소리·붉은 기 없음 */
  private heartSynth(level: number): void {
    const ctx = engine.ctx, out = this.out({});
    if (!ctx || !out) return;
    const t0 = ctx.currentTime;
    for (const [dt, f0, amp] of [[0, 62, .55], [.17, 52, .38]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t0 + dt); o.frequency.exponentialRampToValueAtTime(f0 * .62, t0 + dt + .13);
      const e = ctx.createGain();
      e.gain.setValueAtTime(.0001, t0 + dt);
      e.gain.exponentialRampToValueAtTime(amp * level, t0 + dt + .012);
      e.gain.exponentialRampToValueAtTime(.0001, t0 + dt + .16);
      o.connect(e); e.connect(out);
      o.start(t0 + dt); o.stop(t0 + dt + .18);
    }
  }

  /** 잡힘 컷의 따뜻한 두 음 (머그잔 부딪는 느낌의 부드러운 종소리) */
  private chimeSynth(): void {
    const ctx = engine.ctx, out = this.out({});
    if (!ctx || !out) return;
    const t0 = ctx.currentTime;
    for (const [f, dt] of [[523.25, 0], [783.99, .16]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const e = ctx.createGain();
      e.gain.setValueAtTime(.0001, t0 + dt);
      e.gain.exponentialRampToValueAtTime(.28, t0 + dt + .02);
      e.gain.exponentialRampToValueAtTime(.0001, t0 + dt + 1.4);
      o.connect(e); e.connect(out);
      o.start(t0 + dt); o.stop(t0 + dt + 1.5);
    }
  }

  /** 순찰의 네 마디 (SOUND.md): 4/4, 분당 80박, 입을 다문 '음' — 기본음에 약한 두 번째 배음. 낮에도 밤에도 같은 곡조·음색 */
  private hum(sp: Pick<PlayOpts, 'level' | 'pan' | 'open'>): void {
    const ctx = engine.ctx, out = this.out(sp);
    if (!ctx || !out) return;
    const beat = 60 / 80, hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
    // [MIDI 음, 박 길이] — D4=62 F#4=66 E4=64 B3=59 A4=69, 음 사이 쉼 포함
    const tune: [number, number, number][] = [
      [62, 0, 2], [66, 2, 1], [64, 3, 1],
      [59, 4, 2], [62, 6, 1],
      [64, 8, 1], [66, 9, 1], [69, 10, 1], [64, 11, 1],
      [62, 12, 3],
    ];
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 + 1500 * (sp.open ?? 1); lp.connect(out);
    const peak = .09 * dbToGain(-4), t0 = ctx.currentTime + .02;
    for (const [n, b, len] of tune) {
      const t = t0 + b * beat, dur = len * beat * .92;
      const e = ctx.createGain();
      e.gain.setValueAtTime(.0001, t);
      e.gain.linearRampToValueAtTime(peak, t + .09);
      e.gain.setValueAtTime(peak * .8, t + Math.max(.1, dur - .2));
      e.gain.linearRampToValueAtTime(.0001, t + dur);
      e.connect(lp);
      for (const [mult, amp] of [[1, 1], [2, .22]] as const) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n) * mult;
        o.frequency.setValueAtTime(hz(n) * mult, t);
        const v = ctx.createGain(); v.gain.value = amp;
        // 아주 느린 떨림: 사람의 콧소리 같게
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const ld = ctx.createGain(); ld.gain.value = hz(n) * mult * .004;
        lfo.connect(ld); ld.connect(o.frequency);
        o.connect(v); v.connect(e);
        o.start(t); o.stop(t + dur + .05); lfo.start(t); lfo.stop(t + dur + .05);
      }
    }
  }
}

/** 한 곡조의 길이(초): 4마디 × 4박 ÷ 80bpm */
export const HUM_SECONDS = 12;
