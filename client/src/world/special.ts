// 특별실 꾸미기(SPACES 문서 대로): 교무실·실험실·음악실·도서관·컴퓨터실·방송실·매점·시청각실·자습실·에듀테크실·미술실·보건실·휴게실·창고·현관.
// 교실·화장실·이름 없는 방은 rooms.ts. 모든 모양은 art 의 박스·원기둥 조합(새 화풍 없음), 반복 가구는 InstancedMesh(furn.inst).
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { box, rbox, cyl, sphere, paint, at, textTexture } from '../art/geo';
import * as P from '../art/props';
import type { RoomLayout } from '@sehwa/shared/types';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_CLASS, T } from './dims';
import { blk, sq, solid, blob, inst, face, lights, glowPlane, glowSpot, makeRm, type Rm } from './furn';

const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => part('props', paint(g, c, bottom));
const BOOKS = [0xd8c8a8, 0x8aa4c8, 0xc87a6a, 0xa8c08a, 0x6a7a9a, 0xe8dcc8, 0xb88a5a, 0x7a9a8a];

/** 사무용 메시 의자(앞 = -x, 등받이 +x) */
function meshChair(color = 0x2f343c): P.Part[] {
  return [
    at0(pp(rbox(0.46, 0.06, 0.46, 0.02), color), 0, 0.46, 0),
    at0(pp(rbox(0.05, 0.5, 0.44, 0.02), color), 0.22, 0.72, 0),
    at0(pp(cyl(0.025, 0.025, 0.4, 6), 0x6b7078), 0, 0.22, 0),
    at0(pp(cyl(0.26, 0.26, 0.03, 8), 0x3a3f47), 0, 0.03, 0),
  ];
}
function at0(p: P.Part, x: number, y: number, z: number): P.Part { return { key: p.key, g: at(p.g, x, y, z) }; }

/** 칸막이 책상 한 자리: 1.4(z)×0.7(x) 책상, 뒤 칸막이, 모니터 2, 키보드, 서랍. 앉는 사람은 +x 쪽에서 -x 를 본다 */
function deskUnit(chair = true): P.Part[] {
  const p: P.Part[] = [
    at0(pp(rbox(0.7, 0.04, 1.4, 0.012), 0xd4cfc4), 0, 0.73, 0),
    at0(pp(box(0.03, 0.4, 1.4), 0x9aa0a8), -0.33, 0.95, 0),
    at0(pp(rbox(0.42, 0.6, 0.45, 0.012), 0x8a8f96), -0.05, 0.36, 0.45),
    at0(pp(box(0.04, 0.7, 1.3), 0xb9bdc4), 0.3, 0.37, 0),
    at0(pp(box(0.2, 0.012, 0.28), 0xf1ede2), 0.0, 0.755, 0.0),
  ];
  for (const sz of [-1, 1]) {
    p.push(at0(pp(box(0.03, 0.3, 0.5), 0x15181c), -0.2, 1.0, sz * 0.36));
    p.push(at0(pp(box(0.12, 0.02, 0.2), 0x2a2e35), -0.2, 0.76, sz * 0.36));
    p.push(at0(pp(box(0.14, 0.012, 0.4), 0xe8e6e0), 0.1, 0.756, sz * 0.36));
  }
  if (chair) for (const q of meshChair()) p.push({ key: q.key, g: q.g.clone().translate(0.78, 0, -0.3) });
  return p;
}

