// 숨은 선생님 찾기(T5-130, 12/26 선생님: "다른 선생님들의 이스터에그도 넣어볼까"). 허락하신 선생님을 닮은 손바닥만 한 인형이 자기 방에 숨어 있다.
// 가까이 가면 별이 반짝이고, 똑바로 보고 누르면 그림 한 장이 뜬다. 찾은 것은 노트의 '선생님' 쪽에 모이고, 모두 찾으면 크레딧 끝에서 손을 흔든다.
// 탈출과는 상관없다. 자유롭게 하는 수업(T5-143)에서는 서버에 알려 우리 방이 찾은 것으로 남고(지난 판·조원이 찾은 것도 함께 보인다), 혼자 하기에서는 이 기기에만 남는다. 문제를 여는 자리나 쫓기는 동안에는 절대 끼어들지 않는다(night.ts 가 정한다).
import * as THREE from 'three';
import { segmentsBlock } from '@sehwa/shared/layout';
import type { FloorId, Segment, Vec2 } from '@sehwa/shared/types';
import type { GameAudio } from '../audio/gameAudio';
import type { World } from '../world';
import { quality } from '../art/quality';
import { DOLL_TOP, dropFigure, loadFigure, teacherDoll, type DollId } from '../art/teacherDoll';
import lines from '../../../data/lines.json';
import { Finds, SPOTS, TEACHERS, teacherImage, teacherText } from './teacherList';
import { createPaperSheet } from './paperSheet';
import { onPress } from './press';
import { sparkTexture, sparkleLevel } from './remote';
import { layout } from './session';
import './hiddenTeachers.css';

const T = lines.ui.teachers;
/** 누를 수 있는 거리(m)와 똑바로 보는 정도(cos). 별은 이 거리(m) 안에서 */
const REACH = 1.55, FACE_COS = 0.93, SPARK_M = 7, DRAW_M = 14;
/** 인형 파일을 못 받았을 때 다시 해 보기까지(초) */
const AGAIN_S = 20;

const session = (): Storage | null => { try { return window.sessionStorage; } catch { return null; } };

export interface HiddenOpts {
  root: HTMLElement;
  world: World;
  audio: GameAudio;
  signal: AbortSignal;
  /** 이 판을 가리키는 말(다른 판이면 새로 찾는다) */
  round: string;
  /** 새로 온 3D 물건의 셰이더를 미리 짓는다(처음 볼 때 멈추지 않게) */
  compile(obj: THREE.Object3D): Promise<void>;
  /** 처음 찾았다(노트를 다시 그리고 서버에 알린다) */
  onFind(id: DollId): void;
  /** 우리 방이 이 수업에서 이미 찾은 선생님(T5-143) */
  before(): readonly string[];
}
export interface Look { floor: FloorId; pos: Vec2; yaw: number; eyeY: number; room: string; walls: readonly Segment[] }

