import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

test('file browsing works when directory descriptors and procfs are unavailable', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dashboard-files-portable-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const moduleURL = new URL('../server/files-service.js', import.meta.url).href;
  // Isolate the simulated non-Linux filesystem from other concurrently running tests.
  const script = `
    import fs from 'node:fs';
    import assert from 'node:assert/strict';
    import {join} from 'node:path';
    const root = process.argv[1];
    const originalOpen = fs.promises.open;
    fs.promises.open = async (path, ...args) => {
      if (String(path) === root || String(path).startsWith('/proc/')) {
        throw Object.assign(new Error('Directory descriptors unavailable'), {code:'ENOSYS'});
      }
      return originalOpen(path, ...args);
    };
    const {createFilesService} = await import(${JSON.stringify(moduleURL)});
    const files = await createFilesService(root);
    try {
      assert.equal((await files.list('/')).root, '~');
      await files.create({path:'/', name:'notes', kind:'directory'});
      await files.create({path:'/notes', name:'hello.txt', kind:'file', content:'Hello from a portable filesystem'});
      assert.equal((await files.list('/notes')).entries[0].name, 'hello.txt');
      assert.equal((await files.preview('/notes/hello.txt')).text, 'Hello from a portable filesystem');
      await assert.rejects(files.create({path:'/notes', name:'hello.txt', kind:'file'}), e => e.status === 409);
      await assert.rejects(files.list('/../outside'), e => e.status === 400);
      await fs.promises.symlink(root, join(root, 'link'), 'junction');
      await assert.rejects(files.list('/link'), e => e.status === 403);
      await assert.rejects(files.create({path:'/link', name:'blocked.txt', kind:'file'}), e => e.status === 403);
    } finally { await files.close(); }
    console.log('portable file operations verified');
  `;
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', script, root], {encoding:'utf8'});
  assert.match(output, /portable file operations verified/);
});