// ───────────── 교무실류 ─────────────
function buildOffice(rm: Rm): void {
  const id = rm.r.id;
  const principal = id.includes('principal');
  const main = id.includes('main-office');
  const cols = Math.max(1, Math.floor((rm.w - 3.4) / 2.2) + 1), rows = Math.max(1, Math.floor((rm.d - 2.0) / 1.7) + 1);
  const xfs: { x: number; y: number; z: number; ry?: number }[] = [];
  if (!principal) {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = cols > 1 ? rm.x0 + 1.4 + (i * (rm.w - 3.4)) / (cols - 1) : rm.cx - 0.4, z = rows > 1 ? rm.z0 + 1.1 + (j * (rm.d - 2.2)) / (rows - 1) : rm.cz;
      xfs.push({ x, y: rm.base, z });
      solid(rm, x + 0.2, z, 1.0, 1.4, 1.1); blob(rm, x + 0.3, z, 1.5, 1.6);
    }
    inst(rm, deskUnit(), xfs.map((t) => ({ ...t, ry: rm.rnd() * 0.06 - 0.03 })));
  }
  // 벽 캐비닛 줄(문 반대 벽 쪽)
  const wallZ = rm.sgn > 0 ? rm.z1 - 0.25 : rm.z0 + 0.25;
  for (let k = 0; k < Math.floor(rm.w / 1.1) && k < 8; k++) blk(rm, 1.0, 1.8, 0.45, rm.x0 + 0.7 + k * 1.1, 0, wallZ, 0x9aa0a6, 0x7c8288);
  solid(rm, rm.cx, wallZ, Math.min(rm.w, 9), 0.5, 1.8);
  if (main) {
    // 열쇠함(퍼즐) · 큰 달력(단서) · 전기포트와 코코아 · 대기석 소파 3 + 담요
    P.place(rm.b, keyBox(), rm.x0 + 0.04, rm.base, rm.cz - 1.5);
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshStandardMaterial({
      map: textTexture([{ text: '12월', x: 128, y: 44, size: 50, color: '#c4452f' }, ...[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => ({ text: String(r * 7 + c + 1 > 31 ? '' : r * 7 + c + 1), x: 22 + c * 34, y: 100 + r * 44, size: 24, color: c === 0 ? '#c4452f' : '#2a2e35' })))], 256, 300, '#f4f0e4'), roughness: 0.9, color: 0xbab6aa,
    }));
    cal.position.set(rm.x0 + 0.03, rm.base + 1.6, rm.cz + 1.6); cal.rotation.y = Math.PI / 2;
    rm.ch.innerGroup.add(cal);
    blk(rm, 0.6, 0.9, 1.4, rm.x1 - 0.5, 0, rm.cz - 1.5, 0xc9a27a, 0xa88255);           // 탕비 선반
    blk(rm, 0.2, 0.22, 0.2, rm.x1 - 0.5, 0.9, rm.cz - 1.9, 0xe8e6e0);                    // 전기포트
    sq(rm, 0.3, 0.18, 0.22, rm.x1 - 0.5, 0.9, rm.cz - 1.4, 0x7a4a2a);                     // 코코아 상자
    for (let k = 0; k < 3; k++) {                                                          // 대기석 소파 3
      const px = rm.x1 - 1.2, pz = rm.cz + 0.9 + k * 1.15;
      blk(rm, 0.8, 0.4, 1.0, px, 0, pz, 0x6a5a7a, 0x4c3f5a);
      blk(rm, 0.2, 0.55, 1.0, px + 0.4, 0.2, pz, 0x7a6a8a, 0x5a4c6a);
      P.place(rm.b, P.blanket(0xc9a0a0), px + 0.1, rm.base + 0.05, pz, Math.PI);
    }
    solid(rm, rm.x1 - 1.0, rm.cz + 2.0, 1.1, 3.6, 0.9);
  }
  if (principal) {
    blk(rm, 1.0, 0.04, 2.2, rm.cx, 0.74, rm.cz, 0x8a5e3a, 0x6a4628);                      // 원목 책상
    blk(rm, 0.9, 0.7, 2.0, rm.cx, 0.04, rm.cz, 0x7a5232);
    solid(rm, rm.cx, rm.cz, 1.0, 2.2, 0.8);
    for (let k = 0; k < 3; k++) blk(rm, 0.4, 2.0, 1.1, rm.x0 + 0.25 + 0, 0, rm.z0 + 1.0 + k * 1.15, 0x8a5e3a, 0x6a4628);   // 책장
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.9 }));
    flag.position.set(rm.x1 - 0.05, rm.base + 1.7, rm.cz); flag.rotation.y = -Math.PI / 2; rm.ch.innerGroup.add(flag);
    sq(rm, 0.02, 0.2, 0.2, rm.x1 - 0.06, 1.6, rm.cz, 0xc4452f);
    inst(rm, meshChair(0x4a3a2a), [{ x: rm.cx - 0.9, y: rm.base, z: rm.cz, ry: face(1, 0) }, { x: rm.cx + 1.0, y: rm.base, z: rm.cz - 1.0, ry: face(-1, 0) }]);
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), Math.max(1, Math.floor(rm.d / 3)), CEIL_CLASS, main ? 3 : 1);
}
function keyBox(): P.Part[] {
  const p: P.Part[] = [pp(rbox(0.12, 0.9, 1.1, 0.015), 0x8a8f96, 0x6b7078)];
  p[0]!.g = at(p[0]!.g, 0.06, 1.55, 0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.push(at0(pp(cyl(0.012, 0.012, 0.03, 6).rotateZ(Math.PI / 2), c === 2 && r === 1 ? 0xf2c94c : 0xc9ced4), 0.125, 1.28 + r * 0.2, -0.4 + c * 0.16));
  return p;
}

// ───────────── 실험실 ─────────────
function buildLab(rm: Rm): void {
  const id = rm.r.id;
  const bench = (): P.Part[] => [
    at0(pp(rbox(1.0, 0.05, 2.0, 0.012), 0xe9ebee), 0, 0.9, 0),
    at0(pp(rbox(0.9, 0.82, 1.9, 0.012), 0xcfd3d8, 0xaeb3ba), 0, 0.41, 0),
    at0(pp(box(0.3, 0.12, 0.4), 0x9aa4ac), 0, 0.92, 0.7),                       // 싱크
    at0(pp(cyl(0.012, 0.012, 0.3, 6), 0xd4d8dc), -0.15, 1.05, 0.7),
    at0(pp(cyl(0.012, 0.012, 0.18, 6).rotateZ(Math.PI / 2), 0xd4d8dc), -0.06, 1.2, 0.7),   // 구부러진 수도꼭지
    at0(pp(rbox(0.16, 0.16, 0.16, 0.02), 0x3a78d8), 0.1, 0.99, -0.55),           // 파란 교반기
  ];
  const stool = (): P.Part[] => [at0(pp(cyl(0.2, 0.17, 0.05, 10), 0xf1f2f4), 0, 0.46, 0), at0(pp(cyl(0.03, 0.03, 0.44, 6), 0xd4d8dc), 0, 0.22, 0)];
  const cols = [rm.x0 + rm.w / 3, rm.x0 + (2 * rm.w) / 3], rows = [rm.cz - 2.4, rm.cz, rm.cz + 2.4];
  const bx: { x: number; y: number; z: number }[] = [], st: { x: number; y: number; z: number; ry?: number }[] = [];
  for (const x of cols) for (const z of rows) {
    bx.push({ x, y: rm.base, z }); solid(rm, x, z, 1.0, 2.0, 0.95); blob(rm, x, z, 1.3, 2.3);
    st.push({ x: x + 0.75, y: rm.base, z: z - 0.5 }, { x: x - 0.75, y: rm.base, z: z + 0.5 });
  }
  inst(rm, bench(), bx); inst(rm, stool(), st);
  // 앞(서쪽): 칠판 + 교사용 실험대
  P.place(rm.b, P.blackboard(), rm.x0, rm.base, rm.cz);
  blk(rm, 0.9, 0.95, 2.6, rm.x0 + 1.4, 0, rm.cz, 0xcfd3d8, 0xaeb3ba); solid(rm, rm.x0 + 1.4, rm.cz, 0.9, 2.6, 0.95);
  // 벽: 안전수칙 포스터 · 태블릿 충전함
  for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xf0b8c8 : 0xf2d86a, roughness: 0.9 }));
    m.position.set(rm.x1 - 0.03, rm.base + 1.5, rm.cz - 2 + k * 1.6); m.rotation.y = -Math.PI / 2; rm.ch.innerGroup.add(m);
  }
  blk(rm, 0.5, 1.1, 0.9, rm.x1 - 0.35, 0, rm.z1 - 0.8, 0x2a2e35, 0x1a1d22); solid(rm, rm.x1 - 0.35, rm.z1 - 0.8, 0.5, 0.9, 1.1);
  blk(rm, 0.46, 0.05, 0.8, rm.x1 - 0.35, 1.1, rm.z1 - 0.8, 0x7fa4c8, undefined, 0, 'glass');
  // 종류별 소품
  if (id.includes('earth')) {
    const g = sphere(0.3, 16, 12); rm.b.add('props', at(paint(g, 0x3a78a8, 0x2a5a80), rm.x0 + 1.4, rm.base + 1.5, rm.cz - 0.9));
    rm.b.add('props', at(paint(cyl(0.02, 0.02, 0.3, 6), 0x6b7078), rm.x0 + 1.4, rm.base + 1.2, rm.cz - 0.9));
    rm.b.add('props', at(paint(box(0.02, 0.9, 1.5), 0xc9c4b0), rm.x0 + 0.04, rm.base + 1.6, rm.z1 - 1.4));          // 세계지도
    blk(rm, 0.5, 0.25, 0.4, cols[0]! + 0.0, 0.95, rows[0]!, 0x8a7a62);                                                // 암석 표본 상자
    // 창가(복도 반대편 = 먼 벽)의 굴절 망원경
    const tz = rm.sgn > 0 ? rm.z1 - 0.7 : rm.z0 + 0.7, tx = rm.x1 - 1.4;
    rm.b.add('props', at(paint(cyl(0.05, 0.07, 0.45, 8), 0xf4f4f0), tx, rm.base + 1.1, tz, 0, 0.0, -0.9));
    for (let k = 0; k < 3; k++) rm.b.add('metal', at(cyl(0.012, 0.012, 1.0, 5), tx + Math.cos(k * 2.1) * 0.25, rm.base + 0.5, tz + Math.sin(k * 2.1) * 0.25, 0, Math.sin(k * 2.1) * 0.25, -Math.cos(k * 2.1) * 0.25));
  } else if (id.includes('chem')) {
    const cs = [0xf2d24a, 0x4ac26a, 0x3a78d8, 0xe0463c, 0x8a58c8];
    cs.forEach((c, k) => { rm.b.add('glass', at(cyl(0.05, 0.06, 0.16, 8), cols[1]! + 0.0, rm.base + 1.04, rows[1]! - 0.6 + k * 0.28)); rm.b.add('props', at(paint(cyl(0.04, 0.05, 0.1, 8), c), cols[1]!, rm.base + 0.99, rows[1]! - 0.6 + k * 0.28)); });
    blk(rm, 0.45, 1.9, 1.3, rm.x1 - 0.3, 0, rm.cz - 1.6, 0xc9c4b8, 0xa9a496); solid(rm, rm.x1 - 0.3, rm.cz - 1.6, 0.5, 1.3, 1.9);  // 시약장
    blk(rm, 0.03, 1.6, 1.1, rm.x1 - 0.54, 0.2, rm.cz - 1.6, 0x9fb4d8, undefined, 0, 'glass');
  } else if (id.includes('physics')) {
    for (let k = 0; k < 4; k++) {
      sq(rm, 0.3, 0.02, 0.4, cols[0]!, 0.95, rows[k % 3]! - 0.6 + (k > 2 ? 0.8 : 0), 0x2a7a4a);                       // 회로판
      rm.b.add('metal', at(cyl(0.01, 0.01, 0.9, 5), rm.x0 + 0.5 + k * 0.0, rm.base + 0.45, rm.z1 - 0.5 - k * 0.18));
    }
    blk(rm, 0.4, 0.2, 0.3, cols[0]!, 0.95, rows[1]! + 0.5, 0x3a3f47);                                                   // 전원장치
  } else if (id.includes('bio')) {
    for (const x of cols) for (const z of rows) {
      blk(rm, 0.1, 0.28, 0.1, x - 0.1, 0.95, z + 0.3, 0x2a2e35); blk(rm, 0.12, 0.04, 0.16, x - 0.1, 0.95, z + 0.3, 0x2a2e35);   // 현미경 6대
    }
    const hx = rm.x1 - 0.7, hz = rm.z0 + 0.8;                                                                            // 인체 모형
    rm.b.add('props', at(paint(sphere(0.12, 10, 8), 0xe8d8c8), hx, rm.base + 1.7, hz));
    rm.b.add('props', at(paint(rbox(0.3, 0.55, 0.18, 0.04), 0xe8d8c8), hx, rm.base + 1.3, hz));
    rm.b.add('metal', at(cyl(0.02, 0.02, 1.0, 5), hx, rm.base + 0.5, hz));
    solid(rm, hx, hz, 0.5, 0.5, 1.9);
  }
  lights(rm, Math.max(2, Math.floor(rm.w / 3)), 3, CEIL_CLASS, 2);
}

