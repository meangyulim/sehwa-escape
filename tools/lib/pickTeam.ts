// The waiting screen (T5-105): an empty place opens a paper to make a room, an existing room is entered at once.
import type { Page } from 'playwright';

/** Enter room n (1..6), making it with its default name when nobody has. */
export async function pickTeam(page: Page, n: number): Promise<void> {
  const card = page.locator('.wait2d .board > *').nth(n - 1);
  await card.click();
  const ok = page.locator('.room-form .key');
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await page.locator(`.wait2d .board > [aria-pressed="true"]`).waitFor({ timeout: 5000 });
}
