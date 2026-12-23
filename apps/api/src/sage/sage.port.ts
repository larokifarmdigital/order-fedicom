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

/** Línea de un albarán servido a una farmacia (sin precios ni costes). */
export interface LineaAlbaranSage {
  /** Número de línea en el albarán (Orden en Sage): FEDICOM «ordenLineaAlbaran». */
  ordenLinea: number;
  codigoArticulo: string;
  descripcion: string;
  /** Unidades servidas en esa línea. */
  unidades: number;
}

/** Albarán de una farmacia. `numeroAlbaran` es «Serie/Número» (ej. Conc/12360), o solo el número si no tiene serie. */
export interface AlbaranSage {
  numeroAlbaran: string;
  /** dd/MM/yyyy */
  fechaAlbaran: string;
  /** Pedido de Sage del que sale el albarán («Serie/Número», ej. Conc/12586). */
  numeroPedido: string | null;
  /** Referencia de la farmacia en el pedido (SuPedido); suele ir vacía. */
  suPedido: string | null;
  lineas: LineaAlbaranSage[];
}

export interface AlbaranResumen {
  numeroAlbaran: string;
  /** dd/MM/yyyy */
  fechaAlbaran: string;
  numeroPedido: string | null;
  suPedido: string | null;
  lineas: number;
  unidades: number;
}

/** SOLO PRUEBAS: el albarán con TODAS sus columnas (sin las privadas), tal como está en Sage. */
export interface AlbaranEnBruto {
  cabecera: Record<string, unknown>;
  lineas: Record<string, unknown>[];
  /** Cuántas columnas se han ocultado por ser privadas (costes, márgenes…). */
  columnasOcultas: number;
}

/** Línea de un albarán con precios e impuestos, para FEDICOM 5.6. Sin costes ni márgenes. */
export interface LineaAlbaranCompletaSage {
  orden: number;
  codigoArticulo: string;
  descripcion: string;
  unidades: number;
  unidadesRegalo: number;
  /** Precio unitario a la farmacia (Precio). */
  precio: number;
  /** PVP actual del artículo (Articulos.PrecioVentaPublico); null si no está. */
  pvp: number | null;
  importeBruto: number;
  /** Sin impuestos, con descuentos. */
  importeNeto: number;
  baseIva: number;
  porcentajeIva: number;
  cuotaIva: number;
  porcentajeRecargo: number;
  cuotaRecargo: number;
  /** Partida (lote); null si no tiene. */
  lote: string | null;
  codigoAlmacen: string | null;
  /** Pedido de Sage de la línea («Serie/Número») y su Ruta (fichero de origen); null si no viene de un pedido. */
  numeroPedido: string | null;
  rutaPedido: string | null;
}

export interface AlbaranCompletoSage {
  /** «Serie/Número», como en AlbaranSage. */
  numeroAlbaran: string;
  /** dd/MM/yyyy */
  fechaAlbaran: string;
  /** «Serie/Número» de la factura; null si aún no está facturado. */
  numeroFactura: string | null;
  fechaFactura: string | null;
  lineas: LineaAlbaranCompletaSage[];
}

/** Búsqueda de albaranes de FEDICOM 5.6. Fechas yyyy-mm-dd. */
export interface FiltroAlbaranes {
  codigoCliente: string;
  desde: string;
  hasta?: string;
  /** «Serie/Número» o solo el número. */
  numeroAlbaran?: string;
  fechaAlbaran?: string;
  /** Pedido de Sage («Serie/Número»). */
  numeroPedidoSage?: string;
  /** Nombre del fichero .ped del que salió el pedido (CabeceraPedidoCliente.Ruta termina en él). */
  ficheroPedido?: string;
  offset: number;
  limit: number;
}

export interface SagePort {
  /** Busca por texto en descripción o código. Máximo `limite` resultados. */
  buscarArticulos(texto: string, limite: number): Promise<ArticuloSage[]>;
  /** Devuelve los artículos pedidos por código (los que no existan no aparecen en el resultado). */
  articulosPorCodigo(codigos: string[]): Promise<Map<string, ArticuloSage>>;
  /** EAN13 → CodigoArticulo, de los que Sage tenga (Articulos.CodigoAlternativo). */
  codigosPorEan(eans: string[]): Promise<Map<string, string>>;
  /**
   * Albaranes de la farmacia desde `desde` (yyyy-mm-dd), más recientes primero. Sin abonos ni series de devolución.
   * `buscar` (opcional): número de albarán o de pedido, o código / parte del nombre de un artículo que venga en él.
   */
  albaranesCliente(codigoCliente: string, desde: string, buscar?: string): Promise<AlbaranResumen[]>;
  /** Un albarán de la farmacia con sus líneas servidas, o null si no existe (o es de otra farmacia). */
  albaran(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranSage | null>;
  /** SOLO PRUEBAS (MOSTRAR_DATOS_SAGE): todas las columnas del albarán y sus líneas, sin las privadas. */
  albaranEnBruto(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranEnBruto | null>;
  /** FEDICOM 5.6: albaranes de la farmacia con líneas, precios e impuestos, más recientes primero, y cuántos hay en total. */
  albaranesCompletos(filtro: FiltroAlbaranes): Promise<{ total: number; albaranes: AlbaranCompletoSage[] }>;
  /** Comprueba la conexión (para /api/web/salud). */
  comprobarConexion(): Promise<boolean>;
}

export const SAGE_PORT = Symbol('SAGE_PORT');

/** «Conc/12360» → { serie: 'Conc', numero: 12360 }; «12360» → { serie: null, numero: 12360 }. null si no es válido. */
export function partirNumeroAlbaran(numeroAlbaran: string): { serie: string | null; numero: number } | null {
  const m = /^(?:(.{1,10})\/)?(\d{1,10})$/.exec(numeroAlbaran.trim());
  return m ? { serie: m[1] ?? null, numero: Number(m[2]) } : null;
}

export const unirNumeroAlbaran = (serie: string, numero: number) => (serie.trim() ? `${serie.trim()}/${numero}` : String(numero));

/** Número de pedido de Sage como texto («Conc/12586»); null si el albarán no viene de un pedido. */
export const unirNumeroPedido = (serie: string | null, numero: number | null) =>
  numero ? unirNumeroAlbaran(serie ?? '', numero) : null;

/** SuPedido sin espacios; null si va vacío. */
export const limpiarSuPedido = (v: string | null) => (v?.trim() ? v.trim() : null);
