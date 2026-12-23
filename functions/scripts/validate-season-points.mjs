import { loadSeasonPointsBalance } from '../lib/engines/seasonPointsBalance.js';

const { version, fingerprint } = loadSeasonPointsBalance();
console.log('Season Points', version, fingerprint);
