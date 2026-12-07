import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createDashboardServer } from './app.js';

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
if (!dev && !existsSync(new URL('../dist/index.html', import.meta.url))) {
  throw new Error('Build the application first with npm run build.');
}
const dbPath = process.env.DATABASE_PATH || fileURLToPath(new URL('../data/dashboard.sqlite', import.meta.url));
const filesRoot = process.env.FILES_ROOT || homedir();
const filesAllowedHosts = (process.env.FILES_ALLOWED_HOSTS || 'localhost,127.0.0.1,[::1]').split(',').map(host => host.trim()).filter(Boolean);
const server = await createDashboardServer({dbPath, dev, filesRoot, filesAllowedHosts});
server.on('error', error => {
  console.error(`Dashboard could not start: ${error.message}`);
  server.close();
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`Ember running at http://localhost:${port} (${dev ? 'development' : 'built app'})`);
  console.log(`To-Dos database: ${dbPath}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close());
}
