import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { createDashboardServer } from '../server/app.js';

async function start(t, options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dashboard-files-http-'));
  const server = await createDashboardServer({ filesRoot: root, ...options });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); });
  return { root, base: `http://127.0.0.1:${server.address().port}` };
}
const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('HTTP lists root and nested folders with opt-in hidden entries and exact metadata shape', async t => {
  const { root, base } = await start(t);
  await mkdir(join(root, 'folder'));
  await writeFile(join(root, 'folder/note.txt'), 'hello');
  await writeFile(join(root, '.hidden'), 'secret');
  const response = await fetch(`${base}/api/files`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const listing = await response.json();
  assert.deepEqual(Object.keys(listing).sort(), ['entries', 'path', 'root', 'truncated']);
  assert.equal(listing.path, '/');
  assert.equal(listing.root, '~');
  assert.equal(listing.entries.length, 1);
  assert.deepEqual(Object.keys(listing.entries[0]).sort(), ['kind', 'modifiedAt', 'name', 'path', 'size']);
  assert.equal((await (await fetch(`${base}/api/files?hidden=1`)).json()).entries.length, 2);
  const nested = await (await fetch(`${base}/api/files?path=/folder`)).json();
  assert.equal(nested.entries[0].path, '/folder/note.txt');
  assert.equal(nested.entries[0].size, 5);
});

test('HTTP previews are JSON-only text, binary and limited large-file responses', async t => {
  const { root, base } = await start(t);
  for (const [name, content] of [['script.html', '<script>alert(1)</script>'], ['binary', Buffer.from([0, 255])], ['large', 'x'.repeat(70000)]]) await writeFile(join(root, name), content);
  for (const [name, expected] of [['script.html', { text: '<script>alert(1)</script>', binary: false, truncated: false }], ['binary', { text: null, binary: true, truncated: false }], ['large', { text: 'x'.repeat(65536), binary: false, truncated: true }]]) {
    const response = await fetch(`${base}/api/files/preview?path=/${name}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await response.json(), { path: `/${name}`, name, ...expected });
  }
});

async function withHost(base, path, host) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(`${base}${path}`, { headers: { Host: host } }, response => { response.resume(); response.on('end', () => resolve(response.statusCode)); });
    request.on('error', reject);
    request.end();
  });
}

test('file API blocks rebinding Hosts and cross-origin reads and writes but not todo reads', async t => {
  const { base } = await start(t);
  for (const host of ['untrusted.example', 'localhost.evil', 'localhost@evil', 'localhost/evil', 'localhost:bad', 'localhost:80:90']) assert.equal(await withHost(base, '/api/files', host), 403, host);
  for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.equal(await withHost(base, '/api/files', host), 200, host);
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: base.replace('http:', 'https:') }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    for (const path of ['/api/files', '/api/files/preview?path=/x']) assert.equal((await fetch(base + path, { headers })).status, 403);
    assert.equal((await fetch(base + '/api/files', { method: 'POST', ...json({ path: '/', name: 'no', kind: 'file' }), headers: { ...json({}).headers, ...headers } })).status, 403);
    assert.equal((await fetch(base + '/api/todos', { headers })).status, 200);
  }
  assert.equal((await fetch(base + '/api/files', { headers: { Origin: base } })).status, 200);
  const custom = await start(t, { filesAllowedHosts: ['private.example'] });
  assert.equal(await withHost(custom.base, '/api/files', 'private.example:443'), 200);
  assert.equal(await withHost(custom.base, '/api/files', 'localhost'), 403);
});

test('entry defaults to loopback and passes home root and explicit host allowlist configuration', async () => {
  const source = await readFile(new URL('../server/index.js', import.meta.url), 'utf8');
  assert.match(source, /process\.env\.HOST\s*\|\|\s*'127\.0\.0\.1'/);
  assert.match(source, /process\.env\.FILES_ROOT\s*\|\|\s*homedir\(\)/);
  assert.match(source, /process\.env\.FILES_ALLOWED_HOSTS/);
  assert.match(source, /createDashboardServer\(\{[^}]*filesRoot[^}]*filesAllowedHosts/);
});

test('HTTP rejects traversal, symlink escapes, invalid bodies and oversized content safely', async t => {
  const { root, base } = await start(t);
  const outside = await mkdtemp(join(tmpdir(), 'dashboard-files-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, 'secret'), 'outside');
  await symlink(outside, join(root, 'escape'), 'junction');
  for (const [path, status] of [['/../secret', 400], ['/a/../b', 400], ['/a\\b', 400], ['/C:/x', 400], ['/x:stream', 400], ['/a\0b', 400], ['/escape', 403], ['/missing', 404]]) {
    const response = await fetch(`${base}/api/files?path=${encodeURIComponent(path)}`);
    assert.equal(response.status, status, path);
    assert.equal((await response.text()).includes(root), false);
  }
  for (const path of ['/escape/secret', '/escape']) assert.equal((await fetch(`${base}/api/files/preview?path=${encodeURIComponent(path)}`)).status, 403);
  assert.equal((await fetch(`${base}/api/files`, { method: 'POST', ...json({ path: '/escape', name: 'new', kind: 'file' }) })).status, 403);
  for (const body of [null, [], {}, { path: '/', name: '../bad', kind: 'file' }, { path: '/', name: 'CON', kind: 'file' }, { path: '/', name: 'bad', kind: 'directory', content: '' }, { path: '/', name: 'bad', kind: 'file', extra: true }]) assert.equal((await fetch(`${base}/api/files`, { method: 'POST', ...json(body) })).status, 400);
  assert.equal((await fetch(`${base}/api/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await fetch(`${base}/api/files`, { method: 'POST', body: 'not json' })).status, 415);
  for (const content of ['🌍'.repeat(2049), 'x'.repeat(17000)]) assert.equal((await fetch(`${base}/api/files`, { method: 'POST', ...json({ path: '/', name: 'big', kind: 'file', content }) })).status, 413);
  assert.deepEqual((await (await fetch(`${base}/api/files`)).json()).entries.map(e => e.name), ['escape']);
});

test('file routes reject unsupported methods with explicit Allow headers', async t => {
  const { base } = await start(t);
  for (const [path, allow] of [['/api/files', 'GET, POST'], ['/api/files/preview', 'GET']]) {
    const response = await fetch(base + path, { method: 'DELETE' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), allow);
  }
});

test('HTTP creates files and folders with exclusive no-overwrite semantics', async t => {
  const { root, base } = await start(t);
  for (const body of [{ path: '/', name: 'folder', kind: 'directory' }, { path: '/folder', name: 'note.txt', kind: 'file', content: 'hello' }]) {
    const response = await fetch(`${base}/api/files`, { method: 'POST', ...json(body) });
    assert.equal(response.status, 201);
    const { entry } = await response.json();
    assert.equal(entry.name, body.name);
    assert.equal(entry.kind, body.kind);
    assert.deepEqual(Object.keys(entry).sort(), ['kind', 'modifiedAt', 'name', 'path', 'size']);
  }
  assert.equal((await fetch(`${base}/api/files`, { method: 'POST', ...json({ path: '/folder', name: 'note.txt', kind: 'file', content: 'bad' }) })).status, 409);
  assert.equal(await readFile(join(root, 'folder/note.txt'), 'utf8'), 'hello');
});
