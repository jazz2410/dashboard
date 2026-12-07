import { readdir, lstat, open, realpath, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { posix, relative, isAbsolute, sep, join } from 'node:path';
import { RequestError } from './todos-store.js';

function entry(name, path, info) {
  return { name, path, kind: info.isDirectory() ? 'directory' : info.isFile() ? 'file' : info.isSymbolicLink() ? 'symlink' : 'other', size: info.isFile() ? info.size : null, modifiedAt: info.mtime.toISOString() };
}

function virtualPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || /[\\:\0]/u.test(path)
      || (path !== '/' && path.split('/').slice(1).some(part => !part || part === '.' || part === '..'))) {
    throw new RequestError(400, 'Invalid file path.');
  }
  return path;
}

function safeError(error) {
  if (error instanceof RequestError) return error;
  if (error.code === 'ENOENT') return new RequestError(404, 'File or folder not found.');
  if (error.code === 'EEXIST') return new RequestError(409, 'An entry with that name already exists.');
  return new RequestError(403, 'File access is not allowed.');
}

export async function createFilesService(root) {
  // Use descriptor-relative access on Linux when procfs is available. Other
  // platforms validate every component and reject links using portable APIs.
  let rootHandle;
  let canonicalRoot;
  try {
    canonicalRoot = await realpath(root);
    if (!(await lstat(canonicalRoot)).isDirectory()) throw new RequestError(403, 'The file root must be a directory.');
  } catch (error) { throw safeError(error); }
  if (process.platform === 'linux') {
    try {
      rootHandle = await open(canonicalRoot, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      await realpath(`/proc/self/fd/${rootHandle.fd}`);
    } catch {
      await rootHandle?.close();
      rootHandle = undefined;
    }
  }
  function withinRoot(target) {
    const fromRoot = relative(canonicalRoot, target);
    if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
      throw new RequestError(403, 'File access is not allowed.');
    }
  }
  async function portableDirectory(path, action) {
    try {
      let target = canonicalRoot;
      for (const part of [null, ...path.split('/').filter(Boolean)]) {
        if (part !== null) target = join(target, part);
        const info = await lstat(target);
        if (info.isSymbolicLink() || !info.isDirectory()) throw new RequestError(403, 'Only real folders can be opened.');
        target = await realpath(target);
        withinRoot(target);
      }
      return await action(target);
    } catch (error) { throw safeError(error); }
  }
  async function directory(path, action) {
    virtualPath(path);
    if (!rootHandle) return portableDirectory(path, action);
    const handles = [];
    let handle = rootHandle;
    try {
      for (const part of path.split('/').filter(Boolean)) {
        const target = `/proc/self/fd/${handle.fd}/${part}`;
        if ((await lstat(target)).isSymbolicLink()) throw new RequestError(403, 'Symbolic links cannot be opened.');
        handle = await open(target, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
        handles.push(handle);
      }
      withinRoot(await realpath(`/proc/self/fd/${handle.fd}`));
      return await action(`/proc/self/fd/${handle.fd}`);
    } catch (error) { throw safeError(error); }
    finally { await Promise.all(handles.map(handle => handle.close())); }
  }
  return {
    async list(path = '/', hidden = false) {
      return directory(path, async target => {
        const entries = [];
        for (const name of await readdir(target)) {
          if (!hidden && name.startsWith('.')) continue;
          entries.push(entry(name, posix.join(path, name), await lstat(`${target}/${name}`)));
        }
        entries.sort((a, b) => Number(b.kind === 'directory') - Number(a.kind === 'directory') || a.name.localeCompare(b.name));
        return { path, root: '~', entries: entries.slice(0, 1000), truncated: entries.length > 1000 };
      });
    },
    async preview(path) {
      virtualPath(path);
      if (path === '/') throw new RequestError(400, 'Only regular files can be previewed.');
      return directory(posix.dirname(path), async target => {
        const name = posix.basename(path);
        const destination = `${target}/${name}`;
        if (!(await lstat(destination)).isFile()) throw new RequestError(403, 'Only regular files can be previewed.');
        const handle = await open(destination, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
          const info = await handle.stat();
          if (!info.isFile()) throw new RequestError(403, 'Only regular files can be previewed.');
          const buffer = Buffer.alloc(65536);
          let length = 0;
          while (length < buffer.length) {
            const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
            if (!bytesRead) break;
            length += bytesRead;
          }
          const truncated = info.size > length;
          const bytes = buffer.subarray(0, length);
          let text = null;
          let binary = bytes.some(byte => byte < 32 && ![9, 10, 13].includes(byte) || byte === 127);
          if (!binary) {
            try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: truncated }); }
            catch { binary = true; }
          }
          return { path, name, text, binary, truncated };
        } finally { await handle.close(); }
      });
    },
    async create(body) {
      const { path, name, kind, content } = body;
      if (typeof name !== 'string' || !name || Buffer.byteLength(name) > 255
          || /[<>:"/\\|?*\x00-\x1f\x7f]/u.test(name) || /[. ]$/u.test(name)
          || name === '.' || name === '..' || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name)
          || !['file', 'directory'].includes(kind)
          || (kind === 'directory' && Object.hasOwn(body, 'content'))
          || (content !== undefined && typeof content !== 'string')) {
        throw new RequestError(400, 'Invalid name, kind or content.');
      }
      if (Buffer.byteLength(content ?? '', 'utf8') > 8192) throw new RequestError(413, 'File content exceeds 8192 bytes.');
      return directory(path, async target => {
        const destination = `${target}/${name}`;
        if (kind === 'directory') await mkdir(destination, { mode: 0o700 });
        else {
          const handle = await open(destination, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
          try { await handle.writeFile(content ?? '', 'utf8'); }
          finally { await handle.close(); }
        }
        return entry(name, posix.join(path, name), await lstat(destination));
      });
    },
    async close() { await rootHandle?.close(); },
  };
}
