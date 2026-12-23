import { Module } from '@nestjs/common';
import { PedidosModule } from '../pedidos/pedidos.module.js';
import { AlbaranesController } from './albaranes.controller.js';
import { AlbaranesService } from './albaranes.service.js';
import { CONFIRMACIONES_REPOSITORY, ConfirmacionesSqlRepository } from './confirmaciones.repository.js';

/** Albaranes FEDICOM (5.6) y confirmación de recepción (5.7). */
@Module({
  imports: [PedidosModule],
  controllers: [AlbaranesController],
  providers: [AlbaranesService, { provide: CONFIRMACIONES_REPOSITORY, useClass: ConfirmacionesSqlRepository }],
})
export class AlbaranesModule {}
