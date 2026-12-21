import { openGame } from './openGame.ts';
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
  await openGame(page);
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
  await openGame(page);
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
  await openGame(page);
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
  await openGame(page);
  const otherHost = await browser.newPage();
  await openGame(otherHost);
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
  await openGame(page);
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
    await openGame(page);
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

test('ведущий и гости обновляются вместе, QR-код и права сохраняются', async ({ browser, page }) => {
  await page.goto('/');
  await page.getByText('Создать игру').click();
  await page.getByLabel('Счётчик ходов').selectOption('round');
  await page.getByLabel('Игроки').selectOption('12');
  await page.getByText('Начать игру · 180 карт').click();
  const link = await invite(page);
  const viewer = await browser.newPage();
  const observer = await browser.newPage();
  try {
    await Promise.all([viewer.goto(link), observer.goto(link)]);
    const first = await title(page).innerText();
    await expect(title(viewer)).toHaveText(first);
    await expect(title(observer)).toHaveText(first);
    await page.getByRole('button', { name: 'Новая карта' }).click();
    await page.getByRole('button', { name: 'Засчитать ход' }).click();
    await page.waitForTimeout(360);
    await page.getByRole('button', { name: 'Заменить' }).click();
    const card = await title(page).innerText();
    await expect(title(observer)).toHaveText(card);
    await observer.evaluate(() => {
      new MutationObserver(() => {
        if (document.body.textContent?.includes('Показ остановлен')) document.body.dataset.closed = 'yes';
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    for (let i = 0; i < 2; i++) {
      await Promise.all([page.reload(), viewer.reload()]);
      await expect(page.getByLabel('Идёт показ')).toBeVisible({ timeout: 20_000 });
      await expect(title(page)).toHaveText(card);
      await expect(page.getByText('Ходы 1 / 12')).toBeVisible();
      for (const guest of [viewer, observer]) {
        await expect(title(guest)).toHaveText(card);
        await expect(guest.getByText('Ходы 1 / 12')).toBeVisible();
        await expect(guest.locator('.viewing')).toContainText('Задание № 2');
        await expect(guest.locator('button, video')).toHaveCount(0);
        expect(guest.url()).toBe(link);
      }
    }
    await deck(page).click();
    await expect(page.getByText(/В запасе 177 карт/)).toBeVisible();
    await page.getByRole('button', { name: 'Показ для игроков' }).click();
    expect(await scan(page)).toBe(link);
    await close(page).click();
    await viewer.goto('about:blank');
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(360);
      await page.getByRole('button', { name: 'Новая карта' }).click();
    }
    await viewer.goto(link);
    await viewer.reload();
    for (const guest of [viewer, observer]) {
      await expect(title(guest)).toHaveText(await title(page).innerText());
      await expect(guest.locator('.viewing')).toContainText('Задание № 4');
    }
    await expect(observer.locator('body')).not.toHaveAttribute('data-closed', 'yes');
    await stop(page);
    await page.reload();
    await viewer.reload();
    await expect(viewer.getByText(/Показ остановлен/)).toBeVisible();
    await expect(page.getByLabel('Идёт показ')).toHaveCount(0);
    await expect(page.getByText('Ходы 0 / 12')).toBeVisible();
  } finally {
    await Promise.all([viewer.close(), observer.close()]);
  }
});

test('без доступа к камере можно вставить ссылку, чужая ссылка не открывается', async ({ page, browser }) => {
  await openGame(page);
  const link = await invite(page);
  const guest = await browser.newPage({ viewport: { width: 320, height: 568 } });
  try {
    await guest.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: async () => { throw new DOMException('Запрещено', 'NotAllowedError'); } },
    }));
    await guest.goto('/');
    await guest.getByText('Подключиться к игре').click();
    await expect(guest.getByText(/Нет доступа к камере/)).toBeVisible();
    const input = guest.getByLabel('Ссылка на игру');
    await input.fill('https://example.org/' + new URL(link).hash);
    await guest.getByRole('button', { name: 'Подключиться', exact: true }).click();
    await expect(guest.getByRole('alert')).toHaveText('Проверьте ссылку на игру.');
    expect(new URL(guest.url()).hash).toBe('');
    await input.fill(link);
    await input.press('Enter');
    await expect(title(guest)).toHaveText(await title(page).innerText());
    await guest.reload();
    await expect(title(guest)).toHaveText(await title(page).innerText());
    await expect(guest.locator('button, video')).toHaveCount(0);
    await guest.getByRole('link', { name: 'В меню' }).click();
    await expect(guest.getByText('Подключиться к игре')).toBeVisible();
    await stop(page);
  } finally {
    await guest.close();
  }
});

// Реальный видеопоток из canvas вместо камеры устройства. Сканер получает пиксели QR-кода ведущего.
async function camera(guest: Page, png: Buffer) {
  return guest.evaluateHandle(async (png: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    const context = canvas.getContext('2d')!;
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const stream = canvas.captureStream(10);
    const track = stream.getVideoTracks()[0];
    const timer = setInterval(() => {
      if (track.readyState === 'ended') return clearInterval(timer);
      context.fillStyle = '#303838';
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (document.body.dataset.showCode) context.drawImage(image, 200, 100, 400, 400);
    }, 100);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async (constraints: MediaStreamConstraints) => {
          document.body.dataset.camera = JSON.stringify(constraints);
          return stream;
        },
      },
    });
    return track;
  }, png.toString('base64'));
}

test('сканер читает QR с видеопотока и выключает камеру после закрытия и входа', async ({ browser, page }) => {
  await openGame(page);
  await deck(page).click();
  await page.getByText('Подключить зрителей').click();
  const link = await scan(page);
  const png = await page.locator('.invite > svg').screenshot();
  await close(page).click();
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await guest.goto('/');
    const one = await camera(guest, png);
    await expect(guest.locator('body')).not.toHaveAttribute('data-camera');
    await guest.getByText('Подключиться к игре').click();
    await expect(guest.getByText(/Наведите камеру на QR-код/)).toBeVisible();
    await expect(guest.locator('body')).toHaveAttribute('data-camera', JSON.stringify({
      video: { facingMode: { ideal: 'environment' } }, audio: false,
    }));
    await expect(guest.locator('video')).toBeInViewport({ ratio: 1 });
    await close(guest).click();
    await expect.poll(() => one.evaluate(track => track.readyState)).toBe('ended');
    const hidden = await camera(guest, png);
    await guest.getByText('Подключиться к игре').click();
    await expect(guest.getByText(/Наведите камеру на QR-код/)).toBeVisible();
    await guest.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Reflect.deleteProperty(document, 'hidden');
    });
    await expect.poll(() => hidden.evaluate(track => track.readyState)).toBe('ended');
    await expect(guest.locator('video')).toHaveCount(0);
    const two = await camera(guest, png);
    await guest.getByText('Подключиться к игре').click();
    await guest.evaluate(() => { document.body.dataset.showCode = 'yes'; });
    await expect(title(guest)).toHaveText(await title(page).innerText());
    expect(guest.url()).toBe(link);
    expect(await two.evaluate(track => track.readyState)).toBe('ended');
    await guest.reload();
    await expect(title(guest)).toHaveText(await title(page).innerText());
    await expect(guest.locator('button, video')).toHaveCount(0);
    await page.getByRole('button', { name: 'Заменить' }).click();
    await expect(title(guest)).toHaveText(await title(page).innerText());
    await deck(page).click();
    await page.getByText('Выйти в меню').click();
    await page.getByText('Завершить игру').click();
    await expect(guest.getByText(/Показ остановлен/)).toBeVisible();
  } finally {
    await guest.close();
  }
});
