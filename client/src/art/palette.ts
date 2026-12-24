// 색의 원본. 학교 고유색은 docs/SPACES.md 공통 팔레트, 조명색은 docs/ART.md 3절.
// 원색은 바꾸지 않는다. 밤의 채도 감소는 surface.ts(NIGHT_DESAT)와 조명이 처리한다.
export const PAL = {
  wall: 0xefeae0,
  wainscot: 0xb98a5e,
  floorClass: 0xc9a777,
  floorCorr: 0xbdb8ae,
  desk: 0xa8c64a,
  deskTop: 0xe9e2cf,
  locker: 0xc8b08a,
  board: 0x2f5d4a,
  brick: 0xb4513e,
  stage: 0x1f8a78,
  night: 0x0e1626,
  nightHi: 0x1b2a4a,
  exitGlow: 0x46e08a,
  moon: 0x9db8ff,
  warm: 0xffc878,
  // 보조색 (SPACES에 없는 것: 금속·유리·천장 등 중립색만)
  ceiling: 0xe4e0d6,
  metal: 0x6b7078,
  metalDark: 0x3a3f47,
  frame: 0xd9d4c8,        // 창틀·문틀 (크림보다 살짝 회색)
  corrLocker: 0xc9c4b6,   // 복도 사물함 (베이지/회색)
  blind: 0xf2f0ea,
  doorWood: 0xa8825c,
  tile: 0xe6e8ea,
  carpet: 0x8e9196,       // 회색 카펫·무광 장판(자습실·에듀테크실, SPACES)
  // 교무실·교감실(T3-43, SPACES office '실제 모습')
  bronze: 0x4a3c30,       // 유리 칸막이 금속 프레임(짙은 청동)
  wallWhite: 0xf4f2ec,    // 교감실 흰 벽
  deskWhite: 0xf0efea,    // 교무실 흰 상판
  screenFab: 0x8ca6c2,    // 낮은 칸막이 천(청회색, T5-81 사진에 맞춰 조금 더 푸르게)
  trimWhite: 0xe8eaeb,    // 칸막이 흰 알루미늄 테두리·윗면
  combiBlind: 0xe6dcc6,   // 크림 콤비 블라인드
} as const;

export const TEAM_COLORS = [0xe0463c, 0xf08a2c, 0xf2c94c, 0x3fae5a, 0x3a78d8, 0x8a58c8, 0x1d9c9c, 0xe86a9a, 0x8a5a3c, 0x5f7086] as const;
