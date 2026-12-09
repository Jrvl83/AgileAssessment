import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    exclude: ['**/node_modules/**', 'tests/rules/**', 'packages/**'],
    environmentMatchGlobs: [['tests/components/**', 'happy-dom']],
  },
});
