/** Static, local-only snapshots. The production config never references these inputs. */
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

for (const name of Object.keys(process.env)) {
  if (name.startsWith('VITE_')) delete process.env[name];
}
Object.assign(process.env, {
  VITE_USE_EMULATORS:'true',
  VITE_FIREBASE_PROJECT_ID:'demo-silver-march',
  VITE_AOF_REPOSITORY_MODE:'preview',
  VITE_AOF_LIVING_HISTORY_PERSONALITY:'v1',
  VITE_AOF_RETAINER_REVELATION:'v1',
});

const entry = (path:string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  envDir:false,
  plugins:[react()],
  build:{
    modulePreload:false,
    rollupOptions:{
      input:{
        review:entry('./tests/design-review/index.html'),
        silverMarch:entry('./tests/silver-march-preview.html'),
        firstInscription:entry('./tests/design-review/first-inscription.html'),
      },
    },
  },
});
