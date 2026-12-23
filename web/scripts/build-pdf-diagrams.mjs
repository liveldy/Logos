import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const outDir = path.resolve(webRoot, '..', 'server', 'internal', 'tools', 'printassets');

await build({
  configFile: false,
  root: webRoot,
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir,
    emptyOutDir: false,
    minify: 'esbuild',
    sourcemap: false,
    lib: {
      entry: path.join(__dirname, 'pdf-diagrams-entry.ts'),
      name: 'LogosPdfDiagrams',
      formats: ['iife'],
      fileName: () => 'pdf-diagrams.bundle.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'pdf-diagrams.bundle.js',
      },
    },
  },
});
