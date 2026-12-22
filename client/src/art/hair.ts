// 머리카락 껍질(T5-80): 가르마(또는 묶은 자리)에서 가닥이 흘러나와 머리 둘레 선에서 끝나는 한 장짜리 면.
// 구 여러 개를 겹치던 머리(헬멧처럼 보였다)를 대신한다: 가닥 골·끝의 들쭉날쭉함·결 따라 도는 윤기가 모두 형상과 정점색에 있다(재질·드로콜 그대로).
import * as THREE from 'three';

export interface HairShell {
  /** 머리 중심(머리 그룹 기준)과 세 방향 반지름 */
  c: readonly [number, number, number]; r: readonly [number, number, number];
  /** 가닥이 시작되는 곳: 방위각(도, 0 = 앞, + = 본인 왼쪽 +x)과 높이각(도) */
  pole: readonly [number, number];
  /** 머리가 끝나는 선: [방위각, 높이각](도) 목록. −180~180 을 부드럽게 잇는다 */
  hem: readonly (readonly [number, number])[];
  /** 가닥 수, 골 깊이(m), 끝이 들쭉날쭉한 정도(rad) */
  locks: number; groove: number; tip: number;
  /** 0 = 머리에 붙어 말려 들어감(짧은 목덜미), 1 = 귀 아래로 곧게 늘어짐(단발·긴머리) */
  hang: number;
  /** 두께(끝단이 안으로 접히는 깊이) */
  thick: number;
  /** 피부 구: 이마·관자놀이에서 끝나는 가닥 끝을 피부 가까이 눕힌다(끝이 뜨면 외곽선이 피부와 엇갈려 찢어진 검은 점이 생긴다) */
  skin?: { c: readonly [number, number, number]; r: number };
  /** 자리별로 더 부풀리기(m). d = 머리 중심에서 본 방향, u = 0 뿌리 ~ 1 끝 */
  lift?: (d: THREE.Vector3, u: number) => number;
  /** 뿌리에서 이 각도(rad)를 넘어가면 끝낸다(앞머리만 따로 만들 때) */
  max?: number;
  base: number; dark: number; hi: number;
  /** 밝은 가닥 비율·세기, 윤기 띠 높이각(도)·세기 */
  streak?: readonly [number, number]; sheen?: readonly [number, number];
  /** 가닥 하나의 칸 수, 뿌리~끝 칸 수 */
  seg?: number; rows?: number;
  seed: number;
}

const D = Math.PI / 180, sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 꺾인 목록을 부드럽게 잇는 함수(방위각 도 → 높이각 rad) */
function hemOf(keys: HairShell['hem']): (azDeg: number) => number {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  return (az) => {
    if (az <= k[0]![0]) return k[0]![1] * D;
    for (let i = 0; i + 1 < k.length; i++) { const [a, e] = k[i]!, [b, f] = k[i + 1]!; if (az <= b) return (e + (f - e) * sm(a, b, az)) * D; }
    return k[k.length - 1]![1] * D;
  };
}

