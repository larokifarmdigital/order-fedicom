import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { Pedido } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { JwtGuard, Sesion } from '../auth/jwt.guard.js';
import { z } from 'zod';
import { PedidosService } from './pedidos.service.js';

/** ?limite= entre 1 y 200; cualquier otro valor (vacío, negativo, texto) → 50. */
const limiteHistorial = z.coerce.number().int().min(1).max(200).catch(50);

/**
 * FEDICOM 5.3:
 *  POST /api/pedidos                → crear pedido (201 nuevo · 200 duplicado · 202 pendiente)
 *  GET  /api/pedidos/:numeroPedido  → consultar pedido
 * Propio (no FEDICOM), con /web/ delante para distinguirlo:
 *  GET  /api/web/pedidos?limite=50  → historial de la farmacia (o de todas si es admin)
 */
@Controller()
@UseGuards(JwtGuard)
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Post('pedidos')
  async crear(
    @Body() body: unknown,
    @Sesion() sesion: SesionToken,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Pedido> {
    const { status, pedido } = await this.pedidos.crear(body, sesion);
    res.status(status);
    return pedido;
  }

  @Get('web/pedidos')
  historial(@Sesion() sesion: SesionToken, @Query('limite') limite?: string) {
    return this.pedidos.historial(sesion, limiteHistorial.parse(limite ?? 50));
  }

  @Get('pedidos/:numeroPedido')
  consultar(@Param('numeroPedido') numero: string, @Sesion() sesion: SesionToken): Promise<Pedido> {
    return this.pedidos.consultar(numero, sesion);
  }
}
