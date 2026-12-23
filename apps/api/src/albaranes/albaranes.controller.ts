import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Albaran, ConfirmacionAlbaran } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { JwtGuard, Sesion } from '../auth/jwt.guard.js';
import { FedicomException } from '../common/fedicom.exception.js';
import { AlbaranesService } from './albaranes.service.js';

/**
 * FEDICOM 5.6 y 5.7 (solo lectura de Sage):
 *  GET  /api/albaranes?codigoCliente=…&fechaDesde=&fechaHasta=&offset=&limit=   → lista (cabecera X-Total-Count)
 *  GET  /api/albaranes/{numeroAlbaran}                                       → un albarán (JSON; PDF no disponible)
 *  POST /api/albaranes/confirmacion                                          → la farmacia confirma lote y caducidad
 * El número de albarán es «Serie/Número» (Conc/12501): también se acepta sin codificar la barra (/albaranes/Conc/12501).
 */
@Controller('albaranes')
@UseGuards(JwtGuard)
export class AlbaranesController {
  constructor(private readonly albaranes: AlbaranesService) {}

  @Get()
  async listar(@Query() query: Record<string, unknown>, @Sesion() sesion: SesionToken, @Res({ passthrough: true }) res: Response): Promise<Albaran[]> {
    const { total, albaranes } = await this.albaranes.listar(query, sesion);
    res.setHeader('X-Total-Count', String(total));
    return albaranes;
  }

  @Post('confirmacion')
  @HttpCode(200)
  confirmar(@Body() body: unknown, @Sesion() sesion: SesionToken): Promise<ConfirmacionAlbaran> {
    return this.albaranes.confirmar(body, sesion);
  }

  @Get(':serie/:numero')
  conBarra(
    @Param('serie') serie: string,
    @Param('numero') numero: string,
    @Query('codigoCliente') codigoCliente: string | undefined,
    @Sesion() sesion: SesionToken,
    @Req() req: Request,
  ): Promise<Albaran> {
    return this.obtener(`${serie}/${numero}`, codigoCliente, sesion, req);
  }

  @Get(':numeroAlbaran')
  uno(
    @Param('numeroAlbaran') numeroAlbaran: string,
    @Query('codigoCliente') codigoCliente: string | undefined,
    @Sesion() sesion: SesionToken,
    @Req() req: Request,
  ): Promise<Albaran> {
    return this.obtener(numeroAlbaran, codigoCliente, sesion, req);
  }

  private obtener(numeroAlbaran: string, codigoCliente: string | undefined, sesion: SesionToken, req: Request): Promise<Albaran> {
    // FEDICOM permite pedir el albarán en PDF; aún no lo generamos.
    if (req.accepts(['application/json', 'application/pdf']) === 'application/pdf') {
      throw new FedicomException(406, 'ALB-ERR-999', 'El albarán en PDF no está disponible: pídalo en JSON');
    }
    return this.albaranes.obtener(numeroAlbaran, codigoCliente || undefined, sesion);
  }
}
