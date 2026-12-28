// What a server message sounds like (docs/SOUND.md), for the player's own device and for the screen that follows a student (T5-145).
import type { NoiseKind } from '@sehwa/shared/interactables';
import type { ObjState, Vec2 } from '@sehwa/shared/types';
import type { GameAudio } from './gameAudio';

/** doors, chalk, the lift, a failed puzzle: heard from where it happened */
export function noiseSound(audio: GameAudio, kind: NoiseKind, at: Vec2): void {
  switch (kind) {
    case 'door': audio.sample('slide', at); break;
    case 'doorSlam': audio.sample('rail', at); audio.sample('slam', at, { delay: .8 }); break;
    case 'chalk': audio.sample('chalk-hit', at); break;
    case 'elevator': audio.sample('ding', at); break;
    case 'puzzleFail': audio.sample('drum', at); break;
    default: break;
  }
}
export function switchSound(audio: GameAudio, kind: string, state: ObjState, at: Vec2): void {
  if (kind === 'lightSwitch') audio.sample(state === 'on' ? 'switch-on' : 'switch-off', at);
  else if (kind === 'snack' && state === 'taken') audio.sample('snack');
}
