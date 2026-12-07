import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardServer } from '../server/app.js';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

async function start(t) {
  const server = await createDashboardServer({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}
const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('HTTP API creates, lists, changes status and permanently deletes a task', async t => {
  const base = await start(t);
  let response = await fetch(`${base}/api/todos`, { method: 'POST', ...json({description:'Walk outside'}) });
  assert.equal(response.status, 201);
  const {todo} = await response.json();
  assert.equal(todo.status, 'In progress');
  assert.equal(todo.finishDate, null);
  response = await fetch(`${base}/api/todos`);
  assert.equal((await response.json()).todos[0].id, todo.id);
  response = await fetch(`${base}/api/todos/${todo.id}`, {method:'PATCH', ...json({status:'Done'})});
  assert.equal((await response.json()).todo.status, 'Done');
  response = await fetch(`${base}/api/todos/${todo.id}`, {method:'DELETE'});
  assert.equal(response.status, 204);
  assert.deepEqual((await (await fetch(`${base}/api/todos`)).json()).todos, []);
  assert.equal((await fetch(`${base}/api/todos/${todo.id}`, {method:'DELETE'})).status, 404);
});

test('rejects invalid JSON bodies, unexpected fields and oversized requests without writing', async t => {
  const base = await start(t);
  for (const body of [null, [], {}, {description:' '}, {description:'Task', status:'Done'}]) {
    const response = await fetch(`${base}/api/todos`, {method:'POST', ...json(body)});
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.equal((await fetch(`${base}/api/todos`, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{'})).status, 400);
  assert.equal((await fetch(`${base}/api/todos`, {method:'POST', body:'description=Task'})).status, 415);
  assert.equal((await fetch(`${base}/api/todos`, {method:'POST', ...json({description:'x'.repeat(17000)})})).status, 413);
  assert.deepEqual((await (await fetch(`${base}/api/todos`)).json()).todos, []);
});

test('blocks cross-origin writes and accepts same-origin writes', async t => {
  const base = await start(t);
  for (const extra of [{Origin:'https://another-site.example'}, {'Sec-Fetch-Site':'cross-site'}, {Origin:'null'}]) {
    const request = json({description:'Must not be written'});
    Object.assign(request.headers, extra);
    assert.equal((await fetch(`${base}/api/todos`, {method:'POST', ...request})).status, 403);
  }
  const request = json({description:'Same-origin task'});
  request.headers.Origin = base;
  assert.equal((await fetch(`${base}/api/todos`, {method:'POST', ...request})).status, 201);
  assert.equal((await (await fetch(`${base}/api/todos`)).json()).todos.length, 1);
});

test('serves built assets without exposing source, database files or parent paths', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'ember-server-'));
  const distDir = join(directory, 'dist');
  mkdirSync(distDir);
  writeFileSync(join(distDir, 'index.html'), '<h1>Dashboard test fixture</h1>');
  writeFileSync(join(distDir, 'app.js'), 'export const ready = true;');
  writeFileSync(join(directory, 'private.txt'), 'Do not serve this');
  const server = await createDashboardServer({dbPath:join(directory, 'data/tasks.sqlite'), distDir});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); rmSync(directory, {recursive:true, force:true}); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.match(await (await fetch(base)).text(), /Dashboard test fixture/);
  const asset = await fetch(`${base}/app.js`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  const head = await fetch(base, {method:'HEAD'});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  for (const path of ['/..%2fprivate.txt', '/data/tasks.sqlite', '/server/app.js', '/.git/config', '/api/unknown']) {
    assert.equal((await fetch(base+path)).status, 404, path);
  }
  assert.equal((await fetch(base, {method:'POST'})).status, 405);
});
