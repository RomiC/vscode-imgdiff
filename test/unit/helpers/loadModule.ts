import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);

type CommonJsModule = { exports: Record<string, unknown> };

export function loadVscodeModule<T>(path: URL, vscodeApi: unknown, cache = new Map<string, CommonJsModule>()): T {
  const filename = fileURLToPath(path);
  const cached = cache.get(filename);

  if (cached) {
    return cached.exports as T;
  }

  const module: CommonJsModule = { exports: {} };

  cache.set(filename, module);
  runInNewContext(readFileSync(path, 'utf8'), {
    module,
    exports: module.exports,
    Buffer,
    require: (id: string) => {
      if (id === 'vscode') {
        return vscodeApi;
      }

      if (id.startsWith('.')) {
        return loadVscodeModule(new URL(id, path), vscodeApi, cache);
      }

      return require(id);
    }
  });

  return module.exports as T;
}
