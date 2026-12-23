// Sound table (docs/SOUND.md, docs/SOUND_ASSETS.md). One row per file in client/public/audio/<name>.mp3.
//   bus   sfx = one-shots, music = the one music slot, amb = looped air (ducked together with the music), chase = the chase tune (over the ducked music)
//   ch    who may hear it (SOUND.md "who hears what"):
//           personal  student device that is on (own actions, nearby things)
//           common    every student device that is not muted (synced copy; music/air 5 dB lower on student devices) + teacher screen when its speaker is on
//           both      teacher screen and every student device that is not muted (results, pen)
//   db    level against the chaser's heel (0 dB): own action -4, nearby object -8, room air -12, far air -18.
//         Music files are mastered at -21 LUFS (three softer, noted below); T5-85 levels: title -4, day -7, night -8..-12 (always under the
//         shoes), last five minutes -9.5, chase -6, office -6, after escaping -9, ending -4.5. The output stage adds about +7.5 dB at volume 0.8
//   pri   0 must-hear .. 3 background (voice limit 12, two slots always kept for P0)
//   range metres of the last audible distance for sounds placed in the world; omit = always at full level
//   sec   length of the file (for the sound-test page and loop offsets); loop = baked cross-faded loop
//   lead  music: the file has this many extra seconds of the loop in front and behind (engine.loopPoints); sec is the loop itself
//   dip   music and air step back for a moment under it (bells, the drum, jingles)
export type Bus = 'sfx' | 'music' | 'amb' | 'chase';
export type Channel = 'personal' | 'common' | 'both';
export interface SampleDef { bus: Bus; ch: Channel; db: number; pri: 0 | 1 | 2 | 3; range?: number; loop?: boolean; sec: number; early?: boolean; lead?: number; dip?: boolean }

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
  'breath': S('sfx', 'personal', -8, 2, 1.04),
  'lantern': S('sfx', 'personal', -4, 1, .48, { range: 7 }),
  // doors, switches, furniture, objects
  'slide': S('sfx', 'personal', -8, 2, 1.41, { range: 4 }),
  'rail': S('sfx', 'personal', -4, 1, .9, { range: 10 }),
  'slam': S('sfx', 'personal', -4, 1, .52, { range: 10 }),
  'switch-on': S('sfx', 'personal', -4, 1, .245, { range: 5 }),
  'switch-off': S('sfx', 'personal', -4, 1, .287, { range: 5, early: true }),
  'tap': S('sfx', 'personal', -4, 1, 4, { range: 8, loop: true }),
  'locker-open': S('sfx', 'personal', -8, 2, .63, { range: 4 }),
  'locker-close': S('sfx', 'personal', -8, 2, .94, { range: 4 }),
  'fabric': S('sfx', 'personal', -8, 2, 1.28, { early: true }),
  'chalk-hit': S('sfx', 'personal', -4, 1, .75, { range: 8 }),
  'chalk-mark': S('sfx', 'personal', -8, 2, .69, { range: 3 }),
  'snack': S('sfx', 'personal', -8, 2, .87),
  'drink': S('sfx', 'personal', -8, 2, 1.8),
  'piano-g': S('sfx', 'personal', -4, 1, 2.56, { range: 12 }),
  'xylo': S('sfx', 'personal', -4, 1, .46, { range: 12 }),
  'drum': S('sfx', 'personal', 0, 0, .35, { range: 20, dip: true }),
  'ding': S('sfx', 'personal', 0, 0, .69, { range: 20, dip: true }),
  'paper': S('sfx', 'personal', -8, 2, 1.4, { early: true }),
  'key': S('sfx', 'both', -4, 1, .39),
  'mug': S('sfx', 'personal', -4, 1, .56),
  // T3-40b (H-28, CC0): own-action one-shots. chalk-throw, dial-tick-1..3, lock-open and wipe wait for the stage-4 signals (sound-test page only)
  'door-locked': S('sfx', 'personal', -4, 1, .5, { range: 4 }),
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
  // T5-85: jingles (pizzicato strings, Kenney, CC0) and the puzzle devices' own sounds (Kenney CC0; beeps and the drop are made here)
  'solve': S('sfx', 'personal', -3, 1, .858, { dip: true }),
  'found': S('sfx', 'personal', -6, 2, .418),
  'freed': S('sfx', 'personal', -4, 1, .748, { dip: true }),
  'piece': S('sfx', 'both', -2, 0, 1.178, { dip: true }),
  'card-pick': S('sfx', 'personal', -5, 2, .221),
  'card-put': S('sfx', 'personal', -4, 2, .178),
  'safe-open': S('sfx', 'personal', -3, 1, 1.011),
  'beep': S('sfx', 'personal', -9, 2, .085),
  'beep-ok': S('sfx', 'personal', -8, 1, .31),
  'beep-no': S('sfx', 'personal', -7, 1, .345),
  'drop': S('sfx', 'personal', -5, 2, .24),
  // bells and pen
  'bell': S('sfx', 'common', 0, 0, .81, { early: true, dip: true }),
  'check-a': S('sfx', 'both', -4, 0, .62),
  'check-b': S('sfx', 'both', -4, 0, .73),
  // air and music
  'school': S('amb', 'common', -12, 3, 8, { loop: true, early: true }),
  'wind': S('amb', 'personal', -12, 3, 8, { range: 7, loop: true }),
  'crickets': S('amb', 'both', -18, 3, 8.95, { loop: true }),
  // T5-85 music (Komiku, CC0 — docs/LICENSES.md): the title tune comes back in act 2, the day tune at the very end
  'bgm-title': S('music', 'common', -4, 3, 75.4286, { loop: true, lead: .1 }),
  'bgm-day': S('music', 'common', -7, 3, 18.6),
  'bgm-night1': S('music', 'common', -8, 3, 101.4808, { loop: true, lead: .1 }),
  'bgm-night2': S('music', 'common', -11, 3, 136, { loop: true, lead: .1 }),
  'bgm-night3': S('music', 'common', -12, 3, 76.8, { loop: true, lead: .1 }),
  'bgm-last5': S('music', 'common', -9.5, 3, 75, { loop: true, lead: .1 }),
  'bgm-chase': S('chase', 'personal', -6, 3, 36, { loop: true, lead: .1 }),
  'bgm-office': S('music', 'personal', -6, 3, 79.0588, { loop: true, lead: .1 }),
  'bgm-away': S('music', 'common', -9, 3, 140.3077, { loop: true, lead: .1 }),
  'bgm-ending': S('music', 'common', -4.5, 3, 74.6667, { loop: true, lead: .1 }),
} satisfies Record<string, SampleDef>;

export type SampleName = keyof typeof SAMPLES;
export const SAMPLE_NAMES = Object.keys(SAMPLES) as SampleName[];
export const isMusic = (name: SampleName): boolean => SAMPLES[name].bus === 'music' || SAMPLES[name].bus === 'chase';
export const dbToGain = (db: number) => 10 ** (db / 20);
