// Night game over the real net (T2-3c). The server owns positions, objects, the chaser, catching and rescuing;
// this module only shows what it is told and sends the player's own pose and button presses.
// Day (낮 대기실) stays in lobby.ts. Single-player practice (?mode=player) does not use this at all.
import { CHASER, NET, RULES } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { getFloor, segmentsBlock } from '@sehwa/shared/layout';
import { CHASER_STATE, STATE_CODE } from '@sehwa/shared/protocol';
import type { FloorId, ObjState, BuildingDef, RoomLayout } from '@sehwa/shared/types';
import type { PlayerInfo } from '@sehwa/shared/protocol';
import building from '../../../data/building.json';
import lines from '../../../data/lines.json';
import type { Art } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import { CocoaWait, EdgeSqueeze, type Subtitle } from '../chaser/overlay';
import type { PlayerController } from '../player';
import { FEEL } from '../player/tuning';
import type { World } from '../world';
import type { RemoteView } from './remote';
import { layout, ui, type Message, type Net } from './session';
import type { TouchControls } from './touchControls';

export interface NightCtx {
  root: HTMLElement;
  net: Net;
  welcome: Message<'welcome'>;
  art: Art;
  world: World;
  player: PlayerController;
  touch: TouchControls;
  remote: RemoteView;
  sub: Subtitle;
  audio: GameAudio;
  hint: HTMLElement;
  /** transition.hideStory: stop re-showing the prologue caption */
  hideStory(): void;
  players(): PlayerInfo[];
  stateOf(id: string): ObjState;
}

type Spawn = { f: FloorId; x: number; z: number; yaw: number | null };

const CSS = `
.nt-rescue{position:fixed;z-index:25;right:max(236px,calc(env(safe-area-inset-right) + 236px));bottom:max(34px,env(safe-area-inset-bottom));width:92px;height:92px;border-radius:50%;
 border:3px solid #ffc878;background:conic-gradient(#ffc878 calc(var(--p,0)*360deg),rgba(14,22,38,.78) 0);color:#f3eee2;
 font:700 15px/1.1 Pretendard,system-ui,"Malgun Gothic",sans-serif;display:none;align-items:center;justify-content:center;touch-action:none;user-select:none;
 box-shadow:0 4px 0 rgba(4,8,18,.62),0 9px 14px -6px rgba(4,8,18,.7);-webkit-tap-highlight-color:transparent}
.nt-rescue span{display:flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;background:rgba(14,22,38,.86)}
.nt-rescue.on{display:flex}
`;

const holdRoom: RoomLayout | undefined = layout.floors.flatMap(f => f.rooms).find(r => r.id === (building as BuildingDef).holdRoomId);
const pick = (pool: readonly string[] | undefined) => pool?.length ? pool[Math.floor(Math.random() * pool.length)]! : '';
const chaserLines = lines.chaser as Record<string, string[] | undefined>;
const FIRST_SIGHT_COS = Math.cos(55 * Math.PI / 180);