// ───────────── 음악실 ─────────────
function buildMusic(rm: Rm): void {
  const bz = rm.sgn > 0 ? rm.cz + 0.3 : rm.cz;
  // 방음 패널(서·북쪽 벽): 나무 슬랫 + 하늘색 사각 무늬
  for (let k = 0; k < Math.floor(rm.d / 1.2); k++) {
    const z = rm.z0 + 0.6 + k * 1.2;
    sq(rm, 0.05, 2.2, 1.1, rm.x0 + 0.03, 0.3, z, 0xb9895a);
    sq(rm, 0.06, 0.4, 0.4, rm.x0 + 0.06, 0.9 + (k % 3) * 0.5, z, k % 2 ? 0x9fd0e8 : 0x7fb4d4);
  }
  // 그랜드피아노(퍼즐 대상): 검은 몸통 + 열린 뚜껑 + 다리 3 + 건반 + 의자
  const px = rm.x0 + 3.4, pz = bz;
  blk(rm, 1.4, 0.2, 2.1, px, 0.72, pz, 0x15171a, 0x0a0b0d);
  blk(rm, 0.02, 0.9, 1.9, px + 0.55, 1.05, pz, 0x15171a, undefined, 0.0);       // 세운 뚜껑
  rm.b.add('props', at(paint(box(0.02, 0.9, 1.9), 0x15171a), px + 0.1, rm.base + 1.5, pz, 0, 0, -0.55));
  for (const [dx, dz] of [[-0.55, -0.9], [-0.55, 0.9], [0.5, 0]] as const) rm.b.add('props', at(paint(cyl(0.04, 0.03, 0.72, 6), 0x15171a), px + dx, rm.base + 0.36, pz + dz));
  sq(rm, 0.22, 0.03, 1.1, px - 0.8, 0.75, pz, 0xf4f1e8);
  for (let k = 0; k < 9; k++) sq(rm, 0.1, 0.03, 0.04, px - 0.84, 0.78, pz - 0.5 + k * 0.12, 0x15171a);
  blk(rm, 0.4, 0.06, 0.8, px - 1.4, 0.45, pz, 0x15171a);
  solid(rm, px, pz, 1.6, 2.2, 1.0);
  // 업라이트 피아노(벽)
  const uz = rm.sgn > 0 ? rm.z0 + 1.6 : rm.z1 - 1.6;
  blk(rm, 0.6, 1.3, 1.6, rm.x0 + 0.5, 0, uz, 0x2a2018, 0x1a140e); solid(rm, rm.x0 + 0.5, uz, 0.6, 1.6, 1.3);
  // 드럼 세트
  const dx = rm.x1 - 2.0, dz = rm.sgn > 0 ? rm.z1 - 1.6 : rm.z0 + 1.6;
  rm.b.add('props', at(paint(cyl(0.3, 0.3, 0.3, 14), 0xc4452f), dx, rm.base + 0.35, dz, 0, 0, Math.PI / 2));
  for (const [ox, oz, r] of [[-0.1, -0.5, 0.17], [-0.1, 0.5, 0.17], [0.4, -0.2, 0.2], [0.4, 0.3, 0.22]] as const) {
    rm.b.add('props', at(paint(cyl(r, r, 0.14, 12), 0xe8e4d8), dx + ox, rm.base + 0.8, dz + oz));
    rm.b.add('metal', at(cyl(0.012, 0.012, 0.6, 5), dx + ox, rm.base + 0.5, dz + oz));
  }
  for (const oz of [-0.9, 0.9]) {
    rm.b.add('props', at(paint(cyl(0.2, 0.2, 0.01, 14), 0xd9b14a), dx - 0.3, rm.base + 1.3, dz + oz, 0, 0.2));
    rm.b.add('metal', at(cyl(0.012, 0.012, 1.3, 5), dx - 0.3, rm.base + 0.65, dz + oz));
  }
  blk(rm, 0.4, 0.05, 0.4, dx + 0.9, 0.42, dz, 0x2a2e35);
  solid(rm, dx, dz, 2.0, 2.2, 1.0);
  // 접이식 의자(활 모양 3줄) + 보면대
  const chairs: { x: number; y: number; z: number; ry?: number }[] = [], stands: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let row = 0; row < 3; row++) for (let k = 0; k < 7; k++) {
    const a = -0.9 + (k / 6) * 1.8, R = 3.4 + row * 1.0;
    const x = rm.cx + 1.2 - Math.cos(a) * R * 0.6 + R * 0.6 - 0.2, z = bz + Math.sin(a) * R * 0.75;
    if (z < rm.z0 + 0.6 || z > rm.z1 - 0.6 || x > rm.x1 - 0.6 || x < rm.x0 + 1) continue;
    chairs.push({ x, y: rm.base, z, ry: face(-1, 0) });
    if (row === 1) stands.push({ x: x - 0.7, y: rm.base, z, ry: face(1, 0) });
  }
  inst(rm, [at0(pp(rbox(0.4, 0.03, 0.4, 0.01), 0x2a2e35), 0, 0.45, 0), at0(pp(rbox(0.03, 0.4, 0.38, 0.01), 0x2a2e35), 0.18, 0.66, 0), at0(pp(cyl(0.01, 0.01, 0.44, 5), 0x8a9098), 0.15, 0.22, 0.17), at0(pp(cyl(0.01, 0.01, 0.44, 5), 0x8a9098), 0.15, 0.22, -0.17)], chairs);
  inst(rm, [at0(pp(cyl(0.012, 0.012, 1.1, 5), 0x2a2e35), 0, 0.55, 0), at0(pp(box(0.02, 0.28, 0.46), 0x2a2e35), 0, 1.15, 0)], stands);
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 2);
}

