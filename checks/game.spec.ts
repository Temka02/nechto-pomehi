import { test, expect, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { cards, categories, participantLabel, durations, topics } from '../src/game.ts';

const menu = (page: Page) => page.getByRole('button', { name: 'Колода и настройки партии' });
const reroll = (page: Page) => page.getByRole('button', { name: 'Заменить' });
const title = (page: Page) => page.locator('h1');

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
}

test('главный экран, выбор тем, отмена и доступность с клавиатуры', async ({ page, browserName }) => {
  const urls: string[] = [];
  page.on('request', req => urls.push(req.url()));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(await page.locator('button:visible').allTextContents()).toEqual(['Колода','Заменить','Новая карта']);
  const initial = await title(page).innerText();
  await expect(page.locator('#instruction')).toHaveText(cards.find(c => c.title === initial)!.text);
  await expect(page.locator('audio,video')).toHaveCount(0);
  await accessible(page);
  // В WebKit на macOS Tab по умолчанию пропускает кнопки.
  if (browserName === 'webkit') await menu(page).focus();
  else await page.keyboard.press('Tab');
  await expect(menu(page)).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(6);
  await accessible(page);
  for (const box of await dialog.getByRole('checkbox').all()) await box.uncheck();
  await expect(page.getByRole('button', { name: 'Выберите хотя бы одну тему' })).toBeDisabled();
  await page.getByLabel('Счётчик ходов').selectOption('round');
  await expect(page.getByLabel('Игроки').locator('option')).toHaveText(['7','8','9','10','11','12']);
  await page.getByLabel('Игроки').selectOption('12');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(menu(page)).toBeFocused();
  await expect(title(page)).toHaveText(initial);
  await menu(page).click();
  await expect(page.getByLabel('Счётчик ходов')).toHaveValue('0');
  await expect(page.getByRole('button', { name: 'Новая партия · 180 карт' })).toBeEnabled();
  expect(urls.filter(url => url.includes('firebase') || url.includes('googleapis'))).toEqual([]);
});

test('замена не тратит ход, двойное нажатие, счётчик и исчерпание одной темы', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await menu(page).click();
  for (const key of topics.filter(k => k !== 'channel')) {
    await page.locator('input[value="' + key + '"]').uncheck();
  }
  await page.getByLabel('Счётчик ходов').selectOption('round');
  await page.getByLabel('Игроки').selectOption('7');
  await page.getByRole('button', { name: 'Новая партия · 30 карт' }).click();
  const original = await title(page).innerText();
  const seen = new Set([original]);
  const plus = page.getByRole('button', { name: 'Засчитать ход' });
  const minus = page.getByRole('button', { name: 'Отменить ход' });
  await expect(minus).toBeDisabled();
  await plus.click();
  await plus.click();
  await minus.click();
  await reroll(page).dblclick();
  await expect(page.getByText('Ходы 1 / 7')).toBeVisible();
  await expect(title(page)).not.toHaveText(original);
  seen.add(await title(page).innerText());
  await menu(page).click();
  await expect(page.getByText(/В запасе 28 карт/)).toBeVisible();
  await page.getByRole('button', { name: 'Закрыть' }).click();
  for (let i=0; i<6; i++) await plus.click();
  await expect(plus).toBeDisabled();
  await expect(page.getByText('Пора сменить карту')).toBeVisible();
  await minus.click();
  await expect(page.getByText('Ходы 6 / 7')).toBeVisible();
  for (let i=2; i<30; i++) {
    await page.waitForTimeout(360);
    await page.getByRole('button', { name: 'Новая карта' }).click();
    await expect(page.getByText('Ходы 0 / 7')).toBeVisible();
    await expect(page.locator('.topic')).toHaveText(categories.channel);
    seen.add(await title(page).innerText());
  }
  expect(seen.size).toBe(30);
  await expect(page.getByText('Все задания показаны')).toBeVisible();
  await expect(reroll(page)).toBeDisabled();
  await page.waitForTimeout(360);
  await page.getByRole('button', { name: 'Новая партия' }).click();
  await page.getByRole('button', { name: 'Новая партия · 30 карт' }).click();
  await expect(reroll(page)).toBeEnabled();
  await expect(page.getByText('Все задания показаны')).toHaveCount(0);
});

test('все шесть тем, лёгкое движение и системный режим уменьшения движения', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const animations = new Set<string>();
  for (const key of topics) {
    await menu(page).click();
    for (const k of topics) await page.locator('input[value="' + k + '"]').setChecked(k === key);
    await page.getByRole('button', { name: 'Новая партия · 30 карт' }).click();
    await expect(page.locator('.topic')).toHaveText(categories[key]);
    await expect(page.locator('.plate img')).toHaveAttribute('src', '/specimens/' + key + '.png');
    const names = await page.evaluate(async () => {
      const img = document.querySelector<HTMLImageElement>('.plate img')!;
      await img.decode();
      return document.getAnimations().map(anim => (anim as CSSAnimation).animationName);
    });
    expect(names.length).toBeGreaterThan(0);
    animations.add(names[0]);
    await menu(page).click();
    expect(await page.evaluate(() => document.getAnimations().every(a => a.playState === 'paused'))).toBe(true);
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
  expect(animations.size).toBe(6);
});

test('проверка размеров всех 180 заданий на телефонах, планшетах и компьютерах', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const content = cards.map(c => ({ ...c, label: categories[c.category], people: participantLabel(c), time: durations[c.duration] }));
  const screens = [[320,568],[360,740],[375,667],[382,720],[390,844],[412,915],[768,1024],
    [851,720],[900,768],[1024,768],[1280,720],[1440,900],[568,320],[844,390]];
  for (const counter of [false, true]) {
    if (counter) {
      await menu(page).click();
      await page.getByLabel('Счётчик ходов').selectOption('round');
      await page.getByLabel('Игроки').selectOption('12');
      await page.getByRole('button', { name: /Новая партия/ }).click();
    }
    for (const [width, height] of screens) {
      await page.setViewportSize({ width, height });
      // Переставляем только текст, сохраняя настоящую разметку и стили игровой страницы.
      const failures = await page.evaluate(values => {
        const overflow = [];
        const el = (s: string) => document.querySelector<HTMLElement>(s)!;
        const fields = ['h1','#instruction','#next','#reroll','.topic','.brand'].map(el);
        for (const c of values) {
          el('h1').textContent = c.title;
          el('#instruction').textContent = c.text;
          el('.topic').lastChild!.nodeValue = c.label;
          el('.tags span').lastChild!.nodeValue = c.people;
          el('.tags span:last-child').lastChild!.nodeValue = c.time;
          if (el('#next').getBoundingClientRect().bottom > innerHeight + 1 ||
            document.documentElement.scrollWidth > innerWidth ||
            fields.some(f => f.scrollWidth > f.clientWidth + 1)) overflow.push(c.id);
        }
        return overflow;
      }, content);
      expect(failures, width + '×' + height + ', счётчик ' + counter).toEqual([]);
    }
  }
});

test('неверная ссылка не запускает партию автоматически', async ({ page }) => {
  await page.goto('/#room=bad');
  await expect(page.getByText(/Неверная ссылка/)).toBeVisible();
  await expect(page.locator('button')).toHaveCount(0);
  await page.getByRole('link', { name: 'Своя партия' }).click();
  await expect(reroll(page)).toBeEnabled();
});
