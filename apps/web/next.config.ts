import type { NextConfig } from 'next';

/**
 * Export ESTÁTICO: `next build` genera la carpeta out/ con HTML, JS y CSS.
 * En producción esa carpeta la sirve NestJS (apps/api, WEB_DIR) → un solo programa en el servidor.
 * Consecuencias: no hay Server Actions, route handlers ni middleware; los datos se piden
 * desde el cliente a la API (TanStack Query + axios).
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ['@larokifarm/fedicom'],
};

export default nextConfig;
