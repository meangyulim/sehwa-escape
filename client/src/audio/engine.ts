// One shared WebAudio engine for the whole client (SOUND.md "믹싱"): a single AudioContext, the sample cache, the voice limit,
// who-hears-what by device role/mode, and the looped music/air that scenes only *declare* (setLoop) and the engine keeps true.
// Files are never part of the first load. T5-85: files are fetched and decoded without waiting for an input (an OfflineAudioContext can
// decode before the browser allows sound), so the title tune starts the moment the sound button is pressed. A muted device only fetches
// what that press must answer with. A missing or late file is silent (callers may fall back to a synth), and never delays a scene clock.
import { createMediaChannel, normalizeMode, type MediaChannel } from './mediaChannel';
import { SAMPLES, SAMPLE_NAMES, dbToGain, isMusic, type Bus, type Channel, type SampleName } from './manifest';

/** on = everything, fx = no music (steps and effects only), off = silent */
export type Mode = 'on' | 'fx' | 'off';
export type Role = 'student' | 'teacher';
interface Stored { mode: Mode; volume: number; teacher: boolean; show: boolean }

const KEY = 'sehwa.sound', TAB = 'sehwa.sound.tab';
const MAX_VOICES = 12, P0_SLOTS = 2;
/** Tablet speakers are small: everything is lifted a little before the limiter, while the samples are mastered at -22 dBFS RMS. */
const MAKEUP = 1.7;
/** one mix for every student device: the common air sits 5 dB lower (30 devices share one room; earphone users just turn the device volume up) */
const COMMON_TRIM_DB = -5;
/** music gets quieter with the number of devices in the room (they play it in step, so they add up); alone it is at full level */
export const crowdTrim = (n: number): number => (n <= 2 ? 0 : n <= 6 ? -2 : n <= 12 ? -4 : -6);
/** decoded music is kept at the files' own rate: a 2 minute piece is 17 MB instead of 26 */
const MUSIC_RATE = 32000;
/** decoded pieces kept at once (the one playing, the one before, the next) */
const MUSIC_KEEP = 3;
/** samples an mp3 decoder may leave in front (LAME encoder delay + decoder delay); browsers that trim them report the exact length */
const MP3_FRONT = 1105;
/** what the first press of the sound button must answer with at once */
const FIRST: readonly SampleName[] = ['bgm-title', 'paper'];
/** straight up to 0.75, then bending to 0.94 */
const CEILING = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return a <= .75 ? x : Math.sign(x) * (.75 + .25 * Math.tanh((a - .75) / .25)); });
const load = (): Stored => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Stored>;
    return { mode: normalizeMode(s.mode), volume: typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : .8, teacher: s.teacher === true, show: s.show !== false };
  } catch { return { mode: 'on', volume: .8, teacher: false, show: true }; }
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
  /** every device at the same place of the piece: true = from the shared clock, a number = the server time (ms) its first note belongs to */
  sync?: boolean | number;
  /** play exactly once (music one-shots), not looped */
  once?: boolean;
  /** play only from this point of the file (seconds) and stop after `length` */
  offset?: number;
  length?: number;
}
interface LoopRun { spec: LoopSpec; src: AudioBufferSourceNode | null; gain: GainNode | null; timer: number; t0: number; pos: number }

