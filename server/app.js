import { createServer } from 'node:http';
import { mkdirSync, chmodSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTodoStore, RequestError } from './todos-store.js';

const defaultDist = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon', '.woff2':'font/woff2' };

function sendJSON(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(data));
}

async function readJSON(request, allowedFields) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'Use Content-Type: application/json.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 16384) chunks.push(chunk);
  }
  if (size > 16384) throw new RequestError(413, 'Request is too large.');
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new RequestError(400, 'Request must contain valid JSON.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).some(key => !allowedFields.includes(key))) {
    throw new RequestError(400, 'Request contains invalid or unexpected fields.');
  }
  return body;
}

function checkOrigin(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  let sameOrigin = true;
  if (request.headers.origin) {
    try {
      const origin = new URL(request.headers.origin);
      sameOrigin = ['http:', 'https:'].includes(origin.protocol) && origin.host === request.headers.host;
    } catch { sameOrigin = false; }
  }
  if (!sameOrigin || request.headers['sec-fetch-site'] === 'cross-site') {
    throw new RequestError(403, 'Cross-origin changes are not allowed.');
  }
}

async function serveStatic(request, response, path, distDir) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    throw new RequestError(405, 'Method not allowed.');
  }
  let decoded;
  try { decoded = decodeURIComponent(path); }
  catch { throw new RequestError(400, 'Invalid URL.'); }
  try {
    const root = await realpath(distDir);
    const file = await realpath(resolve(root, `.${decoded === '/' ? '/index.html' : decoded}`));
    const fromRoot = relative(root, file);
    if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot) || !(await stat(file)).isFile()) {
      throw new RequestError(404, 'Not found.');
    }
    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(404, 'Not found.');
  }
}

export async function createDashboardServer({ dbPath = ':memory:', distDir = defaultDist, dev = false } = {}) {
  if (dbPath !== ':memory:') mkdirSync(dirname(resolve(dbPath)), { recursive: true, mode: 0o700 });
  const store = createTodoStore(dbPath);
  if (dbPath !== ':memory:') chmodSync(dbPath, 0o600);
  let vite;
  const server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      if (path.startsWith('/api/')) checkOrigin(request);
      if (path === '/api/todos') {
        if (request.method === 'GET') return sendJSON(response, 200, { todos: store.list() });
        if (request.method === 'POST') return sendJSON(response, 201, { todo: store.create(await readJSON(request, ['description', 'finishDate'])) });
        response.setHeader('Allow', 'GET, POST');
        throw new RequestError(405, 'Method not allowed.');
      }
      const match = /^\/api\/todos\/([1-9][0-9]*)$/.exec(path);
      if (match) {
        const id = Number(match[1]);
        if (!Number.isSafeInteger(id)) throw new RequestError(404, 'Task not found.');
        if (request.method === 'PATCH') {
          const body = await readJSON(request, ['status']);
          return sendJSON(response, 200, { todo: store.setStatus(id, body.status) });
        }
        if (request.method === 'DELETE') {
          store.delete(id);
          response.writeHead(204, { 'Cache-Control': 'no-store' });
          return response.end();
        }
        response.setHeader('Allow', 'PATCH, DELETE');
        throw new RequestError(405, 'Method not allowed.');
      }
      if (path.startsWith('/api/')) throw new RequestError(404, 'Not found.');
      if (vite) {
        return vite.middlewares(request, response, () => sendJSON(response, 404, { error: 'Not found.' }));
      }
      await serveStatic(request, response, path, distDir);
    } catch (error) {
      if (response.destroyed || response.writableEnded) return;
      sendJSON(response, error instanceof RequestError ? error.status : 500, {
        error: error instanceof RequestError ? error.message : 'Something went wrong. Please try again.',
      });
    }
  });
  if (dev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      vite = await createViteServer({
        root: fileURLToPath(new URL('../', import.meta.url)),
        server: {
          middlewareMode: true,
          ws: { server },
          fs: {
            deny: [
              '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
              '**/*.sqlite*', '**/*.db*', '**/server/**',
              fileURLToPath(new URL('../data/**', import.meta.url)).replaceAll('\\', '/'),
              ...(dbPath === ':memory:' ? [] : [resolve(dbPath).replaceAll('\\', '/')]),
            ],
          },
        },
        appType: 'spa',
      });
    } catch (error) { store.close(); throw error; }
  }
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.on('close', () => {
    store.close();
    if (vite) vite.close().catch(error => console.error('Could not close the dev server:', error.message));
  });
  return server;
}
