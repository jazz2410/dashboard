import { rmSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';

export default async function teardown(config) {
  const root = config.metadata.filesTestRoot;
  if (typeof root !== 'string' || !basename(root).startsWith('ember-files-browser-')
      || resolve(dirname(root)) !== resolve(tmpdir())) {
    throw new Error('Refusing to clean up an unexpected file-browser fixture directory.');
  }
  rmSync(root, { recursive: true, force: true });
}
