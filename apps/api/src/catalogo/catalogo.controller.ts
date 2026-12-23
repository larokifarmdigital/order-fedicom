import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard.js';
import { CatalogoService, type ArticuloCatalogo } from './catalogo.service.js';

/**
 * Endpoints PROPIOS (no son FEDICOM: el protocolo no define búsqueda de catálogo).
 *  GET /api/web/catalogo?q=ibuprofeno         → búsqueda (mín. 2 caracteres)
 *  GET /api/web/catalogo/stock?codigos=a,b,c  → refresco de disponibilidad (carrito, productos visibles)
 */
@Controller('web/catalogo')
@UseGuards(JwtGuard)
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get()
  async buscar(@Query('q') q = ''): Promise<ArticuloCatalogo[]> {
    const texto = q.trim();
    return texto.length < 2 ? [] : this.catalogo.buscar(texto);
  }

  @Get('stock')
  async stock(@Query('codigos') codigos = ''): Promise<ArticuloCatalogo[]> {
    const lista = codigos.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 200);
    return this.catalogo.porCodigos(lista);
  }
}
