import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiNewsService } from '../server/ai-news.js';

const clock = () => Date.parse('2026-12-07T12:00:00Z');
const feed = {id:'fixture', name:'Test publisher', url:'https://publisher.example/rss', hosts:['publisher.example']};
const fixtureRSS = (description = '<description><![CDATA[<b>A new research tool.</b> Learn &amp; build.]]></description>') => `<?xml version="1.0"?><rss version="2.0"><channel><title>Test feed</title>
  <item><title>Test research release</title><link>https://publisher.example/release?utm_source=rss</link><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate>${description}</item>
  <item><title>Test research release</title><link>https://publisher.example/release</link><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate>${description}</item>
  <item><title>Too old</title><link>https://publisher.example/old</link><pubDate>Sun, 01 Nov 2026 10:00:00 GMT</pubDate></item>
  <item><title>Future announcement</title><link>https://publisher.example/future</link><pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate></item>
  <item><title>Unsafe link</title><link>javascript:alert(1)</link><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate></item>
</channel></rss>`;
const xmlResponse = text => new Response(text, {headers:{'Content-Type':'application/rss+xml'}});

test('AI briefing returns dated, recent, deduplicated primary-source excerpts with safe links', async () => {
  const news = createAiNewsService({feeds:[feed], now:clock, fetchImpl:async () => xmlResponse(fixtureRSS())});
  const result = await news.get();
  assert.equal(result.status, 'fresh');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, 'Test research release');
  assert.equal(result.items[0].link, 'https://publisher.example/release');
  assert.equal(result.items[0].source, 'Test publisher');
  assert.equal(result.items[0].summary, 'A new research tool. Learn & build.');
  assert.equal(result.items[0].publishedAt, '2026-12-06T10:00:00.000Z');
  assert.equal(result.sources[0].status, 'ok');
  assert.equal(result.checkedAt, '2026-12-07T12:00:00.000Z');
});

test('coalesces concurrent fetches and caches results for fifteen minutes', async () => {
  let time = clock();
  let calls = 0;
  const news = createAiNewsService({feeds:[feed], now:() => time, fetchImpl:async () => { calls++; return xmlResponse(fixtureRSS()); }});
  const results = await Promise.all([news.get(), news.get(), news.get()]);
  assert.equal(calls, 1);
  assert.deepEqual(results[0], results[1]);
  await news.get();
  assert.equal(calls, 1);
  time += 15 * 60 * 1000 + 1;
  await news.get();
  assert.equal(calls, 2);
});

for (const coverage of ['fresh', 'partial', 'stale']) {
  test(`cached ${coverage} briefing drops articles past the publication boundary without a source check`, async () => {
    let time = clock();
    const boundary = time + 90000;
    const publishedAt = new Date(boundary - 30 * 24 * 60 * 60 * 1000).toUTCString();
    const xml = fixtureRSS().replaceAll('Sun, 06 Dec 2026 10:00:00 GMT', publishedAt);
    const broken = {id:'broken', name:'Offline publisher', url:'https://offline.example/rss', hosts:['offline.example']};
    let available = true;
    let calls = 0;
    const news = createAiNewsService({
      feeds: coverage === 'partial' ? [feed, broken] : [feed],
      now: () => time,
      fetchImpl: async url => {
        calls++;
        if (!available || url === broken.url) throw new Error('Offline');
        return xmlResponse(xml);
      },
    });
    await news.get();
    time += 60001;
    if (coverage === 'stale') available = false;
    const checked = await news.get({refresh:true});
    assert.equal(checked.status, coverage);
    assert.equal(checked.items.length, 1);
    const callsAfterCheck = calls;

    time = boundary;
    assert.equal((await news.get()).items.length, 1, 'exactly thirty days old is still in the window');
    time++;
    const expired = await news.get({refresh:true});
    assert.deepEqual(expired.items, [], 'expired articles must not survive the response cache');
    assert.equal(expired.status, coverage === 'fresh' ? 'empty' : 'unavailable');
    assert.equal(expired.checkedAt, checked.checkedAt);
    assert.deepEqual(expired.sources, checked.sources);
    assert.equal(calls, callsAfterCheck, 'cache reads must not invent a source check or bypass the refresh cooldown');
  });
}

test('marks last-known updates stale on source failure and never keeps expired articles', async () => {
  let time = clock();
  let available = true;
  const news = createAiNewsService({feeds:[feed], now:() => time, fetchImpl:async () => {
    if (!available) throw new Error('Offline');
    return xmlResponse(fixtureRSS());
  }});
  const first = await news.get();
  time += 15 * 60 * 1000 + 1;
  available = false;
  const stale = await news.get();
  assert.equal(stale.status, 'stale');
  assert.equal(stale.items[0].link, first.items[0].link);
  assert.equal(stale.sources[0].status, 'stale');
  assert.equal(stale.sources[0].fetchedAt, first.checkedAt);
  assert.equal(stale.checkedAt, new Date(time).toISOString());
  time += 31 * 24 * 60 * 60 * 1000;
  const expired = await news.get();
  assert.equal(expired.status, 'unavailable');
  assert.deepEqual(expired.items, []);
});

test('uses a bounded publisher-page description when an RSS feed has no summary', async () => {
  const visited = [];
  const news = createAiNewsService({feeds:[feed], now:clock, fetchImpl:async url => {
    visited.push(url);
    if (url === feed.url) return xmlResponse(fixtureRSS(''));
    return new Response('<html><head><meta content="Research &amp; tools for practical AI." property="og:description"></head><body>Ignored article body</body></html>', {headers:{'Content-Type':'text/html', 'Content-Length':'2000000'}});
  }});
  const result = await news.get();
  assert.equal(result.items[0].summary, 'Research & tools for practical AI.');
  assert.deepEqual(visited, [feed.url, 'https://publisher.example/release']);
});

test('rejects source redirects off the publisher allowlist and unsafe XML or oversized feeds', async () => {
  const responses = [
    () => new Response('', {status:302, headers:{Location:'https://untrusted.invalid/private'}}),
    () => xmlResponse('<!DOCTYPE rss><rss version="2.0"><channel><title>Unsafe</title></channel></rss>'),
    () => new Response('too large', {headers:{'Content-Length':String(2 * 1024 * 1024 + 1)}}),
    () => new Response('Offline', {status:503}),
  ];
  for (const response of responses) {
    const visited = [];
    const news = createAiNewsService({feeds:[feed], now:clock, fetchImpl:async url => {visited.push(url); return response();}});
    const result = await news.get();
    assert.equal(result.status, 'unavailable');
    assert.deepEqual(result.items, []);
    assert.equal(result.sources[0].status, 'unavailable');
    assert.deepEqual(visited, [feed.url]);
  }
});

test('partial coverage remains visible and manual source refreshes are rate-limited', async () => {
  let time = clock();
  let calls = 0;
  const broken = {id:'broken', name:'Offline publisher', url:'https://offline.example/rss', hosts:['offline.example']};
  const news = createAiNewsService({feeds:[feed,broken], now:() => time, fetchImpl:async url => {
    calls++;
    if (url === broken.url) throw new Error('Offline');
    return xmlResponse(fixtureRSS());
  }});
  assert.equal((await news.get()).status, 'partial');
  assert.equal(calls, 2);
  await news.get({refresh:true});
  assert.equal(calls, 2);
  time += 60001;
  const result = await news.get({refresh:true});
  assert.equal(calls, 4);
  assert.equal(result.status, 'partial');
  assert.equal(result.sources.find(source => source.id === 'broken').status, 'unavailable');
});