// ───────────── 도서관 ─────────────
function buildLibrary(rm: Rm): void {
  const len = rm.d - 3.0;
  const shelfAt = (x: number, seed: number): void => {
    const z0 = rm.sgn > 0 ? rm.z0 + 2.4 : rm.z0 + 0.6;
    const zc = z0 + len / 2;
    blk(rm, 0.04, 1.8, len, x + 0.18, 0, zc, 0xeae6dc, 0xc8c2b4);     // 뒷판
    for (let t = 0; t <= 4; t++) blk(rm, 0.38, 0.03, len, x, 0.05 + t * 0.4, zc, 0xb59468);
    for (const e of [-1, 1]) blk(rm, 0.38, 1.8, 0.03, x, 0, zc + e * len / 2, 0xb59468);
    let s = seed;
    for (let t = 0; t < 4; t++) for (let k = 0; k < Math.floor(len / 0.4); k++) {
      s = (s * 9301 + 49297) % 233280;
      const bw = 0.12 + (s % 100) / 1000, bh = 0.24 + ((s >> 3) % 10) / 100;
      sq(rm, 0.24, bh, bw, x - 0.04, 0.08 + t * 0.4, z0 + 0.2 + k * 0.4 + (s % 7) * 0.01, BOOKS[s % BOOKS.length]!);
    }
    solid(rm, x, zc, 0.4, len, 1.8);
    sq(rm, 0.02, 0.12, 0.5, x - 0.2, 1.62, zc - 0.5, 0xf2c94c);        // 분류기호 안내판
  };
  for (let k = 1; k <= 3; k++) { const hx = rm.x0 + (rm.w * k) / 4; shelfAt(hx - 0.85, k * 11); shelfAt(hx + 0.85, k * 17 + 3); }
  // 대출대(서랍 = 퍼즐) — 문 가까운 서쪽
  const cz = rm.sgn > 0 ? rm.z0 + 1.4 : rm.z1 - 1.4;
  blk(rm, 0.8, 1.05, 2.2, rm.x0 + 1.1, 0, cz, 0xc9a27a, 0xa88255); solid(rm, rm.x0 + 1.1, cz, 0.8, 2.2, 1.05);
  for (let k = 0; k < 3; k++) sq(rm, 0.02, 0.18, 0.5, rm.x0 + 1.52, 0.3 + k * 0.25, cz - 0.6 + 0.0, 0x8a6a48);
  // 창가 바 테이블 + 빨간 의자 + 펜던트 조명(먼 벽)
  const wz = rm.sgn > 0 ? rm.z1 - 0.5 : rm.z0 + 0.5;
  blk(rm, 0.6, 0.05, rm.w - 4, rm.cx, 1.0, wz, 0xc9a27a); blk(rm, 0.5, 0.95, rm.w - 4, rm.cx, 0.05, wz, 0xb08a60);
  solid(rm, rm.cx, wz, 0.6, rm.w - 4, 1.0);
  const stoolsXf: { x: number; y: number; z: number }[] = [];
  for (let k = 0; k < Math.floor((rm.w - 4) / 1.1); k++) stoolsXf.push({ x: rm.x0 + 2.4 + k * 1.1, y: rm.base, z: wz - rm.sgn * 0.75 });
  inst(rm, [at0(pp(cyl(0.22, 0.2, 0.06, 10), 0xc4382f), 0, 0.72, 0), at0(pp(cyl(0.02, 0.02, 0.7, 5), 0x8a9098), 0, 0.36, 0)], stoolsXf);
  for (let k = 0; k < Math.floor((rm.w - 4) / 3); k++) {
    const x = rm.x0 + 3 + k * 3;
    rm.b.add('props', at(paint(cyl(0.01, 0.01, 0.8, 5), 0x2a2e35), x, rm.base + CEIL_CLASS - 0.4, wz));
    rm.b.add('props', at(paint(cyl(0.05, 0.22, 0.2, 10), 0xe8e4d8), x, rm.base + 1.95, wz));
  }
  // 신간 전시대
  blk(rm, 0.5, 1.3, 1.2, rm.x0 + 2.8, 0, cz + rm.sgn * 2.2, 0xe4e0d6, 0xc8c2b4);
  for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(box(0.02, 0.26, 0.2), BOOKS[k]!), rm.x0 + 2.6, rm.base + 1.0, cz + rm.sgn * 2.2 - 0.45 + k * 0.22, 0, 0, -0.25));
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 2);
}

// ───────────── 컴퓨터실 ─────────────
function buildComputer(rm: Rm): void {
  const rowsX = 5, per = 6, pitch = Math.min(2.0, (rm.w - 3.4) / (rowsX - 1));
  const monitors: { x: number; y: number; z: number; ry?: number }[] = [], chairs: { x: number; y: number; z: number; ry?: number }[] = [];
  const zA = rm.cz - ((per - 1) * 1.0) / 2;
  for (let i = 0; i < rowsX; i++) {
    const x = rm.x0 + 2.4 + i * pitch;
    blk(rm, 0.8, 0.04, per * 1.0 + 0.3, x, 0.72, rm.cz, 0xf3f3f1, 0xdcdcda);
    for (const e of [-1, 1]) blk(rm, 0.76, 0.7, 0.03, x, 0.02, rm.cz + e * (per * 0.5 + 0.1), 0xe0e0de);
    solid(rm, x, rm.cz, 0.9, per * 1.0 + 0.3, 0.8);
    for (let k = 0; k < per; k++) {
      const z = zA + k, idx = i * per + k;
      monitors.push({ x: x - 0.12, y: rm.base + 0.74, z });
      chairs.push({ x: x + 0.7, y: rm.base, z, ry: face(-1, 0) });
      if (idx === 17) {   // 한 대만 켜져 있다(퍼즐)
        glowPlane(rm, 0.5, 0.28, new THREE.Vector3(x - 0.12 - 0.04, rm.base + 1.05, z), -Math.PI / 2, 0x9fd0ff, 0.85);
        glowSpot(rm, x - 0.5, 1.2, z);
      }
    }
  }
  inst(rm, [at0(pp(box(0.03, 0.3, 0.5), 0x15181c), 0, 0.17, 0), at0(pp(box(0.12, 0.02, 0.2), 0x2a2e35), 0, 0.01, 0), at0(pp(box(0.16, 0.012, 0.42), 0xe8e6e0), 0.28, 0.006, 0)], monitors);
  inst(rm, meshChair(0x3a3f47), chairs);
  P.place(rm.b, P.blackboard(), rm.x0, rm.base, rm.cz);
  lights(rm, Math.max(2, Math.floor(rm.w / 3)), 3, CEIL_CLASS, 2);
}

