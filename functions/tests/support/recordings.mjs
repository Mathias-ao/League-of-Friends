import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function recordingFixture(name) {
  const root = process.env.AOF_RECORDINGS_DIR || fileURLToPath(new URL('../../../.aof-recordings/', import.meta.url));
  const file = resolve(root, 'fixtures', name);
  if (!existsSync(file)) throw new Error('Missing private recording fixture ' + name + '. Set AOF_RECORDINGS_DIR to the aof-recordings checkout.');
  return file;
}
