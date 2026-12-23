import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { SesionToken } from '../auth/auth.service.js';
import { JwtGuard, Sesion } from '../auth/jwt.guard.js';
import { DevolucionesService } from './devoluciones.service.js';

/**
 * Propio (no FEDICOM): albaranes de la farmacia para elegir qué devolver. Solo lectura de Sage.
 *  GET /api/web/albaranes?buscar=                           → albaranes dentro del plazo (buscar: nº de albarán o de pedido, o artículo)
 *  GET /api/web/albaranes/detalle?numero=Conc/123&fecha=dd/MM/yyyy → líneas con lo que aún se puede devolver
 *  GET /api/web/albaranes/sage?numero=&fecha=               → SOLO PRUEBAS (MOSTRAR_DATOS_SAGE): todas las columnas de Sage
 * (Número y fecha por query: el número lleva «/».) Los albaranes FEDICOM están en albaranes/.
 */
@Controller('web/albaranes')
@UseGuards(JwtGuard)
export class AlbaranesDevolucionController {
  constructor(private readonly devoluciones: DevolucionesService) {}

  @Get()
  listar(@Sesion() sesion: SesionToken, @Query('buscar') buscar?: string) {
    return this.devoluciones.albaranes(sesion, buscar);
  }

  @Get('sage')
  enBruto(@Sesion() sesion: SesionToken, @Query('numero') numero = '', @Query('fecha') fecha = '') {
    return this.devoluciones.albaranEnBruto(sesion, numero, fecha);
  }

  @Get('detalle')
  detalle(@Sesion() sesion: SesionToken, @Query('numero') numero = '', @Query('fecha') fecha = '') {
    return this.devoluciones.albaran(sesion, numero, fecha);
  }
}
