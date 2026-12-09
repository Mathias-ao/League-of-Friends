/** Local-only configuration for the First Inscription walkthrough (owner and Design Curator). It is never the build
 * configuration: `npm run build` uses vite.config.ts only. It forces the memory-only design preview repository, so
 * nothing here selects, reaches or activates any Firebase project, and the ceremony stays off in every other build. */
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

Object.assign(process.env,{VITE_AOF_REPOSITORY_MODE:'preview',VITE_AOF_FIRST_INSCRIPTION:'preview'});

export default defineConfig({
  plugins:[react()],
  server:{host:'127.0.0.1',port:5193,strictPort:true}
});
