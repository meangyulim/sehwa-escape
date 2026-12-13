// 기준 장면 진입점. URL: ?q=high|low  ?view=1..5(고정 시점, 캡처용)  ?shot=1(통계 숨김)  ?stats=1
//   ?style=0~7 (보이는 학생의 멋 부리기 비트, T1-0m: 1 틴트 2 후드 4 귀걸이)  ?tint=0~1 (틴트 닦기 정도)
//   ?tod=night|day|morning|dusk (시간대, T1-0j. dusk = 낮 3초 → 8초 전환 → 밤 4초 반복)  ?dusk=0~1 (전환의 한 순간에 멈춤, 캡처용)
// 키: WASD 이동, Shift 달리기, C 웅크리기, F 손전등, Q 품질 전환, T 시간대(밤→낮→아침→전환), ` 통계
import * as THREE from 'three';
import { CHASER } from '@sehwa/shared/constants';
import { createArt, quality, type TimeOfDay } from '../index';
import { buildLookdev } from './scene';
import { WalkControls } from './controls';
import { createHud } from './hud';
import type { CharState, ChaserAlert } from '../characters';
import notesJson from '../../../../data/notes.json';

const NOTES = notesJson as Record<string, { title: string; text: string }>;

const params = new URLSearchParams(location.search);
const view = Number(params.get('view') ?? 0);
const shot = params.has('shot');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 420);
scene.add(camera);

const art = createArt(renderer, scene, camera);
const env = buildLookdev(art, scene);
art.setFloorY(env.floorY);
art.rig.setShadowArea(env.shadowBox);
art.resize(innerWidth, innerHeight);
addEventListener('resize', () => art.resize(innerWidth, innerHeight));

(window as unknown as { __dbg: object }).__dbg = { scene, art, renderer, camera, THREE };

// ---- 캐릭터 ----
const chaser = art.createCharacter('chaser');
scene.add(chaser.root);
(window as unknown as { __dbg: Record<string, unknown> }).__dbg.chaser = chaser;
const hider = art.createCharacter('student', { team: 1, hair: 1 });
hider.setState('hide');
hider.root.position.copy(env.hideStudentAt);
hider.root.rotation.y = -Math.PI / 2 - 0.4;
scene.add(hider.root);
const friend = art.createCharacter('student', { team: 4, hair: 0 });
friend.root.visible = false;
scene.add(friend.root);
art.rig.setAct(2, true);          // 3층 = 2막(의심): 보라 기운 남색 (ART 3-2절)

// ---- 시간대 (T1-0j) ----
art.rig.setDustArea(new THREE.Box3(new THREE.Vector3(env.room23.rect.x0 + 0.2, env.floorY + 0.1, 1.7), new THREE.Vector3(env.room23.rect.x1 - 0.2, env.floorY + 2.6, 8.8)));
const todParam = params.get('tod') ?? 'night';
const duskFreeze = params.has('dusk') ? Math.min(1, Math.max(0, Number(params.get('dusk')))) : -1;
let duskLoop = todParam === 'dusk';
function startDuskLoop(): void {
  art.setTimeOfDay('day', true);
  setTimeout(() => art.playDusk(8, () => setTimeout(() => { if (duskLoop) startDuskLoop(); }, 4000)), 3000);
}
if (duskFreeze >= 0) { art.setTimeOfDay('day', true); art.rig.freezeDusk(duskFreeze); duskLoop = false; }
else if (duskLoop) startDuskLoop();
else if (todParam === 'day' || todParam === 'morning') art.setTimeOfDay(todParam as TimeOfDay, true);

