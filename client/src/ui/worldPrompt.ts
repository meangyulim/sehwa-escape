// T3-55: show the action on the object itself. A paper tag over the targeted object (same text as the bottom-right button,
// tap = same action) and small dots over other reachable objects. The bottom-right button stays (thumb control).
import * as THREE from 'three';
import { PLAYER } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { segmentsBlock } from '@sehwa/shared/layout';
import type { FloorLayout, InteractableDef, InteractableKind, ObjState } from '@sehwa/shared/types';
import { ui } from './session';
import './worldPrompt.css';

/** height above the ground of the object's tag anchor (m) */
const HEIGHT: Record<InteractableKind, number> = {
  door: 1.0, lightSwitch: 1.3, hideSpot: 1.2, blind: 1.5, faucet: 1.0, smartBoard: 1.6,
  chair: 0.9, chalk: 1.0, snack: 0.95, elevatorCall: 1.2,
};
const HAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 013 0V10m0-1.5a1.5 1.5 0 013 0V11m0-1a1.5 1.5 0 013 0v5a6 6 0 01-6 6h-1.5a5 5 0 01-4-2L4.5 14a1.6 1.6 0 012.5-2L9 14"/></svg>';
const MAX_DOTS = 3;

export interface WorldPromptCtx {
  floor: FloorLayout;
  stateOf(id: string): ObjState | undefined;
  groundAt(x: number, z: number, nearY?: number): number;
  prompt: { def: InteractableDef; key: string } | null;
  pos: { x: number; z: number };
  /** hidden inside furniture / puzzle window open / caught: show nothing */
  suppressed: boolean;
}

export function createWorldPrompt(root: HTMLElement, camera: THREE.PerspectiveCamera, onTap: () => void) {
  const layer = document.createElement('div'); layer.className = 'wp-layer';
  const tag = document.createElement('div'); tag.className = 'wp-tag'; tag.setAttribute('role', 'button');
  layer.append(tag);
  const dots: HTMLElement[] = [];
  for (let i = 0; i < MAX_DOTS; i++) { const d = document.createElement('div'); d.className = 'wp-dot'; d.style.display = 'none'; dots.push(d); layer.append(d); }
  root.append(layer);
  const fire = (e: Event): void => { e.preventDefault(); e.stopPropagation(); onTap(); };
  tag.addEventListener('pointerdown', fire);

  const v = new THREE.Vector3();
  /** screen position (px) of an object's anchor, or null when behind the camera / off screen */
  function project(ctx: WorldPromptCtx, o: InteractableDef): { x: number; y: number; faint: boolean } | null {
    const gy = ctx.groundAt(o.pos.x, o.pos.z, camera.position.y - 1.4);
    v.set(o.pos.x, gy + HEIGHT[o.kind], o.pos.z).project(camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    // stop the ray 0.25 m short of the object so its own door panel / wall never hides it
    const dx = o.pos.x - ctx.pos.x, dz = o.pos.z - ctx.pos.z, len = Math.hypot(dx, dz) || 1, k = Math.max(0, len - .25) / len;
    const faint = segmentsBlock(sightWalls(ctx.floor, ctx.stateOf), ctx.pos, { x: ctx.pos.x + dx * k, z: ctx.pos.z + dz * k });
    return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight, faint };
  }

  let shownKey = '';
  function update(ctx: WorldPromptCtx): void {
    if (ctx.suppressed) { tag.classList.remove('on'); dots.forEach(d => { d.style.display = 'none'; }); return; }
    const p = ctx.prompt;
    const at = p ? project(ctx, p.def) : null;
    if (p && at) {
      if (p.key !== shownKey) {
        shownKey = p.key;
        tag.innerHTML = `${HAND}<span>${(ui.act as Record<string, string>)[p.key] ?? ui.interact}</span>`;
        tag.classList.toggle('locked', p.key.endsWith('.locked'));
      }
      tag.classList.add('on');
      tag.classList.toggle('wp-faint', at.faint);
      // keep a gap above the bottom hint note (phone 812×375: the tag sat on the note and read as one paper)
      const hint = document.querySelector<HTMLElement>('.hint:not(:empty)');
      const ceilY = hint ? hint.getBoundingClientRect().top - 12 - tag.offsetHeight : Infinity;
      tag.style.transform = `translate(${Math.round(at.x - tag.offsetWidth / 2)}px,${Math.round(Math.min(at.y - tag.offsetHeight - 10, ceilY))}px)`;
    } else tag.classList.remove('on');

    // other reachable objects: nearest few, dots only
    const near: { o: InteractableDef; d: number }[] = [];
    for (const o of ctx.floor.objects) {
      if (p && o.id === p.def.id) continue;
      const d = Math.hypot(o.pos.x - ctx.pos.x, o.pos.z - ctx.pos.z);
      if (d <= PLAYER.REACH) near.push({ o, d });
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
  return { update, dispose: () => layer.remove(), el: layer };
}
