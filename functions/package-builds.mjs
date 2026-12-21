import {readFileSync, writeFileSync} from 'node:fs';

const registry = new URL('../replay-tools/supported-builds.json', import.meta.url);
const {supportedBuilds} = JSON.parse(readFileSync(registry, 'utf8'));
writeFileSync(new URL('./lib/services/supported-builds.json', import.meta.url), JSON.stringify(supportedBuilds));
