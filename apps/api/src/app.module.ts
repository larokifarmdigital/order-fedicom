import { Module, type DynamicModule } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { AlbaranesModule } from './albaranes/albaranes.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogoModule } from './catalogo/catalogo.module.js';
import { env } from './config/env.js';
import { DbModule } from './db/db.module.js';
import { DevolucionesModule } from './devoluciones/devoluciones.module.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
import { SageModule } from './sage/sage.module.js';
import { SaludController } from './salud/salud.controller.js';
import { VersionesController } from './salud/versiones.controller.js';

/** En producción NestJS sirve también la web compilada (apps/web/out): un solo programa, un solo puerto. */
function webEstatica(): DynamicModule[] {
  const dir = env.WEB_DIR ? resolve(env.WEB_DIR) : '';
  if (!dir || !existsSync(dir)) return [];
  return [ServeStaticModule.forRoot({ rootPath: dir, exclude: ['/api/{*ruta}'] })];
}

@Module({
  imports: [...webEstatica(), DbModule, SageModule, AuthModule, PedidosModule, DevolucionesModule, AlbaranesModule, CatalogoModule],
  controllers: [SaludController, VersionesController],
})
export class AppModule {}
