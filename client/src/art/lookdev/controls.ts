// 기준 장면 확인용 1인칭 이동 (실제 조작은 T1-2 client-dev). WASD+마우스 / 터치 조이스틱+드래그.
import * as THREE from 'three';
import { PLAYER } from '@sehwa/shared/constants';
import type { Segment } from '@sehwa/shared/types';

export class WalkControls {
  yaw = 0; pitch = 0;
  pos = new THREE.Vector3();
  speed = 0;
  running = false;
  crouching = false;
  private keys = new Set<string>();
  private joy = new THREE.Vector2();
  private bob = 0;
  private eye: number = PLAYER.EYE;

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement, private walls: Segment[], private boxes: THREE.Box3[], private floorY: number) {
    addEventListener('keydown', (e) => { this.keys.add(e.code); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    dom.addEventListener('click', () => { if (!matchMedia('(pointer: coarse)').matches) void dom.requestPointerLock?.(); });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== dom) return;
      this.look(e.movementX, e.movementY, 0.0022);
    });
    // 터치: 오른쪽 절반 드래그 = 시선
    const touches = new Map<number, { x: number; y: number }>();
    dom.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && e.clientX > innerWidth * 0.4) touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    dom.addEventListener('pointermove', (e) => {
      const t = touches.get(e.pointerId); if (!t) return;
      this.look(e.clientX - t.x, e.clientY - t.y, 0.005); t.x = e.clientX; t.y = e.clientY;
    });
    const end = (e: PointerEvent) => touches.delete(e.pointerId);
    dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  }

  setJoystick(x: number, y: number): void { this.joy.set(x, y); }

  private look(dx: number, dy: number, k: number): void {
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.2, 1.2);
  }

  place(x: number, z: number, yaw: number, pitch = 0): void {
    this.pos.set(x, this.floorY, z); this.yaw = yaw; this.pitch = pitch; this.apply(0);
  }

  update(dt: number): void {
    const k = this.keys;
    let fx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.joy.x;
    let fz = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) - this.joy.y;
    const len = Math.hypot(fx, fz);
    if (len > 1) { fx /= len; fz /= len; }
    this.crouching = k.has('KeyC') || k.has('ControlLeft') || this.crouchLatch;
    this.running = (k.has('ShiftLeft') || this.runLatch) && !this.crouching;
    const v = this.crouching ? PLAYER.CROUCH : this.running ? PLAYER.RUN : PLAYER.WALK;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = fwd.multiplyScalar(fz).add(right.multiplyScalar(fx)).multiplyScalar(v * dt);
    const before = this.pos.clone();
    this.pos.add(move);
    this.collide();
    this.speed = this.pos.distanceTo(before) / Math.max(dt, 1e-4);
    this.apply(dt);
  }
  runLatch = false;
  crouchLatch = false;
  /** 다가갈 수 없는 점(교무부장님 위치)과 거리. 잡힘 판정 거리와 같다(P-6 5: 1.2m 안에서는 캐릭터 옆·뒤 모습이 무너진다) */
  keepAway: THREE.Vector3 | null = null;
  keepAwayR = 1.2;

  private collide(): void {
    const r = PLAYER.RADIUS;
    for (let iter = 0; iter < 2; iter++) {
      for (const w of this.walls) {
        const ax = w.a.x, az = w.a.z, bx = w.b.x, bz = w.b.z;
        const dx = bx - ax, dz = bz - az;
        const L2 = dx * dx + dz * dz || 1e-6;
        const t = THREE.MathUtils.clamp(((this.pos.x - ax) * dx + (this.pos.z - az) * dz) / L2, 0, 1);
        const cx = ax + dx * t, cz = az + dz * t;
        const ox = this.pos.x - cx, oz = this.pos.z - cz;
        const d = Math.hypot(ox, oz);
        if (d < r && d > 1e-6) { this.pos.x = cx + (ox / d) * r; this.pos.z = cz + (oz / d) * r; }
      }
      if (this.keepAway) {
        const ox = this.pos.x - this.keepAway.x, oz = this.pos.z - this.keepAway.z, d = Math.hypot(ox, oz);
        if (d < this.keepAwayR) {
          const nx = d > 1e-4 ? ox / d : 1, nz = d > 1e-4 ? oz / d : 0;
          this.pos.x = this.keepAway.x + nx * this.keepAwayR; this.pos.z = this.keepAway.z + nz * this.keepAwayR;
        }
      }
      for (const b of this.boxes) {
        const cx = THREE.MathUtils.clamp(this.pos.x, b.min.x, b.max.x), cz = THREE.MathUtils.clamp(this.pos.z, b.min.z, b.max.z);
        const ox = this.pos.x - cx, oz = this.pos.z - cz, d = Math.hypot(ox, oz);
        if (d < r && d > 1e-6) { this.pos.x = cx + (ox / d) * r; this.pos.z = cz + (oz / d) * r; }
      }
    }
  }

  private apply(dt: number): void {
    const targetEye = this.crouching ? 0.95 : PLAYER.EYE;
    this.eye += (targetEye - this.eye) * (1 - Math.exp(-dt * 10));
    this.bob += this.speed * dt * 2.4;
    const amp = Math.min(1, this.speed / PLAYER.WALK) * (this.running ? 0.035 : 0.018);
    this.camera.position.set(this.pos.x, this.pos.y + this.eye + Math.abs(Math.sin(this.bob)) * amp, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bob * 0.5) * amp * 0.3, 'YXZ');
  }
}
