import { loadEventEconomyBalance } from '../lib/engines/eventEconomyBalance.js';

const { version, fingerprint } = loadEventEconomyBalance();
console.log('Economy balance', version, fingerprint);
