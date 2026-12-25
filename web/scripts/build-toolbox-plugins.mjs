import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const outRoot = path.resolve(webRoot, 'dist-toolbox');
const serverOutRoot = path.resolve(webRoot, '..', 'server', 'toolbox-plugins');

const HOST_MODULES = [
  { key: 'src/api', file: path.join(webRoot, 'src/api.ts') },
  { key: 'src/i18n', file: path.join(webRoot, 'src/i18n/index.ts') },
  { key: 'src/config/edition', file: path.join(webRoot, 'src/config/edition.ts') },
  { key: 'src/components/DialogContext', file: path.join(webRoot, 'src/components/DialogContext.tsx') },
  { key: 'src/components/CustomSelect', file: path.join(webRoot, 'src/components/CustomSelect.tsx') },
  { key: 'src/components/MarkdownLatexView', file: path.join(webRoot, 'src/components/MarkdownLatexView.tsx') },
  { key: 'src/components/ModelRoutePicker', file: path.join(webRoot, 'src/components/ModelRoutePicker.tsx') },
  { key: 'src/components/FilePreviewModal', file: path.join(webRoot, 'src/components/FilePreviewModal.tsx') },
  { key: 'src/components/ResumeRenderer', file: path.join(webRoot, 'src/components/ResumeRenderer.tsx') },
  { key: 'src/components/QuotesPlayerView', file: path.join(webRoot, 'src/components/QuotesPlayerView.tsx') },
  { key: 'src/utils/bookUtils', file: path.join(webRoot, 'src/utils/bookUtils.ts') },
  { key: 'src/utils/taskStatus', file: path.join(webRoot, 'src/utils/taskStatus.ts') },
  { key: 'src/utils/ttsPlayer', file: path.join(webRoot, 'src/utils/ttsPlayer.ts') },
  { key: 'src/utils/wordAudio', file: path.join(webRoot, 'src/utils/wordAudio.ts') },
  { key: 'src/utils/resumeModel', file: path.join(webRoot, 'src/utils/resumeModel.ts') },
  { key: 'src/utils/quotesDocModel', file: path.join(webRoot, 'src/utils/quotesDocModel.ts') },
  { key: 'src/utils/memoryStore', file: path.join(webRoot, 'src/utils/memoryStore.ts') },
  { key: 'src/utils/ringtone', file: path.join(webRoot, 'src/utils/ringtone.ts') },
  { key: 'src/utils/schedulerLocal', file: path.join(webRoot, 'src/utils/schedulerLocal.ts') },
  { key: 'src/utils/clipboard', file: path.join(webRoot, 'src/utils/clipboard.ts') },
  { key: 'src/utils/contextMenuBus', file: path.join(webRoot, 'src/utils/contextMenuBus.ts') },
  { key: 'src/utils/infovaultModel', file: path.join(webRoot, 'src/utils/infovaultModel.ts') },
  { key: 'src/utils/recorderStore', file: path.join(webRoot, 'src/utils/recorderStore.ts') },
  { key: 'src/utils/desktopFilePicker', file: path.join(webRoot, 'src/utils/desktopFilePicker.ts') },
  { key: 'src/utils/bystanderBus', file: path.join(webRoot, 'src/utils/bystanderBus.ts') },
  { key: 'src/utils/bystanderEngine', file: path.join(webRoot, 'src/utils/bystanderEngine.ts') },
  { key: 'src/components/ImageScanCropModal', file: path.join(webRoot, 'src/components/ImageScanCropModal.tsx') },
  { key: 'src/components/VoiceInputButton', file: path.join(webRoot, 'src/components/VoiceInputButton.tsx') },
  { key: 'src/components/VaultLinkInput', file: path.join(webRoot, 'src/components/VaultLinkInput.tsx') },
  { key: 'src/toolbox/toolNames', file: path.join(webRoot, 'src/toolbox/toolNames.ts') },
  { key: 'src/services/localStore', file: path.join(webRoot, 'src/services/localStore.ts') },
];

function collectTsValueExports(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true);
  const names = new Set();
  let hasDefault = false;

  const hasExportModifier = (node) =>
    Array.isArray(node.modifiers) &&
    node.modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  const hasDefaultModifier = (node) =>
    Array.isArray(node.modifiers) &&
    node.modifiers.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

  for (const stmt of sf.statements) {
    if (ts.isExportAssignment(stmt)) {
      if (!stmt.isExportEquals) hasDefault = true;
      continue;
    }
    if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) {
      continue;
    }
    if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) {
      if (hasExportModifier(stmt)) {
        if (hasDefaultModifier(stmt)) {
          hasDefault = true;
        } else if (stmt.name?.text) {
          names.add(stmt.name.text);
        }
      }
      continue;
    }
    if (ts.isEnumDeclaration(stmt)) {
      if (hasExportModifier(stmt) && !stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ConstKeyword)) {
        if (stmt.name?.text) names.add(stmt.name.text);
      }
      continue;
    }
    if (ts.isVariableStatement(stmt)) {
      if (hasExportModifier(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) {
            names.add(decl.name.text);
          } else if (ts.isObjectBindingPattern(decl.name)) {
            for (const el of decl.name.elements) {
              if (ts.isIdentifier(el.name)) names.add(el.name.text);
            }
          }
        }
      }
      continue;
    }
    if (ts.isExportDeclaration(stmt) && !stmt.isTypeOnly) {
      const clause = stmt.exportClause;
      if (clause && ts.isNamedExports(clause)) {
        for (const spec of clause.elements) {
          if (spec.isTypeOnly) continue;
          const outName = spec.name.text;
          if (outName === 'default') hasDefault = true;
          else names.add(outName);
        }
      }
    }
  }
  return { names: Array.from(names).sort(), hasDefault };
}

