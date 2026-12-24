// 길잡이(T5-110, 12/24 선생님: "학교내에 교실이나 위치를 잘 모르는 친구들이 있던데 이건 어떻게 표시할까"): 지금 할 일이 있는 방까지 바닥에 분필 화살표가 이어진다.
// 학교를 아는 학생에게는 바닥의 옅은 그림일 뿐이고, 모르는 학생은 따라 걷기만 하면 된다. 어디로 갈지는 wayGoal.ts, 지도의 노란 방·계단은 minimap.ts.
import * as THREE from 'three';
import { getFloor, getRoom, pathsTo, roomCenter, segmentsBlock, type PathPoint } from '@sehwa/shared/layout';
import type { FloorId, Footprint, Layout, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';
import { layout } from './session';
import { Route, tidyPath } from './wayGoal';

/** 화살표 수 · 사이(m) · 첫 화살표까지(m) · 계단에서 디딤판 위로 띄우는 높이(m) */
const N = 11, GAP = 1.3, FIRST = 1.4, LIFT = .22;
/** 다른 층의 계단을 이만큼(m) 위아래까지 이어 그린다: 층참 하나(1.8) 너머 반 층 */
const SEEN = 2.9;
const heightOf = (p: PathPoint): number => getFloor(layout, p.floor).y + (p.dy ?? 0);
function chevron(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 26; i++) {      // 분필로 여러 번 그은 결
    g.globalAlpha = .1 + Math.random() * .16; g.strokeStyle = '#fff'; g.lineWidth = 3 + Math.random() * 7;
    const j = () => (Math.random() - .5) * 9;
    g.beginPath(); g.moveTo(24 + j(), 84 + j()); g.lineTo(64 + j(), 36 + j()); g.lineTo(104 + j(), 84 + j()); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export interface Walker { floor: FloorId; pos: Vec2; /** 발 높이(월드) */ y: number; /** 그 층 바닥에서의 높이 */ dy: number }
/** 그 방의 가구 자리: 월드 충돌 상자 중 몸 높이에 걸치는 것(tools/footprints.ts 와 같은 띠) */
function printsOf(room: RoomLayout, boxes: readonly THREE.Box3[]): Footprint[] {
  const base = getFloor(layout, room.floor).y + (room.dy ?? 0), r = room.rect;
  return boxes.filter(b => b.max.y > base + .2 && b.min.y < base + 1.5 && b.max.x > r.x0 && b.min.x < r.x1 && b.max.z > r.z0 && b.min.z < r.z1)
    .map(b => ({ x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, h: b.max.y - base }));
}
export function createWay(root: THREE.Object3D, groundAt: (x: number, z: number, y?: number) => number, boxes: () => readonly THREE.Box3[], walls: () => readonly Segment[], camera: THREE.Camera) {
  const geo = new THREE.PlaneGeometry(.78, .78); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: chevron(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; mesh.count = 0;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  root.add(mesh);
  const small = new Map<string, Layout>(), to = new Map<string, ReturnType<typeof pathsTo>>();
  const route = new Route((from, id) => {
    const r = getRoom(layout, id);
    if (!r) return null;
    let find = to.get(id); if (!find) to.set(id, find = pathsTo(layout, { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 }));
    const p = find(from);
    return p && tidyPath(layout, p, id, room => printsOf(room, boxes()), walls, small);
  }, heightOf);
  let path: readonly PathPoint[] = [], t = 0, glow = 0;
  const spots = Array.from({ length: N }, () => new THREE.Vector3()), eye = new THREE.Vector3(), at = new THREE.Vector3();
  const m = new THREE.Matrix4(), f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), col = new THREE.Color();
  return {
    /** 내 자리부터 갈 방까지 남은 길(지도가 쓴다) */
    get path() { return path; },
    /** 지금 향하는 방 */
    get room() { return route.room; },
    /** 지금 보이는 화살표 수(시험용) */
    get shown() { return mesh.visible ? mesh.count : 0; },
    /** 화살표가 눈에 잘 띄는 자리에 있나: 화면 가운데쯤, 벽 너머가 아니고, 아래 안내 종이나 단추에 가리지 않는다. 안내 한 줄은 이때 나온다 */
    inView(): boolean {
      if (!mesh.visible || glow < 1) return false;
      camera.getWorldPosition(eye);
      for (let i = 0; i < Math.min(mesh.count, 6); i++) {
        at.copy(spots[i]!).project(camera);
        if (at.z < 1 && at.x > -.6 && at.x < .42 && at.y > -.6 && at.y < .6 && !segmentsBlock(walls(), eye, spots[i]!)) return true;
      }
      return false;
    },
    /** 매 프레임. rooms = 갈 방들(가까운 쪽으로), show = 화살표를 보여도 된다(쫓기거나 숨어 있지 않다). 지도의 표시는 show 와 상관없다 */
    step(dt: number, me: Walker, rooms: readonly string[], show: boolean) {
      t += dt;
      path = route.step(dt, { floor: me.floor, pos: { x: me.pos.x, z: me.pos.z }, dy: me.dy }, rooms);
      glow = Math.max(0, Math.min(1, glow + (show && path.length ? dt / .5 : -dt / .25)));
      if (glow <= 0 || path.length < 2) { mesh.visible = false; return; }
      let left = 0; for (let i = 1; i < path.length && left < 3; i++) left += Math.hypot(path[i]!.pos.x - path[i - 1]!.pos.x, path[i]!.pos.z - path[i - 1]!.pos.z);
      let y = me.y, n = 0, along = Math.min(FIRST, Math.max(.7, left - .5)), seg = 0, done = 0;      // 문 앞에서도 마지막 하나는 남는다
      while (n < N && seg < path.length - 1) {
        const a = path[seg]!, q = path[seg + 1]!;
        const other = a.floor !== me.floor || q.floor !== me.floor;
        if (other && Math.abs(heightOf(q) - me.y) > SEEN) break;      // 층참에서 꺾어 다음 층으로 이어지는 계단까지. 그 너머는 그 층에 가면 이어진다
        const len = Math.hypot(q.pos.x - a.pos.x, q.pos.z - a.pos.z);
        if (len < 1e-3 || along > done + len) { done += len; seg++; continue; }
        const k = (along - done) / len, x = a.pos.x + (q.pos.x - a.pos.x) * k, z = a.pos.z + (q.pos.z - a.pos.z) * k, dx = (q.pos.x - a.pos.x) / len, dz = (q.pos.z - a.pos.z) / len;
        y = other ? heightOf(a) + (heightOf(q) - heightOf(a)) * k : groundAt(x, z, y);      // 지금 층의 바닥 높이는 다음 층의 계단을 모른다
        const slope = Math.max(-1, Math.min(1, other ? (heightOf(q) - heightOf(a)) / len : (groundAt(x + dx * .3, z + dz * .3, y) - groundAt(x - dx * .3, z - dz * .3, y)) / .6));
        f.set(dx, slope, dz).normalize(); r.set(-dz, 0, dx).normalize(); u.crossVectors(r, f).normalize(); b.copy(f).negate();
        m.makeBasis(r, u, b); m.setPosition(x, y + (Math.abs(slope) > .1 ? LIFT : .025), z); mesh.setMatrixAt(n, m); spots[n]!.set(x, y, z);
        const wave = .62 + .38 * Math.max(0, Math.cos((n - t * 3.2) * .9));
        mesh.setColorAt(n, col.setRGB(.86, .93, 1).multiplyScalar(wave * (1 - n / (N + 2)) * .95 * glow));
        n++; along += GAP;
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
    },
    /** 바로 지운다: 나간 뒤에는 이 장면을 구경하는 화면이 빌려 쓴다 */
    hide() { glow = 0; mesh.visible = false; path = []; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.map?.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
