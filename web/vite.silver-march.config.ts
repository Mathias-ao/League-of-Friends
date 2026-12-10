/** Local-only configuration for the Silver March Retainer preview. It is never the build
 * configuration: `npm run build` uses vite.config.ts and index.html only, and tests/ is not
 * part of tsconfig. These values pin an explicit demo project so the existing Living History
 * profile surface renders against fictional fixtures; nothing here selects, reaches or
 * activates a hosted project. */
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

Object.assign(process.env,{VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-silver-march',
  VITE_AOF_LIVING_HISTORY_PERSONALITY:'v1',VITE_AOF_RETAINER_REVELATION:'v1'});

export default defineConfig({
  plugins:[react()],
  server:{host:'127.0.0.1',port:5191,strictPort:true}
});
