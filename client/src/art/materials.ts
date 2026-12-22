// 공용 재질 묶음. world-builder·client-dev는 art.materials 로만 쓴다(새 재질을 만들지 않는다).
import * as THREE from 'three';
import { PAL } from './palette';
import { applySurface, SURFACE_UNIFORMS, type SurfaceOpts } from './surface';
import { paperAtlas } from './paper';
import { LOOK2 } from './look';

/** 타일 텍스처를 다 받았거나 실패했을 때(T3-21d). map 이 생기면 셰이더가 바뀌므로 미리 컴파일은 이것을 기다린 뒤에 한다 */
export let texturesReady: Promise<void> = Promise.resolve();

function std(color: number, rough: number, s: SurfaceOpts, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return applySurface(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }), s);
}

/** 계단참 창 너머(T5-2a r3, Neon '계단참 창 단색 평면'): 위가 짙고 지평선이 밝은 하늘 + 먼 지붕선 실루엣 + 창 불빛 몇 개.
 *  흑백 바탕이라 색은 시간대 하늘빛(moonGlow 와 같은 winGlow)이 곱해진다. 노드 테스트(document 없음)에서는 텍스처 없이 단색 */
function skyWindowTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const W = 256, H = 160, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#5a5a5a'); sky.addColorStop(0.62, '#c8c8c8'); sky.addColorStop(0.74, '#e6e6e6');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1e1e1e';
  let x = 0, k = 0;
  while (x < W) { const w = 18 + ((k * 37) % 30), h = 26 + ((k * 53) % 34); g.fillRect(x, H - h, w, h); x += w + ((k * 11) % 6); k++; }
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) g.fillRect((i * 71 + 13) % (W - 6), H - 12 - ((i * 29) % 20), 3, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** HDR 발광색(블룸이 집어 가도록 1 이상). */
function glow(color: number, k: number, fog = true): THREE.MeshBasicMaterial {
  const c = new THREE.Color(color).multiplyScalar(k);
  return new THREE.MeshBasicMaterial({ color: c, fog });
}

/** 작은 반복 무늬 캔버스(T5-17, 2층 실제 사진의 바닥·벽지). 노드 테스트(document 없음)에서는 null → 단색 */
function patternTexture(px: number, draw: (g: CanvasRenderingContext2D, n: number) => void): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  draw(g, px);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** 돌기 고무 타일(계단참·교무실 앞 로비): 한 장 0.5m 에 동그란 돌기 10×10 */
function rubberDots(): THREE.Texture | null {
  return patternTexture(160, (g, n) => {
    g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, n, n);
    const s = n / 10;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
      const x = (i + 0.5) * s, y = (j + 0.5) * s;
      g.fillStyle = '#a9adb3'; g.beginPath(); g.arc(x + 0.9, y + 1.1, s * 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#dfe1e4'; g.beginPath(); g.arc(x - 0.3, y - 0.3, s * 0.27, 0, Math.PI * 2); g.fill();
    }
  });
}
/** 은은한 잎 무늬 흰 벽지(2층 교무 구역 복도 벽): 한 장 0.8m */
function leafPaper(): THREE.Texture | null {
  return patternTexture(256, (g, n) => {
    g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, n, n);
    const leaf = (x: number, y: number, r: number, a: number) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = 'rgba(186,180,160,0.07)'; g.beginPath(); g.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(170,164,144,0.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
      g.restore();
    };
    for (const [x, y, r, a] of [[40, 50, 13, 0.6], [150, 30, 11, -0.5], [210, 120, 14, 1.1], [90, 150, 12, -0.9], [30, 215, 11, 0.3], [180, 220, 13, -0.2], [120, 90, 9, 2.2], [235, 40, 10, 1.6], [60, 110, 9, -1.4]] as const)
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) leaf(x + dx, y + dy, r, a);
  });
}
/** 큰 포세린 타일 줄눈(교무실 바닥, 0.6×1.2m 판): 한 장 1.2m, 색은 정점색(책상 구역 베이지 · 통로 짙은 회색) */
function tileGrout(): THREE.Texture | null {
  return patternTexture(256, (g, n) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(0,0,0,0.035)';
    for (let i = 0; i < 400; i++) g.fillRect((i * 97) % n, (i * 57) % n, 2, 2);
    g.fillStyle = '#9d978c'; g.fillRect(0, 0, n, 2); g.fillRect(0, 0, 2, n); g.fillRect(n / 2, 0, 2, n);
  });
}

