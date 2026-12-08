import { test, expect } from '@playwright/test';

async function chooseCity(page) {
  await page.goto('/');
  await page.getByLabel('Search for a city').fill('Berlin');
  await page.getByRole('button', {name:'Find city'}).click();
  const received = page.waitForResponse(response => response.url().startsWith('https://api.open-meteo.com/v1/forecast?') && response.status() === 200);
  await page.getByRole('button', {name:/Berlin.*Germany/}).first().click();
  const payload = await (await received).json();
  await expect(page.getByTestId('temperature')).toBeVisible();
  return payload;
}

test('switches between live today and tomorrow forecasts with matching units and local dates', async ({page}) => {
  const payload = await chooseCity(page);
  const app = page.getByRole('region', {name:'Weather and clothing app'});
  await app.getByRole('button', {name:'Tomorrow', exact:true}).click();
  const tomorrow = app.getByRole('region', {name:'Tomorrow forecast'});
  await expect(tomorrow.locator('time[datetime]')).toHaveAttribute('datetime', payload.daily.time[1]);
  await expect(tomorrow.getByTestId('tomorrow-temperature')).toHaveText(`${Math.round(payload.daily.temperature_2m_max[1])}°C`);
  await expect(tomorrow.getByRole('heading', {name:'What to wear tomorrow'})).toBeVisible();
  await expect(tomorrow.locator('.outfit-list li')).not.toHaveCount(0);
  await app.getByRole('button', {name:'Use Fahrenheit'}).click();
  await expect(tomorrow.getByTestId('tomorrow-temperature')).toHaveText(`${Math.round(payload.daily.temperature_2m_max[1] * 9 / 5 + 32)}°F`);
  await page.setViewportSize({width:390, height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await app.getByRole('button', {name:'Today', exact:true}).click();
  await expect(app.getByTestId('temperature')).toHaveText(`${Math.round(payload.current.temperature_2m * 9 / 5 + 32)}°F`);
  await expect(app.getByRole('heading', {name:'What to wear', exact:true})).toBeHidden();
  await app.getByText('Hourly forecast & what to wear', {exact:true}).click();
  await expect(app.getByRole('heading', {name:'What to wear', exact:true})).toBeVisible();
});

test('today remains usable when tomorrow is omitted by the weather service', async ({page}) => {
  // Deliberately omit the second day from a real response to test partial data.
  await page.route('https://api.open-meteo.com/v1/forecast?**', async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.daily.time = data.daily.time.slice(0, 1);
    await route.fulfill({response, json:data});
  });
  await chooseCity(page);
  const app = page.getByRole('region', {name:'Weather and clothing app'});
  await app.getByRole('button', {name:'Tomorrow', exact:true}).click();
  const tomorrow = app.getByRole('region', {name:'Tomorrow forecast'});
  await expect(tomorrow.getByText('Tomorrow’s forecast is unavailable.')).toBeVisible();
  await expect(app.getByTestId('tomorrow-temperature')).toHaveCount(0);
  await app.getByRole('button', {name:'Today', exact:true}).click();
  await expect(app.getByTestId('temperature')).toBeVisible();
});
