import { loadWarRoomBalance } from '../lib/engines/warRoomBalance.js';

const { version, fingerprint } = loadWarRoomBalance();
console.log('War Room', version, fingerprint);
