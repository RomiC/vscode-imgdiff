import { defineConfig } from 'oxfmt';

export default defineConfig({
  printWidth: 120,
  proseWrap: 'never',
  singleQuote: true,
  semi: true,
  trailingComma: 'none',
  tabWidth: 2,
  useTabs: false,
  arrowParens: 'always',
  bracketSpacing: true,
  ignorePatterns: ['dist/**', 'coverage/**', 'scripts/**', 'package-lock.json', 'src/types/git.d.ts'],
  overrides: [
    {
      files: ['*.yml', '*.yaml'],
      options: {
        singleQuote: false
      }
    }
  ]
});