/** 콘크리트 무늬 판: 겹친 얼룩 + 세로로 흐르는 결 + 판 이음 줄(가로·세로 1.2m) */
function concretePanels(): THREE.Texture | null {
  return patternTexture(256, (g, n) => {
    const rnd = (k: number) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    g.fillStyle = '#efeeea'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) {   // 얼룩(가장자리를 넘는 것은 반대쪽에도 그려 이어진다)
      const x = rnd(i * 3 + 1) * n, y = rnd(i * 3 + 2) * n, r = 14 + rnd(i * 3) * 34, dark = i % 3 !== 0;
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
        if (x + dx < -r || x + dx > n + r || y + dy < -r || y + dy > n + r) continue;
        const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        q.addColorStop(0, dark ? 'rgba(120,116,108,0.13)' : 'rgba(255,255,255,0.2)'); q.addColorStop(1, 'rgba(160,156,148,0)');
        g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    g.fillStyle = 'rgba(92,88,82,0.09)';
    for (let i = 0; i < 70; i++) g.fillRect(rnd(i + 500) * n, rnd(i + 700) * n, 1 + (i % 2), 10 + rnd(i + 900) * 40);
    g.fillStyle = 'rgba(70,67,62,0.5)'; g.fillRect(0, 0, n, 1.5); g.fillRect(0, 0, 1.5, n);
  });
}

