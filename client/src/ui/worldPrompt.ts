// T3-55: show the action on the object itself. A paper tag over the targeted object (same text as the bottom-right button,
// tap = same action) and small dots over other reachable objects. The bottom-right button stays (thumb control).
import * as THREE from 'three';
import { PLAYER } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { segmentsBlock } from '@sehwa/shared/layout';
import type { FloorLayout, InteractableDef, InteractableKind, ObjState } from '@sehwa/shared/types';
import { onTapThrough } from './press';
import { ui } from './session';
import './worldPrompt.css';

/** height above the ground of the object's tag anchor (m) */
const HEIGHT: Record<InteractableKind, number> = {
  door: 1.0, lightSwitch: 1.3, hideSpot: 1.2, faucet: 1.0, chalk: 1.0, snack: 0.95, elevatorCall: 1.2,
};
const HAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 013 0V10m0-1.5a1.5 1.5 0 013 0V11m0-1a1.5 1.5 0 013 0v5a6 6 0 01-6 6h-1.5a5 5 0 01-4-2L4.5 14a1.6 1.6 0 012.5-2L9 14"/></svg>';
const MAX_DOTS = 3, MAX_GUIDES = 4;
/** px: a tag with a foot stays below the mission strip; it comes back up only with some room to spare, so it does not flicker while walking */
const TOP_BARS = 122, BACK_UP = 18;

export interface WorldPromptCtx {
  floor: FloorLayout;
  stateOf(id: string): ObjState | undefined;
  groundAt(x: number, z: number, nearY?: number): number;
  prompt: { def: InteractableDef; key: string } | null;
  pos: { x: number; z: number };
  /** the big button's text when a puzzle claimed it (T5-11): the tag shows the same words, so tag and button are always one target */
  label?: string | null;
  /** where the puzzle's own prop is (T5-55): when a puzzle claims the button the tag sits there, not on the nearest object */
  /** foot (T5-140): when the tag above the thing would run into the bars at the top of the screen, it goes under this height instead */
  labelAt?: { x: number; z: number; h?: number; foot?: number } | null;
  /** furniture-top anchor for objects whose hit position is not the furniture itself (classroom podium hide spot, T5-11) */
  anchor?(id: string): { x: number; h: number; z: number } | null;
  /** 분필을 들고 있음: 다른 분필에는 꼬리표도 점도 없다(GDD 4-1) */
  holdingChalk?: boolean;
  /** names of the things to do in this room, readable from its far end (T5-101): off screen they wait at the edge with an arrow */
  guides?: readonly { text: string; at: { x: number; z: number; h: number }; n: number; now: boolean; done: boolean }[];
  /** hidden inside furniture / puzzle window open / caught: show nothing */
  suppressed: boolean;
}

