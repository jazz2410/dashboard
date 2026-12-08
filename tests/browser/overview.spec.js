import { test, expect } from '@playwright/test';

test('adds a ticker with a quote and remembers it after reload', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto('/');
  const markets = page.getByRole('region', {name:'Markets app'});
  await markets.getByRole('button', {name:'Add ticker', exact:true}).click();
  const input = markets.getByRole('textbox', {name:'Ticker symbol'});
  await expect(input).toBeFocused();
  await input.fill(' nasdaq:aapl ');
  await input.press('Enter');
  const frame = markets.locator('iframe');
  const widget = frame.contentFrame();
  await expect(widget.getByText('AAPL', {exact:true}).first()).toBeVisible({timeout:15000});
  const change = widget.getByText(/^[+−-]?\d+(?:\.\d+)?%$/);
  await expect(change).toHaveCount(4, {timeout:15000});
  await expect(change.last()).toBeInViewport();
  await page.reload();
  await expect(widget.getByText('AAPL', {exact:true}).first()).toBeVisible({timeout:15000});
});

test('rejects malformed or duplicate tickers and lets users remove additions', async ({page}) => {
  await page.route('https://www.tradingview-widget.com/embed-widget/market-overview/**', route => route.fulfill({body:'Fixture'}));
  await page.goto('/');
  const markets = page.getByRole('region', {name:'Markets app'});
  const frame = markets.locator('iframe');
  const initialUrl = await frame.getAttribute('src');
  await markets.getByRole('button', {name:'Add ticker', exact:true}).click();
  const input = markets.getByRole('textbox', {name:'Ticker symbol'});
  for (const [value, message] of [['AAPL', /exchange and symbol/i], ['amex:spy', /already/i]]) {
    await input.fill(value);
    await input.press('Enter');
    await expect(markets.getByRole('alert')).toHaveText(message);
    await expect(frame).toHaveAttribute('src', initialUrl);
  }
  await input.fill('NASDAQ:AAPL');
  await input.press('Enter');
  await expect(frame).not.toHaveAttribute('src', initialUrl);
  await markets.getByRole('button', {name:'Add ticker', exact:true}).click();
  await markets.getByRole('button', {name:'Remove NASDAQ:AAPL'}).click();
  await expect(frame).toHaveAttribute('src', initialUrl);
  await page.reload();
  await expect(frame).toHaveAttribute('src', initialUrl);
});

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

for (const width of [1440, 390]) {
  test(`shows only value and percentage change for all three symbols at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:844});
    await page.goto('/');
    const markets = page.getByRole('region', {name:'Markets app'});
    const frame = markets.locator('iframe');
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
    const widget = frame.contentFrame();
    const prices = widget.getByText(/^\d[\d,.]*$/);
    const changes = widget.getByText(/^[+−-]?\d+(?:\.\d+)?%$/);
    await expect(prices).toHaveCount(3, {timeout:15000});
    await expect(changes).toHaveCount(3, {timeout:15000});
    for (const [index, name] of ['SPY', 'BTCUSD', 'DAX'].entries()) {
      const ticker = widget.getByText(name, {exact:true}).first();
      await expect(ticker).toBeVisible();
      const symbol = await ticker.boundingBox();
      for (const quote of [prices.nth(index), changes.nth(index)]) {
        await expect(quote).toBeVisible();
        expect(Math.abs((await quote.boundingBox()).y - symbol.y)).toBeLessThan(36);
      }
      const price = await prices.nth(index).boundingBox();
      const change = await changes.nth(index).boundingBox();
      const bounds = await frame.boundingBox();
      expect(change.x).toBeGreaterThan(price.x + price.width);
      expect(change.x + change.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      expect(change.y + change.height).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
    }
    for (const name of ['Open', 'High', 'Low', 'Prev']) {
      await expect(widget.getByText(name, {exact:true})).toHaveCount(0);
    }
    await expect(markets.getByRole('link', {name:'TradingView'})).toBeVisible();
  });
}
