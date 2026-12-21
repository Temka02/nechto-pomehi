import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { expect, test, type Page } from '@playwright/test';
import { parseLink } from '../src/room.ts';

const deck = (p: Page) => p.getByRole('button', { name: 'Колода и настройки партии' });
const close = (p: Page) => p.getByRole('button', { name: 'Закрыть' });
const title = (p: Page) => p.locator('h1');

async function scan(page: Page) {
  const qr = page.locator('.invite > svg');
  await expect(qr).toBeVisible({ timeout: 20_000 });
  // Сканируем видимые пиксели экрана вместе с возможными перекрытиями.
  const image = PNG.sync.read(await qr.screenshot());
  const link = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
  expect(link).toBeTruthy();
  const url = new URL(link!);
  expect(url.origin).toBe(new URL(page.url()).origin);
  expect(parseLink(url.hash)).toBeTruthy();
  return url.href;
}

async function invite(page: Page) {
  await deck(page).click();
  await page.getByRole('button', { name: 'Подключить зрителей' }).click();
  const link = await scan(page);
  await close(page).click();
  return link;
}

async function stop(page: Page) {
  await deck(page).click();
  await page.getByRole('button', { name: 'Показ для игроков' }).click();
  await page.getByRole('button', { name: 'Завершить показ' }).click();
  await close(page).click();
}

test('сканирование QR-кода, вход в середине партии, замена, счётчик и завершение', async ({ browser, page }) => {
  await page.goto('/');
  await deck(page).click();
  await page.getByLabel('Счётчик ходов').selectOption('3');
  await page.getByRole('button', { name: /Новая партия/ }).click();
  await page.getByRole('button', { name: 'Засчитать ход' }).click();
  const link = await invite(page);
  const viewer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await viewer.goto(link);
  await expect(title(viewer)).toHaveText(await title(page).innerText());
  await expect(viewer.locator('button')).toHaveCount(0);
  await expect(viewer.getByText('Ходы 1 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Заменить' }).click();
  await expect(title(viewer)).toHaveText(await title(page).innerText());
  await expect(viewer.getByText('Ходы 1 / 3')).toBeVisible();
  await expect(viewer.getByText(/Задание № 1/)).toBeVisible();
  await page.getByRole('button', { name: 'Засчитать ход' }).click();
  await page.getByRole('button', { name: 'Засчитать ход' }).click();
  await expect(viewer.getByText('Пора сменить карту')).toBeVisible();
  await page.waitForTimeout(360);
  await page.getByRole('button', { name: 'Новая карта' }).click();
  await expect(viewer.getByText(/Задание № 2/)).toBeVisible();
  await viewer.reload();
  await expect(viewer.getByText('Ходы 0 / 3')).toBeVisible();
  await expect(title(viewer)).toHaveText(await title(page).innerText());
  await stop(page);
  await expect(viewer.getByText(/Показ остановлен/)).toBeVisible();
  await viewer.close();
});

test('новая партия закрывает старую ссылку, новая ссылка выдаётся отдельно', async ({ browser, page }) => {
  await page.goto('/');
  const first = await invite(page);
  const viewer = await browser.newPage();
  await viewer.goto(first);
  await expect(title(viewer)).toHaveText(await title(page).innerText());
  await deck(page).click();
  await expect(page.getByText(/Новая партия завершит показ/)).toBeVisible();
  await page.getByRole('button', { name: /Новая партия/ }).click();
  await expect(viewer.getByText(/Показ остановлен/)).toBeVisible();
  const next = await invite(page);
  expect(next).not.toEqual(first);
  await viewer.reload();
  await expect(viewer.getByText(/Показ остановлен/)).toBeVisible();
  await viewer.goto(next);
  await expect(title(viewer)).toHaveText(await title(page).innerText());
  await page.close();
  await expect(viewer.getByText(/Показ остановлен/)).toBeVisible({ timeout: 20_000 });
  await viewer.close();
});

