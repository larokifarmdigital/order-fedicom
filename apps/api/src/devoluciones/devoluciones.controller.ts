import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { Devolucion } from '@larokifarm/fedicom';
import { z } from 'zod';
import type { SesionToken } from '../auth/auth.service.js';
import { JwtGuard, Sesion } from '../auth/jwt.guard.js';
import { DevolucionesService } from './devoluciones.service.js';

/** ?limite= entre 1 y 200; cualquier otro valor → 50. */
const limiteHistorial = z.coerce.number().int().min(1).max(200).catch(50);

/**
 * FEDICOM 5.4:
 *  POST /api/devoluciones                    → crear (201 todo correcto · 206 con líneas erróneas). Responde una LISTA.
 *  GET  /api/devoluciones/:numeroDevolucion  → consultar
 * Propio (no FEDICOM), con /web/ delante para distinguirlo:
 *  GET  /api/web/devoluciones?limite=50      → historial de la farmacia (o de todas si es admin)
 */
@Controller()
@UseGuards(JwtGuard)
export class DevolucionesController {
  constructor(private readonly devoluciones: DevolucionesService) {}

  @Post('devoluciones')
  async crear(@Body() body: unknown, @Sesion() sesion: SesionToken, @Res({ passthrough: true }) res: Response): Promise<Devolucion[]> {
    const { status, devoluciones } = await this.devoluciones.crear(body, sesion);
    res.status(status);
    return devoluciones;
  }

  @Get('web/devoluciones')
  historial(@Sesion() sesion: SesionToken, @Query('limite') limite?: string) {
    return this.devoluciones.historial(sesion, limiteHistorial.parse(limite ?? 50));
  }

  @Get('devoluciones/:numeroDevolucion')
  consultar(@Param('numeroDevolucion') numero: string, @Sesion() sesion: SesionToken): Promise<Devolucion> {
    return this.devoluciones.consultar(numero, sesion);
  }
}