function makeShimCode(hostKey, names, includeDefault) {
  const lines = [`const __h = globalThis.__LOGOS_HOST__?.[${JSON.stringify(hostKey)}] || {};`];
  if (includeDefault) {
    lines.push(`export default __h.default ?? __h;`);
  }
  for (const n of names) {
    if (n === 'default' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(n)) continue;
    lines.push(`export const ${n} = __h[${JSON.stringify(n)}];`);
  }
  return lines.join('\n');
}

async function main() {
  const ReactMod = await import('react');
  const ReactJsxMod = await import('react/jsx-runtime');
  const ReactDomMod = await import('react-dom');
  const ReactDomClientMod = await import('react-dom/client');
  const LucideMod = await import('lucide-react');

  const npmExports = new Map([
    ['react', { names: Object.keys(ReactMod), hasDefault: true }],
    ['react/jsx-runtime', { names: Object.keys(ReactJsxMod), hasDefault: false }],
    ['react-dom', { names: Object.keys(ReactDomMod), hasDefault: true }],
    ['react-dom/client', { names: Object.keys(ReactDomClientMod), hasDefault: true }],
    ['lucide-react', { names: Object.keys(LucideMod).filter((k) => k !== '__esModule'), hasDefault: false }],
  ]);

  const fileExports = new Map();
  for (const mod of HOST_MODULES) {
    const abs = path.normalize(mod.file);
    fileExports.set(abs.toLowerCase(), {
      key: mod.key,
      ...collectTsValueExports(abs),
    });
  }

  const hostExternalPlugin = () => ({
    name: 'logos-toolbox-host-bridge',
    enforce: 'pre',
    resolveId(source, importer) {
      if (npmExports.has(source)) {
        return `\0logos-host:${source}`;
      }
      if (importer && source.startsWith('.')) {
        const cleanImporter = importer.split('?')[0];
        const base = path.resolve(path.dirname(cleanImporter), source);
        const candidates = [
          base,
          `${base}.ts`,
          `${base}.tsx`,
          path.join(base, 'index.ts'),
          path.join(base, 'index.tsx'),
        ];
        for (const c of candidates) {
          const hit = fileExports.get(path.normalize(c).toLowerCase());
          if (hit) {
            return `\0logos-host:${hit.key}`;
          }
        }
      }
      return null;
    },
    load(id) {
      if (!id.startsWith('\0logos-host:')) return null;
      const hostKey = id.slice('\0logos-host:'.length);
      if (npmExports.has(hostKey)) {
        const info = npmExports.get(hostKey);
        return makeShimCode(hostKey, info.names, info.hasDefault);
      }
      for (const hit of fileExports.values()) {
        if (hit.key === hostKey) {
          return makeShimCode(hit.key, hit.names, hit.hasDefault);
        }
      }
      return makeShimCode(hostKey, [], true);
    },
  });

  const pluginsDir = path.join(webRoot, 'src', 'toolbox-plugins');
  const entries = fs
    .readdirSync(pluginsDir)
    .filter((f) => /\.(tsx?|jsx?)$/i.test(f))
    .sort();

  fs.rmSync(outRoot, { recursive: true, force: true });
  fs.mkdirSync(outRoot, { recursive: true });
  fs.rmSync(serverOutRoot, { recursive: true, force: true });
  fs.mkdirSync(serverOutRoot, { recursive: true });

  for (const file of entries) {
    const toolId = file.replace(/\.(tsx?|jsx?)$/i, '');
    const entryPath = path.join(pluginsDir, file);
    const destDir = path.join(outRoot, toolId);
    console.log(`[toolbox-build] building plugin: ${toolId}`);
    await build({
      root: webRoot,
      configFile: false,
      logLevel: 'warn',
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
        'import.meta.env.VITE_LOGOS_PORTABLE': JSON.stringify('false'),
      },
      plugins: [hostExternalPlugin(), react()],
      build: {
        outDir: destDir,
        emptyOutDir: true,
        cssCodeSplit: false,
        assetsInlineLimit: 100 * 1024,
        minify: 'esbuild',
        lib: {
          entry: entryPath,
          formats: ['es'],
          fileName: () => 'index.js',
        },
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
            manualChunks: undefined,
          },
        },
      },
    });
    fs.cpSync(destDir, path.join(serverOutRoot, toolId), { recursive: true });
  }
  console.log(`[toolbox-build] completed ${entries.length} decoupled plugins -> ${outRoot}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