// ───────────── 방송실 ─────────────
function buildBroadcast(rm: Rm): void {
  // 방음벽(스펀지 패널 격자)
  for (let k = 0; k < Math.floor(rm.d / 0.6); k++) for (let j = 0; j < 3; j++) sq(rm, 0.06, 0.55, 0.55, rm.x0 + 0.03, 0.5 + j * 0.6, rm.z0 + 0.4 + k * 0.6, (k + j) % 2 ? 0x3a4250 : 0x2c333e);
  // 콘솔(긴 책상 + 믹서 + 마이크 + 모니터)
  const cx = rm.cx - 0.3;
  blk(rm, 1.0, 0.05, 3.4, cx, 0.74, rm.cz, 0x3a3f47); blk(rm, 0.9, 0.7, 3.3, cx, 0.04, rm.cz, 0x2a2e35); solid(rm, cx, rm.cz, 1.0, 3.4, 0.8);
  rm.b.add('props', at(paint(rbox(0.5, 0.06, 1.4, 0.015), 0x22262c), cx + 0.1, rm.base + 0.82, rm.cz, 0, 0, 0.18));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) rm.b.add('props', at(paint(cyl(0.012, 0.012, 0.03, 6), (r + c) % 3 ? 0xc9ced4 : 0xf2c94c), cx + 0.06 - r * 0.1, rm.base + 0.88 + r * 0.02, rm.cz - 0.6 + c * 0.17));
  rm.b.add('metal', at(cyl(0.012, 0.012, 0.5, 5), cx - 0.1, rm.base + 1.0, rm.cz - 1.2, 0, 0, 0.0));
  rm.b.add('props', at(paint(sphere(0.045, 8, 6), 0x15171a), cx - 0.1, rm.base + 1.28, rm.cz - 1.2));
  for (let k = 0; k < 3; k++) sq(rm, 0.03, 0.3, 0.42, cx - 0.4, 0.98, rm.cz - 0.8 + k * 0.8, 0x15171a);
  inst(rm, meshChair(0x2f343c), [{ x: cx + 1.0, y: rm.base, z: rm.cz - 0.4, ry: face(-1, 0) }, { x: cx + 1.0, y: rm.base, z: rm.cz + 0.7, ry: face(-1, 0) }]);
  // 'ON AIR' 표시등(문 위 벽)
  const t = textTexture([{ text: 'ON AIR', x: 128, y: 40, size: 44, color: '#fff0ec' }], 256, 80, '#a01818');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshBasicMaterial({ map: t, color: 0x884444 }));
  sign.position.set(rm.cx + 1.5, rm.base + 2.3, rm.doorZ + rm.sgn * 0.04); sign.rotation.y = rm.sgn > 0 ? 0 : Math.PI; rm.ch.innerGroup.add(sign);
  rm.b.add('ledRed', at(box(0.05, 0.05, 0.02), rm.cx + 1.3, rm.base + 2.38, rm.doorZ + rm.sgn * 0.04));
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 매점 ─────────────
function buildStore(rm: Rm): void {
  const colors = [0xe0463c, 0xf2c94c, 0x3fae5a, 0x3a78d8, 0xf08a2c, 0x8a58c8, 0xf4f1e8];
  const rows = Math.max(2, Math.min(3, Math.floor((rm.w - 3) / 1.8)));
  for (let r = 0; r < rows; r++) {
    const x = rm.x0 + 2.6 + r * 1.9, len = rm.d - 3.2, zc = rm.cz + (rm.sgn > 0 ? 0.4 : -0.4);
    blk(rm, 0.5, 1.5, len, x, 0, zc, 0xd9d4c8, 0xb9b4a6); solid(rm, x, zc, 0.55, len, 1.5);
    let s = r * 31 + 7;
    for (let t = 0; t < 4; t++) for (let k = 0; k < Math.floor(len / 0.22); k++) {
      s = (s * 9301 + 49297) % 233280;
      for (const side of [-1, 1]) sq(rm, 0.12, 0.16, 0.16, x + side * 0.16, 0.12 + t * 0.34, zc - len / 2 + 0.15 + k * 0.22, colors[(s >> side) % colors.length]!);
    }
  }
  // 음료 냉장고 2(유리문, 내부 조명 — 밤에도 켜져 있다)
  const fz = [rm.z0 + 1.8, rm.z0 + 3.2].map((v) => (rm.sgn > 0 ? v + 0.3 : rm.z1 - (v - rm.z0) - 0.3));
  for (const z of fz) {
    const fx = rm.x1 - 0.5;
    // 몸통은 껍데기(뒤·옆·위·아래 + 앞 틀)로: 안쪽 뒤판이 빛나고 병이 그 앞에 실루엣으로 보이게(T3-1d: 통짜 상자 앞에 발광판을 붙여 빛나는 판처럼 보였다)
    blk(rm, 0.08, 1.9, 1.2, fx + 0.31, 0, z, 0xe4e4e4, 0xc8c8c8);
    for (const e of [-1, 1]) blk(rm, 0.7, 1.9, 0.06, fx, 0, z + e * 0.57, 0xe4e4e4, 0xc8c8c8);
    blk(rm, 0.7, 0.18, 1.2, fx, 1.72, z, 0xe4e4e4, 0xc8c8c8); blk(rm, 0.7, 0.16, 1.2, fx, 0, z, 0xd4d4d4, 0xb8b8b8);
    solid(rm, fx, z, 0.7, 1.2, 1.9);
    rm.b.add('wcGlow', at(box(0.02, 1.5, 1.06), fx + 0.26, rm.base + 0.94, z));
    rm.b.add('glass', at(box(0.02, 1.56, 1.08), fx - 0.33, rm.base + 0.94, z));
    for (let t = 0; t < 4; t++) sq(rm, 0.5, 0.015, 1.06, fx - 0.02, 0.2 + t * 0.38, z, 0xc9ced4);
    for (let t = 0; t < 4; t++) for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(cyl(0.035, 0.035, 0.2, 7), colors[(t + k) % colors.length]!), fx - 0.12, rm.base + 0.32 + t * 0.38, z - 0.4 + k * 0.2));
    glowSpot(rm, fx - 0.9, 1.1, z);
  }
  // 계산대
  blk(rm, 0.7, 1.0, 2.0, rm.x0 + 0.9, 0, rm.cz + (rm.sgn > 0 ? 1.4 : -1.4), 0xc9a27a, 0xa88255);
  solid(rm, rm.x0 + 0.9, rm.cz + (rm.sgn > 0 ? 1.4 : -1.4), 0.7, 2.0, 1.0);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 시청각실 ─────────────
