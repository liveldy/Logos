import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isPortable = process.env.VITE_LOGOS_PORTABLE === 'true';

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@logos-toolbox-builtin': path.resolve(
        __dirname,
        isPortable ? 'src/toolbox/pluginsBuiltin.ts' : 'src/toolbox/pluginsEmpty.ts',
      ),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:4006',
      '/artifacts': 'http://127.0.0.1:4006',
      '/downloads': 'http://127.0.0.1:4006',
      '/toolbox-plugins': 'http://127.0.0.1:4006',
    },
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
