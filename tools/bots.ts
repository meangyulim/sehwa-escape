// 봇 부하 시험 (T2-1): 교사 1 + 학생 봇 N 이 실제 ws 로 접속해 pose 10Hz 를 보낸다.
//   npx tsx tools/bots.ts --count 30 --minutes 10 --start-after 60
// 환경변수 TEACHER_PIN(서버와 같은 값). --url 기본 ws://127.0.0.1:8787. --room 코드를 주면 교사 없이 그 방에 들어간다.
// 봇은 낮 대기실에서 자기 조 교실(2-n반)에 들어가 team 을 보내고, 복도를 걷다 뛰다 문을 여닫고 가끔 점프 착지(land)한다.
// start-after 초 뒤 교사 봇이 admin start → 밤 시작 층에서 계속 돌아다닌다. 서버 틱 통계는 서버 로그(30초마다)에서 본다.
import WebSocket from 'ws';
import { NET, PLAYER, WORLD } from '@sehwa/shared/constants';
import { annexEdge, buildLayout, floorExtent, getRoom } from '@sehwa/shared/layout';
import type { C2S, S2C } from '@sehwa/shared/protocol';
import type { BuildingDef, FloorId, InteractableDef, ObjState, Vec2 } from '@sehwa/shared/types';
import building from '../data/building.json' with { type: 'json' };

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ''), process.argv[i + 1] ?? '');
const URL = args.get('url') ?? `ws://127.0.0.1:${NET.PORT}`;
const COUNT = Number(args.get('count') ?? 30);
const MINUTES = Number(args.get('minutes') ?? 10);
const START_AFTER = Number(args.get('start-after') ?? 60);
const PIN = process.env.TEACHER_PIN ?? args.get('pin') ?? '';
const TEAMS = 6;

const layout = buildLayout(building as unknown as BuildingDef);
const floors = new Map(layout.floors.map((f) => [f.id, f]));
// 복도 벽에 난 문만 (별동·막다른 방 쪽 제외)
const doorsOn = (f: FloorId) => {
  const fl = floors.get(f)!, edge = annexEdge(fl) + 1;
  return fl.objects.filter((o) => o.kind === 'door' && o.state !== 'locked' && Math.abs(Math.abs(o.pos.z) - WORLD.CORRIDOR_HALF) < 0.1 && o.pos.x > edge);
};

