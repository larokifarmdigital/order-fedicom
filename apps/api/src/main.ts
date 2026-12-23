import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { readFileSync } from 'node:fs';
import { AppModule } from './app.module.js';
import { contentApiVersion } from './common/content-api-version.middleware.js';
import { FedicomExceptionFilter } from './common/fedicom-exception.filter.js';
import { registroPeticiones, rutasFedicomSinPrefijo } from './common/rutas-fedicom.middleware.js';
import { env } from './config/env.js';

async function bootstrap() {
  const https =
    env.HTTPS_KEY_PATH && env.HTTPS_CERT_PATH
      ? { key: readFileSync(env.HTTPS_KEY_PATH), cert: readFileSync(env.HTTPS_CERT_PATH) }
      : undefined;

  const app = await NestFactory.create(AppModule, { httpsOptions: https });

  // Rutas FEDICOM bajo /api (como en los ejemplos del PDF: POST /api/pedidos) y también sin /api (Farmatic).
  app.setGlobalPrefix('api');
  app.use(registroPeticiones);
  app.use(rutasFedicomSinPrefijo);
  app.use(contentApiVersion);
  app.useGlobalFilters(new FedicomExceptionFilter());
  if (env.CORS_ORIGIN) app.enableCors({ origin: env.CORS_ORIGIN.split(',') });
  app.enableShutdownHooks();

  await app.listen(env.PORT);
  new Logger('Arranque').log(
    `API FEDICOM en ${https ? 'https' : 'http'}://localhost:${env.PORT} (también con /api)  (Sage: ${env.SAGE_MODO}, carpeta pedidos: ${env.PEDIDOS_DIR})`,
  );
}
await bootstrap();