function buildAv(rm: Rm): void {
  // 격자무늬 흰 벽 패널 + 대형 LED 스크린(앞 = 서쪽 벽)
  for (let k = 0; k < Math.floor(rm.d / 1.0); k++) for (let j = 0; j < 3; j++) sq(rm, 0.04, 0.96, 0.96, rm.x0 + 0.03, 0.15 + j * 1.0, rm.z0 + 0.5 + k * 1.0, (k + j) % 2 ? 0xeeeeea : 0xe2e2de);
  rm.b.add('props', at(paint(rbox(0.1, 2.2, rm.d - 1.6, 0.02), 0x15171a), rm.x0 + 0.08, rm.base + 1.7, rm.cz));
  glowPlane(rm, rm.d - 1.8, 2.0, new THREE.Vector3(rm.x0 + 0.14, rm.base + 1.7, rm.cz), Math.PI / 2, 0x5a78b0, 0.55);
  // 붉은 극장식 접이 의자(복도와 바깥쪽 가운데 통로)
  const seats: { x: number; y: number; z: number; ry?: number }[] = [];
  const rows = Math.max(3, Math.floor((rm.w - 4.5) / 1.0));
  for (let r = 0; r < rows; r++) for (let k = 0; k < 7; k++) {
    const aisle = k >= 3 ? 0.6 : 0, z = rm.cz - 2.7 + k * 0.78 + aisle;
    if (z > rm.z1 - 0.5 || z < rm.z0 + 0.5) continue;
    seats.push({ x: rm.x0 + 3.4 + r * 1.0, y: rm.base, z, ry: face(-1, 0) });
  }
  inst(rm, [at0(pp(rbox(0.46, 0.08, 0.5, 0.02), 0xa8283a, 0x7a1c2a), 0, 0.46, 0), at0(pp(rbox(0.06, 0.62, 0.5, 0.02), 0xa8283a, 0x7a1c2a), 0.2, 0.78, 0), at0(pp(box(0.04, 0.46, 0.04), 0x2a2e35), 0, 0.23, 0)], seats);
  for (let r = 0; r < rows; r += 2) solid(rm, rm.x0 + 3.4 + r * 1.0 + 0.5, rm.cz, 1.5, 6.4, 0.8);
  // 교탁(왼쪽 = 복도 쪽 앞)
  const pz = rm.sgn > 0 ? rm.z0 + 1.0 : rm.z1 - 1.0;
  P.place(rm.b, P.podium(), rm.x0 + 1.6, rm.base, pz, Math.PI); solid(rm, rm.x0 + 1.6, pz, 0.7, 1.2, 1.1);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 자습실 ─────────────
function buildStudy(rm: Rm): void {
  const A = rm.r.floor === '6F';
  const hallCeil = CEIL_CLASS;
  // 기둥 + 뒤에서 빛나는 아크릴 사인(붉은 세로 글씨)
  const cols = Math.max(2, Math.floor(rm.w / 6));
  for (let k = 0; k < cols; k++) {
    const x = rm.x0 + (rm.w * (k + 0.5)) / cols, z = rm.cz;
    blk(rm, 0.6, hallCeil, 0.6, x, 0, z, 0xe8e6e0, 0xcfccc4); solid(rm, x, z, 0.6, 0.6, hallCeil);
    if (k === 0) {
      const t = textTexture([{ text: 'S', x: 40, y: 30, size: 40, color: '#e83a3a' }, { text: 't', x: 40, y: 80, size: 40, color: '#e83a3a' }, { text: 'a', x: 40, y: 130, size: 40, color: '#e83a3a' }, { text: 'y', x: 40, y: 180, size: 40, color: '#e83a3a' }], 80, 430, '#2a1c1c');
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.1), new THREE.MeshBasicMaterial({ map: t, color: 0xaa6666 }));
      m.position.set(x, rm.base + 1.7, z - 0.31); m.rotation.y = Math.PI; rm.ch.innerGroup.add(m);
    }
  }
  if (A) {
    // 1인 칸막이 책상 줄: 옆판(위 모서리 둥근 그레이지, 1.2m) · 타공 뒤판 · 밝은 나무 상판 · 흰 그물 의자
    const carrel = (): P.Part[] => [
      at0(pp(rbox(0.6, 0.04, 0.9, 0.012), 0xd9c3a0), 0, 0.74, 0),
      at0(pp(rbox(0.6, 1.2, 0.04, 0.03), 0xb7afa3, 0x9c958a), 0, 0.6, -0.47),
      at0(pp(rbox(0.6, 1.2, 0.04, 0.03), 0xb7afa3, 0x9c958a), 0, 0.6, 0.47),
      at0(pp(box(0.03, 0.9, 0.9), 0xc9c3b8), -0.3, 0.95, 0),
      ...meshChair(0xe8eaee).map((q) => ({ key: q.key, g: q.g.clone().translate(0.6, 0, 0) })),
    ];
    const cs: { x: number; y: number; z: number; ry?: number }[] = [];
    const nz = Math.max(2, Math.floor((rm.d - 1.6) / 0.95)), nx = Math.max(2, Math.floor((rm.w - 3.5) / 3.0));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = rm.x0 + 2.0 + i * ((rm.w - 3.5) / Math.max(1, nx - 1));
      const z = rm.z0 + 0.9 + k * 0.95;
      if (Math.abs(z - rm.cz) < 0.2 && i % 2 === 0) continue;
      cs.push({ x, y: rm.base, z, ry: 0 });
    }
    inst(rm, carrel(), cs);
    for (let i = 0; i < nx; i++) solid(rm, rm.x0 + 2.0 + i * ((rm.w - 3.5) / Math.max(1, nx - 1)) + 0.3, rm.cz, 1.5, rm.d - 1.2, 1.2);
    // 한 자리만 스탠드가 켜져 있다(STORY 6절)
    const lx = rm.x0 + 2.0, lz = rm.z0 + 0.9 + 2 * 0.95;
    rm.b.add('props', at(paint(cyl(0.03, 0.04, 0.02, 8), 0x2a2e35), lx - 0.2, rm.base + 0.77, lz + 0.2));
    rm.b.add('props', at(paint(cyl(0.01, 0.01, 0.3, 5), 0x2a2e35), lx - 0.2, rm.base + 0.93, lz + 0.2));
    rm.b.add('warmGlow', at(sphere(0.045, 8, 6), lx - 0.2, rm.base + 1.1, lz + 0.2));
    glowSpot(rm, lx - 0.1, 1.15, lz + 0.2);
  } else {
    // B형: 긴 원목 테이블(6m) + 세로 나무 루버 칸막이 + 회색 카펫
    const rows = Math.max(2, Math.floor((rm.d - 1.6) / 1.9));
    const tbl = (): P.Part[] => [
      at0(pp(rbox(0.9, 0.05, 6.0, 0.012), 0xb98a5e, 0x9a6e44), 0, 0.74, 0),
      ...[-1, 1].flatMap((e) => [at0(pp(box(0.8, 0.72, 0.05), 0x8a6a48), 0, 0.36, e * 2.9)]),
      ...Array.from({ length: 12 }, (_, k) => at0(pp(box(0.03, 0.4, 0.04), 0x9a7450), 0, 0.96, -2.75 + k * 0.5)),
    ];
    const ch: { x: number; y: number; z: number; ry?: number }[] = [];
    const nx = Math.max(1, Math.floor((rm.w - 2) / 7));
    const xs: { x: number; y: number; z: number; ry?: number }[] = [];
    for (let i = 0; i < nx; i++) for (let r = 0; r < rows; r++) {
      const x = rm.x0 + 3.4 + i * 7, z = rm.z0 + 1.1 + r * 1.9;
      xs.push({ x, y: rm.base, z, ry: Math.PI / 2 });
      solid(rm, x, z, 6.0, 0.9, 1.2);
      for (let k = 0; k < 4; k++) ch.push({ x: x - 2.2 + k * 1.45, y: rm.base, z: z + 0.8, ry: face(0, -1) });
    }
    inst(rm, tbl(), xs); inst(rm, meshChair(0x4a4f58), ch);
    const lx = rm.x0 + 3.4, lz = rm.z0 + 1.1 + 1.9;
    rm.b.add('warmGlow', at(sphere(0.05, 8, 6), lx - 1.2, rm.base + 1.0, lz));
    glowSpot(rm, lx - 1.2, 1.1, lz);
  }
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 3, hallCeil, 2);
  // 와이어로 매단 긴 선형 LED(천장)
  for (let k = 0; k < 3; k++) rm.b.add('lampTube', at(box(rm.w - 3, 0.04, 0.06), rm.cx, rm.base + hallCeil - 0.35, rm.z0 + (rm.d * (k + 0.5)) / 3));
}

