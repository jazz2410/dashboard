import Parser from 'rss-parser';
import { decodeHTML } from 'entities';

export const AI_FEEDS = Object.freeze([
  { id: 'openai', name: 'OpenAI', url: 'https://openai.com/news/rss.xml', hosts: ['openai.com', 'www.openai.com'] },
  { id: 'deepmind', name: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml', hosts: ['deepmind.google', 'www.deepmind.google', 'blog.google', 'www.blog.google'] },
  { id: 'huggingface', name: 'Hugging Face', url: 'https://huggingface.co/blog/feed.xml', hosts: ['huggingface.co', 'www.huggingface.co'] },
]);
const DAY = 24 * 60 * 60 * 1000;

function plain(value) {
  return typeof value === 'string' ? decodeHTML(value)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\s+/g, ' ').trim() : '';
}
function excerpt(text, limit = 240) {
  const characters = Array.from(text);
  return characters.length <= limit ? text : characters.slice(0, limit).join('').replace(/\s+\S*$/, '') + '…';
}
function safeURL(value, feed) {
  try {
    const url = new URL(value, feed.url);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !feed.hosts.includes(url.hostname)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key);
    return url.href;
  } catch { return null; }
}

async function readURL(value, feed, fetchImpl, limit = 2 * 1024 * 1024, headOnly = false) {
  let url = safeURL(value, feed);
  const signal = AbortSignal.timeout(10000);
  for (let redirects = 0; redirects < 4; redirects++) {
    if (!url) throw new Error('Untrusted source URL.');
    const response = await fetchImpl(url, {
      signal, redirect: 'manual',
      headers: { 'User-Agent': 'EmberDashboard/1.0 AI briefing reader', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/html;q=0.8' },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      url = location ? safeURL(new URL(location, url).href, feed) : null;
      continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error('Source is unavailable.');
    }
    const declared = Number(response.headers.get('content-length'));
    if (!headOnly && declared > limit) { await response.body.cancel(); throw new Error('Source exceeds the size limit.'); }
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.length;
        if (size > limit) throw new Error('Source exceeds the size limit.');
        chunks.push(Buffer.from(chunk));
        if (headOnly && Buffer.concat(chunks).toString('utf8').toLowerCase().includes('</head>')) break;
      }
    } finally { await reader.cancel().catch(() => {}); }
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new Error('Too many redirects.');
}

function pageDescription(html) {
  const values = new Map();
  for (const match of html.matchAll(/<meta\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
    const attributes = Object.create(null);
    for (const attribute of match[0].matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
      attributes[attribute[1].toLowerCase()] = attribute[2] ?? attribute[3] ?? attribute[4];
    }
    const key = (attributes.property || attributes.name || '').toLowerCase();
    if (attributes.content) values.set(key, plain(attributes.content));
  }
  return values.get('og:description') || values.get('description') || values.get('twitter:description') || '';
}

function normalize(item, feed, time) {
  const title = plain(item.title);
  const link = typeof item.link === 'string' ? safeURL(item.link, feed) : null;
  const published = Date.parse(item.isoDate || item.pubDate || '');
  if (!title || !link || !Number.isFinite(published) || published > time || time - published > 30 * DAY) return null;
  const summary = plain(item.contentSnippet || item.summary || item.content || item['content:encodedSnippet'] || '');
  return { id: link, title: excerpt(title, 180), link, source: feed.name, sourceId: feed.id, publishedAt: new Date(published).toISOString(), summary: summary && summary !== title ? excerpt(summary) : null };
}
function uniqueRecent(items, time) {
  const links = new Set(), titles = new Set();
  return items.filter(item => time - Date.parse(item.publishedAt) <= 30 * DAY)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .filter(item => {
      const title = item.title.toLowerCase();
      if (links.has(item.link) || titles.has(title)) return false;
      links.add(item.link); titles.add(title); return true;
    }).slice(0, 5);
}

export function createAiNewsService({ feeds = AI_FEEDS, fetchImpl = fetch, now = Date.now } = {}) {
  let cached = null;
  let expiresAt = 0;
  let pending = null;
  const previousBySource = new Map();
  async function load() {
    const time = now();
    const results = await Promise.all(feeds.map(async feed => {
      try {
        const xml = await readURL(feed.url, feed, fetchImpl);
        if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Unsupported XML declarations.');
        const parsed = await new Parser().parseString(xml);
        const result = { source: { id: feed.id, name: feed.name, status: 'ok', fetchedAt: new Date(time).toISOString() }, items: parsed.items.map(item => normalize(item, feed, time)).filter(Boolean) };
        previousBySource.set(feed.id, result);
        return result;
      } catch {
        const previous = previousBySource.get(feed.id);
        return previous ? { source: { ...previous.source, status: 'stale' }, items: previous.items } : { source: { id: feed.id, name: feed.name, status: 'unavailable', fetchedAt: null }, items: [] };
      }
    }));
    const items = uniqueRecent(results.flatMap(result => result.items), time);
    await Promise.all(items.filter(item => !item.summary).map(async item => {
      const feed = feeds.find(source => source.id === item.sourceId);
      try {
        const html = await readURL(item.link, feed, fetchImpl, 512 * 1024, true);
        const summary = pageDescription(html);
        item.summary = summary ? excerpt(summary) : null;
      } catch { item.summary = null; }
    }));
    const sources = results.map(result => result.source);
    const allAvailable = sources.every(source => source.status === 'ok');
    let status = 'fresh';
    if (!items.length) status = allAvailable ? 'empty' : 'unavailable';
    else if (!allAvailable) status = sources.some(source => source.status === 'ok') ? 'partial' : 'stale';
    return { status, items, sources, checkedAt: new Date(time).toISOString(), windowDays: 30 };
  }
  return {
    async get({ refresh = false } = {}) {
      const time = now();
      if (cached && time < expiresAt && (!refresh || time - Date.parse(cached.checkedAt) < 60000)) {
        const items = uniqueRecent(cached.items, time);
        if (items.length !== cached.items.length) {
          const status = items.length ? cached.status : cached.sources.every(source => source.status === 'ok') ? 'empty' : 'unavailable';
          cached = { ...cached, items, status };
        }
        return cached;
      }
      if (!pending) {
        pending = load().then(result => {
          cached = result;
          expiresAt = now() + (['fresh', 'empty'].includes(result.status) ? 15 * 60 * 1000 : 60000);
          return result;
        }).finally(() => { pending = null; });
      }
      return pending;
    },
  };
}
