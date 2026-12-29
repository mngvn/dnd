import { expect, test, type Browser, type Page } from '@playwright/test';

/** Fail on anything the browser complains about, and on sideways scrolling. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  return problems;
}

async function fits(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function enter(page: Page, name: string, button = 'Pull up a chair'): Promise<void> {
  await page.getByLabel('What should the others call you?').fill(name);
  await page.getByRole('button', { name: button }).click();
}

async function createAdventure(page: Page, name: string): Promise<void> {
  await page.getByRole('link', { name: 'Start a campaign' }).click();
  await page.getByLabel('Campaign name').fill(name);
  await page.getByText('The Bell of Hollowmere').click();
  await fits(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
}

async function pickHero(page: Page, job: RegExp): Promise<void> {
  await page.getByRole('button', { name: 'Create your hero' }).click();
  await page.getByRole('button', { name: job }).click();
  await page.getByRole('button', { name: /^Play / }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

const suggestions = (page: Page) => page.locator('main button.choice');

async function takeTurn(page: Page): Promise<void> {
  const next = page
    .getByRole('button', { name: /^Attack/ })
    .or(page.getByRole('button', { name: 'End turn' }));
  if (!(await next.first().isVisible())) return;
  const attack = page.getByRole('button', { name: /^Attack/ }).first();
  if (await attack.isEnabled({ timeout: 300 }).catch(() => false)) {
    await attack.click({ timeout: 2_000 }).catch(() => undefined);
    return;
  }
  // Nobody in reach: walk to the open tile nearest an enemy, or give up the turn.
  const goal = await page.evaluate(() => {
    const at = (el: Element) => {
      const box = el.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const foes = [...document.querySelectorAll('[data-token^="foe"]:not(.opacity-25)')].map(at);
    const me = document.querySelector('[data-token]:not([data-token^="foe"])');
    if (!me || foes.length === 0) return null;
    const near = (p: { x: number; y: number }) =>
      Math.min(...foes.map((f) => Math.hypot(f.x - p.x, f.y - p.y)));
    const here = near(at(me));
    const best = [...document.querySelectorAll('[data-open]')]
      .map((el) => ({ tile: el.getAttribute('data-tile'), d: near(at(el)) }))
      .sort((a, b) => a.d - b.d)[0];
    return best && best.d < here - 5 ? best.tile : null;
  });
  if (goal) {
    await page
      .locator(`[data-tile="${goal}"]`)
      .click({ timeout: 2_000 })
      .catch(() => undefined);
    await page.waitForTimeout(150);
    if (await attack.isVisible()) return;
  }
  await page
    .getByRole('button', { name: 'End turn' })
    .click({ timeout: 2_000 })
    .catch(() => undefined);
}

test('a guest plays the adventure into a battle and out the other side', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await fits(page);
  await enter(page, 'Robin');
  await createAdventure(page, 'The Long Night');
  await pickHero(page, /Fighter/);
  await fits(page);
  await page.getByRole('button', { name: 'Begin the story' }).click();
  await expect(page.getByText('Mist lies over the village of Hollowmere')).toBeVisible();
  await fits(page);

  const map = page.getByRole('application');
  const box = page.getByLabel('What do you do?');
  for (let i = 0; i < 15 && !(await map.isVisible()); i++) {
    await expect(box.or(map).first()).toBeVisible({ timeout: 10_000 });
    if (await map.isVisible()) break;
    const count = await suggestions(page).count();
    await suggestions(page)
      .nth(i % count)
      .click();
    await page.getByRole('button', { name: 'Act', exact: true }).click();
    await expect(page.getByRole('status')).toBeHidden({ timeout: 10_000 });
    await page.waitForTimeout(100);
  }
  await expect(map).toBeVisible();
  await fits(page);

  await expect(async () => {
    if (await map.isVisible()) await takeTurn(page);
    expect(await map.isVisible()).toBe(false);
  }).toPass({ intervals: [50], timeout: 60_000 });
  await expect(page.getByText(/Each hero earns|The party is overcome/).first()).toBeVisible();
  expect(problems).toEqual([]);
});

async function secondPlayer(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

test('two friends share a round, chat and see each other live', async ({ page, browser }) => {
  await page.goto('/');
  await enter(page, 'Ash');
  await createAdventure(page, 'Shared Story');
  await pickHero(page, /Cleric/);
  const code = await page.locator('strong.text-xl').innerText();

  const friend = await secondPlayer(browser);
  await friend.goto(`/join/${code}`);
  await enter(friend, 'Kit', 'Take your seat');
  await friend.getByRole('button', { name: 'Join the campaign' }).click();
  await pickHero(friend, /Rogue/);
  await expect(friend.getByText('Waiting for the host to begin')).toBeVisible();
  await expect(page.getByText(/played by Kit/)).toBeVisible();

  await page.getByRole('button', { name: 'Begin the story' }).click();
  await expect(friend.getByText('Mist lies over the village')).toBeVisible();

  await suggestions(page).first().click();
  await page.getByRole('button', { name: 'Act', exact: true }).click();
  await expect(page.getByText('You will:')).toBeVisible();
  await expect(friend.getByText('Ready')).toBeVisible();

  await friend.getByLabel('What do you do?').fill('I follow quietly behind');
  await friend.getByRole('button', { name: 'Act', exact: true }).click();
  await expect(page.getByText('I follow quietly behind')).toBeVisible();

  await friend.getByRole('button', { name: 'Table', exact: true }).click();
  await friend.getByLabel('Message to the table').fill('snacks?');
  await friend.getByRole('button', { name: 'Send' }).click();
  await page.getByRole('button', { name: 'Table', exact: true }).last().click();
  await expect(page.getByText('snacks?')).toBeVisible();
});

test('strangers cannot open a campaign they were not invited to', async ({ page, browser }) => {
  await page.goto('/');
  await enter(page, 'Host');
  await createAdventure(page, 'Private');
  await expect(page.getByRole('button', { name: 'Create your hero' })).toBeVisible();
  const url = page.url();

  const stranger = await secondPlayer(browser);
  await stranger.goto('/');
  await enter(stranger, 'Stranger');
  await expect(stranger.getByRole('heading', { name: 'No stories yet' })).toBeVisible();
  await stranger.goto(url);
  await expect(stranger.getByRole('heading', { name: 'The path ends here' })).toBeVisible();
});