export function createMaterials() {
  const m = {
    wall: std(PAL.wall, 0.92, { pattern: 'paint', noise: 0.06, noiseScale: 0.9, contact: 0.4 }),
    wainscot: std(PAL.wainscot, 0.55, { pattern: 'panel', noise: 0.06, contact: 0.3 }),
    floorWood: std(PAL.floorClass, 0.5, { pattern: 'planks', noise: 0.1, noiseScale: 0.7, rough: 0.3 }),
    floorCorr: std(PAL.floorCorr, 0.6, { pattern: 'terrazzo', noise: 0.1, noiseScale: 0.5, rough: 0.5 }),
    /** 2층 복도(T5-17, SPACES '2층 복도'): 윤이 나는 회갈색 점박이 타일 — 같은 테라조 무늬, 따뜻한 회갈색 + 낮은 거칠기(달빛·손전등이 길게 비친다) */
    floorCorr2: std(0xb4a593, 0.3, { pattern: 'terrazzo', noise: 0.12, noiseScale: 0.5, rough: 0.35 }),
    /** 돌기 고무 타일(계단참·교무실 앞 로비, T5-17): 밝은 회색 + 동그란 돌기, 무광 */
    rubber: std(0xd2d5d8, 0.82, { pattern: 'none', noise: 0.05, noiseScale: 2, contact: 0 }, { map: rubberDots() }),
    /** 잎 무늬 흰 벽지(2층 교무 구역 복도 벽, T5-17) */
    wallLeaf: std(0xf2efe6, 0.9, { pattern: 'none', noise: 0.04, noiseScale: 0.9, contact: 0.4 }, { map: leafPaper() }),
    /** 교무실 바닥 큰 타일(T5-17 ⑨): 정점색 = 책상 구역 베이지 포세린 / 통로 짙은 회색 돌 무늬, 줄눈 텍스처 */
    officeTile: std(0xffffff, 0.38, { pattern: 'none', noise: 0.07, noiseScale: 1.4, rough: 0.3, contact: 0 }, { vertexColors: true, map: tileGrout() }),
    /** 밝은 콘크리트 무늬 판(T5-81, 교무실 벽·수납장): 얼룩진 회색 + 1.2m 이음 줄. 정점색 = 벽(밝음)·장(짙음) */
    concrete: std(0xffffff, 0.78, { pattern: 'none', noise: 0.03, noiseScale: 1.3, contact: 0.3 }, { vertexColors: true, map: concretePanels() }),
    /** 회색 카펫·무광 장판(자습실·에듀테크실). 결 없이 고운 얼룩만, 광택 없음 */
    carpet: std(PAL.carpet, 0.97, { pattern: 'none', noise: 0.12, noiseScale: 3.2, contact: 0 }),
    /** 교감실 흰 벽(T3-43). 무늬·결은 wall 과 같다 */
    wallWhite: std(PAL.wallWhite, 0.92, { pattern: 'paint', noise: 0.05, noiseScale: 0.9, contact: 0.4 }),
    ceiling: std(PAL.ceiling, 0.95, { pattern: LOOK2 ? 'tiles' : 'paint', noise: 0.05, contact: 0 }),
    /** 붉은 벽돌 바깥벽(계단실·화장실 돌출부, 별관). 복도 창 너머 가까운 층 */
    brick: std(PAL.brick, 0.9, { pattern: 'brick', noise: 0.08, noiseScale: 1.5, contact: 0 }),
    board: std(PAL.board, 0.95, { noise: 0.14, noiseScale: 2.2, contact: 0 }),
    /** 버텍스 컬러 가구·소품 (색은 geo.paint로 칠함) */
    props: std(0xffffff, 0.6, { pattern: 'none', noise: 0.08, noiseScale: 2.5, rough: 0.35, contact: 0.35 }, { vertexColors: true }),
    /** 화장실 칸 앞판·문(T5-2a, Neon H-36 상): 칸 쪽 매입등은 꺼 두어 점광이 닿지 않아 검은 덩어리였다.
     *  세면대 쪽 빛이 칸막이 면에 되비친 것처럼 아주 옅은 차가운 자체광을 얹는다(색은 그대로 버텍스 컬러) */
    stall: std(0xffffff, 0.5, { pattern: 'none', noise: 0.06, noiseScale: 2.5, rough: 0.3, contact: 0.3 }, { vertexColors: true, emissive: 0x1d2129 }),
    /** 피아노 검은 칠(T5-2a, Neon H-36 상): 무광 props 로는 검은 덩어리였다 → 낮은 거칠기라 달빛·랜턴이 긴 하이라이트로 미끄러진다 */
    lacquer: std(0xffffff, 0.16, { pattern: 'none', noise: 0.03, noiseScale: 3, rough: 0.08, contact: 0.2 }, { vertexColors: true }),
    /** 금속 다리·손잡이 */
    metal: std(PAL.metal, 0.4, { noise: 0.06, noiseScale: 4, contact: 0.2 }, { metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fb4d8, roughness: 0.14, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false }),
    /** 시트지 붙인 반투명 유리 (교실 쪽 복도 미닫이 창, SPACES 복도 v0.2) */
    frost: new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
    /** 사무실 유리 칸막이 아랫단 젖빛 유리(T3-43): 우윳빛 반투명. 밤에는 교무실 호박빛이 비쳐 은은히 빛난다(rig.registerWarm) */
    milkGlass: new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.85, metalness: 0, transparent: true, opacity: 0.8, depthWrite: false, emissive: 0xffc890, emissiveIntensity: 0.16 }),
    /** 교무실(대기 방, T3-5)의 복도 쪽 창 시트지: 안쪽 호박색 불빛에 비쳐 빛나는 판. 발광 세기는 rig.registerWarm(밤 1, 낮 0) */
    warmFrost: new THREE.MeshStandardMaterial({ color: 0xe2dcd2, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.9, depthWrite: false, emissive: 0xffb468, emissiveIntensity: 0.6 }),
    /** 교무실 천장등 확산판·스탠드 갓(늘 켜짐, 랜턴과 같은 계열의 따뜻한 빛, ART_SIGNATURE 1절). 세기는 rig.registerWarm */
    officeGlow: glow(0xffe6c0, 1.7),
    /** 화장실 거울: 환경맵 없이 어두운 광택면(밤에는 간접조명 테두리만 빛난다) */
    mirror: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.25, metalness: 0.1, emissive: 0x1a222e }),   // 반사 대신 위가 밝은 회청 그라디언트(버텍스 색): 검은 판으로 보이지 않게
    screen: new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.12, metalness: 0.2, emissive: 0x0d1117 }),   // T5-2a r3: 순흑 판이 저품질 아침·낮에 구멍처럼 보였다 — 꺼진 화면의 아주 옅은 회남색
    // 유도등은 안개를 뚫고 보인다 (길 안내). 초록이 하얗게 타지 않도록 1.3배까지만(저품질에도 초록 유지), 그림은 흰 발광
    exitGlow: glow(PAL.exitGlow, 1.3, false),
    exitWhite: glow(0xeefff4, 0.95, false),   // r2: 블룸에 기호가 뭉개졌다
    warmGlow: glow(PAL.warm, 2.4),
    moonGlow: glow(PAL.moon, 1.6),
    /** 계단참 창 하늘(위 skyWindowTexture). 색은 moonGlow 와 함께 시간대를 따른다(art/index.ts frame) */
    skyWin: Object.assign(glow(PAL.moon, 1.6), { map: skyWindowTexture() }),
    /** 피아노 뚜껑 안쪽 면에 비친 달빛(T5-2a r3): moonGlow 보다 훨씬 옅게 — 광택 검정 위의 반사로 읽히고 발광 띠로 뜨지 않게 */
    lidSheen: glow(0x8a9cc8, 0.4),
    /** 화장실 거울 뒤 간접조명 (밤의 작은 쉼표: 따뜻한 흰빛, ART 3-1절의 '안전한 곳') */
    wcGlow: glow(0xffe6c8, 1.05),
    ledRed: glow(0xff3020, 3.0),
    /** 켜진 화면·네온 표지(T5-81): 색은 정점색 그대로, 빛을 받지 않는다 */
    uiGlow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
    /** 켠 형광등 확산판(T3-63): 차가운 흰빛. 스위치를 켜면 방 불빛 메시(lightMeshes)가 이것으로 빛난다 */
    tubeGlow: glow(0xeef3ff, 1.3),
    /** 형광등 확산판. 밤에는 꺼진 회색 판, 낮에는 발광(uLampK). 정점색은 색이 아니라 등마다 다른 씨앗(하나씩 꺼지는 순서) */
    lampTube: lampMaterial(),
    /** 게시판 인쇄물 (paper.ts 아틀라스 + 버텍스 컬러로 바랜 정도) */
    paper: std(0xffffff, 0.85, { pattern: 'none', noise: 0.05, noiseScale: 3, contact: 0.1 }, { vertexColors: true, map: paperAtlas() }),
    chalk: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
  };
  // 벽은 그림자 지도에 양면을 그린다(T3-41): 기본(뒷면만)이면 방 쪽 면 깊이가 저장돼 bias(−0.0008 × 깊이 범위 ≈ 8cm)만큼
  // 벽 밑·모서리로 달빛이 새어 바닥에 흰 줄이 났다. 양면이면 바깥 면이 가려 벽 두께(18cm)가 여유가 된다. 드로콜·삼각형 변화 없음
  for (const k of ['wall', 'wallWhite', 'wainscot', 'brick'] as const) m[k].shadowSide = THREE.DoubleSide;
  // 캔버스 무늬 재질은 월드 좌표 UV(한 장 = m, geo.Batch 의 worldUV)
  m.rubber.userData.tile = 0.5; m.wallLeaf.userData.tile = 0.8; m.officeTile.userData.tile = 1.2;
  // 타일 텍스처(docs/ASSETS.md 텍스처 표, Codex 생성 대기). 파일이 있으면 자동으로 입힌다. tile = 한 장이 덮는 m
  const TEX: [keyof typeof m, string, number][] = [
    ['floorWood', 'tex-floor-wood.webp', 1.2], ['floorCorr', 'tex-floor-corridor.webp', 1.2], ['floorCorr2', 'tex-floor-corridor.webp', 1.2],
    ['wall', 'tex-wall-paint.webp', 2.0], ['wallWhite', 'tex-wall-paint.webp', 2.0], ['ceiling', 'tex-wall-paint.webp', 2.0],
    ['wainscot', 'tex-wood-panel.webp', 1.0],
  ];
  const loader = new THREE.TextureLoader();
  const loads: Promise<void>[] = [];
  for (const [key, file, tile] of TEX) {
    const mat = m[key] as THREE.MeshStandardMaterial;
    mat.userData.tile = tile;
    loads.push(new Promise((done) => loader.load(`${import.meta.env.BASE_URL}img/${file}`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      mat.map = t; mat.needsUpdate = true;
      // 나무 허리판: 텍스처가 이미 PAL.wainscot 색(평균 #B8885C)이라 색 × 텍스처가 두 번 곱해져 밤에 거의 검게 가라앉았다(T5-2a, Neon 1·3단계).
      // 허리판만 색을 흰색 쪽으로 올려 텍스처 색이 그대로 나오게 한다(바닥·벽은 승인된 기준 장면 밝기 그대로 둔다)
      if (key === 'wainscot') mat.color.set(0xe8d2b8);
      const u = mat.userData.surface as { uPatMix: { value: number } } | undefined;
      if (u) u.uPatMix.value = 0.25;
      done();
    }, undefined, () => done() /* 아직 없음: 셰이더 무늬로 대신 */)));
  }
  texturesReady = Promise.all(loads).then(() => undefined);
  return m;
}
export type Materials = ReturnType<typeof createMaterials>;

