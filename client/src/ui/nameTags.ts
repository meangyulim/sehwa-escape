// 머리 위 이름(T5-124, 12/25 선생님: "머리위에 이름이 떴으면 좋겠어"): 같은 층에서 눈에 보이는 학생의 별명과 조 색 한 줄.
// 벽이나 닫힌 문 뒤, 숨은 학생은 뜨지 않는다(몸이 그려질 때만, 시야가 트였을 때만). 교무부장님과 나에게는 없다. 글자는 3D 가 아니라 화면 글자라 작은 기기에서도 또렷하다.
import * as THREE from 'three';
import { segmentsBlock } from '@sehwa/shared/layout';
import type { PlayerInfo } from '@sehwa/shared/protocol';
import type { Segment } from '@sehwa/shared/types';
import { colors } from './session';
import type { RemoteView } from './remote';
import './nameTags.css';

/** 이 거리(m)까지는 또렷하고, FAR 에서 사라진다 / 한 화면에 이만큼까지(가까운 순) / 벽에 가렸는지 다시 보는 사이(s) */
const CLEAR = 13, FAR = 21, MOST = 10, LOOK_S = .15;
/** 귀에서 이만큼(m) 위: 정수리와 머리 장식 위 */
const ABOVE = .43;

/** 거리에 따른 진하기 0~1 */
export const nameAlpha = (d: number): number => Math.max(0, Math.min(1, (FAR - d) / (FAR - CLEAR)));
/** 글자 크기 단계: 가까울수록 크다 */
export const nameSize = (d: number): 'near' | 'mid' | 'far' => (d < 4 ? 'near' : d < 9 ? 'mid' : 'far');

interface Tag { el: HTMLElement; sig: string; size: string; y: number; blocked: boolean; lookAt: number; seen: boolean }

export function createNameTags(root: HTMLElement, camera: THREE.PerspectiveCamera) {
  const layer = document.createElement('div'); layer.className = 'nt-names'; layer.setAttribute('aria-hidden', 'true');
  root.append(layer);
  const tags = new Map<number, Tag>(), v = new THREE.Vector3();
  let clock = 0, shown = false;
  function hide(): void { if (!shown) return; shown = false; for (const t of tags.values()) t.el.classList.remove('on'); }
  function make(id: number): Tag {
    const el = document.createElement('span'); el.className = 'nt-name'; layer.append(el);
    const t: Tag = { el, sig: '', size: '', y: NaN, blocked: true, lookAt: 0, seen: false }; tags.set(id, t); return t;
  }
  /** 매 프레임, 다른 학생의 몸을 옮긴 뒤. eye = 내 눈(바닥 좌표), walls = 이 층의 벽과 지금 닫힌 문 */
  function update(dt: number, remote: RemoteView, players: readonly PlayerInfo[], eye: { x: number; z: number }, walls: readonly Segment[]): void {
    clock += dt; shown = true;
    camera.updateMatrixWorld();
    for (const t of tags.values()) t.seen = false;
    const near: { p: PlayerInfo; d: number; x: number; y: number; z: number }[] = [];
    for (const p of players) {
      if (!remote.head(p.id, v)) continue;
      const d = Math.hypot(v.x - eye.x, v.z - eye.z);
      if (d < FAR) near.push({ p, d, x: v.x, y: v.y, z: v.z });
    }
    near.sort((a, b) => a.d - b.d);
    near.slice(0, MOST).forEach((n, i) => {
      const t = tags.get(n.p.id) ?? make(n.p.id);
      if (clock >= t.lookAt) { t.lookAt = clock + LOOK_S; t.blocked = segmentsBlock(walls, eye, n); }
      // 걸을 때마다 머리가 까딱이는 것은 따라가지 않는다. 앉거나 계단을 오르면 따라간다
      t.y = Number.isNaN(t.y) || Math.abs(t.y - n.y) > .6 ? n.y : t.y + (n.y - t.y) * Math.min(1, dt * 7);
      v.set(n.x, t.y + ABOVE, n.z).applyMatrix4(camera.matrixWorldInverse);
      const front = v.z < -.25; v.applyMatrix4(camera.projectionMatrix);
      if (t.blocked || !front || Math.abs(v.x) > 1.1 || v.y > 1.05 || v.y < -1) return;
      t.seen = true;
      const sig = `${n.p.team}|${n.p.name}`, size = nameSize(n.d);
      if (sig !== t.sig) { t.sig = sig; t.el.textContent = n.p.name; t.el.style.setProperty('--team', colors[n.p.team] ?? colors[0]!); }
      if (size !== t.size) { t.size = size; t.el.dataset.size = size; }
      t.el.style.setProperty('--a', nameAlpha(n.d).toFixed(2)); t.el.style.zIndex = String(MOST - i);
      t.el.style.transform = `translate(${((v.x * .5 + .5) * innerWidth).toFixed(1)}px,${(Math.max(26, (-v.y * .5 + .5) * innerHeight)).toFixed(1)}px) translate(-50%,-100%)`;
    });
    for (const [id, t] of tags) {
      t.el.classList.toggle('on', t.seen);
      if (!t.seen && !near.some((n) => n.p.id === id)) t.y = NaN;
      if (!players.some((p) => p.id === id)) { t.el.remove(); tags.delete(id); }
    }
  }
  return { update, hide };
}
