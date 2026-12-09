import { defineConfig } from 'tsup';

// dist/index.cjs: CommonJS sin dependencias externas; la Tarea 4 lo copia a functions/.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs'],
  platform: 'node',
  target: 'node18',
  outDir: 'dist',
  clean: true,
  dts: false,
  sourcemap: false,
  splitting: false,
});
