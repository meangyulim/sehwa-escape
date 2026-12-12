import type { Art } from '../art';
import { ui, type Message, type Net } from './session';

function bell() {
  let audio: AudioContext | undefined;
  function unlock() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  }
  window.addEventListener('pointerdown',unlock,{once:true});
  window.addEventListener('keydown',unlock,{once:true});
  return () => {
    unlock();
    if (!audio) return;
    const ctx = audio;
    [659,523,587,392].forEach((hz,i) => {
      const start = ctx.currentTime + i*.34;
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.frequency.value = hz;
      gain.gain.setValueAtTime(.001,start);
      gain.gain.exponentialRampToValueAtTime(.15,start+.015);
      gain.gain.exponentialRampToValueAtTime(.0001,start+1.3);
      tone.connect(gain).connect(ctx.destination);
      tone.start(start); tone.stop(start+1.35);
    });
  };
}

export function dismissal(root: HTMLElement, art: Art, net: Net, welcome: Message<'welcome'>) {
  const ring = bell();
  const caption = root.querySelector<HTMLElement>('.caption')!;
  let phase = welcome.phase, started = false, fading = false, done = false;
  let story = '', spawn: Message<'correct'> | undefined, showStory = true;
  function blackout() {
    if (phase === 'ended') return;
    fading = true;
    root.classList.add('blackout');
    setTimeout(() => {
      if (phase !== 'playing' || done) return;
      done = true;
      caption.textContent = story;
      window.dispatchEvent(new CustomEvent('sehwa:B0',{detail:{story,spawn}}));
    },300);
  }
  function update() {
    if (phase === 'ended') {
      root.classList.add('blackout','dismissed');
      caption.textContent = ui.phase.ended;
      return;
    }
    if (phase === 'paused') { caption.textContent = ui.phase.paused; return; }
    if (phase !== 'playing') return;
    if (started) {
      caption.textContent = done && showStory ? story : '';
      if (fading && !done) blackout();
      return;
    }
    started = true;
    root.classList.add('dismissed');
    if (welcome.phase !== 'lobby') { blackout(); return; }
    ring();
    caption.textContent = ui.dismissal;
    setTimeout(() => {
      if (phase === 'ended') return;
      if (phase !== 'paused') caption.textContent = '';
      art.playDusk(10,blackout);
    },2200);
  }
  net.on('phase',m => { phase = m.phase; update(); });
  net.on('end',() => { phase = 'ended'; update(); });
  net.on('announce',m => { if (m.kind === 'story') story = m.text; });
  net.on('correct',m => { if (m.why === 'spawn') spawn = m; });
  update();
  return {
    get day() { return phase === 'lobby'; },
    get paused() { return phase === 'paused'; },
    get stopped() { return done || phase === 'ended'; },
    get ended() { return phase === 'ended'; },
    /** Night has begun: stop re-showing the prologue caption on later phase changes. */
    hideStory() { showStory = false; caption.textContent = ''; }
  };
}
