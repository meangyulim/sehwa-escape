// One shared WebAudio engine for the whole client (SOUND.md "믹싱"): a single AudioContext, the sample cache, the voice limit,
// who-hears-what by device role/mode, and the looped music/air that scenes only *declare* (setLoop) and the engine keeps true.
// Files are never part of the first load: preload() runs after the first input. A missing or late file is silent (callers may
// fall back to a synth), and never delays a scene clock.
import { createMediaChannel, normalizeMode, type MediaChannel } from './mediaChannel';
import { SAMPLES, SAMPLE_NAMES, dbToGain, type Bus, type Channel, type SampleName } from './manifest';

export type Mode = 'on' | 'off';
export type Role = 'student' | 'teacher';
interface Stored { mode: Mode; volume: number; teacher: boolean }

const KEY = 'sehwa.sound';
const MAX_VOICES = 12, P0_SLOTS = 2;
/** Tablet speakers are small: everything is lifted a little before the limiter, while the samples are mastered at -22 dBFS RMS. */
const MAKEUP = 1.7;
/** one mix for every student device: common music/air sit 5 dB lower (30 devices share one room; earphone users just turn the device volume up) */
const COMMON_TRIM_DB = -5;
const load = (): Stored => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Stored>;
    return { mode: normalizeMode(s.mode), volume: typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : .8, teacher: s.teacher === true };
  } catch { return { mode: 'on', volume: .8, teacher: false }; }
};

export interface PlayOpts {
  /** extra level in dB on top of the table (call-site mix: own action -4, someone else's -8 ...) */
  db?: number;
  /** playback rate (pitch); 1 = as recorded */
  rate?: number;
  pan?: number;
  /** 0..1 low-pass openness; 1 = open */
  open?: number;
  /** seconds from now */
  delay?: number;
  /** start inside the file (seconds) */
  offset?: number;
  /** stop after this many seconds (with a short fade) */
  length?: number;
  /** linear level 0..1 on top of everything (distance gain) */
  level?: number;
  /** request a different bus than the manifest's */
  bus?: Bus;
  /** who may hear it, instead of the manifest's channel (a lure broadcast is for the floor's devices, whatever their mode) */
  ch?: Channel;
}
export interface Voice { stop(fade?: number): void }
interface Active { pri: number; level: number; end: number; stop(f: number): void }
export interface LoopSpec {
  name: SampleName;
  /** linear level */
  level?: number;
  fade?: number;
  /** cycle: align to the wall clock so every device is at the same place (modulo the file length). */
  sync?: boolean;
  /** play `on` seconds then rest `off` seconds on the wall clock (sync only) */
  cycle?: { on: number; off: number };
  /** play exactly once (music one-shots), not looped */
  once?: boolean;
  /** play only from this point of the file (seconds) and stop after `length` */
  offset?: number;
  length?: number;
}
interface LoopRun { spec: LoopSpec; src: AudioBufferSourceNode | null; gain: GainNode | null; timer: number }

