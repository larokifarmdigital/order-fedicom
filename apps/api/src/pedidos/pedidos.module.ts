import { Module } from '@nestjs/common';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { FICHERO_PEDIDO_WRITER, FicheroPedidoJsonProvisionalWriter } from './fichero-pedido.writer.js';
import { PedidosController } from './pedidos.controller.js';
import { PEDIDOS_REPOSITORY, PedidosSqlRepository } from './pedidos.repository.js';
import { PedidosService } from './pedidos.service.js';
import { RecogidaSageWatcher } from './recogida-sage.watcher.js';

@Module({
  controllers: [PedidosController],
  providers: [
    PedidosService,
    RecogidaSageWatcher,
    { provide: PEDIDOS_REPOSITORY, useClass: PedidosSqlRepository },
    // Cambiar aquí por el writer con el formato real cuando se conozca.
    {
      provide: FICHERO_PEDIDO_WRITER,
      useFactory: () =>
        new FicheroPedidoJsonProvisionalWriter({
          dir: resolve(env.PEDIDOS_DIR),
          historicoDir: env.PEDIDOS_HISTORICO_DIR ? resolve(env.PEDIDOS_HISTORICO_DIR) : '',
          tiempoLimiteMs: env.PEDIDOS_TIEMPO_LIMITE_MS,
        }),
    },
  ],
  exports: [PEDIDOS_REPOSITORY],
})
export class PedidosModule {}
