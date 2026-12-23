import { loadPowerRatingBalance } from '../lib/engines/powerRatingBalance.js';

const { version, fingerprint } = loadPowerRatingBalance();
console.log('Power Rating', version, fingerprint);
