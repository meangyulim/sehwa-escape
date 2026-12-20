// T5-55: lag helpers. (1) the pixel budget and frame cap that keep big / high-refresh screens smooth,
// (2) a one-line note when the browser draws with software or an integrated GPU, (3) ?perf = small fps / snap-gap / renderer readout.
// All words come from data/lines.json ui.perf.{software,integrated}; a missing key shows nothing (no fallback text).
import * as THREE from 'three';
import { ui } from './session';

export type GpuKind = 'software' | 'integrated' | 'ok';
export function gpuName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? '');
}
export function gpuKind(name: string): GpuKind {
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(name)) return 'software';
  if (/intel|uhd graphics|iris|radeon\(tm\) graphics|radeon graphics|vega \d/i.test(name) && !/arc\s*[ab]\d|rtx|geforce|rx \d{4}/i.test(name)) return 'integrated';
  return 'ok';
}

export interface Perf { frame(now: number): void; snap(now: number): void; /** the auto quality check lowered the tier: the machine really is slow */ slow(): void }
export function createPerf(root: HTMLElement, renderer: THREE.WebGLRenderer, signal: AbortSignal): Perf {
  const name = gpuName(renderer), kind = gpuKind(name);
  const lines = (ui as unknown as { perf?: Record<string, string> }).perf;
  let noted = false;
  function showNote(note: string | undefined): void {
    if (!note || noted) return;
    noted = true;
    const el = document.createElement('div');
    el.className = 'paper tape perf-note'; el.setAttribute('role', 'status'); el.textContent = note;
    el.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:40;max-width:80vw;padding:10px 16px;pointer-events:none;transition:opacity .6s';
    root.append(el);
    setTimeout(() => { el.style.opacity = '0'; }, 9000);
    setTimeout(() => el.remove(), 10000);
    signal.addEventListener('abort', () => el.remove(), { once: true });
  }
  if (kind === 'software') showNote(lines?.software);
  // integrated GPUs are normal on school laptops: say so only when the game is really slow (auto-low fired, or fps under 30 for 5 s)
  let slowFor = 0, prevT = 0, fpsEma = 60;
  const slow = (): void => { if (kind === 'integrated') showNote(lines?.integrated); };
  const watch = (now: number): void => {
    if (prevT) { fpsEma += (1000 / Math.max(1, now - prevT) - fpsEma) * 0.05; slowFor = fpsEma < 30 ? slowFor + (now - prevT) : 0; if (slowFor > 5000) slow(); }
    prevT = now;
  };
  if (!new URLSearchParams(location.search).has('perf')) return { frame: watch, snap() {}, slow };
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;font:11px/1.35 monospace;color:#9f9;background:#000a;padding:3px 6px;pointer-events:none;white-space:pre';
  document.body.append(box);
  signal.addEventListener('abort', () => box.remove(), { once: true });
  const size = new THREE.Vector2();
  let last = 0, ema = 16.7, worst = 0, lastSnap = 0, gap = 0, gapMax = 0, shown = 0;
  return {
    frame(now) {
      watch(now);
      if (last) { const d = now - last; ema += (d - ema) * 0.05; worst = Math.max(worst * 0.995, d); }
      last = now;
      if (now - shown < 500) return;
      shown = now;
      const sz = renderer.getSize(size);
      box.textContent = `${Math.round(1000 / ema)} fps  worst ${Math.round(worst)} ms\nsnap gap ${Math.round(gap)} (max ${Math.round(gapMax)}) ms\nratio ${renderer.getPixelRatio().toFixed(2)}  ${Math.round(sz.x)}x${Math.round(sz.y)}\n${kind}: ${name}`;
    },
    slow,
    snap(now) { if (lastSnap) { gap = now - lastSnap; gapMax = Math.max(gapMax * 0.99, gap); } lastSnap = now; },
  };
}
