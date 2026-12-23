import { bindingDigest } from '../lib/engines/nativeRecordingIntegration.js';
import { loadSocialEventCalibration } from '../lib/integration/socialEventCalibration.js';
import { SOCIAL_V1_SEMANTICS_SHA256 } from '../lib/integration/socialV1Semantics.js';

const calibration = loadSocialEventCalibration();
console.log('Reputation and Relationships', calibration.version, bindingDigest(calibration));
console.log('Approved social semantics', SOCIAL_V1_SEMANTICS_SHA256);
