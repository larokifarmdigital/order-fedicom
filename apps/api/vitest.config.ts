import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compila los decoradores de NestJS (esbuild, el de Vitest por defecto, no los soporta).
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    // Valores mínimos para que config/env.ts no aborte. Los tests no usan el .env real.
    env: { NODE_ENV: 'test', TZ: 'Europe/Madrid', JWT_SECRET: 'secreto-solo-para-tests-0123456789', SAGE_MODO: 'csv' },
  },
});
