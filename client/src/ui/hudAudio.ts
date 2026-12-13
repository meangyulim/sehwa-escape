// The player's own breathing when the stamina runs low. Plays through the shared engine (modes, volume and the limiter apply).
import { engine } from '../audio/engine';

export function unlockHudAudio() {
  return engine.unlock();
}

let nextBreath = 0;
export function breathe(effort: number, volume: number) {
  const ctx = engine.ctx;
  if (!ctx || ctx.state !== 'running' || ctx.currentTime < nextBreath || !volume || document.hidden) return;
  const now = ctx.currentTime;
  nextBreath = now + 1.9 - .7 * effort;
  // SOUND.md: only the out-breath, none while hiding (the caller stops syncing then). The recorded breath is used once it is loaded.
  if (engine.has('breath')) { engine.play('breath', { level: .35 + .65 * effort, rate: .96 + .1 * effort }); return; }
  if (!engine.noise || !engine.synthOut || !engine.allows('personal')) return;
  const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = engine.noise;
  band.type = 'bandpass';
  band.frequency.setValueAtTime(1250, now);
  band.frequency.exponentialRampToValueAtTime(480, now + .9);
  const peak = .17 * effort;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak * .6, now + .14);
  gain.gain.linearRampToValueAtTime(0, now + .34);
  gain.gain.linearRampToValueAtTime(peak, now + .49);
  gain.gain.linearRampToValueAtTime(0, now + .95);
  source.connect(band).connect(gain).connect(engine.synthOut);
  source.start(now);
}
