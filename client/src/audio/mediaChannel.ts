// iOS plays WebAudio on the "ringer" channel, so the silent switch mutes the game. Two ways to move it to the media channel (SOUND.md):
//   1. navigator.audioSession.type = 'playback' (Safari 16.4+): the silent switch is ignored and the media volume is followed.
//   2. older iOS: a silent looping <audio> element, started from a user input, opens the media channel for the whole page.
// Muted (button off / teacher speaker off) -> both are released, so nothing keeps the audio hardware or other apps' sound busy.

export interface AudioSessionLike { type: string }
export interface NavLike { audioSession?: AudioSessionLike }
export interface AudioElLike { loop: boolean; src: string; play(): Promise<void> | void; pause(): void }

/** a 0.5 s silent 8 kHz 8-bit mono WAV as a data URI (built at run time: no file, no first-load bytes) */
export function silentWavUri(): string {
  const n = 4000, b = new Uint8Array(44 + n);
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  const u32 = (o: number, v: number) => { b[o] = v & 255; b[o + 1] = (v >> 8) & 255; b[o + 2] = (v >> 16) & 255; b[o + 3] = (v >> 24) & 255; };
  s(0, 'RIFF'); u32(4, 36 + n); s(8, 'WAVE'); s(12, 'fmt '); u32(16, 16);
  b[20] = 1; b[22] = 1; u32(24, 8000); u32(28, 8000); b[32] = 1; b[34] = 8; s(36, 'data'); u32(40, n);
  b.fill(128, 44);
  let bin = ''; for (const v of b) bin += String.fromCharCode(v);
  return 'data:audio/wav;base64,' + btoa(bin);
}

export interface MediaChannel {
  /** on = this device is sounding. Call from a user input at least once while on (the silent-element path needs it). */
  set(on: boolean): void;
  readonly path: 'audioSession' | 'silentAudio';
  /** true once the channel is really open (audioSession set, or the silent element is playing). false = the next input should retry (T5-16) */
  readonly ok: boolean;
}

export function createMediaChannel(nav: NavLike, makeAudio: () => AudioElLike): MediaChannel {
  const session = nav.audioSession;
  if (session) {
    return {
      path: 'audioSession', ok: true,
      set(on) { try { session.type = on ? 'playback' : 'auto'; } catch { /* unsupported value: keep the default */ } },
    };
  }
  let el: AudioElLike | null = null, ok = false;
  return {
    path: 'silentAudio',
    get ok() { return ok; },
    set(on) {
      if (!on) { ok = false; el?.pause(); return; }
      if (!el) { el = makeAudio(); el.loop = true; el.src = silentWavUri(); }
      try { void Promise.resolve(el.play()).then(() => { ok = true; }, () => { ok = false; /* not from a gesture yet: the next input retries */ }); } catch { /* ignore */ }
    },
  };
}

/** saved device setting -> on / effects only / off. Old values ('speaker', 'earphone') and anything unknown mean on. */
export function normalizeMode(v: unknown): 'on' | 'fx' | 'off' { return v === 'off' || v === 'fx' ? v : 'on'; }
