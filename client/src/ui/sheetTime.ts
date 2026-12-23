// B6 result sheet timing (finale.ts), also needed by whoever plays the B7 tune in step with it (audio/scenes.ts endingMusic): how long after the
// server's 'end' the epilogue begins for a team that is already out. The names on the sheet are the whole class, so every device gets the same number.
export const SHEET = { firstMs: 1400, stepMs: 330, lastMs: 900, holdMs: 4200 } as const;
export const epilogueAfterMs = (names: number): number => SHEET.firstMs + names * SHEET.stepMs + SHEET.lastMs + SHEET.holdMs;