export function createHiddenTeachers(o: HiddenOpts) {
  const finds = new Finds(session(), o.round);
  const has = (id: DollId): boolean => finds.has(id) || o.before().includes(id), found = (): readonly DollId[] => TEACHERS.filter(has);
  const dolls = TEACHERS.map((id) => {
    const s = SPOTS[id], fl = layout.floors.find((f) => f.rooms.some((r) => r.id === s.room))!, r = fl.rooms.find((q) => q.id === s.room)!;
    const at = { x: r.rect.x0 + s.x, z: r.rect.z0 + s.z }, y = fl.y + s.h, body = teacherDoll(id);
    body.position.set(at.x, y, at.z); body.rotation.y = s.ry; body.visible = false; o.world.root.add(body);
    return { id, room: s.room, floor: fl.id, at, y, h: s.h, top: DOLL_TOP[id], body, figure: null as THREE.Mesh | null, askAt: 0 };
  });
  type Doll = (typeof dolls)[number];
  /** 그 층에 처음 왔을 때 사람을 데려온다(하나 0.5~0.7MB). 안 가 본 층의 것은 받지 않는다 */
  function fetchFigure(d: Doll): void {
    d.askAt = Infinity;
    loadFigure(d.id).then(async (e) => {
      if (o.signal.aborted) { dropFigure(e); return; }
      const box = new THREE.Group(); box.add(e); await o.compile(box).catch(() => undefined);
      if (o.signal.aborted) dropFigure(e); else { d.figure = e; d.body.add(e); }
    }).catch(() => { d.askAt = clock + AGAIN_S; });
  }
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
  star.visible = false; star.renderOrder = 20; o.world.root.add(star);

  const h = (tag: string, cls = '', text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const sheet = createPaperSheet(o.root, { className: 'who-sheet', label: T.count, signal: o.signal, keep: () => [o.root.querySelector('.tc-act'), o.root.querySelector('.wp-tag')], onChange: (on) => { o.root.classList.toggle('who-open', on); } });
  addEventListener('keydown', (e) => { if (sheet.isOpen && (e.code === 'Tab' || e.code === 'KeyM')) sheet.close(); }, { capture: true, signal: o.signal });      // 노트와 지도는 글쇠로도 편다
  function show(id: DollId): void {
    const known = has(id), fresh = finds.add(id) && !known, t = teacherText(id), fig = h('figure'), im = document.createElement('img'), side = h('div', 'who-side'), shut = h('button', 'who-shut', '✕') as HTMLButtonElement;
    im.src = teacherImage(id); im.alt = t.name; im.draggable = false; fig.append(im);
    side.append(h('h3', '', t.name), ...(t.say ? [h('p', 'who-say', `“${t.say}”`)] : []), ...t.text.map((x) => h('p', '', x)), h('p', 'who-count', found().length === TEACHERS.length ? T.all : T.count.replace('{n}', String(found().length)).replace('{all}', String(TEACHERS.length))));
    shut.type = 'button'; shut.setAttribute('aria-label', T.close); onPress(shut, () => sheet.close());
    sheet.el.setAttribute('aria-label', t.name); sheet.el.classList.toggle('fresh', fresh); sheet.el.replaceChildren(fig, side, shut);
    sheet.open(); o.audio.sample(fresh ? 'xylo' : 'paper', undefined, { db: -6 });
    if (!o.before().includes(id)) o.onFind(id);      // said again when the room's list lacks it: the first word can be lost with the connection (T5-143)
  }

  let near: Doll | null = null, clock = 0;
  o.signal.addEventListener('abort', () => { sheet.dispose(); for (const d of dolls) { if (d.figure) dropFigure(d.figure); d.body.removeFromParent(); } star.removeFromParent(); }, { once: true });
  return {
    /** 매 프레임. free = 지금 눌러도 된다(쫓기지 않고, 숨지 않았고, 다른 종이를 펴지 않았다) */
    update(dt: number, v: Look, free: boolean): void {
      clock += dt; near = null; let shine: Doll | null = null, shineD = SPARK_M;
      for (const d of dolls) {
        if (d.floor === v.floor && clock >= d.askAt) fetchFigure(d);
        const dx = d.at.x - v.pos.x, dz = d.at.z - v.pos.z, m = Math.hypot(dx, dz), here = d.floor === v.floor && m < DRAW_M;
        d.body.visible = here; if (here) d.body.getObjectByName('outline')!.visible = quality.tier === 'high';      // 저품질: 외곽선 없이
        if (!here || v.room !== d.room) continue;
        if (free && m < REACH && (dx * -Math.sin(v.yaw) + dz * -Math.cos(v.yaw)) / Math.max(1e-6, m) > FACE_COS && !segmentsBlock(v.walls, v.pos, d.at)) near = d;
        if (near !== d && !has(d.id) && m < shineD) { shine = d; shineD = m; }      // 누를 수 있게 되면 별은 쉰다: 얼굴을 가린다
      }
      const a = shine ? sparkleLevel(clock, 1) : 0; star.visible = a > 0;
      if (shine && a > 0) {      // 보는 눈에서 머리 오른쪽 위. 앞으로 조금 당겨 머리에 잠기지 않게
        const k = 0.1 / Math.max(shineD, 0.4), s = Math.max(0.17, 0.045 * shineD) * (0.5 + 0.5 * a), dx = (v.pos.x - shine.at.x) / shineD, dz = (v.pos.z - shine.at.z) / shineD;
        star.position.set(shine.at.x + (v.pos.x - shine.at.x) * k + dz * 0.085, shine.y + shine.top - 0.03 + (v.eyeY - shine.y - shine.top + 0.03) * k, shine.at.z + (v.pos.z - shine.at.z) * k - dx * 0.085); star.scale.set(s, s, 1); star.material.opacity = a;
      }
      if (sheet.isOpen && !dolls.some((d) => d.floor === v.floor && Math.hypot(d.at.x - v.pos.x, d.at.z - v.pos.z) < 3.2)) sheet.close();      // 멀리 걸어갔다
    },
    /** 큰 단추와 꼬리표의 글(없으면 null) */
    get label(): string | null { return sheet.isOpen ? T.close : near ? T.look : null; },
    /** 꼬리표가 설 자리: 머리끝 바로 위. 거기가 화면 위쪽 띠에 걸리면 받침 아래(foot) */
    get spot(): { x: number; z: number; h: number; foot: number } | null { return near && !sheet.isOpen ? { ...near.at, h: near.h + near.top + 0.015, foot: near.h } : null; },
    /** 조사를 눌렀다: 가져갔으면 true */
    press(): boolean { if (sheet.isOpen) { sheet.close(); return true; } if (!near) return false; show(near.id); return true; },
    close(): void { sheet.close(); },
    get open(): boolean { return sheet.isOpen; },
    get found(): readonly DollId[] { return found(); },
    get all(): boolean { return found().length === TEACHERS.length; },
    /** 시험용 */
    show,
  };
}
export type HiddenTeachers = ReturnType<typeof createHiddenTeachers>;
