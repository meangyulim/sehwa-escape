// The waiting screen (T5-105, T5-143): an existing room is entered at once, '방 만들기' opens a paper to make the next one.
import type { Page } from 'playwright';

/** Enter room n, making it with its default name when nobody has. In a free class a new room gets the lowest free number, so make them in order. */
export async function pickTeam(page: Page, n: number): Promise<void> {
  const there = page.locator(`.wait2d .board > [data-slot="${n}"]`);
  await (await there.count() ? there : page.locator('.wait2d .board > [data-make]')).first().click();
  const ok = page.locator('.room-form .key');
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await page.locator('.wait2d .board > [aria-pressed="true"]').waitFor({ timeout: 5000 });
}