/** 형광등 확산판: 정점색 r = 씨앗(0~1). uLampOff보다 씨앗이 작으면 꺼진다(전환 때 하나씩 꺼짐) */
function lampMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.5, metalness: 0, vertexColors: true, emissive: 0xf2f4ee, emissiveIntensity: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLampK = SURFACE_UNIFORMS.uLampK; sh.uniforms.uLampOff = SURFACE_UNIFORMS.uLampOff;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLampK, uLampOff;')
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uLampK * step(uLampOff + 0.001, vColor.r);');
  };
  m.customProgramCacheKey = () => 'lampTube';
  return m;
}

/** 창밖 풍경용 무조명 재질: 밤 색(color / instanceColor)과 낮 색(colorDay / instanceColorDay)을 uDay로 섞는다.
 *  낮에는 면 방향에 따라 해 쪽을 밝게(평면 색만으로는 건물이 종이처럼 보인다). mode 'vc' = 정점색, 'ic' = 인스턴스 색 */
export function dayNightBasic(mode: 'vc' | 'ic', extra: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: mode === 'vc', fog: false, ...extra });
  const attr = mode === 'vc' ? 'colorDay' : 'instanceColorDay';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDay = SURFACE_UNIFORMS.uDay; sh.uniforms.uLightDir = SURFACE_UNIFORMS.uLightDir;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uDay; uniform vec3 uLightDir; attribute vec3 ${attr};`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vec3 dnN = normal;
        #ifdef USE_INSTANCING
          dnN = mat3(instanceMatrix) * dnN;
        #endif
        dnN = normalize(mat3(modelMatrix) * dnN);
        float dnSun = 0.74 + 0.36 * max(dot(dnN, -uLightDir), 0.0) + 0.06 * dnN.y;
        vColor.rgb = mix(vColor.rgb, ${attr} * dnSun, uDay);`);
  };
  m.customProgramCacheKey = () => `dn-${mode}`;
  return m;
}

