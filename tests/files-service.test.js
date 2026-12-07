import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createFilesService } from '../server/files-service.js';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'dashboard-files-'));
  const files = await createFilesService(root);
  t.after(async () => { await files.close(); await rm(root, { recursive: true, force: true }); });
  return { root, files };
}

test('lists virtual root, directories first, metadata and hidden opt-in; navigates folders', async t => {
  const { root, files } = await fixture(t);
  await mkdir(join(root, 'z-folder'));
  await writeFile(join(root, 'a.txt'), 'hello');
  await writeFile(join(root, '.secret'), 'hidden');
  const listing = await files.list('/');
  assert.deepEqual(Object.keys(listing).sort(), ['entries', 'path', 'root', 'truncated']);
  assert.equal(listing.path, '/');
  assert.equal(listing.root, '~');
  assert.equal(listing.truncated, false);
  assert.deepEqual(listing.entries.map(e => [e.name, e.path, e.kind]), [['z-folder', '/z-folder', 'directory'], ['a.txt', '/a.txt', 'file']]);
  assert.equal(listing.entries[1].size, 5);
  assert.equal(Number.isNaN(Date.parse(listing.entries[1].modifiedAt)), false);
  assert.deepEqual((await files.list('/z-folder')).entries, []);
  assert.equal((await files.list('/', true)).entries.length, 3);
});

test('creates files with contents and folders exclusively', async t => {
  const { root, files } = await fixture(t);
  const folder = await files.create({ path: '/', name: 'notes', kind: 'directory' });
  assert.equal(folder.kind, 'directory');
  const file = await files.create({ path: '/notes', name: 'hello.txt', kind: 'file', content: 'Hello 🌍' });
  assert.equal(file.path, '/notes/hello.txt');
  assert.equal(file.size, Buffer.byteLength('Hello 🌍'));
  assert.equal(await readFile(join(root, 'notes/hello.txt'), 'utf8'), 'Hello 🌍');
  await assert.rejects(files.create({ path: '/notes', name: 'hello.txt', kind: 'file', content: 'overwrite' }), error => error.status === 409);
  assert.equal(await readFile(join(root, 'notes/hello.txt'), 'utf8'), 'Hello 🌍');
  await files.create({ path: '/', name: 'empty', kind: 'file' });
  assert.equal(await readFile(join(root, 'empty'), 'utf8'), '');
});

test('validates portable creation names, kinds, content limits and symlink parents', async t => {
  const { root, files } = await fixture(t);
  for (const name of ['', '.', '..', '../out', 'a/b', 'a\\b', 'C:x', 'a\0b', 'CON', 'con.txt', 'LPT1.md', 'aux', 'NUL', 'COM9', 'bad.', 'bad ', 'x?y', 'x*y', 'x<y', 'x|y', 'x"y', 'x\ny']) {
    await assert.rejects(files.create({ path: '/', name, kind: 'file' }), error => error.status === 400, name);
  }
  for (const body of [{ path: '/', name: 'x', kind: 'link' }, { path: '/', name: 'x', kind: 'directory', content: '' }, { path: '/', name: 'x', kind: 'file', content: 3 }]) {
    await assert.rejects(files.create(body), error => error.status === 400);
  }
  await assert.rejects(files.create({ path: '/', name: 'big', kind: 'file', content: '🌍'.repeat(2049) }), error => error.status === 413);
  await files.create({ path: '/', name: 'limit', kind: 'file', content: 'x'.repeat(8192) });
  await symlink(root, join(root, 'link'), 'junction');
  await assert.rejects(files.create({ path: '/link', name: 'escape', kind: 'file' }), error => error.status === 403);
  await assert.rejects(files.create({ path: '/', name: 'link', kind: 'file' }), error => error.status === 409);
});

test('previews text, binary and bounded large files without opening symlinks or special files', async t => {
  const { root, files } = await fixture(t);
  await writeFile(join(root, 'text.html'), '<script>alert(1)</script>🌍');
  assert.deepEqual(await files.preview('/text.html'), { path: '/text.html', name: 'text.html', text: '<script>alert(1)</script>🌍', binary: false, truncated: false });
  await writeFile(join(root, 'binary'), Buffer.from([0, 1, 2, 255]));
  assert.deepEqual(await files.preview('/binary'), { path: '/binary', name: 'binary', text: null, binary: true, truncated: false });
  await writeFile(join(root, 'invalid-utf8'), Buffer.from([255, 254]));
  assert.equal((await files.preview('/invalid-utf8')).binary, true);
  await writeFile(join(root, 'large'), 'x'.repeat(65535) + '🌍' + 'x');
  const large = await files.preview('/large');
  assert.equal(large.truncated, true);
  assert.equal(large.binary, false);
  assert.equal(Buffer.byteLength(large.text) <= 65536, true);
  assert.equal(large.text.includes('\ufffd'), false);
  await mkdir(join(root, 'folder'));
  const blocked = ['/', '/folder'];
  if (process.platform !== 'win32') {
    await symlink(join(root, 'text.html'), join(root, 'link'));
    execFileSync('mkfifo', [join(root, 'pipe')]);
    blocked.push('/link', '/pipe');
  }
  for (const path of blocked) await assert.rejects(files.preview(path), error => [400, 403].includes(error.status));
  await assert.rejects(files.preview('/missing'), error => error.status === 404);
});

test('caps sorted listings at 1000 entries', async t => {
  const { root, files } = await fixture(t);
  await Promise.all(Array.from({ length: 1001 }, (_, i) => writeFile(join(root, `item-${String(i).padStart(4, '0')}`), '')));
  const result = await files.list('/');
  assert.equal(result.entries.length, 1000);
  assert.equal(result.truncated, true);
  assert.equal(result.entries[0].name, 'item-0000');
  assert.equal(result.entries.at(-1).name, 'item-0999');
});

test('rejects invalid virtual paths and symlink navigation without exposing host paths', async t => {
  const { root, files } = await fixture(t);
  await symlink(root, join(root, 'link'), 'junction');
  for (const path of ['/../escape', '/a/../b', 'relative', '/a\\b', '/C:/x', '/x:stream', '/nul\0', '//etc', '/./']) {
    await assert.rejects(files.list(path), error => error.status === 400 && !error.message.includes(root), path);
  }
  await assert.rejects(files.list('/link'), error => error.status === 403);
  await assert.rejects(files.list('/missing'), error => error.status === 404 && !error.message.includes(root));
  assert.equal((await files.list('/')).entries[0].kind, 'symlink');
});
