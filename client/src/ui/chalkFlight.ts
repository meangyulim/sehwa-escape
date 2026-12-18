// T5-25: 던진 분필이 포물선으로 날아가 떨어지고, 가루와 함께 몇 초 남았다 사라진다.
// 본인 화면에서만 그린다(서버 신호 없음). 규칙(8m·1개·소리)은 서버 몫 — 여기는 눈에 보이는 것만.
import * as THREE from 'three';

const FLIGHT_S = 0.5, STAY_S = 4, FADE_S = 0.8, ARC_M = 0.9, DUST_N = 7, DUST_S = 0.7;
const GEO = new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6);
const DUST_GEO = new THREE.PlaneGeometry(0.03, 0.03);
const CHALK_MAT = new THREE.MeshBasicMaterial({ color: 0xf4f1e6 });

interface Flight {
  mesh: THREE.Mesh; dust: THREE.Mesh[]; dustMat: THREE.MeshBasicMaterial; dustV: THREE.Vector3[];
  from: THREE.Vector3; to: THREE.Vector3; t: number; floor: string; landed: boolean;
}

export class ChalkFlights {
  private list: Flight[] = [];
  constructor(private parent: THREE.Object3D) {}

  /** from/to = 월드 좌표(손 높이 → 바닥). floor = 던진 층(층이 바뀌면 지운다) */
  launch(from: THREE.Vector3, to: THREE.Vector3, floor: string) {
    const mesh = new THREE.Mesh(GEO, CHALK_MAT);
    mesh.position.copy(from);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const dust = [], dustV = [];
    for (let i = 0; i < DUST_N; i++) {
      const d = new THREE.Mesh(DUST_GEO, dustMat);
      d.visible = false; dust.push(d); this.parent.add(d);
      const a = (i / DUST_N) * Math.PI * 2 + Math.random();
      dustV.push(new THREE.Vector3(Math.cos(a) * 0.25, 0.25 + Math.random() * 0.25, Math.sin(a) * 0.25));
    }
    this.parent.add(mesh);
    this.list.push({ mesh, dust, dustMat, dustV, from: from.clone(), to: to.clone(), t: 0, floor, landed: false });
  }

  update(dt: number, floor: string) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      f.t += dt;
      if (f.floor !== floor || f.t > FLIGHT_S + STAY_S + FADE_S) { this.remove(i); continue; }
      const m = f.mesh;
      if (f.t < FLIGHT_S) {
        const k = f.t / FLIGHT_S;
        m.position.lerpVectors(f.from, f.to, k);
        m.position.y += Math.sin(k * Math.PI) * ARC_M;
        m.rotation.set(f.t * 30, 0, f.t * 22);
        continue;
      }
      const s = f.t - FLIGHT_S;
      if (!f.landed) {            // 착지 프레임: 바닥에 눕히고 가루를 터뜨림
        f.landed = true; m.position.copy(f.to); m.position.y += 0.01; m.rotation.set(0, Math.random() * 3, Math.PI / 2);
        for (const d of f.dust) { d.position.copy(f.to); d.position.y += 0.03; d.visible = true; d.rotation.set(-Math.PI / 4, Math.random() * 3, 0); }
      }
      if (s < DUST_S) {
        f.dustMat.opacity = 0.7 * (1 - s / DUST_S);
        for (let j = 0; j < f.dust.length; j++) { f.dust[j]!.position.addScaledVector(f.dustV[j]!, dt); f.dustV[j]!.y -= dt * 0.6; }
      } else if (f.dustMat.opacity !== 0) { f.dustMat.opacity = 0; for (const d of f.dust) d.visible = false; }
      if (s > STAY_S) m.scale.setScalar(Math.max(0, 1 - (s - STAY_S) / FADE_S));
    }
  }

  clear() { while (this.list.length) this.remove(this.list.length - 1); }

  private remove(i: number) {
    const f = this.list.splice(i, 1)[0]!;
    this.parent.remove(f.mesh);
    for (const d of f.dust) this.parent.remove(d);
    f.dustMat.dispose();
  }
}