export function hairShell(o: HairShell): THREE.BufferGeometry {
  let s = Math.abs(o.seed * 97 + 11) % 233280; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const hem = hemOf(o.hem), seg = o.seg ?? 6, rows = o.rows ?? 12, [rx, ry, rz] = o.r;
  const [pa, pe] = [o.pole[0] * D, o.pole[1] * D];
  const P = new THREE.Vector3(Math.sin(pa) * Math.cos(pe), Math.sin(pe), Math.cos(pa) * Math.cos(pe));
  const E1 = new THREE.Vector3(0, 0, 1).addScaledVector(P, -P.z); if (E1.lengthSq() < 1e-4) E1.set(1, 0, 0); E1.normalize();
  const E2 = new THREE.Vector3().crossVectors(P, E1);
  const dirAt = (phi: number, th: number, out: THREE.Vector3) => out.copy(P).multiplyScalar(Math.cos(th)).addScaledVector(E1, Math.cos(phi) * Math.sin(th)).addScaledVector(E2, Math.sin(phi) * Math.sin(th));
  /** 머리 겉면까지의 거리(방향 d) */
  const radius = (d: THREE.Vector3): number => {
    const e = 1 / Math.sqrt((d.x / rx) ** 2 + (d.y / ry) ** 2 + (d.z / rz) ** 2);
    if (d.y >= 0 || o.hang <= 0) return e;
    const h = Math.max(0.05, Math.hypot(d.x, d.z)), H = 1 / Math.sqrt((d.x / h / rx) ** 2 + (d.z / h / rz) ** 2);   // 귀 아래: 둘레 그대로 곧게 늘어진다
    return e + (H / h - e) * o.hang;
  };
  // 가닥 폭을 조금씩 다르게
  const edges = [0]; for (let k = 0; k < o.locks; k++) edges.push(edges[k]! + 0.72 + rnd() * 0.56);
  const total = edges[o.locks]!, N = o.locks * seg, R = rows + 3;
  const pos = new Float32Array(N * R * 3), col = new Float32Array(N * R * 3), idx: number[] = [];
  const d = new THREE.Vector3(), C0 = new THREE.Color(o.base), C1 = new THREE.Color(o.dark), C2 = new THREE.Color(o.hi), c = new THREE.Color();
  const tips = Array.from({ length: o.locks }, () => 0.35 + rnd() * 1.1), tone = Array.from({ length: o.locks }, () => (rnd() < (o.streak?.[0] ?? 0) ? 1 : 0)), shade = Array.from({ length: o.locks }, () => 0.9 + rnd() * 0.2);
  for (let i = 0; i < N; i++) {
    const L = Math.floor(i / seg), f = (i % seg) / seg, phi = ((edges[L]! + (edges[L + 1]! - edges[L]!) * f) / total) * Math.PI * 2, w = Math.abs(2 * f - 1);   // w 1 = 골, 0 = 가닥 등
    // 이 결이 머리선을 넘는 각도
    let th = 0.12; const lim = o.max ?? 2.9;
    const out = (t: number) => { dirAt(phi, t, d); return Math.asin(Math.max(-1, Math.min(1, d.y))) < hem(Math.atan2(d.x, d.z) / D); };
    while (th < lim && !out(th)) th += 0.05;
    if (th < lim) { let a = th - 0.05, b = th; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (out(m)) b = m; else a = m; } th = a; } else th = lim;
    th = Math.max(0.1, th + o.tip * (0.35 - w * w * 0.9) * tips[L]!);
    const ridge = 1 - w ** 2.4, fine = Math.cos(f * Math.PI * 2 * 3) * 0.16;
    for (let j = 0; j < R; j++) {
      const inner = j > rows ? j - rows : 0, u = Math.min(1, j / rows), t = inner ? th - (inner - 1) * 0.07 : th * u ** 0.92;
      dirAt(phi, t, d);
      const g = sm(0.04, 0.4, u);
      let r0 = radius(d) + (o.lift?.(d, u) ?? 0) + o.groove * (ridge - 0.5 + fine) * g;
      if (o.skin && d.y > -0.3) {
        const ax = o.c[0] - o.skin.c[0], ay = o.c[1] - o.skin.c[1], az = o.c[2] - o.skin.c[2], b = ax * d.x + ay * d.y + az * d.z, q = -b + Math.sqrt(Math.max(0, b * b - (ax * ax + ay * ay + az * az) + o.skin.r ** 2));
        r0 += (q + 0.013 + o.groove * 0.4 * (ridge - 0.5) - r0) * 0.8 * sm(0.66, 1, u) * sm(-0.3, -0.05, d.y);
      }
      const rr = r0 - (inner ? o.thick * (inner === 1 ? 0.55 : 1.25) : o.thick * 0.18 * sm(0.86, 1, u));
      const k = (j * N + i) * 3;
      pos[k] = o.c[0] + d.x * rr; pos[k + 1] = o.c[1] + d.y * rr; pos[k + 2] = o.c[2] + d.z * rr;
      // 색: 골은 어둡게, 끝으로 갈수록 조금 짙게, 밝은 가닥, 윤기 띠
      c.copy(C0).multiplyScalar(shade[L]!).lerp(C1, Math.min(1, (w ** 2.2) * 0.72 * g + sm(0.55, 1, u) * 0.22 + (inner ? 0.6 : 0)));
      if (tone[L] && !inner) c.lerp(C2, (o.streak![1]) * (1 - w * w) * sm(0.06, 0.3, u) * (1 - 0.45 * sm(0.7, 1, u)));
      if (o.sheen && !inner) { const e = Math.asin(Math.max(-1, Math.min(1, d.y))) / D; c.lerp(C2, o.sheen[1] * Math.exp(-(((e - o.sheen[0]) / 11) ** 2)) * (0.25 + 0.75 * ridge)); }
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      if (j + 1 < R) { const a = j * N + i, b = j * N + ((i + 1) % N), e = a + N, h = b + N; if (j > 0) idx.push(a, e, b); idx.push(b, e, h); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // 뿌리 한 점에 모인 정점들의 법선은 바깥 방향으로 통일(찢어진 별 모양 음영 방지)
  const nn = g.getAttribute('normal') as THREE.BufferAttribute; for (let i = 0; i < N; i++) nn.setXYZ(i, P.x, P.y, P.z);
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * R * 2), 2));
  return g;
}