/** 캐릭터용: 버텍스 컬러 + 림라이트 */
export function characterMaterial(rim: number, rimStr: number, rimPow = 2.6, lightCap = 1.2,
  tod: Pick<SurfaceOpts, 'tintNight' | 'tintDay' | 'dayFill'> = {}): THREE.MeshStandardMaterial {
  return std(0xffffff, 0.7, { noise: 0.03, noiseScale: 6, contact: 0.15, desat: 0.08, rim, rimStr, rimPow, lightCap, ...tod }, { vertexColors: true });
}

/** 접지 그림자 (가구 아래·벽 밑동). uv.y=0 진한 쪽, 1 투명. 박스형/원형 두 가지. */
export function contactShadowMaterial(round: boolean, strength = 0.55): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uStr: { value: strength } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: round
      ? 'varying vec2 vUv; uniform float uStr; void main(){ float d = length(vUv-0.5)*2.0; float a = (1.0-smoothstep(0.25,1.0,d))*uStr; gl_FragColor = vec4(0.012,0.02,0.04,a); }'
      : 'varying vec2 vUv; uniform float uStr; void main(){ vec2 q = abs(vUv-0.5)*2.0; float a = (1.0-smoothstep(0.55,1.0,q.x))*(1.0-smoothstep(0.55,1.0,q.y))*uStr; gl_FragColor = vec4(0.012,0.02,0.04,a); }',
  });
}

