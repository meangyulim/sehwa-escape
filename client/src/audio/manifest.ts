// Sound table (docs/SOUND.md, docs/SOUND_ASSETS.md). One row per file in client/public/audio/<name>.mp3.
//   bus   sfx = one-shots, music = the one music slot, amb = looped air (ducked together with the music)
//   ch    who may hear it (SOUND.md "who hears what"):
//           personal  student device that is on (own actions, nearby things)
//           common    every student device that is not muted (synced copy; music/air 5 dB lower on student devices) + teacher screen when its speaker is on
//           both      teacher screen and every student device that is not muted (results, pen)
//   db    level against the chaser's heel (0 dB): own action -4, nearby object -8, music -10, room air -12, far air -18
//   pri   0 must-hear .. 3 background (voice limit 12, two slots always kept for P0)
//   range metres of the last audible distance for sounds placed in the world; omit = always at full level
//   sec   length of the file (for the sound-test page and loop offsets); loop = baked cross-faded loop
export type Bus = 'sfx' | 'music' | 'amb';
export type Channel = 'personal' | 'common' | 'both';
export interface SampleDef { bus: Bus; ch: Channel; db: number; pri: 0 | 1 | 2 | 3; range?: number; loop?: boolean; sec: number; early?: boolean }

const S = (bus: Bus, ch: Channel, db: number, pri: 0 | 1 | 2 | 3, sec: number, extra: Partial<SampleDef> = {}): SampleDef => ({ bus, ch, db, pri, sec, ...extra });

export const SAMPLES = {
  // chaser shoes (hall, wood, stairs): P0 and always heard within 24 m
  'heel-hall-a': S('sfx', 'personal', 0, 0, .49, { range: 24, early: true }),
  'heel-hall-b': S('sfx', 'personal', 0, 0, .48, { range: 24, early: true }),
  'heel-wood': S('sfx', 'personal', 0, 0, .285, { range: 24 }),
  'heel-stair': S('sfx', 'personal', 0, 0, .39, { range: 24 }),
  // students
  'step-tile-a': S('sfx', 'personal', -4, 1, .39, { range: 12, early: true }),
  'step-tile-b': S('sfx', 'personal', -4, 1, .38, { range: 12, early: true }),
  'step-wood-a': S('sfx', 'personal', -4, 1, .44, { range: 12 }),
  'step-wood-b': S('sfx', 'personal', -4, 1, .45, { range: 12 }),
  'step-stair': S('sfx', 'personal', -4, 1, .41, { range: 12 }),
  'land': S('sfx', 'personal', -4, 1, .56, { range: 6 }),
  'breath': S('sfx', 'personal', -8, 2, 1.04),
  'lantern': S('sfx', 'personal', -4, 1, .48, { range: 7 }),
  // doors, switches, furniture, objects
  'slide': S('sfx', 'personal', -8, 2, 1.41, { range: 4 }),
  'rail': S('sfx', 'personal', -4, 1, .9, { range: 10 }),
  'slam': S('sfx', 'personal', -4, 1, .52, { range: 10 }),
  'switch-on': S('sfx', 'personal', -4, 1, .245, { range: 5 }),
  'switch-off': S('sfx', 'personal', -4, 1, .287, { range: 5, early: true }),
  'blind': S('sfx', 'personal', -8, 2, 1.055, { range: 6 }),
  'tap': S('sfx', 'personal', -4, 1, 4, { range: 8, loop: true }),
  'locker-open': S('sfx', 'personal', -8, 2, .63, { range: 4 }),
  'locker-close': S('sfx', 'personal', -8, 2, .94, { range: 4 }),
  'fabric': S('sfx', 'personal', -8, 2, 1.28, { early: true }),
  'chair': S('sfx', 'personal', -4, 1, 1.3, { range: 10 }),
  'chalk-hit': S('sfx', 'personal', -4, 1, .75, { range: 8 }),
  'chalk-mark': S('sfx', 'personal', -8, 2, .69, { range: 3 }),
  'snack': S('sfx', 'personal', -8, 2, .87),
  'drink': S('sfx', 'personal', -8, 2, 1.8),
  'piano-g': S('sfx', 'personal', -4, 1, 2.56, { range: 12 }),
  'xylo': S('sfx', 'personal', -4, 1, .46, { range: 12 }),
  'drum': S('sfx', 'personal', 0, 0, .35, { range: 20 }),
  'ding': S('sfx', 'personal', 0, 0, .69, { range: 20 }),
  'paper': S('sfx', 'personal', -8, 2, 1.4, { early: true }),
  'key': S('sfx', 'both', -4, 1, .39),
  'mug': S('sfx', 'personal', -4, 1, .56),
  // T3-40b (H-28, CC0): own-action one-shots. chalk-throw, dial-tick-1..3, lock-open and wipe wait for the stage-4 signals (sound-test page only)
  'door-locked': S('sfx', 'personal', -4, 1, .5, { range: 4 }),
  'jump-off': S('sfx', 'personal', -4, 2, .15),
  'chalk-pickup': S('sfx', 'personal', -4, 2, .25),
  'chalk-throw': S('sfx', 'personal', 0, 1, .3),
  'dial-tick-1': S('sfx', 'personal', -4, 2, .1),
  'dial-tick-2': S('sfx', 'personal', -4, 2, .1),
  'dial-tick-3': S('sfx', 'personal', -4, 2, .1),
  'lock-open': S('sfx', 'personal', -4, 1, .4),
  'wipe': S('sfx', 'personal', -2, 2, .6),
  'mic-click': S('sfx', 'personal', -2, 1, .3),
  // T3-70b (H-31, CC0): heart beat (one thump pair, looped by the game at 60..120 bpm) and the hide-spot latch the chaser opens
  'heart-beat': S('sfx', 'personal', -4, 1, .4),
  'hide-latch': S('sfx', 'personal', -4, 1, .52),
  'kettle': S('amb', 'personal', -12, 3, 3, { range: 4, loop: true }),
  'fluor': S('amb', 'personal', -18, 3, 3, { range: 5, loop: true }),
  // bells and pen
  'bell': S('sfx', 'common', 0, 0, .81, { early: true }),
  'check-a': S('sfx', 'both', -4, 0, .62),
  'check-b': S('sfx', 'both', -4, 0, .73),
  // air and music
  'school': S('amb', 'common', -12, 3, 8, { loop: true, early: true }),
  'wind': S('amb', 'personal', -12, 3, 8, { range: 7, loop: true }),
  'crickets': S('amb', 'both', -18, 3, 8.95, { loop: true }),
  'wait': S('music', 'common', -10, 3, 10, { loop: true, early: true }),
  'night': S('music', 'common', -10, 3, 11.71),
  'home': S('music', 'common', -10, 3, 15),
} satisfies Record<string, SampleDef>;

export type SampleName = keyof typeof SAMPLES;
export const SAMPLE_NAMES = Object.keys(SAMPLES) as SampleName[];
export const dbToGain = (db: number) => 10 ** (db / 20);
