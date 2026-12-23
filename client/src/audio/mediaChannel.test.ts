import { describe, expect, it } from 'vitest';
import { createMediaChannel, normalizeMode, silentWavUri, type AudioElLike } from './mediaChannel';

describe('media channel (iOS silent switch)', () => {
  it('uses navigator.audioSession when present: playback while on, auto when off', () => {
    const nav = { audioSession: { type: 'auto' } };
    const ch = createMediaChannel(nav, () => { throw new Error('no element needed'); });
    expect(ch.path).toBe('audioSession');
    ch.set(true); expect(nav.audioSession.type).toBe('playback');
    ch.set(false); expect(nav.audioSession.type).toBe('auto');
  });

  it('falls back to a silent looping <audio> that stops when muted', () => {
    const log: string[] = [];
    const el: AudioElLike = { loop: false, src: '', play: () => { log.push('play'); return Promise.resolve(); }, pause: () => { log.push('pause'); } };
    let made = 0;
    const ch = createMediaChannel({}, () => { made++; return el; });
    expect(ch.path).toBe('silentAudio');
    ch.set(false); expect(made).toBe(0);
    ch.set(true); ch.set(true);
    expect(made).toBe(1); expect(el.loop).toBe(true); expect(el.src.startsWith('data:audio/wav;base64,')).toBe(true);
    ch.set(false);
    expect(log).toEqual(['play', 'play', 'pause']);
  });

  it('a rejected play() (no gesture yet) does not throw', () => {
    const el: AudioElLike = { loop: false, src: '', play: () => Promise.reject(new Error('NotAllowed')), pause: () => {} };
    expect(() => createMediaChannel({}, () => el).set(true)).not.toThrow();
  });

  it('silent wav is a valid 44-byte-header file', () => {
    const bin = atob(silentWavUri().split(',')[1]!);
    expect(bin.slice(0, 4)).toBe('RIFF'); expect(bin.slice(8, 12)).toBe('WAVE'); expect(bin.length).toBe(44 + 4000);
  });

  it('old saved modes (speaker/earphone) and unknown values become on; off stays off', () => {
    expect(['speaker', 'earphone', 'on', undefined, 7].map(normalizeMode)).toEqual(['on', 'on', 'on', 'on', 'on']);
    expect(normalizeMode('off')).toBe('off');
    expect(normalizeMode('fx')).toBe('fx');     // T5-85: effects only, no music
  });
});
