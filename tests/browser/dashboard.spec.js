import {test, expect} from '@playwright/test';
test('choose a real city, load weather, switch units and remember the city', async ({page}) => {
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 await page.goto('/');
 await expect(page.getByRole('heading', {name: 'Your day, at a glance.'})).toBeVisible();
 await page.getByLabel('Search for a city').fill('Berlin');
 await page.getByRole('button', {name: 'Find city'}).click();
 await page.getByRole('button', {name: /Berlin.*Germany/}).first().click();
 await expect(page.getByTestId('temperature')).toBeVisible({timeout: 30000});
 await page.getByText('Hourly forecast & what to wear', {exact:true}).click();
 await expect(page.getByRole('heading', {name: 'What to wear'})).toBeVisible();
 await expect(page.locator('.outfit-list li')).not.toHaveCount(0);
 await page.getByRole('button', {name: 'Use Fahrenheit'}).click();
 await expect(page.getByTestId('temperature')).toContainText('°F');
 await page.reload();
 await expect(page.getByTestId('temperature')).toBeVisible({timeout: 30000});
 await expect(page.getByTestId('temperature')).toContainText('°F');
 expect(errors).toEqual([]);
});
test('mobile layout fits and city not found is explained', async ({page}) => {
 await page.setViewportSize({width: 390, height: 844});
 await page.goto('/');
 await page.getByLabel('Search for a city').fill('zzzznonexistentcity');
 await page.getByRole('button', {name: 'Find city'}).click();
 await expect(page.getByRole('region', {name:'Weather and clothing app'}).getByRole('status')).toContainText('No cities found', {timeout: 30000});
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});
