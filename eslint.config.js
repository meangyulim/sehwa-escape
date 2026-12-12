import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'tools/out/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['server/**/*.ts', 'tools/**/*.ts', '*.config.{js,ts}', 'client/vite.config.ts'], languageOptions: { globals: globals.node } },
  { files: ['client/src/**/*.ts'], languageOptions: { globals: globals.browser } },
);
