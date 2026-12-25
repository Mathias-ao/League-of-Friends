import { loadRecognitionVersions } from '../lib/engines/recognitionBalance.js';

for (const { version, from, fingerprint } of loadRecognitionVersions()) console.log('Recognition', version, from ?? 'from the start', fingerprint);
