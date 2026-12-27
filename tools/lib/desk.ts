// The teacher's desk of a free class (T5-143) for the tools: every waiting room starts together, every game ends together.
import type { Page } from 'playwright';

export const startAll = (teacher: Page) => teacher.locator('.start-all').click();
/** '모두 마치기' asks once more */
export async function endAll(teacher: Page): Promise<void> {
  await teacher.locator('.finish').click();
  await teacher.locator('dialog[open] .key.ink').click();
}
