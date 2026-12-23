import { loadSeasonPointsConfiguration } from '../lib/engines/seasonPointsBalance.js';

const { current, versions } = loadSeasonPointsConfiguration();
for (const { version, fingerprint } of Object.values(versions)) console.log('Season Points', version, fingerprint);
console.log('Season Points for new Events:', current);