test('без доступа к буферу обмена ссылку можно выделить вручную', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  const link = await invite(page);
  await deck(page).click();
  await page.getByRole('button', { name: 'Показ для игроков' }).click();
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByLabel('Ссылка для зрителей')).toHaveValue(link);
  await close(page).click();
  await stop(page);
});

test('две независимые партии и полный стол из 12 браузеров', async ({ browser, page }) => {
  test.setTimeout(110_000);
  await page.goto('/');
  const otherHost = await browser.newPage();
  await otherHost.goto(page.url());
  const link = await invite(page);
  const otherLink = await invite(otherHost);
  expect(otherLink).not.toBe(link);
  const otherGuest = await browser.newPage();
  const otherTitle = await title(otherHost).innerText();
  await otherGuest.goto(otherLink);
  await expect(title(otherGuest)).toHaveText(otherTitle);
  const guests: Page[] = [];
  try {
    for (let n = 0; n < 11; n++) {
      const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
      guests.push(guest);
      await guest.goto(link);
    }
    const before = await title(page).innerText();
    await Promise.all(guests.map(g => expect(title(g)).toHaveText(before)));
    await page.getByRole('button', { name: 'Новая карта' }).click();
    const after = await title(page).innerText();
    expect(after).not.toBe(before);
    await Promise.all(guests.map(g => expect(title(g)).toHaveText(after)));
    await expect(title(otherGuest)).toHaveText(otherTitle);
    await stop(page);
    await Promise.all(guests.map(g => expect(g.getByText(/Показ остановлен/)).toBeVisible()));
    await expect(title(otherGuest)).toHaveText(otherTitle);
  } finally {
    await Promise.all([...guests, otherGuest, otherHost].map(g => g.close()));
  }
});

test('восстановление соединения зрителя и ведущего возвращает последнее задание', async ({ page, browser }) => {
  await page.goto('/');
  const link = await invite(page);
  const guest = await browser.newPage();
  await guest.goto(link);
  await expect(title(guest)).toHaveText(await title(page).innerText());
  await guest.context().setOffline(true);
  await expect(guest.getByText(/Нет связи/)).toBeVisible();
  await page.getByRole('button', { name: 'Новая карта' }).click();
  await guest.context().setOffline(false);
  await expect(title(guest)).toHaveText(await title(page).innerText());
  await page.context().setOffline(true);
  await expect(page.getByText(/Нет связи/)).toBeVisible();
  await page.waitForTimeout(360);
  await page.getByRole('button', { name: 'Заменить' }).click();
  await page.waitForTimeout(360);
  await page.getByRole('button', { name: 'Новая карта' }).click();
  await page.context().setOffline(false);
  await expect(title(guest)).toHaveText(await title(page).innerText(), { timeout: 20_000 });
  await expect(guest.getByText(/Задание № 3/)).toBeVisible();
  await stop(page);
  await guest.close();
});

test.describe('телефон с сенсорным экраном', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  test('QR-код при повороте экрана, ссылка для друга и смена карты по касанию', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => { document.body.dataset.copied = value; } },
    }));
    await page.goto('/');
    const initial = await title(page).innerText();
    await deck(page).tap();
    await page.getByRole('button', { name: 'Подключить зрителей' }).tap();
    const link = await scan(page);
    for (const [width, height] of [[568,320],[844,390],[390,844],[320,568]]) {
      await page.setViewportSize({ width, height });
      const qr = page.locator('.invite > svg');
      await expect(qr).toBeInViewport({ ratio: 1 });
      expect(await scan(page)).toBe(link);
      const box = await qr.boundingBox();
      const text = await page.locator('.invite p').boundingBox();
      expect(box!.y + box!.height <= text!.y + 1 || box!.x + box!.width <= text!.x + 1).toBe(true);
    }
    await page.getByRole('button', { name: 'Скопировать ссылку' }).tap();
    await expect(page.getByRole('button', { name: 'Ссылка скопирована' })).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-copied', link);
    await close(page).tap();
    await page.getByRole('button', { name: 'Новая карта' }).tap();
    await expect(title(page)).not.toHaveText(initial);
    await stop(page);
  });
});
