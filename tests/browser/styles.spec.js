import { test, expect } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 1100 }, { width: 390, height: 844 }]) {
  test(`preserves dashboard styling at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
    // Freeze only this visual fixture; file-browser integration tests use real files.
    await page.route('**/api/files**', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/files' && route.request().method() === 'GET') {
        return route.fulfill({ json: {path:'/', root:'~', entries:[], truncated:false} });
      }
      return route.continue();
    });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('region', {name:'To-Dos app'}).getByText('A little space to clear your head.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your day, at a glance.' })).toBeVisible();
    await expect(page.getByRole('region', {name:'File Browser app'}).getByRole('heading', {name:'File Browser', exact:true})).toBeVisible();
    await expect(page.getByRole('region', {name:'File Browser app'}).getByText('This folder is empty.', {exact:true})).toBeVisible();
    await expect(page.getByRole('region', { name: 'Weather and clothing app' })).toHaveCSS('background-color', 'rgb(25, 26, 28)');
    await expect(page.getByRole('button', { name: 'Find city' })).toHaveCSS('background-color', 'rgb(255, 138, 76)');
    await expect(page).toHaveScreenshot(`dashboard-${viewport.width}.png`, { fullPage: true, maxDiffPixelRatio: 0.002 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });
}

test('keeps the original layouts at every responsive boundary', async ({ page }) => {
  await page.goto('/');
  for (const width of [650, 651, 940, 941, 1190, 1191, 1500]) {
    await page.setViewportSize({ width, height: 1100 });
    const layout = await page.evaluate(() => {
      const grid = getComputedStyle(document.querySelector('.app-grid'));
      const sidebar = getComputedStyle(document.querySelector('.sidebar'));
      const header = getComputedStyle(document.querySelector('.card-header'));
      return {
        columns: grid.gridTemplateColumns.split(' ').length,
        position: sidebar.position,
        padding: header.paddingTop,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(layout.columns, `grid columns at ${width}px`).toBe(width <= 1190 ? 1 : 2);
    expect(layout.position, `navigation position at ${width}px`).toBe(width <= 650 ? 'static' : 'fixed');
    expect(layout.padding, `card padding at ${width}px`).toBe(width <= 650 ? '18px' : width <= 1190 ? '20px' : width >= 1500 ? '24px' : '22px');
    expect(layout.overflow, `horizontal overflow at ${width}px`).toBeFalsy();
  }
});