export function createWorldPrompt(root: HTMLElement, camera: THREE.PerspectiveCamera, onTap: () => void) {
  const layer = document.createElement('div'); layer.className = 'wp-layer';
  const tag = document.createElement('div'); tag.className = 'wp-tag'; tag.setAttribute('role', 'button');
  layer.append(tag);
  const dots: HTMLElement[] = [];
  for (let i = 0; i < MAX_DOTS; i++) { const d = document.createElement('div'); d.className = 'wp-dot'; d.style.display = 'none'; dots.push(d); layer.append(d); }
  const guides = Array.from({ length: MAX_GUIDES }, () => { const e = document.createElement('div'); e.className = 'wp-guide'; layer.append(e); return { e, sig: '', w: 0, h: 0 }; });
  root.append(layer);
  onTapThrough(tag, onTap);      // a thumb that lands on it to walk or to look goes through (T5-109)

  const v = new THREE.Vector3();
  /** screen position (px) of an object's anchor, or null when behind the camera / off screen */
  function project(ctx: WorldPromptCtx, o: InteractableDef): { x: number; y: number; faint: boolean } | null {
    const a = ctx.anchor?.(o.id);
    return projectAt(ctx, a ?? o.pos, a?.h ?? HEIGHT[o.kind], o.pos);
  }
  /** keep: the thing is taller than the view (a calendar seen from 1 m) - hold the tag at the screen's edge instead of dropping it (T5-75) */
  function projectAt(ctx: WorldPromptCtx, a: { x: number; z: number }, h: number, target: { x: number; z: number }, keep = false): { x: number; y: number; faint: boolean } | null {
    const gy = ctx.groundAt(a.x, a.z, camera.position.y - 1.4);
    v.set(a.x, gy + h, a.z).project(camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || (!keep && Math.abs(v.y) > 1)) return null;
    if (keep) v.y = Math.min(.72, Math.max(-.6, v.y));
    // stop the ray 0.25 m short of the object so its own door panel / wall never hides it
    const dx = target.x - ctx.pos.x, dz = target.z - ctx.pos.z, len = Math.hypot(dx, dz) || 1, k = Math.max(0, len - .25) / len;
    const faint = segmentsBlock(sightWalls(ctx.floor, ctx.stateOf), ctx.pos, { x: ctx.pos.x + dx * k, z: ctx.pos.z + dz * k });
    return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight, faint };
  }

  /** T5-101. The near tag takes over at the thing itself (same words), so the guide with that text steps aside */
  function guideStep(ctx: WorldPromptCtx): void {
    const list = (ctx.guides ?? []).filter(g => g.text && g.text !== ctx.label).slice(0, MAX_GUIDES), edge = { l: 0, r: 0 };
    guides.forEach((slot, i) => {
      const g = list[i];
      slot.e.classList.toggle('on', !!g);
      if (!g) return;
      v.set(g.at.x, ctx.groundAt(g.at.x, g.at.z, camera.position.y - 1.4) + g.at.h, g.at.z).applyMatrix4(camera.matrixWorldInverse);
      const front = v.z < -.1, right = v.x >= 0;
      v.applyMatrix4(camera.projectionMatrix);
      const inView = front && Math.abs(v.x) < .88, side = inView ? '' : right ? 'r' : 'l';
      const sig = `${g.text}|${g.n}|${g.now}|${g.done}|${side}`;
      if (sig !== slot.sig) {
        slot.sig = sig;
        slot.e.className = `wp-guide on${g.now ? ' now' : ''}${g.done ? ' done' : ''}${side ? ` ${side}` : ''}`;
        const mark = document.createElement('i'), name = document.createElement('span');
        mark.textContent = g.done ? '✓' : g.n ? String(g.n) : ''; name.textContent = g.text;
        slot.e.replaceChildren(...(g.done || g.n ? [mark] : []), name);
        slot.w = slot.e.offsetWidth; slot.h = slot.e.offsetHeight;
      }
      const x = inView ? (v.x * .5 + .5) * innerWidth - slot.w / 2 : right ? innerWidth - slot.w - 14 : 14;
      const y = inView ? (-Math.min(.5, Math.max(-.35, v.y)) * .5 + .5) * innerHeight - slot.h - 6 : innerHeight * (right ? .3 : .36) + edge[right ? 'r' : 'l']++ * (slot.h + 8);
      slot.e.style.transform = `translate(${Math.round(Math.min(innerWidth - slot.w - 10, Math.max(10, x)))}px,${Math.round(y)}px)`;
    });
  }

  let shownKey = '', under = false;
  /** the tag's size and the hint note's top edge, read only when they can have changed: reading layout every frame cost 14% of a slow device's time (T5-76) */
  let sizedKey = '', tagW = 0, tagH = 0, hintTop = Infinity, hintAt = 0;
  function readHint(now: number): void {
    if (now - hintAt < 250) return;
    hintAt = now;
    const hint = document.querySelector<HTMLElement>('.hint:not(:empty)');
    hintTop = hint && hint.style.opacity !== '0' ? hint.getBoundingClientRect().top : Infinity;
  }
  addEventListener('resize', () => { sizedKey = ''; });
  /** nothing to touch: caught, wiping, cut scenes. Without this the last tag stayed on screen in the waiting room (T5-82) */
  function hide(): void { tag.classList.remove('on'); for (const d of dots) d.style.display = 'none'; for (const g of guides) { g.e.classList.remove('on'); g.sig = ''; } }
  function update(ctx: WorldPromptCtx): void {
    if (ctx.suppressed) { hide(); return; }
    guideStep(ctx);
    const p = ctx.prompt;
    const ln = ctx.label ? ctx.labelAt ?? null : null;
    const at = ln ? projectAt(ctx, ln, ln.h ?? 0.9, ln, true) : p ? project(ctx, p.def) : null;
    if ((p || ln) && at) {
      const sig = ctx.label ? `L:${ctx.label}` : p!.key;
      if (sig !== shownKey) {
        shownKey = sig;
        const text = document.createElement('span'); text.textContent = ctx.label ?? (ui.act as Record<string, string>)[p!.key] ?? ui.interact;
        tag.innerHTML = HAND; tag.append(text);
        tag.classList.toggle('locked', !ctx.label && p!.key.endsWith('.locked'));
      }
      const fresh = !tag.classList.contains('on') || sig !== sizedKey;
      tag.classList.add('on');
      tag.classList.toggle('wp-faint', at.faint);
      if (fresh) { sizedKey = sig; tagW = tag.offsetWidth; tagH = tag.offsetHeight; }
      // keep a gap above the bottom hint note (phone 812×375: the tag sat on the note and read as one paper)
      if (!ln) readHint(performance.now());
      const ceilY = ln ? Infinity : hintTop - 12 - tagH;
      const foot = ln?.foot !== undefined && at.y - tagH - 10 < TOP_BARS + (under ? BACK_UP : 0) ? projectAt(ctx, ln, ln.foot, ln, true) : null; under = !!foot;
      tag.style.transform = `translate(${Math.round(at.x - tagW / 2)}px,${Math.round(foot ? foot.y + 12 : Math.min(at.y - tagH - 10, ceilY))}px)`;
    } else tag.classList.remove('on');

    // other reachable objects: nearest few, dots only
    const near: { o: InteractableDef; d: number }[] = [];
    for (const o of ctx.floor.objects) {
      if (p && o.id === p.def.id) continue;
      if (ctx.holdingChalk && o.kind === 'chalk') continue;
      const d = Math.hypot(o.pos.x - ctx.pos.x, o.pos.z - ctx.pos.z);
      if (d <= (o.reach ?? PLAYER.REACH)) near.push({ o, d });
    }
    near.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { o } of near) {
      if (n >= MAX_DOTS) break;
      const s = project(ctx, o);
      if (!s) continue;
      const d = dots[n++]!;
      d.style.display = 'block'; d.classList.toggle('wp-faint', s.faint);
      d.style.transform = `translate(${Math.round(s.x)}px,${Math.round(s.y)}px)`;
    }
    for (; n < MAX_DOTS; n++) dots[n]!.style.display = 'none';
  }
  return { update, hide, dispose: () => layer.remove(), el: layer };
}