const stats = { welcome: 0, snap: 0, correct: 0, obj: 0, noise: 0, errors: {} as Record<string, number>, closed: 0, rosterTeamed: 0 };
const send = (ws: WebSocket, m: C2S) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Step { to: Vec2; then?: () => void }
class Bot {
  ws: WebSocket;
  id = 0; f: FloorId = '3F'; x = 0; z = 0; yaw = 0; run = false;
  plan: Step[] = [];
  phase = 'lobby';
  objs = new Map<string, ObjState>();
  teamed = false;
  constructor(readonly i: number, readonly room: string) {
    this.ws = new WebSocket(URL);
    this.ws.on('open', () => send(this.ws, { t: 'hello', room, name: `봇${i}`, role: 'student' }));
    this.ws.on('message', (d) => this.onMsg(JSON.parse(d.toString()) as S2C));
    this.ws.on('close', () => { stats.closed++; });
    this.ws.on('error', () => {});
  }
  onMsg(m: S2C) {
    switch (m.t) {
      case 'welcome': stats.welcome++; this.id = m.you; this.phase = m.phase; if (m.pos) Object.assign(this, { f: m.pos.f, x: m.pos.x, z: m.pos.z }); break;
      case 'snap': stats.snap++; break;
      case 'correct': if (m.why === 'speed') stats.correct++; Object.assign(this, { f: m.f, x: m.x, z: m.z }); this.plan = []; break;
      case 'obj': stats.obj++; this.objs.set(m.id, m.state); break;
      case 'objs': for (const [id, s] of m.s) this.objs.set(id, s); break;
      case 'noise': stats.noise++; break;
      case 'phase': this.phase = m.phase; break;
      case 'error': stats.errors[m.code] = (stats.errors[m.code] ?? 0) + 1; break;
    }
  }
  corridor(): Vec2 {
    const fl = floors.get(this.f)!;
    return { x: rnd(annexEdge(fl) + 3, floorExtent(fl) - 3), z: rnd(-0.9, 0.9) };
  }
  makePlan() {
    const team = (this.i % TEAMS) + 1;
    if (this.phase === 'lobby' && !this.teamed) {
      const r = getRoom(layout, `2-${team}`)!;
      const dx = r.doors[0]!.pos.x, cz = (r.rect.z0 + r.rect.z1) / 2;
      this.plan = [{ to: { x: dx, z: 0 } }, { to: { x: dx, z: cz } },
        { to: { x: dx, z: cz }, then: () => { send(this.ws, { t: 'team', team }); this.teamed = true; } },
        { to: { x: dx, z: 0 } }];
      return;
    }
    if (Math.random() < 0.3) {
      // 가장 가까운 문을 여닫기
      const doors = doorsOn(this.f);
      const d = doors.reduce<InteractableDef | null>((b, o) => (!b || Math.abs(o.pos.x - this.x) < Math.abs(b.pos.x - this.x) ? o : b), null);
      if (d) {
        const stand = { x: d.pos.x, z: Math.sign(d.pos.z) * 0.6 };
        this.plan = [{ to: { x: stand.x, z: this.z } }, { to: stand, then: () => {
          const open = (this.objs.get(d.id) ?? d.state) === 'open';
          send(this.ws, { t: 'interact', id: d.id, action: open ? 'close' : 'open' });
        } }];
        return;
      }
    }
    this.run = Math.random() < 0.3;
    this.plan = [{ to: this.corridor() }];
  }
  step(dt: number) {
    if (!this.id || this.ws.readyState !== WebSocket.OPEN || this.phase === 'paused' || this.phase === 'ended') return;
    if (this.plan.length === 0) this.makePlan();
    const s = this.plan[0]!;
    const speed = (this.run ? PLAYER.RUN : PLAYER.WALK) * dt;
    const dx = s.to.x - this.x, dz = s.to.z - this.z, d = Math.hypot(dx, dz);
    if (d <= speed) { this.x = s.to.x; this.z = s.to.z; this.plan.shift(); s.then?.(); }
    else { this.x += (dx / d) * speed; this.z += (dz / d) * speed; this.yaw = Math.atan2(dz, dx); }
    send(this.ws, { t: 'pose', f: this.f, x: this.x, z: this.z, yaw: this.yaw, run: this.run ? 1 : 0, crouch: 0 });
    if (Math.random() < 0.005) send(this.ws, { t: 'land' });
  }
}

async function teacherRoom(): Promise<{ ws: WebSocket | null; code: string }> {
  const given = args.get('room');
  if (given) return { ws: null, code: given };
  const ws = new WebSocket(URL);
  return new Promise((resolve, reject) => {
    ws.on('open', () => send(ws, { t: 'hello', room: '', name: '', role: 'teacher', pin: PIN }));
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as S2C;
      if (m.t === 'welcome') resolve({ ws, code: m.room });
      if (m.t === 'roster') stats.rosterTeamed = m.players.filter((p) => p.team > 0).length;
      if (m.t === 'error') reject(new Error(`teacher: ${m.code}`));
    });
    ws.on('error', reject);
  });
}

const { ws: teacher, code } = await teacherRoom();
console.log(`room ${code}, bots ${COUNT}, ${MINUTES} min`);
const bots = Array.from({ length: COUNT }, (_, i) => new Bot(i, code));
const t0 = Date.now();
let last = Date.now();
const loop = setInterval(() => {
  const now = Date.now(), dt = (now - last) / 1000; last = now;
  for (const b of bots) b.step(Math.min(dt, 0.2));
}, 1000 / NET.POSE_HZ);
if (teacher && START_AFTER > 0) setTimeout(() => {
  console.log(`start (teamed ${stats.rosterTeamed}/${COUNT})`);
  send(teacher, { t: 'admin', cmd: 'start' });
}, START_AFTER * 1000);
let prevSnap = 0;
const report = setInterval(() => {
  const el = (Date.now() - t0) / 1000;
  console.log(JSON.stringify({ t: Math.round(el), welcome: stats.welcome, snapPerS: Math.round((stats.snap - prevSnap) / 30), correct: stats.correct, obj: stats.obj, noise: stats.noise, errors: stats.errors, closed: stats.closed, teamed: stats.rosterTeamed }));
  prevSnap = stats.snap;
}, 30_000);
setTimeout(() => {
  clearInterval(loop); clearInterval(report);
  console.log(JSON.stringify({ done: true, ...stats }));
  for (const b of bots) b.ws.close();
  teacher?.close();
  setTimeout(() => process.exit(0), 500);
}, MINUTES * 60_000);
