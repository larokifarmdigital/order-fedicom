import { Module } from '@nestjs/common';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { AlbaranesDevolucionController } from './albaranes.controller.js';
import { DevolucionesController } from './devoluciones.controller.js';
import { DEVOLUCIONES_REPOSITORY, DevolucionesSqlRepository } from './devoluciones.repository.js';
import { DevolucionesService } from './devoluciones.service.js';
import { DevolucionesWatcher } from './devoluciones.watcher.js';
import { FICHERO_DEVOLUCION_WRITER, FicheroDevolucionTxtWriter } from './fichero-devolucion.writer.js';

/** Devoluciones (FEDICOM 5.4): mismo esquema que los pedidos, con su propia carpeta para Sage. */
@Module({
  controllers: [DevolucionesController, AlbaranesDevolucionController],
  providers: [
    DevolucionesService,
    DevolucionesWatcher,
    { provide: DEVOLUCIONES_REPOSITORY, useClass: DevolucionesSqlRepository },
    {
      provide: FICHERO_DEVOLUCION_WRITER,
      useFactory: () =>
        new FicheroDevolucionTxtWriter({
          dir: resolve(env.DEVOLUCIONES_DIR),
          historicoDir: env.DEVOLUCIONES_HISTORICO_DIR ? resolve(env.DEVOLUCIONES_HISTORICO_DIR) : '',
          tiempoLimiteMs: env.PEDIDOS_TIEMPO_LIMITE_MS,
        }),
    },
  ],
})
export class DevolucionesModule {}
