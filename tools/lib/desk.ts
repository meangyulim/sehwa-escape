// The teacher's desk of a free class (T5-143) for the tools: every waiting room starts together, every game ends together.
import type { Page } from 'playwright';

/** entering the desk opens nothing (T5-146): the button does, and asks for the class's name */
export async function openClass(teacher: Page, name = ''): Promise<void> {
  await teacher.locator('.open-class').click();
  if (name) await teacher.fill('#class-name', name);
  await teacher.locator('.class-form .key.ink').click();
  await teacher.locator('.class-shut').waitFor({ state: 'hidden' });
}
export const startAll = (teacher: Page) => teacher.locator('.start-all').click();
/** '수업 닫기' asks once more */
export async function endAll(teacher: Page): Promise<void> {
  await teacher.locator('.finish').click();
  await teacher.locator('dialog[open] .key.ink').click();
}