// ───────────── 에듀테크실 ─────────────
function buildEdutech(rm: Rm): void {
  const tab = (): P.Part[] => [
    at0(pp(rbox(1.5, 0.05, 1.0, 0.03), 0xf3f3f1), 0, 0.74, 0),
    at0(pp(cyl(0.05, 0.05, 0.72, 6), 0xb4b8bc), -0.4, 0.36, 0), at0(pp(cyl(0.05, 0.05, 0.72, 6), 0xb4b8bc), 0.4, 0.36, 0),
  ];
  const tx: { x: number; y: number; z: number; ry?: number }[] = [], cx: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = rm.x0 + 2.4 + i * ((rm.w - 4.8) / 2), z = rm.z0 + 2.0 + j * ((rm.d - 4.0) / 1);
    tx.push({ x, y: rm.base, z, ry: (i + j) * 0.2 - 0.2 }); solid(rm, x, z, 1.6, 1.1, 0.8); blob(rm, x, z, 1.8, 1.4);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.7; cx.push({ x: x + Math.cos(a) * 1.05, y: rm.base, z: z + Math.sin(a) * 0.85, ry: face(-Math.cos(a), -Math.sin(a)) }); }
  }
  inst(rm, tab(), tx); inst(rm, meshChair(0x2a2e35), cx);
  // 트랙 조명 · 원형 무드등(주황 링) · 노트북 충전함 · 화분
  for (let k = 0; k < 3; k++) sq(rm, rm.w - 2, 0.04, 0.05, rm.cx, CEIL_CLASS - 0.1, rm.z0 + (rm.d * (k + 0.5)) / 3, 0x15171a);
  for (let k = 0; k < 4; k++) rm.b.add('warmGlow', at(new THREE.TorusGeometry(0.2, 0.025, 6, 20).rotateY(Math.PI / 2), rm.x0 + 0.06, rm.base + 1.9, rm.z0 + 1.4 + k * ((rm.d - 2.8) / 3)));
  blk(rm, 0.5, 1.1, 0.8, rm.x1 - 0.5, 0, rm.z1 - 0.7, 0xf3f3f1, 0xd9d9d6); solid(rm, rm.x1 - 0.5, rm.z1 - 0.7, 0.5, 0.8, 1.1);
  rm.b.add('props', at(paint(cyl(0.2, 0.15, 0.4, 8), 0xb9895a), rm.x1 - 0.5, rm.base + 0.2, rm.z0 + 0.7));
  rm.b.add('props', at(paint(sphere(0.35, 8, 6), 0x3a7a4a), rm.x1 - 0.5, rm.base + 0.8, rm.z0 + 0.7));
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

// ───────────── 미술실 · 보건실 · 휴게실 · 창고 ─────────────
function buildArt(rm: Rm): void {
  const tx: { x: number; y: number; z: number; ry?: number }[] = [], st: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = rm.x0 + 2.4 + i * ((rm.w - 4.8) / 2), z = rm.cz + (j - 0.5) * 3.0;
    tx.push({ x, y: rm.base, z }); solid(rm, x, z, 1.0, 2.2, 0.8);
    for (const e of [-1, 1]) st.push({ x: x + 0.7, y: rm.base, z: z + e * 0.55 });
  }
  inst(rm, [at0(pp(rbox(0.9, 0.05, 2.0, 0.012), 0xd9c3a0), 0, 0.76, 0), at0(pp(box(0.8, 0.74, 0.05), 0x8a6a48), 0, 0.37, 0.9), at0(pp(box(0.8, 0.74, 0.05), 0x8a6a48), 0, 0.37, -0.9),
    at0(pp(box(0.2, 0.01, 0.3), 0xe0463c), -0.1, 0.79, 0.3), at0(pp(box(0.2, 0.01, 0.2), 0x3a78d8), 0.1, 0.79, -0.4)], tx);
  inst(rm, [at0(pp(cyl(0.18, 0.16, 0.05, 8), 0xc9a27a), 0, 0.48, 0), at0(pp(cyl(0.02, 0.02, 0.46, 5), 0x6b7078), 0, 0.23, 0)], st);
  for (let k = 0; k < 3; k++) {   // 이젤 + 캔버스
    const x = rm.x1 - 1.0, z = rm.z0 + 1.4 + k * 1.6;
    rm.b.add('props', at(paint(box(0.04, 1.4, 0.04), 0x9a7450), x, rm.base + 0.7, z - 0.3, 0, 0.15));
    rm.b.add('props', at(paint(box(0.04, 1.4, 0.04), 0x9a7450), x, rm.base + 0.7, z + 0.3, 0, -0.15));
    rm.b.add('props', at(paint(box(0.03, 0.5, 0.4), [0xf2d24a, 0x3a78a8, 0xc4452f][k]!), x - 0.04, rm.base + 1.1, z));
  }
  blk(rm, 0.5, 1.8, 2.4, rm.x0 + 0.4, 0, rm.cz, 0xc9a27a, 0xa88255); solid(rm, rm.x0 + 0.4, rm.cz, 0.5, 2.4, 1.8);
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 1);
}
function buildHealth(rm: Rm): void {
  for (let k = 0; k < 2; k++) {
    const z = rm.z0 + 1.4 + k * 1.9;
    blk(rm, 2.0, 0.45, 0.9, rm.x1 - 1.3, 0.2, z, 0x9aa4ac); blk(rm, 1.95, 0.12, 0.85, rm.x1 - 1.3, 0.65, z, 0xf4f4f0, 0xd9d9d4);
    blk(rm, 0.5, 0.14, 0.5, rm.x1 - 0.5, 0.77, z, 0xe8e4d8);
    solid(rm, rm.x1 - 1.3, z, 2.0, 0.9, 0.8);
    sq(rm, 0.02, 1.6, 1.0, rm.x1 - 2.4, 1.0, z, 0xbfd8e8);                                    // 커튼
  }
  blk(rm, 0.45, 1.8, 1.0, rm.x0 + 0.3, 0, rm.cz, 0xe4e4e0, 0xc8c8c4); sq(rm, 0.02, 1.6, 0.9, rm.x0 + 0.54, 0.1, rm.cz, 0x9fb4d8, undefined, 'glass');
  solid(rm, rm.x0 + 0.3, rm.cz, 0.45, 1.0, 1.8);
  blk(rm, 0.7, 0.04, 1.3, rm.x0 + 2.4, 0.72, rm.cz + 1.6, 0xc9a27a); blk(rm, 0.6, 0.7, 1.2, rm.x0 + 2.4, 0.02, rm.cz + 1.6, 0xb08a60);
  solid(rm, rm.x0 + 2.4, rm.cz + 1.6, 0.7, 1.3, 0.8);
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: textTexture([{ text: '+', x: 64, y: 64, size: 120, color: '#3fae5a' }], 128, 128, '#f4f2ee'), roughness: 0.9, color: 0xbab6aa }));
  cross.position.set(rm.x0 + 0.03, rm.base + 1.9, rm.cz + 2.2); cross.rotation.y = Math.PI / 2; rm.ch.innerGroup.add(cross);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}
