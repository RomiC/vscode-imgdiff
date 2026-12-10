import { defineConfig } from 'tsdown';
import Raw from 'unplugin-raw/rolldown';

export default defineConfig([
  {
    name: 'extension',
    entry: ['src/extension.ts'],
    outDir: 'dist/host',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    deps: { neverBundle: ['vscode', 'odiff-bin'] },
    plugins: [Raw()],
    dts: false,
    sourcemap: true,
    failOnWarn: true
  },
  {
    name: 'ui',
    entry: ['src/ui/viewer.ts'],
    outDir: 'dist/ui',
    platform: 'browser',
    format: 'iife',
    outputOptions: { entryFileNames: 'viewer.js' },
    target: 'chrome120',
    dts: false,
    sourcemap: true,
    failOnWarn: true,
    copy: [{ from: 'src/ui/viewer.css', to: 'dist/ui', flatten: true }]
  }
]);