/** 묶은 꼬리·옆머리 가닥: 곡선을 따라가는 통. r(t) = 굵기, 둘레에 골 locks 개 */
export function hairTail(pts: readonly (readonly [number, number, number])[], r: (t: number) => number, locks: number, groove: number, base: number, dark: number, hi: number, rows = 12, flat = 0.8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg = 4, N = locks * seg, R = rows + 1;
  const pos = new Float32Array(N * R * 3), col = new Float32Array(N * R * 3), idx: number[] = [], c = new THREE.Color(), C0 = new THREE.Color(base), C1 = new THREE.Color(dark), C2 = new THREE.Color(hi);
  const side = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(), q = new THREE.Vector3();
  for (let j = 0; j < R; j++) {
    const t = j / rows, p = curve.getPoint(t), T = curve.getTangent(t); up.crossVectors(side, T).normalize();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, w = Math.abs(2 * ((i % seg) / seg) - 1), ridge = 1 - w * w, rr = Math.max(0.0015, r(t)) + groove * (ridge - 0.4) * sm(0, 0.2, t) * (1 - sm(0.92, 1, t));
      q.copy(p).addScaledVector(side, Math.cos(a) * rr).addScaledVector(up, Math.sin(a) * rr * flat);
      const k = (j * N + i) * 3; pos[k] = q.x; pos[k + 1] = q.y; pos[k + 2] = q.z;
      c.copy(C0).lerp(C1, w * w * 0.6 + sm(0.5, 1, t) * 0.25).lerp(C2, 0.4 * Math.exp(-(((t - 0.22) / 0.12) ** 2)) * ridge); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      if (j + 1 < R) { const A = j * N + i, B = j * N + ((i + 1) % N); idx.push(A, B, A + N, B, B + N, A + N); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // 안쪽을 보면 뒤집는다(곡선 방향에 따라 감김이 달라진다)
  const n = g.getAttribute('normal') as THREE.BufferAttribute, p0 = curve.getPoint(0.5), m = Math.floor(R / 2) * N, v = new THREE.Vector3(pos[m * 3]! - p0.x, pos[m * 3 + 1]! - p0.y, pos[m * 3 + 2]! - p0.z);
  if (v.dot(new THREE.Vector3(n.getX(m), n.getY(m), n.getZ(m))) < 0) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); }
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * R * 2), 2));
  return g;
}
