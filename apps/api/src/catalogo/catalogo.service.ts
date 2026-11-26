import { Inject, Injectable } from '@nestjs/common';
import { SAGE_PORT, type ArticuloSage, type SagePort } from '../sage/sage.port.js';
import { PEDIDOS_REPOSITORY, type PedidosRepository } from '../pedidos/pedidos.repository.js';

/** Lo que ve la farmacia: sin cantidades de stock, solo disponible / no disponible. */
export interface ArticuloCatalogo {
  codigoArticulo: string;
  descripcion: string;
  familia: string | null;
  precio: number;
  pvp: number;
  disponible: boolean;
}

@Injectable()
export class CatalogoService {
  constructor(
    @Inject(SAGE_PORT) private readonly sage: SagePort,
    @Inject(PEDIDOS_REPOSITORY) private readonly pedidos: PedidosRepository,
  ) {}

  async buscar(texto: string): Promise<ArticuloCatalogo[]> {
    const articulos = await this.sage.buscarArticulos(texto, 50);
    return this.aCatalogo(articulos);
  }

  async porCodigos(codigos: string[]): Promise<ArticuloCatalogo[]> {
    const mapa = await this.sage.articulosPorCodigo(codigos);
    return this.aCatalogo([...mapa.values()]);
  }

  /**
   * Stock real = stock de Sage − unidades de pedidos ya enviados a la carpeta
   * que Sage todavía no ha importado (si no, dos farmacias verían la misma última caja).
   */
  private async aCatalogo(articulos: ArticuloSage[]): Promise<ArticuloCatalogo[]> {
    const pendientes = await this.pedidos.unidadesPendientes(articulos.map((a) => a.codigoArticulo));
    return articulos.map((a) => ({
      codigoArticulo: a.codigoArticulo,
      descripcion: a.descripcion,
      familia: a.familia,
      precio: a.precioVenta,
      pvp: a.pvp,
      disponible: a.stockDisponible - (pendientes.get(a.codigoArticulo) ?? 0) > 0,
    }));
  }
}
