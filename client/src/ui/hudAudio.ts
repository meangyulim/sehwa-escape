// The dismissal bell and breathing share a context unlocked by a gesture.
let context: AudioContext | undefined;
export function unlockHudAudio() {
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

let noise: AudioBuffer | undefined;
let nextBreath = 0;
export function breathe(effort: number, volume: number) {
  const ctx = context;
  if (!ctx || ctx.state !== 'running' || ctx.currentTime < nextBreath || !volume || document.hidden) return;
  const now = ctx.currentTime;
  nextBreath = now + 1.9 - .7 * effort;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = noise;
  band.type = 'bandpass';
  band.frequency.setValueAtTime(1250, now);
  band.frequency.exponentialRampToValueAtTime(480, now + .9);
  const peak = .17 * effort * volume;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak * .6, now + .14);
  gain.gain.linearRampToValueAtTime(0, now + .34);
  gain.gain.linearRampToValueAtTime(peak, now + .49);
  gain.gain.linearRampToValueAtTime(0, now + .95);
  source.connect(band).connect(gain).connect(ctx.destination);
  source.start(now);
}
