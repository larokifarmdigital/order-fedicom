import { Controller, Get, UseGuards } from '@nestjs/common';
import { FEDICOM_VERSION } from '@larokifarm/fedicom';
import { JwtGuard } from '../auth/jwt.guard.js';

/** Recursos FEDICOM que implementa este servidor. */
const ENDPOINTS = [
  { url: '/pedidos', method: 'POST', description: 'Creación de un pedido' },
  { url: '/pedidos/{numeroPedido}', method: 'GET', description: 'Consulta de un pedido' },
  { url: '/devoluciones', method: 'POST', description: 'Creación de una devolución' },
  { url: '/devoluciones/{numeroDevolucion}', method: 'GET', description: 'Consulta de una devolución' },
  { url: '/albaranes', method: 'GET', description: 'Consulta de albaranes' },
  { url: '/albaranes/{numeroAlbaran}', method: 'GET', description: 'Obtención de un albarán' },
  { url: '/albaranes/confirmacion', method: 'POST', description: 'Confirmación de recepción de un albarán' },
];

/** FEDICOM 5.2 — GET /endpoint-fedicom-protocol-versions: versión del protocolo de cada endpoint. */
@Controller('endpoint-fedicom-protocol-versions')
@UseGuards(JwtGuard)
export class VersionesController {
  @Get()
  versiones() {
    return ENDPOINTS.map((e) => ({ ...e, protocolVersion: FEDICOM_VERSION }));
  }
}
