import * as sqlite from 'node:sqlite';

const Database = sqlite.Database || sqlite.DatabaseSync;
const fields = 'id, description, finish_date AS finishDate, status';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateTask({ description, finishDate = null } = {}) {
  if (typeof description !== 'string' || !description.trim() || description.trim().length > 2000) {
    throw new RequestError(400, 'Description is required and must be 1–2,000 characters.');
  }
  if (finishDate === '') finishDate = null;
  if (finishDate !== null) {
    const valid = typeof finishDate === 'string'
      && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(finishDate)
      && !finishDate.startsWith('0000-')
      && Number.isFinite(Date.parse(`${finishDate}T00:00:00Z`))
      && new Date(`${finishDate}T00:00:00Z`).toISOString().slice(0, 10) === finishDate;
    if (!valid) throw new RequestError(400, 'Finish date must be a valid calendar date (YYYY-MM-DD), or left empty.');
  }
  return { description: description.trim(), finishDate };
}

export function createTodoStore(path) {
  const db = new Database(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS todos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 2000),
      finish_date TEXT,
      status TEXT NOT NULL DEFAULT 'In progress' CHECK (status IN ('In progress', 'Done'))
    ) STRICT;
  `);
  const insert = db.prepare('INSERT INTO todos (description, finish_date) VALUES (?, ?)');
  const get = db.prepare(`SELECT ${fields} FROM todos WHERE id = ?`);
  const list = db.prepare(`SELECT ${fields} FROM todos ORDER BY id DESC`);
  return {
    create(input) {
      const { description, finishDate } = validateTask(input);
      const result = insert.run(description, finishDate);
      return get.get(result.lastInsertRowid);
    },
    list: () => list.all(),
    setStatus(id, status) {
      if (status !== 'In progress' && status !== 'Done') {
        throw new RequestError(400, 'Status must be In progress or Done.');
      }
      const result = db.prepare('UPDATE todos SET status = ? WHERE id = ?').run(status, id);
      if (!result.changes) throw new RequestError(404, 'Task not found.');
      return get.get(id);
    },
    delete(id) {
      const result = db.prepare('DELETE FROM todos WHERE id = ?').run(id);
      if (!result.changes) throw new RequestError(404, 'Task not found.');
    },
    close: () => db.close(),
  };
}