class Engine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  role: Role = 'student';
  private stored = load();
  private buses = {} as Record<Bus, GainNode>;
  /** scene level of music and air (hiding, the chaser near) → the short dip under a bell or a drum (music, air and the chase tune) → master */
  private duckNode: GainNode | null = null;
  private dipNode: GainNode | null = null;
  private clock: () => number | null = () => null;
  private crowd = 1;
  private musicUse: SampleName[] = [];
  private buffers = new Map<SampleName, AudioBuffer>();
  private loading = new Map<SampleName, Promise<void>>();
  private actives = new Set<Active>();
  private wanted = new Map<string, LoopSpec>();
  private running = new Map<string, LoopRun>();
  private listeners = new Set<() => void>();
  private noiseBuf: AudioBuffer | null = null;
  private media: MediaChannel | null = null;
  private unlocked = false;
  /** performance.now() when the context first ran; -1 = not yet */
  private since = -1;
  private seenT = -1;
  private seenAt = 0;
  /** the effects wait for this before they are fetched: on the login screen the code of the game comes first (T5-107) */
  private gate: Promise<unknown> = Promise.resolve();
  private paused = false;
  private show: '' | 'front' | 'watch' = '';
  private quiet = false;
  private linked = false;
  /** debug: how many sample voices were started / dropped (?mode=sound and the browser check read this) */
  stats = { played: 0, dropped: 0, silent: 0 };

  constructor() {
    // T5-16: any input unlocks, in the capture phase (buttons stop pointerdown from bubbling). iOS Safari only lets resume() win inside
    // touchend / click on some versions, so every input of the press is tried until the context runs and the media channel is open.
    const go = () => { if (this.stuck()) this.restart(); else if (!this.settled()) this.unlock(); };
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
  get teacherOn(): boolean { return this.show ? this.stored.show : this.stored.teacher; }
  /** What the teacher's machine shows (T5-145, 12/28 the teacher: friends who only watch the TV should hear it): '' = the desk, quiet until the speaker is
   *  switched on (R-3); 'front' = the front screen and 'watch' = following somebody, which sound until they are switched off. Only 'watch' may play
   *  what one person hears. The button remembers the desk apart from these two, and these two are one switch, also between two windows. */
  setShow(show: '' | 'front' | 'watch'): void {
    if (this.show === show) return;
    if (!this.linked) { this.linked = true; addEventListener('storage', e => { if (e.key !== KEY) return; const on = load().show; if (on !== this.stored.show) { this.stored.show = on; this.changed(); } }); }
    this.show = show; this.stored.show = load().show; this.changed();
  }
  get showing(): '' | 'front' | 'watch' { return this.show; }
  /** another window of this computer sounds now (oneVoice.ts) */
  setQuiet(on: boolean): void { if (this.quiet !== on) { this.quiet = on; this.changed(); } }
  private get speaker(): boolean { return this.teacherOn && !this.quiet; }
  setRole(role: Role): void { if (this.role !== role) { this.role = role; this.changed(); } }
  setMode(mode: Mode): void { this.stored.mode = mode; this.save(); try { sessionStorage.setItem(TAB, mode); } catch { /* private mode */ } this.changed(); }
  /** T5-107 (12/24, the teacher: "처음부터 소리나게 해줘"): a student page starts with the sound on, whatever was left on this device (a shared tablet
   *  must not stay silent because someone switched it off last week). A choice made in this tab survives a refresh. The browser holds everything
   *  back until the first touch, which the login needs anyway. T5-70 had it start off, because a sound that was 'on' could stay unheard after
   *  loading: the files came late then. Since T5-85 they are decoded ahead, every input retries, and a context that only claims to run is restarted */
  startOn(): void {
    let mode: Mode = 'on';
    try { mode = normalizeMode(sessionStorage.getItem(TAB)); } catch { /* private mode */ }
    if (this.stored.mode !== mode) { this.stored.mode = mode; this.changed(); }
  }
  /** the browser has only just let this device sound (or has not yet): the press that did it must not also switch something */
  get fresh(): boolean { return this.since < 0 || performance.now() - this.since < 700; }
  setVolume(v: number): void { this.stored.volume = Math.min(1, Math.max(0, v)); this.save(); this.applyMaster(); }
  setTeacherOn(on: boolean): void { if (this.show) this.stored.show = on; else this.stored.teacher = on; this.save(); this.changed(); }
  /** the server clock (ms) once the connection knows it: music that is in step follows it */
  setClock(fn: () => number | null): void { this.clock = fn; this.resync(); }
  /** how many devices share the room (the class roster) */
  setCrowd(n: number): void { if (crowdTrim(n) !== crowdTrim(this.crowd)) { this.crowd = n; this.relevel(); } else this.crowd = n; }
  /** may this file be heard here right now (channel by role, and no music while the button says effects only) */
  private audible(name: SampleName): boolean {
    return this.allows(SAMPLES[name].ch) && !(isMusic(name) && this.role === 'student' && this.stored.mode === 'fx');
  }
  /** is this device allowed to make a sound of this channel right now */
  allows(ch: Channel): boolean {
    if (this.role === 'teacher') return this.speaker && (ch !== 'personal' || this.show === 'watch');
    return this.stored.mode !== 'off';
  }
  /** 30 devices share one room: the common music and air sit lower (SOUND.md). Bells/chimes stay. */
  private trim(name: SampleName): number {
    const d = SAMPLES[name];
    if (this.role !== 'student' || d.bus === 'sfx') return 0;
    if (isMusic(name)) return crowdTrim(this.crowd);
    return d.ch === 'common' ? COMMON_TRIM_DB : 0;
  }
  /** why a file of this channel cannot be heard on this device right now (null = audible); short dev token for the sound test */
  whyMuted(name: SampleName): string | null {
    const ch = SAMPLES[name].ch;
    if (this.role === 'student' && this.stored.mode === 'fx' && isMusic(name)) return 'music off';
    if (this.role === 'teacher') return !this.speaker ? 'speaker off' : ch === 'personal' && this.show !== 'watch' ? 'personal: student only' : null;
    return this.stored.mode === 'off' ? 'muted' : null;
  }
  /** play now, or load the file first and play when it arrives (for clicks on a not-yet-loaded file) */
  playSoon(name: SampleName, o: PlayOpts = {}): void {
    if (this.buffers.has(name)) { this.play(name, o); return; }
    if (!this.allows(o.ch ?? SAMPLES[name].ch)) return;
    void this.fetch(name).then(() => { this.play(name, o); });
  }
  /** the whole device is silent (muted student, teacher speaker off) */
  get silent(): boolean { return this.role === 'teacher' ? !this.speaker : this.stored.mode === 'off'; }
  onChange(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.stored)); } catch { /* private mode: keep it for this visit */ } }
  private changed() {
    this.applyMedia();
    this.applyMaster();
    for (const spec of this.wanted.values()) if (this.audible(spec.name)) void this.fetch(spec.name);     // first the scene that is on now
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
  /** iOS now and then says 'running' while its clock stands still (after a call, the lock screen): nothing is heard then. Two inputs apart that see the same clock tell */
  private stuck(): boolean {
    const ctx = this.ctx, now = performance.now();
    if (!ctx || ctx.state !== 'running' || document.hidden) return false;
    if (ctx.currentTime !== this.seenT) { this.seenT = ctx.currentTime; this.seenAt = now; return false; }
    return now - this.seenAt > 700;
  }
  private restart(): void {
    const ctx = this.ctx!; this.seenT = -1;
    void ctx.suspend(); void ctx.resume().then(() => { this.reconcile(); this.resync(); }, () => { /* the next input retries */ });
    this.applyMedia();
  }
  /** back from another tab / the lock screen / a phone call: resume if the system stopped us ('suspended' or iOS 'interrupted') */
  private wake(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || document.hidden) return;
    if (ctx.state !== 'running') void ctx.resume().then(() => { this.reconcile(); this.resync(); }, () => { /* the next input retries */ });     // the context stood still meanwhile: back in step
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
      ctx.onstatechange = () => { if (ctx.state === 'running') { if (this.since < 0) this.since = performance.now(); this.applyMaster(); this.reconcile(); } };
      // last stage: a soft limiter so overlapping voices never clip (SOUND.md: final peak <= -1 dBFS)
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .2;
      this.master = ctx.createGain(); this.master.gain.value = this.silent || this.paused ? 0 : this.stored.volume;
      const makeup = ctx.createGain(); makeup.gain.value = MAKEUP;
      // the limiter lets the first milliseconds of a hit through (and lifts everything about 5 dB): a soft ceiling after it, so nothing ever clips
      const clip = ctx.createWaveShaper(); clip.curve = CEILING;
      this.master.connect(makeup); makeup.connect(lim); lim.connect(clip); clip.connect(ctx.destination);
      this.dipNode = ctx.createGain(); this.dipNode.connect(this.master);
      this.duckNode = ctx.createGain(); this.duckNode.connect(this.dipNode);
      this.buses.sfx = ctx.createGain(); this.buses.sfx.connect(this.master);
      this.buses.music = ctx.createGain(); this.buses.music.connect(this.duckNode);
      this.buses.amb = ctx.createGain(); this.buses.amb.connect(this.duckNode);
      this.buses.chase = ctx.createGain(); this.buses.chase.connect(this.dipNode);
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
  /** fetch + decode (once), with or without a running context. Never rejects: a missing file only stays silent. */
  fetch(name: SampleName): Promise<void> {
    if (this.buffers.has(name)) return Promise.resolve();
    let p = this.loading.get(name);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(b => this.decode(name, b))
        .then(buf => { this.buffers.set(name, buf); if (isMusic(name)) this.keepMusic(name); this.reconcile(); })
        .catch(() => { this.loading.delete(name); this.dropStale(name); });
      this.loading.set(name, p);
    }
    return p;
  }
  /** Decode off the audio context: allowed before the first input, and music can stay at its own sample rate. */
  private decode(name: SampleName, bytes: ArrayBuffer): Promise<AudioBuffer> {
    const with_ = (c: BaseAudioContext, b: ArrayBuffer) => new Promise<AudioBuffer>((res, rej) => {
      const p = c.decodeAudioData(b, res, rej) as Promise<AudioBuffer> | undefined;     // old Safari: callbacks only
      p?.then(res, rej);
    });
    const OC = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    const live = this.ctx;
    if (!OC) return live ? with_(live, bytes) : Promise.reject(new Error('no decoder'));
    const copy = live ? bytes.slice(0) : null;     // decoding takes the bytes away: keep some for the second try
    for (const rate of [isMusic(name) ? MUSIC_RATE : live?.sampleRate ?? 48000, 44100]) {     // an old Safari may refuse the lower rate
      let oc: OfflineAudioContext;
      try { oc = new OC(1, 1, rate); } catch { continue; }
      return with_(oc, bytes).catch((e: unknown) => (live && copy ? with_(live, copy) : Promise.reject(e instanceof Error ? e : new Error('decode'))));
    }
    return live ? with_(live, bytes) : Promise.reject(new Error('no decoder'));
  }
  /** at most MUSIC_KEEP decoded pieces: the longest unused one goes (its file stays in the browser cache). The chase tune is short and must
   *  start at once, so it stays. */
  private keepMusic(name: SampleName): void {
    if (SAMPLES[name].bus === 'chase') return;
    this.musicUse = [...this.musicUse.filter(n => n !== name), name];
    const busy = new Set<SampleName>([...this.wanted.values(), ...[...this.running.values()].map(r => r.spec)].map(s => s.name));
    for (const n of [...this.musicUse]) {
      if (this.musicUse.length <= MUSIC_KEEP) break;
      if (busy.has(n) || n === name) continue;
      this.musicUse = this.musicUse.filter(q => q !== n);
      this.buffers.delete(n); this.loading.delete(n);
    }
  }
  /** Before any input, and on a muted device: only what the first press of the sound button must answer with (T5-85). */
  async warmUp(): Promise<void> { await Promise.all(FIRST.map(n => this.fetch(n))); }
  /** Fetch a piece the next scene will need (nothing on a device that could not play it). */
  soon(...names: SampleName[]): void { void this.gate.then(() => { for (const n of names) if (this.audible(n)) void this.fetch(n); }); }
  holdPreload(p: Promise<unknown>): void { this.gate = p.catch(() => undefined); }
  /** Once the device sounds: the cut's files first, then the rest of the effects it may ever play. Music comes with its scene (setLoop, soon). */
  async preload(names: readonly SampleName[] = SAMPLE_NAMES): Promise<void> {
    await this.gate;
    if (this.silent) return;
    const ok = names.filter(n => this.audible(n) && !isMusic(n));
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
    if (def.dip) this.duckFor(.05, .6);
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

  /** a bell, a drum or a jingle on: music and air go 6 dB lower for a moment (SOUND.md mixing 3). The shoes do not dip the music — it would
   *  pump with every step; the music thins out with her distance instead (scenes.ts danger) */
  duckFor(attack: number, release: number) {
    const ctx = this.ctx, d = this.dipNode;
    if (!ctx || !d) return;
    const t = ctx.currentTime;
    d.gain.cancelScheduledValues(t); d.gain.setValueAtTime(d.gain.value, t);
    d.gain.linearRampToValueAtTime(.5, t + attack); d.gain.linearRampToValueAtTime(1, t + attack + release);
  }
  /** hold the music/air at this level for a scene (hiding, chase, the chaser near) */
  duckTo(level: number, seconds = 1) {
    const ctx = this.ctx, d = this.duckNode;
    if (!ctx || !d) return;
    d.gain.cancelScheduledValues(ctx.currentTime); d.gain.setTargetAtTime(level, ctx.currentTime, seconds / 3);
  }
  stopAll(fade = .05) { for (const a of [...this.actives]) a.stop(fade); }

  // ---------- declared loops ----------
  /** Declare that this loop should be sounding (until clearLoop). The engine starts it when it is audible and the file is here.
   *  Another piece on the same key: the old one plays on until the new file is ready, then they cross over `fade` seconds. */
  setLoop(key: string, spec: LoopSpec | null): void {
    if (spec === null) { this.clearLoop(key); return; }
    const old = this.wanted.get(key);
    this.wanted.set(key, spec);
    const run = this.running.get(key);
    if (old && old.name === spec.name && run?.spec.name === spec.name) {
      const moved = run.spec.sync !== spec.sync;
      this.level(key, spec);
      if (moved) this.resync();
      return;
    }
    if (this.audible(spec.name)) void this.fetch(spec.name);
    this.reconcile();
  }
  /** the file could not be fetched: whatever still plays in its place stops */
  private dropStale(name: SampleName): void {
    for (const [key, r] of [...this.running]) if (this.wanted.get(key)?.name === name && r.spec.name !== name) this.halt(key, .6);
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
    for (const [key, spec] of [...this.wanted]) {
      const allowed = this.audible(spec.name), here = this.buffers.has(spec.name);
      const r = this.running.get(key);
      if (r && !allowed) { this.halt(key, .1); continue; }
      if (!allowed || !here || r?.spec.name === spec.name) continue;     // nothing to do yet, or already on
      if (r) this.halt(key, spec.fade ?? 1.2);
      this.start(key, spec);
    }
    for (const key of [...this.running.keys()]) if (!this.wanted.has(key)) this.halt(key, .3);
  }
  /** a mode change re-levels loops that are already sounding (trim) */
  private relevel() { for (const [key, r] of this.running) if (r.gain && r.src) this.level(key, r.spec); }
  /** Seamless loop window [start, end] inside the decoded buffer.
   *  Music files (`lead`) carry 0.1 s of the loop's end in front and of its start behind, so the seam is exact whatever a decoder leaves in
   *  front. The older air loops have no lead: a decoder that keeps the mp3 delay makes them longer than `sec` at the FRONT. */
  loopPoints(name: SampleName): { start: number; end: number } {
    const buf = this.buffers.get(name), def: { sec: number; lead?: number } = SAMPLES[name];
    if (!buf) return { start: 0, end: 0 };
    if (def.lead) {
      const start = def.lead + (buf.duration - def.sec - def.lead * 2 > .03 ? MP3_FRONT / MUSIC_RATE : 0);
      return { start, end: start + def.sec };
    }
    const pad = buf.duration - def.sec;
    const start = pad > 0 && pad < .1 ? pad : 0;
    return { start, end: buf.duration };
  }
  /** where in the piece (seconds; below 0 = not yet) a declared loop should be right now */
  private place(spec: LoopSpec, len: number): number {
    if (spec.sync === undefined || spec.sync === false) return spec.offset ?? 0;
    const origin = spec.sync === true ? 0 : spec.sync, s = ((this.clock() ?? Date.now()) - origin) / 1000;
    return s < 0 && s > -30 ? s : ((s % len) + len) % len;
  }
  private start(key: string, spec: LoopSpec) {
    const ctx = this.ctx!, def = SAMPLES[spec.name], buf = this.buffers.get(spec.name)!;
    const lp = this.loopPoints(spec.name), len = lp.end - lp.start;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = !spec.once && !!def.loop && !spec.length;
    if (src.loop) { src.loopStart = lp.start; src.loopEnd = lp.end; }
    const pos = this.place(spec, len), t = ctx.currentTime + Math.max(0, -pos), at = Math.max(0, pos);
    const g = ctx.createGain(), peak = dbToGain(def.db + this.trim(spec.name)) * (spec.level ?? 1);
    const play = Math.min(spec.length ?? Infinity, src.loop ? Infinity : len - at);
    if (play <= .05) { this.wanted.delete(key); return; }     // a one-time piece that is already over
    const fade = Math.min(spec.fade ?? 1.2, play / 2);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + fade);
    src.connect(g); g.connect(this.buses[def.bus]);
    const run: LoopRun = { spec, src, gain: g, timer: 0, t0: t, pos: at };
    this.running.set(key, run);
    if (isMusic(spec.name)) this.keepMusic(spec.name);
    if (!Number.isFinite(play)) { src.start(t, lp.start + at); return; }
    const tail = Math.min(1.5, play / 2);
    g.gain.setValueAtTime(peak, t + play - tail); g.gain.linearRampToValueAtTime(0, t + play);
    src.start(t, lp.start + at, play);
    run.timer = window.setTimeout(() => { if (this.running.get(key) === run) { this.running.delete(key); this.wanted.delete(key); } }, (t - ctx.currentTime + play) * 1000 + 100);
  }
  /** The shared clock was corrected, or this device slept: a piece that is out of step by more than a blink starts again at the right place. */
  private resync(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    for (const [key, r] of [...this.running]) {
      if (!r.spec.sync || !r.src) continue;
      const lp = this.loopPoints(r.spec.name), len = lp.end - lp.start, want = this.place(r.spec, len);
      if (want < 0) continue;
      const have = (r.pos + Math.max(0, ctx.currentTime - r.t0)) % len, d = Math.abs(have - want);
      if (Math.min(d, len - d) < .09) continue;
      const spec = r.spec;
      this.halt(key, .3);
      this.start(key, { ...spec, fade: .3 });
      const again = this.running.get(key);
      if (again) again.spec = spec;
    }
  }
}

export const engine = new Engine();
/** debug handle for the sound-test page and the Playwright check */
(window as unknown as { __sound?: Engine }).__sound = engine;
