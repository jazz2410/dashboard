import test from 'node:test';
import assert from 'node:assert/strict';
import { createTodoStore } from '../server/todos-store.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as sqlite from 'node:sqlite';

test('creates a task with only a description and defaults to In progress', t => {
  const store = createTodoStore(':memory:');
  t.after(() => store.close());
  const todo = store.create({ description: '  Read a chapter  ' });
  assert.equal(todo.description, 'Read a chapter');
  assert.equal(todo.finishDate, null);
  assert.equal(todo.status, 'In progress');
  assert.equal(store.list().length, 1);
  assert.equal(store.list()[0].id, todo.id);
});

test('validates required descriptions and optional real calendar dates', t => {
  const store = createTodoStore(':memory:');
  t.after(() => store.close());
  const invalid = [
    {}, { description: '' }, { description: '   ' }, { description: 123 },
    { description: 'x'.repeat(2001) },
    { description: 'Task', finishDate: '2026-02-30' },
    { description: 'Task', finishDate: 'not-a-date' },
    { description: 'Task', finishDate: 123 },
    { description: 'Task', finishDate: '0000-01-01' },
  ];
  for (const body of invalid) assert.throws(() => store.create(body), error => error.status === 400);
  assert.equal(store.create({description: 'Dated task', finishDate: '2028-02-29'}).finishDate, '2028-02-29');
  assert.equal(store.create({description: 'No date', finishDate: ''}).finishDate, null);
  assert.equal(store.list().length, 2);
});

test('supports exactly In progress and Done, including reopening a task', t => {
  const store = createTodoStore(':memory:');
  t.after(() => store.close());
  const todo = store.create({description: 'Finish the app'});
  assert.equal(store.setStatus(todo.id, 'Done').status, 'Done');
  assert.equal(store.setStatus(todo.id, 'In progress').status, 'In progress');
  for (const status of ['Pending', 'done', '', null]) {
    assert.throws(() => store.setStatus(todo.id, status), error => error.status === 400);
  }
  assert.throws(() => store.setStatus(99999, 'Done'), error => error.status === 404);
});

test('persists across reopen and permanently deletes the actual SQLite row', t => {
  const directory = mkdtempSync(join(tmpdir(), 'ember-todos-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'tasks.sqlite');
  let store = createTodoStore(path);
  const todo = store.create({description: "A literal '); DROP TABLE todos; --", finishDate: '2027-01-15'});
  store.setStatus(todo.id, 'Done');
  store.close();
  store = createTodoStore(path);
  try {
    assert.equal(store.list()[0].status, 'Done');
    assert.equal(store.list()[0].finishDate, '2027-01-15');
    store.delete(todo.id);
    assert.equal(store.list().length, 0);
    assert.throws(() => store.delete(todo.id), error => error.status === 404);
  } finally { store.close(); }
  const Database = sqlite.Database || sqlite.DatabaseSync;
  const raw = new Database(path);
  try { assert.equal(raw.prepare('SELECT count(*) AS count FROM todos').get().count, 0); }
  finally { raw.close(); }
});
