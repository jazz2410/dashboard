import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDashboardServer } from '../server/app.js';

test('AI news is a read-only JSON endpoint and only forwards the refresh flag', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ember-news-api-'));
  const requests = [];
  const payload = {status:'empty', items:[], sources:[], checkedAt:'2026-12-07T12:00:00Z', windowDays:30};
  const aiNewsService = {get:async options => { requests.push(options); return payload; }};
  const server = await createDashboardServer({filesRoot:root, aiNewsService});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(root,{recursive:true,force:true}); });
  const base = `http://127.0.0.1:${server.address().port}/api/ai-news`;
  const response = await fetch(`${base}?url=http://127.0.0.1/private`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), payload);
  await fetch(`${base}?refresh=1`);
  assert.deepEqual(requests, [{refresh:false}, {refresh:true}]);
  const post = await fetch(base, {method:'POST'});
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET');
});
