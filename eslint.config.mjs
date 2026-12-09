import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const reglas = {
  'no-undef': 'off',
  'no-unused-vars': 'off',
  'no-var': 'error',
  'prefer-const': 'warn',
  eqeqeq: ['error', 'smart'],
  'no-console': 'off',
};

const globalsVitest = {
  describe: 'readonly',
  it: 'readonly',
  test: 'readonly',
  expect: 'readonly',
  beforeEach: 'readonly',
  afterEach: 'readonly',
  beforeAll: 'readonly',
  afterAll: 'readonly',
  vi: 'readonly',
};

export default tseslint.config(
  { ignores: ['**/node_modules/**', 'dist/**', '**/dist/**', 'functions/**', '.firebase/**'] },
  {
    files: ['**/*.js', '**/*.cjs'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.es2021 },
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: reglas,
  },
  {
    files: ['assets/**/*.js', 'src/**/*.js'],
    languageOptions: { sourceType: 'module' },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...globalsVitest },
    },
  },
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.ts'],
    extends: [...tseslint.configs.recommended],
    languageOptions: { sourceType: 'module' },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    ignores: ['apps/mobile/src/data/**', 'apps/mobile/src/config/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['firebase', 'firebase/*', '@react-native-firebase/*'],
              message: 'Firebase solo se importa desde src/data/** o src/config/**.',
            },
          ],
        },
      ],
    },
  },
);