function buildLounge(rm: Rm): void {
  const north = rm.sgn < 0;
  blk(rm, 0.6, 1.0, rm.w - 2, rm.cx, 0, north ? rm.z0 + 0.5 : rm.z1 - 0.5, 0xc9a27a, 0xa88255);   // 카페 카운터
  solid(rm, rm.cx, north ? rm.z0 + 0.5 : rm.z1 - 0.5, rm.w - 2, 0.7, 1.0);
  rm.b.add('props', at(paint(box(0.5, 0.4, 0.5), 0x2a2e35), rm.x0 + 1.4, rm.base + 1.2, north ? rm.z0 + 0.5 : rm.z1 - 0.5));   // 에스프레소 머신
  for (let k = 0; k < Math.max(1, Math.floor(rm.w / 3)); k++) {
    const x = rm.x0 + 1.6 + k * 2.6, z = rm.cz + (north ? 0.6 : -0.6);
    rm.b.add('props', at(paint(cyl(0.4, 0.4, 0.05, 12), 0xe8e4d8), x, rm.base + 0.72, z)); rm.b.add('props', at(paint(cyl(0.04, 0.04, 0.7, 6), 0x6b7078), x, rm.base + 0.35, z));
    solid(rm, x, z, 0.8, 0.8, 0.8);
    for (const a of [0.5, 2.6, 4.7]) rm.b.add('props', at(paint(rbox(0.4, 0.45, 0.4, 0.05), [0x8aa4c8, 0xc87a6a, 0xa8c08a][k % 3]!), x + Math.cos(a) * 0.75, rm.base + 0.22, z + Math.sin(a) * 0.75));
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 4)), 1, CEIL_CLASS, 1);
}
function buildStorage(rm: Rm): void {
  const rows = Math.max(1, Math.floor((rm.d - 1.2) / 1.5));
  // 철제 선반(길이 방향 x) 줄 + 상자
  for (let r = 0; r < rows; r++) {
    const z = rm.z0 + 1.0 + r * 1.5, len = rm.w - 1.2;
    for (let t = 0; t < 4; t++) sq(rm, len, 0.03, 0.5, rm.cx, 0.2 + t * 0.5, z, 0x6b7078);
    for (const e of [-1, 1]) for (const f of [-0.24, 0.24]) sq(rm, 0.04, 2.0, 0.04, rm.cx + e * (len / 2), 0, z + f, 0x6b7078);
    let s = r * 13 + 5;
    for (let t = 0; t < 3; t++) for (let k = 0; k < Math.floor(len / 0.7); k++) {
      s = (s * 9301 + 49297) % 233280;
      if (s % 4 === 0) continue;
      sq(rm, 0.5, 0.3 + (s % 3) * 0.05, 0.4, rm.x0 + 0.6 + k * 0.7, 0.23 + t * 0.5, z, [0xb08a60, 0xc9a27a, 0x8a7a62][s % 3]!);
    }
    solid(rm, rm.cx, z, len, 0.55, 1.9);
  }
  P.place(rm.b, P.mopBucket(), rm.x1 - 0.6, rm.base, rm.z1 - 0.5, 0.4);
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), 1, CEIL_CLASS, 1);
}

// ───────────── 현관(출입구 홀) ─────────────
function buildExit(rm: Rm): void {
  // 바깥(남쪽) 유리 양문: 문 구멍 틀 + 유리 + 가운데 손잡이
  for (const d of rm.r.doors) {
    if (!d.isExit) continue;
    const z = d.pos.z - T / 2 * 0, x = d.pos.x;
    for (const sx of [-1, 1]) {
      rm.b.add('props', at(paint(rbox(0.5, 2.1, 0.05, 0.01), 0x6b7078), x + sx * 0.25, rm.base + 1.05, z));
      rm.b.add('glass', at(box(0.4, 1.9, 0.02), x + sx * 0.25, rm.base + 1.05, z));
      rm.b.add('props', at(paint(rbox(0.02, 0.5, 0.04, 0.005), 0xc9ced4), x + sx * 0.06, rm.base + 1.0, z - 0.04));
    }
    rm.b.add('exitGlow', at(box(0.4, 0.14, 0.04), x, rm.base + 2.35, z - 0.05));
  }
  // 투명 아크릴 꽂이 진열대(홍보물·잡지) + 벤치
  for (let k = 0; k < Math.max(1, Math.floor(rm.w / 3.5)); k++) {
    const x = rm.x0 + 1.4 + k * 3.2, z = rm.z0 + 0.4;
    blk(rm, 1.4, 1.4, 0.35, x, 0, z, 0xe0e0e4, 0xc0c0c4);
    for (let t = 0; t < 3; t++) for (let m = 0; m < 4; m++) sq(rm, 0.34, 0.2, 0.01, x - 0.5 + m * 0.34, 0.45 + t * 0.32, z + 0.1, BOOKS[(k + t + m) % BOOKS.length]!);
    solid(rm, x, z, 1.4, 0.4, 1.4);
  }
  blk(rm, 2.2, 0.08, 0.5, rm.cx, 0.42, rm.cz, 0xb9895a); blk(rm, 2.0, 0.4, 0.4, rm.cx, 0.02, rm.cz, 0x8a6a48); solid(rm, rm.cx, rm.cz, 2.2, 0.5, 0.5);
  // 야간 보안 잠금 패널(열쇠 조각 슬롯 3개) — 주 현관 문 옆
  if (rm.r.id.includes('main')) {
    const px = rm.cx + 1.4, pz = rm.z1 - 0.1;
    sq(rm, 0.5, 0.7, 0.05, px, 1.2, pz, 0x2a2e35);
    for (let k = 0; k < 3; k++) { sq(rm, 0.1, 0.1, 0.02, px - 0.15 + k * 0.15, 1.35, pz - 0.035, 0x15171a); rm.b.add('warmGlow', at(box(0.04, 0.012, 0.02), px - 0.15 + k * 0.15, rm.base + 1.35 + 0.06, pz - 0.04)); }
    sq(rm, 0.34, 0.12, 0.02, px, 1.6, pz - 0.035, 0x15171a);
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 1);
}

/** 특별실이면 꾸미고 true. 그 밖(교실·화장실·일반 방·엘리베이터·잠긴 방)은 false */
export function buildSpecialRoom(ctx: FloorCtx, ch: Chunk, r: RoomLayout): boolean {
  const rm = makeRm(ctx, ch, r);
  switch (r.type) {
    case 'office': buildOffice(rm); return true;
    case 'lab': buildLab(rm); return true;
    case 'music': buildMusic(rm); return true;
    case 'library': buildLibrary(rm); return true;
    case 'computer': buildComputer(rm); return true;
    case 'broadcast': buildBroadcast(rm); return true;
    case 'store': buildStore(rm); return true;
    case 'av': buildAv(rm); return true;
    case 'study': buildStudy(rm); return true;
    case 'edutech': buildEdutech(rm); return true;
    case 'art': buildArt(rm); return true;
    case 'health': buildHealth(rm); return true;
    case 'lounge': buildLounge(rm); return true;
    case 'storage': buildStorage(rm); return true;
    case 'exit': buildExit(rm); return true;
    default: return false;
  }
}
void PAL;