class Engine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  role: Role = 'student';
  private stored = load();
  private buses = {} as Record<Bus, GainNode>;
  private duckNode: GainNode | null = null;
  private buffers = new Map<SampleName, AudioBuffer>();
  private loading = new Map<SampleName, Promise<void>>();
  private actives = new Set<Active>();
  private wanted = new Map<string, LoopSpec>();
  private running = new Map<string, LoopRun>();
  private listeners = new Set<() => void>();
  private noiseBuf: AudioBuffer | null = null;
  private media: MediaChannel | null = null;
  private unlocked = false;
  private paused = false;
  /** debug: how many sample voices were started / dropped (?mode=sound and the browser check read this) */
  stats = { played: 0, dropped: 0, silent: 0 };

  constructor() {
    // T5-16: any input unlocks, in the capture phase (buttons stop pointerdown from bubbling). iOS Safari only lets resume() win inside
    // touchend / click on some versions, so every input of the press is tried until the context runs and the media channel is open.
    const go = () => { if (!this.settled()) this.unlock(); };
    for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'] as const) addEventListener(ev, go, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend(); else this.wake();
    });
    addEventListener('pageshow', () => { this.wake(); });
    addEventListener('focus', () => { this.wake(); });
  }

  // ---------- settings ----------
  get mode(): Mode { return this.stored.mode; }
  get volume(): number { return this.stored.volume; }
  get teacherOn(): boolean { return this.stored.teacher; }
  setRole(role: Role): void { if (this.role !== role) { this.role = role; this.changed(); } }
  setMode(mode: Mode): void { this.stored.mode = mode; this.save(); this.changed(); }
  /** T5-70 (12/22): a student page starts silent until the student presses the sound button (a sound that was 'on' from load
   *  could stay unheard after loading). Not saved: the stored choice stays as it was until the student presses */
  startOff(): void { if (this.stored.mode !== 'off') { this.stored.mode = 'off'; this.changed(); } }
  setVolume(v: number): void { this.stored.volume = Math.min(1, Math.max(0, v)); this.save(); this.applyMaster(); }
  setTeacherOn(on: boolean): void { this.stored.teacher = on; this.save(); this.changed(); }
  /** is this device allowed to make a sound of this channel right now */
  allows(ch: Channel): boolean {
    if (this.role === 'teacher') return this.stored.teacher && ch !== 'personal';
    return this.stored.mode !== 'off';
  }
  /** 30 devices share one room: the common music and air sit lower (SOUND.md). Bells/chimes stay. */
  private trim(name: SampleName): number {
    const d = SAMPLES[name];
    return this.role === 'student' && d.ch === 'common' && d.bus !== 'sfx' ? COMMON_TRIM_DB : 0;
  }
  /** why a file of this channel cannot be heard on this device right now (null = audible); short dev token for the sound test */
  whyMuted(ch: Channel): string | null {
    if (this.role === 'teacher') return !this.stored.teacher ? 'speaker off' : ch === 'personal' ? 'personal: student only' : null;
    return this.stored.mode === 'off' ? 'muted' : null;
  }
  /** play now, or load the file first and play when it arrives (for clicks on a not-yet-loaded file) */
  playSoon(name: SampleName, o: PlayOpts = {}): void {
    if (this.buffers.has(name)) { this.play(name, o); return; }
    if (!this.ctx || !this.allows(o.ch ?? SAMPLES[name].ch)) return;
    void this.fetch(name).then(() => { this.play(name, o); });
  }
  /** the whole device is silent (muted student, teacher speaker off) */
  get silent(): boolean { return this.role === 'teacher' ? !this.stored.teacher : this.stored.mode === 'off'; }
  onChange(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.stored)); } catch { /* private mode: keep it for this visit */ } }
  private changed() {
    this.applyMedia();
    this.applyMaster();
    this.reconcile();
    this.relevel();
    void this.preload();
    for (const fn of [...this.listeners]) fn();
  }
  /** iOS: sound on the media channel (ignores the silent switch) while this device sounds; released when muted. Needs a user input to start. */
  private applyMedia() {
    if (!this.unlocked) return;
    this.media ??= createMediaChannel(navigator as never, () => new Audio());
    this.media.set(!this.silent);
  }
  private applyMaster() { if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.silent || this.paused ? 0 : this.stored.volume, this.ctx.currentTime, this.paused ? .06 : .02); }
  /** the teacher paused the round: everything goes quiet at once; declared loops keep their place and the current scene is simply heard again on resume (no replay of missed one-shots) */
  setPaused(on: boolean): void { if (this.paused === on) return; this.paused = on; this.applyMaster(); }

  // ---------- context ----------
  /** the context runs and the media channel (iOS silent switch) is open: further inputs have nothing to unlock */
  private settled(): boolean { return !!this.ctx && this.ctx.state === 'running' && (!this.media || this.media.ok || this.silent); }
  /** back from another tab / the lock screen / a phone call: resume if the system stopped us ('suspended' or iOS 'interrupted') */
  private wake(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || document.hidden) return;
    if (ctx.state !== 'running') void ctx.resume().then(() => { this.reconcile(); }, () => { /* the next input retries */ });
    this.applyMedia();
  }
  unlock(): AudioContext | null {
    this.unlocked = true;
    this.applyMedia();
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = this.ctx = new AC();
      // loops that were declared before the context could run start the moment it does (no need to toggle the sound button)
      ctx.onstatechange = () => { if (ctx.state === 'running') { this.applyMaster(); this.reconcile(); } };
      // last stage: a soft limiter so overlapping voices never clip (SOUND.md: final peak <= -1 dBFS)
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .2;
      this.master = ctx.createGain(); this.master.gain.value = this.silent || this.paused ? 0 : this.stored.volume;
      const makeup = ctx.createGain(); makeup.gain.value = MAKEUP;
      this.master.connect(makeup); makeup.connect(lim); lim.connect(ctx.destination);
      this.duckNode = ctx.createGain();
      this.duckNode.connect(this.master);
      this.buses.sfx = ctx.createGain(); this.buses.sfx.connect(this.master);
      this.buses.music = ctx.createGain(); this.buses.music.connect(this.duckNode);
      this.buses.amb = ctx.createGain(); this.buses.amb.connect(this.duckNode);
      const n = ctx.sampleRate;
      this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      void this.preload();
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running' && !document.hidden) {
      void ctx.resume().then(() => { this.reconcile(); }, () => { /* not allowed yet: the next input retries */ });
      // iOS wants a sound started inside the gesture itself: one silent sample
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch { /* ignore */ }
    }
    this.reconcile();
    return ctx;
  }
  get running_(): boolean { return !!this.ctx && this.ctx.state === 'running'; }
  /** a one-second noise buffer for the few synthesized sounds (hum, breath fallback, shoes fallback) */
  get noise(): AudioBuffer | null { return this.noiseBuf; }
  /** where synthesized sounds plug in (honours mode, volume and the limiter) */
  get synthOut(): AudioNode | null { return this.buses.sfx ?? null; }

  // ---------- files ----------
  has(name: SampleName): boolean { return this.buffers.has(name); }
  buffer(name: SampleName): AudioBuffer | undefined { return this.buffers.get(name); }
  duration(name: SampleName): number { return this.buffers.get(name)?.duration ?? SAMPLES[name].sec; }
  /** fetch + decode (once). Never rejects: a missing file only stays silent. */
  fetch(name: SampleName): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.buffers.has(name)) return Promise.resolve();
    let p = this.loading.get(name);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(b => ctx.decodeAudioData(b))
        .then(buf => { this.buffers.set(name, buf); this.reconcile(); })
        .catch(() => { this.loading.delete(name); });
      this.loading.set(name, p);
    }
    return p;
  }
  /** After the first input: the cut's files first, then the rest of what this device may ever play (not on a muted device). */
  async preload(names: readonly SampleName[] = SAMPLE_NAMES): Promise<void> {
    if (!this.ctx || this.silent) return;
    const ok = names.filter(n => this.allows(SAMPLES[n].ch));
    const first = ok.filter(n => SAMPLES[n].early), rest = ok.filter(n => !SAMPLES[n].early);
    await Promise.all(first.map(n => this.fetch(n)));
    for (const n of rest) await this.fetch(n);
  }

  // ---------- one-shots ----------
  /** Start a one-shot. Returns null when it is not audible here (muted, not allowed, file not ready, voice limit). */
  play(name: SampleName, o: PlayOpts = {}): Voice | null {
    const def = SAMPLES[name], ctx = this.ctx, buf = this.buffers.get(name);
    if (!ctx || ctx.state !== 'running' || !this.master) return null;
    if (!this.allows(o.ch ?? def.ch)) { this.stats.silent++; return null; }
    if (!buf) return null;
    const level = o.level ?? 1;
    if (level < .004) return null;
    if (!this.room(def.pri, level)) { this.stats.dropped++; return null; }
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = dbToGain(def.db + (o.db ?? 0) + this.trim(name)) * level;
    let tail: AudioNode = src;
    if (o.open !== undefined && o.open < .995) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = 1800 + 8200 * Math.max(0, Math.min(1, o.open)); lp.Q.value = .5;
      tail.connect(lp); tail = lp;
    }
    tail.connect(g); tail = g;
    if (o.pan && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); tail.connect(p); tail = p;
    }
    tail.connect(this.buses[o.bus ?? def.bus]);
    const len = Math.min(o.length ?? Infinity, (buf.duration - (o.offset ?? 0)) / (o.rate ?? 1));
    const end = t0 + len;
    src.start(t0, o.offset ?? 0, Math.min(buf.duration - (o.offset ?? 0), len * (o.rate ?? 1)));
    const act: Active = {
      pri: def.pri, level, end,
      stop: (f: number) => {
        const now = Math.max(ctx.currentTime, t0);
        g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + f);
        try { src.stop(now + f + .01); } catch { /* already ended */ }
      },
    };
    if (o.length !== undefined) { g.gain.setValueAtTime(g.gain.value, Math.max(t0, end - .04)); g.gain.linearRampToValueAtTime(0, end); }
    this.actives.add(act);
    src.onended = () => { this.actives.delete(act); src.disconnect(); };
    this.stats.played++;
    if (def.pri === 0) this.duckFor(.08, .7);
    return { stop: (f = .03) => act.stop(f) };
  }

  /** the voice limit: 12 at once, the last two places only for P0; drop the weakest (lowest priority, then quietest) first */
  private room(pri: number, level: number): boolean {
    const now = this.ctx!.currentTime;
    for (const a of [...this.actives]) if (a.end < now) this.actives.delete(a);
    const limit = pri === 0 ? MAX_VOICES : MAX_VOICES - P0_SLOTS;
    if (this.actives.size < limit) return true;
    let weak: Active | null = null;
    for (const a of this.actives) if (!weak || a.pri > weak.pri || (a.pri === weak.pri && a.level < weak.level)) weak = a;
    if (weak && (weak.pri > pri || (weak.pri === pri && weak.level < level))) { weak.stop(.03); this.actives.delete(weak); return true; }
    return false;
  }

  /** P0 on: music and air go 6 dB lower for 80 ms and come back in 0.7 s (SOUND.md mixing 3) */
  duckFor(attack: number, release: number) {
    const ctx = this.ctx, d = this.duckNode;
    if (!ctx || !d) return;
    const t = ctx.currentTime;
    d.gain.cancelScheduledValues(t); d.gain.setValueAtTime(d.gain.value, t);
    d.gain.linearRampToValueAtTime(.5, t + attack); d.gain.linearRampToValueAtTime(1, t + attack + release);
  }
  /** hold the music/air low for a scene (hiding, chase) and release it */
  duckTo(level: number, seconds = 1) {
    const ctx = this.ctx, d = this.duckNode;
    if (!ctx || !d) return;
    d.gain.cancelScheduledValues(ctx.currentTime); d.gain.setTargetAtTime(level, ctx.currentTime, seconds / 3);
  }
  stopAll(fade = .05) { for (const a of [...this.actives]) a.stop(fade); }

  // ---------- declared loops ----------
  /** Declare that this loop should be sounding (until clearLoop). The engine starts it when it is audible and the file is here. */
  setLoop(key: string, spec: LoopSpec | null): void {
    if (spec === null) { this.wanted.delete(key); this.halt(key, .6); return; }
    const old = this.wanted.get(key);
    this.wanted.set(key, spec);
    if (old && old.name === spec.name && this.running.has(key)) { this.level(key, spec); return; }
    this.halt(key, spec.fade ?? .4);
    void this.fetch(spec.name);
    this.reconcile();
  }
  clearLoop(key: string, fade = .6) { this.wanted.delete(key); this.halt(key, fade); }
  clearAllLoops(fade = .6) { for (const k of [...this.wanted.keys()]) this.clearLoop(k, fade); }
  hasLoop(key: string) { return this.wanted.has(key); }

  private level(key: string, spec: LoopSpec) {
    const r = this.running.get(key);
    if (r?.gain && this.ctx) r.gain.gain.setTargetAtTime(dbToGain(SAMPLES[spec.name].db + this.trim(spec.name)) * (spec.level ?? 1), this.ctx.currentTime, .15);
    if (r) r.spec = spec;
  }
  private halt(key: string, fade: number) {
    const r = this.running.get(key);
    if (!r) return;
    this.running.delete(key);
    clearTimeout(r.timer);
    this.release(r, fade);
  }
  private release(r: LoopRun, fade: number) {
    const ctx = this.ctx;
    if (!ctx || !r.src || !r.gain) return;
    const t = ctx.currentTime;
    r.gain.gain.cancelScheduledValues(t); r.gain.gain.setValueAtTime(r.gain.gain.value, t); r.gain.gain.linearRampToValueAtTime(0, t + fade);
    try { r.src.stop(t + fade + .02); } catch { /* ended */ }
    r.src = null;
  }
  /** make the running set equal the wanted set (mode changes, files arriving, the context waking up) */
  private reconcile() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    for (const [key, spec] of this.wanted) {
      const def = SAMPLES[spec.name], audible = this.allows(def.ch) && this.buffers.has(spec.name);
      const r = this.running.get(key);
      if (audible && !r) this.start(key, spec);
      else if (!audible && r) this.halt(key, .1);
    }
    for (const key of [...this.running.keys()]) if (!this.wanted.has(key)) this.halt(key, .3);
  }
  /** a mode change re-levels loops that are already sounding (trim) */
  private relevel() { for (const [key, r] of this.running) if (r.gain && r.src) this.level(key, r.spec); }
  /** Seamless loop window. mp3 decoders prepend encoder delay, so the decoded buffer is longer than the manifest length (`sec`);
   *  the extra samples sit at the FRONT, so loop from (duration - sec) to the end. Works the same on iOS (WebAudio loopStart/loopEnd). */
  loopPoints(name: SampleName): { start: number; end: number } {
    const buf = this.buffers.get(name), def = SAMPLES[name];
    if (!buf) return { start: 0, end: 0 };
    const pad = buf.duration - def.sec;
    const start = pad > 0 && pad < .1 ? pad : 0;
    return { start, end: buf.duration };
  }
  private start(key: string, spec: LoopSpec) {
    const ctx = this.ctx!, def = SAMPLES[spec.name], buf = this.buffers.get(spec.name)!;
    const run: LoopRun = { spec, src: null, gain: null, timer: 0 };
    this.running.set(key, run);
    const begin = (offset: number, remaining: number) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = !spec.once && !!def.loop && !spec.length;
      if (src.loop) { const lp = this.loopPoints(spec.name); src.loopStart = lp.start; src.loopEnd = lp.end; }
      const g = ctx.createGain(), peak = dbToGain(def.db + this.trim(spec.name)) * (spec.level ?? 1), fade = spec.fade ?? 1.2, t = ctx.currentTime;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(fade, remaining / 2));
      src.connect(g); g.connect(this.buses[def.bus]);
      const len = Math.min(remaining, spec.length ?? Infinity, spec.once ? buf.duration - offset : Infinity);
      if (Number.isFinite(len)) {
        const tail = Math.min(spec.once || spec.length ? 1.5 : 1.2, len / 2);
        g.gain.setValueAtTime(peak, t + len - tail); g.gain.linearRampToValueAtTime(0, t + len);
        src.start(t, offset, len);
        run.timer = window.setTimeout(() => { if (this.running.get(key) === run && spec.once) { this.running.delete(key); this.wanted.delete(key); } }, len * 1000 + 100);
      } else src.start(t, offset);
      run.src = src; run.gain = g;
    };
    const dur = buf.duration;
    if (spec.sync && spec.cycle) {
      const { on, off } = spec.cycle, period = on + off;
      const step = () => {
        if (this.running.get(key) !== run) return;
        const wall = (Date.now() / 1000) % period;
        if (wall < on) { begin(wall % dur, on - wall); run.timer = window.setTimeout(step, (period - wall) * 1000 + 30); }
        else run.timer = window.setTimeout(step, (period - wall) * 1000 + 30);
      };
      step();
    } else begin(spec.offset ?? (spec.sync ? (Date.now() / 1000) % dur : 0), Infinity);
  }
}

export const engine = new Engine();
/** debug handle for the sound-test page and the Playwright check */
(window as unknown as { __sound?: Engine }).__sound = engine;
