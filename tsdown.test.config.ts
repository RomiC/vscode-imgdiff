import { defineConfig } from 'tsdown';
import Raw from 'unplugin-raw/rolldown';

export default defineConfig([
  {
    name: 'html-tests',
    entry: ['src/html.ts'],
    outDir: 'dist/test',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    plugins: [Raw()],
    dts: false,
    sourcemap: true,
    failOnWarn: true
  },
  {
    name: 'library-tests',
    entry: [
      'src/lib/config.ts',
      'src/lib/image.ts',
      'src/lib/git.ts',
      'src/lib/orderedPanes.ts',
      'src/lib/previewView.ts',
      'src/lib/comparisonView.ts'
    ],
    outDir: 'dist/test/lib',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    deps: { neverBundle: ['vscode', 'odiff-bin'] },
    plugins: [Raw()],
    dts: false,
    sourcemap: false,
    failOnWarn: true
  }
]);