// ---- 손전등 먼지 (고품질) ----
const dust = (() => {
  const n = 45, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // 손전등 원뿔 안에만 (깊이 0.8~4m, 반경 = 깊이 × 0.3)
    const zz = 0.8 + Math.random() * 3.2, a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * zz * 0.3;
    pos[i * 3] = 0.18 + Math.cos(a) * rr; pos[i * 3 + 1] = -0.15 - zz * 0.08 + Math.sin(a) * rr * 0.7;   // 바닥 가까이로는 내려가지 않게 pos[i * 3 + 2] = -zz;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // 부드러운 둥근 점(r2: 1px 흰 점이 노이즈처럼 보였다): 방사 그라디언트 32px 한 장, 크기는 키우고 세기는 낮춘다
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx = cv.getContext('2d')!; const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
  const m = new THREE.PointsMaterial({ color: new THREE.Color(0xdce6ff).multiplyScalar(0.9), map: new THREE.CanvasTexture(cv), size: 0.014, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  const p = new THREE.Points(g, m); p.frustumCulled = false;
  camera.add(p);
  return p;
})();

// ---- 조작·HUD ----
const controls = new WalkControls(camera, renderer.domElement, env.walls, env.boxes, env.floorY);
const hud = createHud();
hud.onJoystick((x, y) => controls.setJoystick(x, y));
hud.onButton('run', (d) => { controls.runLatch = d; });
hud.onButton('crouch', (d) => { if (d) controls.crouchLatch = !controls.crouchLatch; });
// 단서 쪽지: 3층에서 읽는 체크리스트(STORY 4절 2막). 문장은 data/notes.json 그대로
hud.onButton('hand', (d) => { if (d) hud.toast(NOTES.n3?.title ?? ''); });
hud.setKeys(1);
let showStats = params.has('stats') && !shot;
addEventListener('keydown', (e) => {
  if (e.code === 'KeyQ') { quality.set(quality.tier === 'high' ? 'low' : 'high'); hud.toast(`품질: ${quality.tier === 'high' ? '고품질' : '저품질'}`); }
  if (e.code === 'KeyF') art.rig.flash.visible = !art.rig.flash.visible;
  if (e.code === 'KeyT') {
    const order: (TimeOfDay | 'dusk')[] = ['night', 'day', 'morning', 'dusk'];
    const cur = duskLoop ? 'dusk' : art.rig.timeOfDay;
    const next = order[(order.indexOf(cur) + 1) % order.length]!;
    duskLoop = next === 'dusk';
    if (next === 'dusk') startDuskLoop(); else art.setTimeOfDay(next);
    hud.toast(`시간대: ${{ night: '밤', day: '낮', morning: '아침', dusk: '전환(낮→밤)' }[next]}`);
  }
  if (e.code === 'Backquote') showStats = !showStats;
});

// ---- 시점 ----
// 캡처(tools/lookdev-capture.ts)는 ?view=N&q=tier&shot=1 로 이 표를 그대로 쓴다. 시점을 바꾸면 여기만 고친다.
interface ChaserPose { x: number; z: number; ry: number; state: CharState; walk?: boolean; y?: number; alert?: ChaserAlert; speed?: number }
interface View { x: number; z: number; yaw: number; pitch: number; flash?: boolean; chaser: ChaserPose; friend?: { x: number; z: number; ry: number; state: CharState; style?: number } }
const st = env.stair, d23 = env.door23;
const VIEWS: Record<number, View> = {
  // 1 복도 끝에서 걸어오는 교무부장님 (ART 8절)
  1: { x: 21.6, z: 0.45, yaw: -Math.PI / 2 + 0.05, pitch: -0.02, chaser: { x: 32.5, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true } },
  // 2 교실 뒤에서 칠판·창 쪽 (단서 책상·달빛 창틀)
  2: { x: 36.3, z: 2.15, yaw: 2.2, pitch: -0.13, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true } },
  // 3 교실 앞에서 뒤쪽 (입 막고 숨은 학생·게시판·창밖 인조잔디 운동장)
  3: { x: 29.4, z: 7.6, yaw: -1.3, pitch: -0.1, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true } },
  // 4 모퉁이에서 빛이 먼저 온다 (ART 3-1절 대표 장면): 복도 바깥 창가에서 계단실 입구 쪽.
  //   교무부장님은 계단 위 벽에 가려 아직 안 보이고, 호박색 빛이 계단실 입구로 먼저 번진다.
  //   오른쪽 복도 창 너머로 주차장·도로 건너 건너편 중학교와 고층 아파트 단지(T1-0d·P-10). 화장실·계단실 돌출부는 붉은 벽돌
  4: { x: 19.6, z: -0.1, yaw: 0.72, pitch: 0.04, flash: false,   // 구두 소리를 듣고 손전등을 끈 순간
       chaser: { x: st.cx - 0.87, z: -3.0, y: 0.32, ry: 0.1, state: 'peek' } },   // 4층에서 내려오다 계단 둘째 단에서 랜턴을 들어 복도를 살핀다
  // 5 캐릭터 2종: 2-3 앞문에서 랜턴을 들어 교실을 들여다보는 교무부장님 + 사물함 앞에 숨어 입을 막은 학생
  5: { x: d23 + 4.3, z: -0.55, yaw: 1.92, pitch: -0.1,
       chaser: { x: d23 + 0.05, z: 0.9, ry: 0.15, state: 'peek' },
       friend: { x: d23 + 1.7, z: -1.12, ry: 1.25, state: 'hide' } },   // 복도 북쪽 벽(창 아래 나무 패널)에 붙어 무릎 꿇고 두 손으로 입을 막는다
  // 6 화장실 안 (P-7 2): 꺾인 입구를 돌아 들어선 자리. 왼쪽 거울 간접조명·세면대, 정면 높은 가로창, 오른쪽 짙은 회색 칸. 층마다 있는 작은 '쉼표'
  6: { x: 26.3, z: -3.15, yaw: 0.3, pitch: -0.06, flash: false, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true } },
  // 7 교무부장님 1.5m 근접 정면(T1-0i: 얼굴·안경·머리 조형 검수). 합장 대기 자세
  7: { x: 38.5, z: 0.0, yaw: -Math.PI / 2, pitch: -0.14, chaser: { x: 40, z: 0.0, ry: -Math.PI / 2, state: 'idle' } },
  // 8 교무부장님 10m 복도(T1-0i: 실루엣만으로 알아보는지 — 머리 볼륨 + 안경 + 재킷 + 랜턴)
  // 9 학생 얼굴 1.2m 근접(T1-0k: 머리카락과 얼굴 면 분리 확인, 단발·묶음·긴머리는 hair 옵션 차이)
  9: { x: 38.8, z: 0.0, yaw: -Math.PI / 2, pitch: -0.12, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true },
       friend: { x: 40, z: 0.0, ry: -Math.PI / 2, state: 'idle' } },
  8: { x: 30, z: 0.3, yaw: -Math.PI / 2, pitch: -0.02, chaser: { x: 40, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true } },
  // 10·11 학생 멋 부리기 근접(T1-0m, GDD 4-2): 틴트·연 지퍼 후드·금 링 귀걸이 전부 켠 학생. 10 = 비스듬한 정면, 11 = 등(접힌 후드·백팩)
  10: { x: 38.35, z: 0.25, yaw: -Math.PI / 2 - 0.12, pitch: -0.2, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true },
        friend: { x: 40, z: 0.0, ry: -Math.PI / 2 + 0.55, state: 'idle', style: 7 } },
  11: { x: 41.6, z: 0.4, yaw: Math.PI / 2 + 0.2, pitch: -0.2, chaser: { x: 50, z: 0.15, ry: -Math.PI / 2, state: 'walk', walk: true },
        friend: { x: 40, z: 0.0, ry: -Math.PI / 2 - 0.3, state: 'idle', style: 7 } },
  // 12·13·14 상태를 랜턴 높이로(T1-8a, P-23): 같은 자리·같은 카메라, 5.6m 복도, 손전등 끔(소리 없이 빛과 몸만으로 구분되는지)
  //   12 순찰 = 허리 높이, 메트로놈 걸음 / 13 의심 = 멈춰 머리 위로 들어 비춤 / 14 추격 = 앞으로 내밀어 일렁임, 달림
  12: { x: 34.0, z: 0.35, yaw: -Math.PI / 2 + 0.05, pitch: 0.02, flash: false, chaser: { x: 39.6, z: 0.05, ry: -Math.PI / 2 + 0.55, state: 'walk', walk: true, alert: 'patrol' } },
  13: { x: 34.0, z: 0.35, yaw: -Math.PI / 2 + 0.05, pitch: 0.02, flash: false, chaser: { x: 39.6, z: 0.05, ry: -Math.PI / 2 + 0.55, state: 'peek', alert: 'suspect' } },
  14: { x: 34.0, z: 0.35, yaw: -Math.PI / 2 + 0.05, pitch: 0.02, flash: false, chaser: { x: 39.6, z: 0.05, ry: -Math.PI / 2 + 0.55, state: 'chase', walk: true, speed: CHASER.CHASE, alert: 'chase' } },
};
const v = VIEWS[view];
if (v) controls.place(v.x, v.z, v.yaw, v.pitch);
else controls.place(21.6, 0.45, -Math.PI / 2, 0);
if (v?.flash === false) art.rig.flash.visible = false;
if (v?.friend) {
  friend.root.visible = true;
  friend.root.position.set(v.friend.x, env.floorY, v.friend.z); friend.root.rotation.y = v.friend.ry;
  friend.setState(v.friend.state);
  friend.setStyle(v.friend.style ?? 0);
}
if (params.has('style')) friend.setStyle(Number(params.get('style')));
if (params.has('tint')) friend.setTintAmount(Number(params.get('tint')));   // 틴트 닦기 중간 단계 확인(T4-7 연출용)
if (params.has('wipe')) friend.setWipe(Number(params.get('wipe')));   // 물티슈 한 컷(T5-2a r3): 0~1 닦은 정도

