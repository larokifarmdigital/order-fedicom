/**
 * PUERTO de acceso a Sage 200c. El resto de la API solo conoce esta interfaz,
 * no sabe si los datos vienen de SQL Server o de un CSV de ejemplo.
 */

/** Artículo tal como lo necesita la API (sin costes ni márgenes: esos datos no salen de Sage). */
export interface ArticuloSage {
  codigoArticulo: string;
  descripcion: string;
  familia: string | null;
  /** Precio que paga la farmacia (PrecioVenta en Sage). */
  precioVenta: number;
  /** PVP (PrecioVentaPublico en Sage). */
  pvp: number;
  /** Saldo − pendiente de servir, sumando los almacenes configurados. Puede ser negativo. */
  stockDisponible: number;
}

export interface SagePort {
  /** Busca por texto en descripción o código. Máximo `limite` resultados. */
  buscarArticulos(texto: string, limite: number): Promise<ArticuloSage[]>;
  /** Devuelve los artículos pedidos por código (los que no existan no aparecen en el resultado). */
  articulosPorCodigo(codigos: string[]): Promise<Map<string, ArticuloSage>>;
  /** Comprueba la conexión (para /api/salud). */
  comprobarConexion(): Promise<boolean>;
}

export const SAGE_PORT = Symbol('SAGE_PORT');