export function createNight(c: NightCtx) {
  const { net, welcome, world, player, remote, sub, art } = c;
  const me = welcome.you;
  let active = false;
  let offset: number | null = null;      // server ms - performance.now()
  let skew = 0;                           // corrected when the server says standUp came too early
  let caught: { releaseAt: number } | null = null;
  let standPending = false;
  let lastSent = 0;
  let clock = 0;
  const sayAt: Record<string, number> = {};
  let humAt = 8, seenOnce = false, prevMode = -1;
  let rescueTarget = 0, holding = 0, holdSince = 0;

  const serverNow = () => offset === null ? Date.now() + skew : performance.now() + offset + skew;
  const team = () => c.players().find(p => p.id === me)?.team ?? 0;
  const nameOf = (id: number | null) => (id === null ? '' : c.players().find(p => p.id === id)?.name ?? '');

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const edge = new EdgeSqueeze();
  const cocoa = new CocoaWait(
    { lines: lines.caughtSelf, ready: ui.selfRelease[0] ?? '', leave: ui.cocoaLeave },
    () => { standPending = true; net.send({ t: 'standUp' }); },
    () => c.audio.play('cocoaChime'),
  );
  const rescue = document.createElement('button');
  rescue.className = 'nt-rescue'; rescue.type = 'button';
  rescue.innerHTML = `<span>${(ui.act as Record<string, string>)['rescue.hold']}</span>`;
  c.root.append(rescue);

  function place(s: Spawn) {
    if (s.f !== player.floorId) { world.setFloor(s.f); art.setFloorY(world.floorY); }
    player.teleport(s.f, { x: s.x, z: s.z });
    if (s.yaw !== null) { player.yaw = s.yaw; player.pitch = 0; }
    player.update(0);
  }

  function say(key: string, near: boolean) {
    if (!near || clock - (sayAt[key] ?? -99) < CHASER.LINE_GAP_S) return;
    sayAt[key] = clock;
    sub.show(pick(chaserLines[key]), { ms: FEEL.SUBTITLE_MS });
  }

  // ---------- network ----------
  net.on('correct', m => { if (active) place(m); });
  net.on('caught', m => {
    if (m.id === me) {
      caught = { releaseAt: m.releaseAt };
      standPending = false;
      cocoa.setRelease(m.releaseAt);
      return;
    }
    if (!active) return;
    const info = c.players().find(p => p.id === m.id);
    if (info && info.team === team()) {
      sub.show((lines.teamCaught[0] ?? '').replace('{name}', info.name).replace('{room}', holdRoom?.name ?? ''), { ms: FEEL.SUBTITLE_MS * 1.5 });
    } else {
      const ci = remote.chaserInfo;
      if (ci && Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) <= CHASER.SIGHT) sub.show(m.line, { ms: FEEL.SUBTITLE_MS });
    }
  });
  net.on('rescued', m => {
    if (m.id === me) {
      caught = null; standPending = false;
      cocoa.hide();
      if (active && m.by !== null) sub.show(lines.rescueTalk[0]?.rescued ?? '', { me: true, ms: FEEL.SUBTITLE_MS });
      return;
    }
    if (!active || m.by === null) return;
    const info = c.players().find(p => p.id === m.id);
    if (m.by === me) sub.show(lines.rescueTalk[0]?.rescuer ?? '', { me: true, ms: FEEL.SUBTITLE_MS });
    else if (info && info.team === team()) {
      sub.show((lines.rescued[0] ?? '').replace('{by}', nameOf(m.by)).replace('{name}', info.name), { ms: FEEL.SUBTITLE_MS * 1.5 });
    }
  });
  net.on('chaserSay', m => {
    if (m.f !== player.floorId) return;
    const ci = remote.chaserInfo;
    if (m.key === 'dayBow') remote.bow(CHASER.DAY_BOW_S);
    if (!ci || Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z) > CHASER.SIGHT) return;
    sub.show(m.line, { me: m.to === me, ms: FEEL.SUBTITLE_MS });
  });
  net.on('announce', m => { if (active && m.kind !== 'story') sub.show(m.text, { ms: FEEL.SUBTITLE_MS * 2 }); });
  net.on('error', m => {
    if (!active) return;
    if (caught && standPending && m.code === 'notAllowed') {
      standPending = false; skew -= 300; cocoa.retry();
      return;
    }
    // the server's own line first (hide spot full = lines.ui.hideFull), else the generic text for the code
    sub.show(m.msg || ((ui as Record<string, unknown>)[m.code] as string ?? ''), { ms: FEEL.SUBTITLE_MS * .75 });
  });

  // ---------- rescue button (hold) ----------
  function sendHold(target: number, down: boolean) { if (target) net.send({ t: 'rescue', target, hold: down }); }
  function press() {
    if (holding || !rescueTarget) return;
    holding = rescueTarget; holdSince = performance.now();
    sendHold(holding, true);
  }
  function release() {
    if (!holding) return;
    sendHold(holding, false);
    holding = 0;
    rescue.style.setProperty('--p', '0');
  }
  rescue.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); rescue.setPointerCapture(e.pointerId); press(); });
  rescue.addEventListener('pointerup', release);
  rescue.addEventListener('pointercancel', release);
  addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.repeat && active) press(); });
  addEventListener('keyup', e => { if (e.code === 'KeyR') release(); });

  /** A caught teammate within reach, while I stand free in the waiting room. */
  function findRescueTarget(): number {
    const snap = remote.snapshot;
    if (!active || caught || !snap || !holdRoom || player.floorId !== holdRoom.floor || player.hiddenIn) return 0;
    if (world.roomAt(player.pos.x, player.pos.z).id !== holdRoom.id) return 0;
    const mine = team();
    let best = 0, bd: number = FEEL.RESCUE_REACH;
    for (const [id, x, z, , state] of snap.p) {
      if (id === me || state !== STATE_CODE.caught) continue;
      if (c.players().find(p => p.id === id)?.team !== mine) continue;
      const d = Math.hypot(x - player.pos.x, z - player.pos.z);
      if (d < bd) { best = id; bd = d; }
    }
    return best;
  }

  // ---------- chaser lines, first sight ----------
  function chaserLinesStep() {
    const ci = remote.chaserInfo;
    if (!ci || ci.mode === CHASER_STATE.DAY) { prevMode = ci?.mode ?? -1; return; }
    const d = Math.hypot(ci.x - player.pos.x, ci.z - player.pos.z);
    const near = d <= CHASER.SIGHT;
    if (ci.mode !== prevMode) {
      if (ci.mode === CHASER_STATE.SUSPECT) say('suspect', near);
      else if (ci.mode === CHASER_STATE.CHASE) say('chaseStart', near);
      else if (ci.mode === CHASER_STATE.SEARCH && prevMode === CHASER_STATE.CHASE) say('lost', near);
      prevMode = ci.mode;
    }
    if (ci.mode === CHASER_STATE.PATROL && near && clock >= humAt) {
      humAt = clock + 12 + Math.random() * 8;
      sub.show(pick(chaserLines.patrolHum), { ms: FEEL.SUBTITLE_MS });
    }
    if (!seenOnce && near && d > 0.01) {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const facing = ((ci.x - player.pos.x) * fx + (ci.z - player.pos.z) * fz) / d;
      if (facing >= FIRST_SIGHT_COS && !segmentsBlock(sightWalls(getFloor(layout, player.floorId), c.stateOf), player.pos, { x: ci.x, z: ci.z })) {
        seenOnce = true;
        sub.show(lines.firstSight[0] ?? '', { me: true, ms: FEEL.SUBTITLE_MS });
      }
    }
  }

  return {
    get active() { return active; },
    get caught() { return caught !== null; },
    /** Put the player at a server-style spot (also used by the net test to walk routes). */
    place,
    /** B0 reached (screen is black): enter the night at the server's spawn. */
    start(spawn: Spawn | null | undefined) {
      if (active) return;
      active = true;
      c.art.setTimeOfDay('night', true);
      const s = spawn ?? (welcome.pos ? { ...welcome.pos } : null);
      if (s) place(s);
      c.hint.textContent = '';
      setTimeout(() => {
        c.root.classList.remove('blackout', 'dismissed');
        c.hideStory();
      }, FEEL.NIGHT_FADE_MS);
    },
    /** Every frame while the night runs. smooth = net.getInterpolated() result (or null). */
    update(dt: number, now: number, serverTs: number | null) {
      if (!active) return;
      clock += dt;
      if (serverTs !== null) offset = serverTs + NET.INTERP_MS - now;
      if (caught) {
        if (!cocoa.isShown) cocoa.show(caught.releaseAt, RULES.SELF_RELEASE_S * 1000);
        cocoa.update(serverNow());
        edge.set(false);
        rescue.classList.remove('on');
        return;
      }
      player.update(dt);
      if (now - lastSent >= 1000 / NET.POSE_HZ) {
        net.send({ t: 'pose', ...player.getPose() });
        lastSent = now;
      }
      const key = player.prompt?.key;
      c.touch.setPrompt(key ? (ui.act as Record<string, string>)[key] ?? null : null);
      c.touch.sync(player.stamina, player.crouching);

      const ci = remote.chaserInfo;
      edge.set(!!ci && ci.mode === CHASER_STATE.CHASE && ci.target === me);
      chaserLinesStep();

      const target = findRescueTarget();
      if (holding && holding !== target) release();
      rescueTarget = target;
      rescue.classList.toggle('on', !!target);
      if (holding) rescue.style.setProperty('--p', String(Math.min(1, (performance.now() - holdSince) / (RULES.RESCUE_HOLD_S * 1000))));
    },
  };
}