// 교무부장님 순찰 (자유 이동 모드): 계단으로 올라와(빛이 먼저) 복도를 걷고, 2-3 앞문에서 멈춰 랜턴을 들어 들여다본 뒤 되돌아간다.
// 걷는 리듬은 일정하게(메트로놈). 속도는 constants.
const ROUTE: { x: number; z: number; wait?: number; state?: CharState; face?: number }[] = [
  { x: st.cx + 0.75, z: -5.4 }, { x: st.cx + 0.75, z: -2.1 }, { x: st.cx + 0.4, z: 0.15 },
  { x: d23 - 0.4, z: 0.15 }, { x: d23 + 0.05, z: 0.85, wait: 3.0, state: 'peek', face: 0.15 },
  { x: d23 + 0.6, z: 0.15 }, { x: 56, z: 0.15 }, { x: 56, z: 0.15, wait: 1.6, state: 'sigh' },
  { x: st.cx + 0.4, z: 0.15 }, { x: st.cx + 0.75, z: -2.1 }, { x: st.cx + 0.75, z: -5.4 },
];
let wp = 1, waitT = 0;
const frozen = !!v;
const cpos = new THREE.Vector3();
const stairY = (z: number) => (z < -2.5 && cpos.x > st.cx) ? -Math.min(11, (-2.5 - z) / st.tread) * st.rise : 0;
if (v) {
  cpos.set(v.chaser.x, env.floorY + (v.chaser.y ?? 0), v.chaser.z);
  chaser.root.rotation.y = v.chaser.ry;
  chaser.setState(v.chaser.state);
  if (v.chaser.alert) chaser.setAlert(v.chaser.alert);
} else {
  cpos.set(ROUTE[0]!.x, env.floorY, ROUTE[0]!.z);
  chaser.setState('walk');
}
chaser.root.position.copy(cpos);
controls.keepAway = cpos; controls.keepAwayR = CHASER.CATCH_DIST;
(window as unknown as { __dbg: Record<string, unknown> }).__dbg.cpos = cpos;
(window as unknown as { __dbg: Record<string, unknown> }).__dbg.controls = controls;

