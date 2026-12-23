import { loadPersonalityBalance } from '../lib/engines/personalityV1/livingHistoryConfig.js';
import { bindingDigest } from '../lib/engines/nativeRecordingIntegration.js';

const { version, fingerprint, configuration } = loadPersonalityBalance();
console.log('Personality', version, fingerprint);
console.log('Personality approval record configurationDigest', bindingDigest(configuration));
