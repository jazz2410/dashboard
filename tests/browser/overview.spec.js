import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`puts To-Dos first at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:844});
    await page.goto('/');
    const todos = page.getByRole('region', {name:'To-Dos app'});
    const weather = page.getByRole('region', {name:'Weather and clothing app'});
    const markets = page.getByRole('region', {name:'Markets app'});
    await expect(todos.getByRole('heading', {name:'To-Dos'})).toBeInViewport();
    await expect(page.locator('.app-grid section[aria-label]').first()).toHaveAttribute('id', 'todos-app');
    const first = await todos.boundingBox();
    const quote = await markets.boundingBox();
    const forecast = await weather.boundingBox();
    expect(forecast.y).toBeGreaterThan(first.y);
    if (width > 1000) {
      expect(quote.x).toBeGreaterThan(first.x);
      expect(forecast.width).toBeLessThan(first.width);
    } else {
      expect(quote.y).toBeGreaterThan(first.y);
    }
  });
}

test('loads the three requested instruments in an isolated TradingView widget', async ({page}) => {
  await page.goto('/');
  const markets = page.getByRole('region', {name:'Markets app'});
  const frame = markets.locator('iframe');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
  const widget = frame.contentFrame();
  for (const name of ['SPY', 'BTCUSD', 'DAX']) {
    await expect(widget.getByText(name, {exact:true}).first()).toBeVisible({timeout:15000});
  }
  await expect(markets.getByRole('link', {name:'TradingView'})).toBeVisible();
});