// ---- 루프 ----
const clock = new THREE.Timer();
clock.connect(document);
let elapsed = 0, frames = 0, fpsAcc = 0, fpsN = 0, fps = 0;
let roomType = '';
function turnTo(yaw: number, dt: number): void {
  const ry = chaser.root.rotation.y;
  chaser.root.rotation.y = ry + Math.atan2(Math.sin(yaw - ry), Math.cos(yaw - ry)) * Math.min(1, dt * 3);
}
renderer.setAnimationLoop(() => {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt; frames++;
  quality.sample(dt * 1000, elapsed * 1000);
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }

  if (!frozen) controls.update(dt);
  const here = env.roomAt(controls.pos.x, controls.pos.z);
  if (here.type !== roomType) { roomType = here.type; art.applyRoomPreset(roomType); if (frames < 3) art.rig.applyRoomPreset(roomType, true); if (duskFreeze >= 0) art.rig.freezeDusk(duskFreeze); }

  // 교무부장님
  let cspeed = 0;
  if (!frozen) {
    const sp = CHASER.WALK * 0.7;
    const tgt = ROUTE[wp]!;
    if (waitT > 0) {
      waitT -= dt;
      if (waitT <= 0) { chaser.setState('walk'); chaser.setAlert('patrol'); wp = (wp + 1) % ROUTE.length; }
    } else {
      const dx = tgt.x - cpos.x, dz = tgt.z - cpos.z, dist = Math.hypot(dx, dz);
      if (dist < 0.05) {
        if (tgt.wait) { waitT = tgt.wait; chaser.setState(tgt.state ?? 'idle'); chaser.setAlert(tgt.state === 'peek' ? 'suspect' : tgt.state === 'sigh' ? 'lost' : 'patrol'); }
        else wp = (wp + 1) % ROUTE.length;
      } else {
        const step = Math.min(dist, sp * dt);
        cpos.x += (dx / dist) * step; cpos.z += (dz / dist) * step; cspeed = sp;
        turnTo(Math.atan2(dx, dz), dt);
      }
    }
    if (waitT > 0 && tgt.face !== undefined) turnTo(tgt.face, dt);
    cpos.y = env.floorY + stairY(cpos.z);
  } else if (v?.chaser.walk) {
    cspeed = v.chaser.speed ?? CHASER.WALK * 0.7;          // 캡처 때도 걷는 자세
  }
  chaser.root.position.copy(cpos);
  chaser.update(dt, cspeed);
  friend.update(dt, 0);
  hider.update(dt, 0);
  // 학생 시선: 문 쪽을 살핀다
  hider.root.rotation.y = -Math.PI / 2 - 0.4 + Math.sin(elapsed * 0.7) * 0.15;

  // 고품질 전용 점광 (화면 내 최대 3개: 교무부장님 랜턴, 단서 문제집). 저품질은 단서 카드 발광을 키워 대신한다
  const high = quality.tier === 'high';
  const warmK = art.rig.current.warmK;          // 낮·아침에는 단서 발광 없음(따뜻한 빛은 밤의 단서·사람 전용)
  env.clueLight.visible = high;
  env.clueLight.intensity = 0.4 * warmK;
  env.setQuality(high);
  env.clueGlow.color.copy(env.clueGlow.userData.base as THREE.Color).multiplyScalar((high ? 0.028 : 0.04) * warmK);
  dust.visible = high && art.rig.flash.visible;
  if (dust.visible) { dust.rotation.z = elapsed * 0.02; dust.position.y = Math.sin(elapsed * 0.3) * 0.05; }
  env.update(dt, elapsed);
  hud.setTimer(Math.max(0, 24 * 60 + 13 - elapsed));

  renderer.info.reset();
  art.frame(dt, elapsed);
  if (showStats) {
    const i = renderer.info;
    hud.setStats(`${quality.tier}  ${fps.toFixed(0)} fps\ncalls ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(1)}k\nprog ${i.programs?.length ?? 0}  tex ${i.memory.textures}  geo ${i.memory.geometries}\n${here.id}`);
  } else hud.setStats(null);
  if (frames === 90) (window as unknown as { __ready: boolean }).__ready = true;
  (window as unknown as { __stats: object }).__stats = { fps, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: quality.tier };
});
