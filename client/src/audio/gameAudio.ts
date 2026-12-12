// 소리 창구 (CONTRACTS 1절: audio.play(name, pos?)). 파일 없이 WebAudio 로 합성한다(첫 로딩 용량 0).
// 위치가 있는 소리는 듣는 사람과의 거리로 작아지고(제곱 감쇠) 멀수록 먹먹해지며(저역 통과), 좌우로 치우친다.
// 브라우저 규칙상 첫 터치·키 입력 뒤에 소리가 난다(unlock 은 입력 이벤트에서 자동 호출).
import type { Vec2 } from '@sehwa/shared/types';

export type SoundName = 'chaserStep' | 'chaserStepRun' | 'cocoaChime';

/** 이 거리(m) 밖에서는 구두 소리가 들리지 않는다. 시야(14m)보다 조금 멀리서 들려야 "소리가 먼저 온다" */
export const HEAR_MAX = 24;

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lx = 0; private lz = 0; private lyaw = 0;
  volume = 0.8;

  constructor() {
    const go = () => this.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) addEventListener(ev, go, { passive: true });
  }

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      const n = Math.floor(this.ctx.sampleRate * 0.3);
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** 듣는 사람 위치와 바라보는 방향(PlayerController.yaw 와 같은 값) */
  setListener(p: Vec2, yaw: number): void { this.lx = p.x; this.lz = p.z; this.lyaw = yaw; }

  /** 거리 감쇠 이득 0..1 (1m 안은 1, HEAR_MAX 에서 0) */
  static gainAt(d: number): number {
    if (d <= 1) return 1;
    if (d >= HEAR_MAX) return 0;
    const k = 1 - (d - 1) / (HEAR_MAX - 1);
    return k * k;
  }

  play(name: SoundName, pos?: Vec2): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running') return;
    let gain = 1, pan = 0, muffle = 1;
    if (pos) {
      const dx = pos.x - this.lx, dz = pos.z - this.lz, d = Math.hypot(dx, dz);
      gain = GameAudio.gainAt(d);
      if (gain < 0.005) return;
      muffle = Math.max(0.25, 1 - d / HEAR_MAX);
      // 카메라 오른쪽 = (cos yaw, -sin yaw) (PlayerController 의 시점 규칙)
      if (d > 0.01) pan = Math.max(-1, Math.min(1, ((dx * Math.cos(this.lyaw) - dz * Math.sin(this.lyaw)) / d) * 0.8)) * Math.min(1, d / 3);
    }
    const out: AudioNode = this.chain(ctx, gain, pan);
    const t0 = ctx.currentTime;
    if (name === 'chaserStep' || name === 'chaserStepRun') this.heel(ctx, out, t0, name === 'chaserStepRun' ? 1.25 : 1, muffle);
    else if (name === 'cocoaChime') this.chime(ctx, out, t0);
  }

  private chain(ctx: AudioContext, gain: number, pan: number): AudioNode {
    const g = ctx.createGain(); g.gain.value = gain;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      g.connect(p); p.connect(this.master!);
    } else g.connect(this.master!);
    return g;
  }

  /** 구두 굽: 짧은 노이즈 딸깍(대역 통과) + 낮은 울림. 교무부장님은 일정한 리듬이라 매번 같은 소리 */
  private heel(ctx: AudioContext, out: AudioNode, t0: number, k: number, muffle: number): void {
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100 * muffle + 500; bp.Q.value = 1.1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600 + 5400 * muffle;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t0);
    e.gain.exponentialRampToValueAtTime(0.55 * k, t0 + 0.004);
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
    src.connect(bp); bp.connect(lp); lp.connect(e); e.connect(out);
    src.start(t0, Math.random() * 0.2, 0.09);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.09);
    const oe = ctx.createGain();
    oe.gain.setValueAtTime(0.0001, t0);
    oe.gain.exponentialRampToValueAtTime(0.4 * k, t0 + 0.006);
    oe.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    o.connect(oe); oe.connect(out);
    o.start(t0); o.stop(t0 + 0.13);
  }

  /** 잡힘 컷의 따뜻한 두 음 (머그잔 부딪는 느낌의 부드러운 종소리) */
  private chime(ctx: AudioContext, out: AudioNode, t0: number): void {
    for (const [f, dt] of [[523.25, 0], [783.99, 0.16]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t0 + dt);
      e.gain.exponentialRampToValueAtTime(0.28, t0 + dt + 0.02);
      e.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 1.4);
      o.connect(e); e.connect(out);
      o.start(t0 + dt); o.stop(t0 + dt + 1.5);
    }
  }
}
