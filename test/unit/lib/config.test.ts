import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadVscodeModule } from '../helpers/loadModule.ts';

type ImgDiffConfigInstance = {
  defaultMode: string;
  threshold: number;
  antialiasing: boolean;
  diffColor: string;
};

type ConfigModule = {
  ImgDiffConfig: new () => ImgDiffConfigInstance;
};

function configApi(values = new Map<string, unknown>()) {
  const sections: string[] = [];

  return {
    api: {
      workspace: {
        getConfiguration(section: string) {
          sections.push(section);

          return {
            get(key: string, fallback: unknown) {
              return values.has(key) ? values.get(key) : fallback;
            }
          };
        }
      }
    },
    sections
  };
}

function createConfig(values = new Map<string, unknown>()) {
  const fixture = configApi(values);
  const { ImgDiffConfig } = loadVscodeModule<ConfigModule>(
    new URL('../../../dist/test/lib/config.cjs', import.meta.url),
    fixture.api
  );

  return { config: new ImgDiffConfig(), sections: fixture.sections };
}

describe('ImgDiffConfig', () => {
  describe('Defaults', () => {
    test('supplies a value for every setting', () => {
      const { config, sections } = createConfig();

      assert.equal(config.defaultMode, 'side-by-side');
      assert.equal(config.threshold, 0);
      assert.equal(config.antialiasing, false);
      assert.equal(config.diffColor, '#ff3366');
      assert.deepEqual(sections, ['imgdiff', 'imgdiff', 'imgdiff', 'imgdiff']);
    });
  });

  describe('Configured values', () => {
    test('returns the stored settings', () => {
      const { config } = createConfig(
        new Map<string, unknown>([
          ['defaultMode', 'pixel-diff'],
          ['threshold', 0.25],
          ['antialiasing', true],
          ['diffColor', '#112233']
        ])
      );

      assert.equal(config.defaultMode, 'pixel-diff');
      assert.equal(config.threshold, 0.25);
      assert.equal(config.antialiasing, true);
      assert.equal(config.diffColor, '#112233');
    });
  });

  describe('Validation', () => {
    test('falls back for an unsupported default mode and clamps the threshold', () => {
      const { config } = createConfig(
        new Map<string, unknown>([
          ['defaultMode', 'invalid'],
          ['threshold', 4]
        ])
      );

      assert.equal(config.defaultMode, 'side-by-side');
      assert.equal(config.threshold, 1);

      const { config: low } = createConfig(new Map<string, unknown>([['threshold', -3]]));

      assert.equal(low.threshold, 0);
    });
  });
});
