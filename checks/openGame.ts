import type { Page } from '@playwright/test';

export async function openGame(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Создать игру' }).click();
  await page.getByRole('button', { name: 'Начать игру · 180 карт' }).click();
  await page.locator('#next').waitFor();
}
