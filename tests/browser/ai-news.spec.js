import { test, expect } from '@playwright/test';

test('loads real dated AI updates beside weather on desktop and stacks them on mobile', async ({page, request}) => {
  const response = await request.get('/api/ai-news', {timeout:30000});
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  expect(payload.items.length).toBeGreaterThan(0);
  expect(payload.items.some(item => item.summary)).toBeTruthy();
  await page.setViewportSize({width:1440, height:1100});
  await page.goto('/');
  const news = page.getByRole('region', {name:'AI briefing app'});
  const weather = page.getByRole('region', {name:'Weather and clothing app'});
  await expect(news.getByRole('heading', {name:'AI Briefing', exact:true})).toBeVisible();
  await expect(news.getByTestId('ai-story')).toHaveCount(payload.items.length);
  await expect(news.getByRole('link', {name:payload.items[0].title, exact:true})).toHaveAttribute('href', payload.items[0].link);
  await expect(news.getByTestId('ai-story').first().locator('time')).toHaveAttribute('datetime', payload.items[0].publishedAt);
  const first = await weather.boundingBox();
  const second = await news.boundingBox();
  expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x + first.width);
  await page.setViewportSize({width:390, height:844});
  const mobileWeather = await weather.boundingBox();
  const mobileNews = await news.boundingBox();
  expect(mobileNews.y).toBeGreaterThanOrEqual(mobileWeather.y + mobileWeather.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('AI briefing explains connection failure and can retry without losing the dashboard', async ({page}) => {
  await page.route('**/api/ai-news**', route => route.abort());
  await page.goto('/');
  const news = page.getByRole('region', {name:'AI briefing app'});
  await expect(news.getByRole('alert')).toContainText('Couldn’t load AI updates');
  await expect(page.getByRole('region', {name:'Weather and clothing app'})).toBeVisible();
  await page.unroute('**/api/ai-news**');
  await news.getByRole('button', {name:'Refresh AI briefing'}).click();
  await expect(news.getByTestId('ai-story').first()).toBeVisible({timeout:30000});
  await expect(news.getByRole('alert')).toHaveCount(0);
});

test('shows partial-source coverage and treats publisher text as text, not executable markup', async ({page}) => {
  const payload = {
    status:'partial', checkedAt:'2026-12-07T12:00:00Z', windowDays:30,
    sources:[{id:'test',name:'Test publisher',status:'ok',fetchedAt:'2026-12-07T12:00:00Z'}, {id:'offline',name:'Offline publisher',status:'unavailable',fetchedAt:null}],
    items:[{id:'https://openai.com/test-fixture', title:'Test release', link:'https://openai.com/test-fixture', source:'Test publisher', sourceId:'test', publishedAt:'2026-12-06T12:00:00Z', summary:'<script>window.newsInjected=true</script>Test description'}],
  };
  await page.route('**/api/ai-news**', route => route.fulfill({json:payload}));
  await page.goto('/');
  const news = page.getByRole('region', {name:'AI briefing app'});
  await expect(news.getByText('Some sources are unavailable. This briefing may be incomplete.')).toBeVisible();
  await expect(news.getByRole('link',{name:'Test release'})).toHaveAttribute('href','https://openai.com/test-fixture');
  await expect(news.locator('article script')).toHaveCount(0);
  expect(await page.evaluate(() => window.newsInjected)).toBeUndefined();
});