/** 투영 정점 셰이더 조각: aReach > 0 인 정점은 창 위치(position)에서 빛 방향(uLightDir)으로 바닥 uPlaneY까지 내린다.
 *  수평 이동은 aReach(m, 방 깊이)에서 자른다(해가 낮아져도 벽 너머로 넘어가지 않게). 해가 낮아지면 바닥 빛이 길어진다 */
const PROJECT_GLSL = `
  attribute float aReach; uniform vec3 uLightDir; uniform float uPlaneY;
  vec3 projW(vec3 w){
    if (aReach <= 0.0) return w;
    float t = (uPlaneY - w.y) / min(uLightDir.y, -0.02);
    vec2 dd = uLightDir.xz * t; float hz = length(dd);
    w.xz += dd * min(1.0, aReach / max(hz, 1e-4)); w.y = uPlaneY;
    return w;
  }`;

/** 가산 빛 (창틀 모양 바닥 빛, 빛줄기). uv 0~1 안에 창살 격자 cols×rows.
 *  planeY를 주면 '투영형': 정점은 창 모서리(창 위치)이고 aReach 속성으로 바닥에 내린다(시간대마다 빛 방향이 바뀌어도 맞는다) */
export function lightPatchMaterial(color: number, intensity: number, cols: number, rows: number, soft = 0.04, planeY?: number): THREE.ShaderMaterial {
  const proj = planeY !== undefined;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uInt: { value: intensity }, uGrid: { value: new THREE.Vector2(cols, rows) }, uSoft: { value: soft },
      uLightDir: SURFACE_UNIFORMS.uLightDir, uPlaneY: { value: planeY ?? 0 } },
    vertexShader: proj
      ? `varying vec2 vUv; ${PROJECT_GLSL} void main(){ vUv = uv; vec3 w = projW((modelMatrix*vec4(position,1.0)).xyz); gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`
      : 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uInt; uniform vec2 uGrid; uniform float uSoft;
      void main(){
        vec2 g = fract(vUv*uGrid); vec2 e = min(g, 1.0-g);
        float bar = smoothstep(0.045, 0.045+uSoft*3.0, min(e.x*1.2, e.y));   // 창살을 조금 굵고 또렷하게(r2: 저품질 데칼이 넓은 띠로 보였다)
        vec2 q = abs(vUv-0.5)*2.0; float edge = (1.0-smoothstep(1.0-uSoft*3.0, 1.0, q.x))*(1.0-smoothstep(1.0-uSoft*3.0, 1.0, q.y));
        gl_FragColor = vec4(uColor*uInt*bar*edge, 1.0);
      }`,
  });
}

/** 빛줄기(볼륨 흉내): 창에서 멀어질수록(uv.y) 옅어지고 가장자리 부드럽게. planeY를 주면 투영형(lightPatchMaterial 참고) */
export function shaftMaterial(color: number, intensity: number, planeY?: number): THREE.ShaderMaterial {
  const proj = planeY !== undefined;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uInt: { value: intensity }, uTime: { value: 0 }, uLightDir: SURFACE_UNIFORMS.uLightDir, uPlaneY: { value: planeY ?? 0 } },
    vertexShader: proj
      ? `varying vec2 vUv; varying vec3 vW; ${PROJECT_GLSL} void main(){ vUv = uv; vec3 w = projW((modelMatrix*vec4(position,1.0)).xyz); vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`
      : 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform vec3 uColor; uniform float uInt; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        float side = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
        float along = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.42, vUv.y);   // 창 쪽 끝을 길게 풀어 블라인드에 잘린 직선 경계가 안 보이게(r2)
        float flick = 0.85 + 0.15*sin(vW.x*3.0 + vW.y*2.0 + uTime*0.4);
        gl_FragColor = vec4(uColor*uInt*side*along*flick, 1.0);
      }`,
  });
}
