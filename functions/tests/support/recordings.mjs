import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function recordingPath(...parts) {
  const root = process.env.AOF_RECORDINGS_DIR || fileURLToPath(new URL('../../../.aof-recordings/', import.meta.url));
  const file = resolve(root, ...parts);
  if (!existsSync(file)) throw new Error('Missing private recording fixture ' + file + '. Set AOF_RECORDINGS_DIR to the aof-recordings checkout.');
  return file;
}

export const recordingFixture = name => recordingPath('fixtures', name);
export const regressionCorpus = () => recordingPath('regression-185872');
