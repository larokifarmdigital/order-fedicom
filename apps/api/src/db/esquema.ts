/**
 * Tablas de la BD propia de la plataforma (NO es la BD de Sage: Sage solo se lee).
 * Hoy SQLite (un fichero); más adelante puede pasar a una base nueva en el SQL Server
 * cambiando solo el dialecto de Kysely (ver conexion.ts).
 */

export interface TablaPedidos {
  numero_pedido: string;
  codigo_cliente: string;
  numero_pedido_origen: string;
  usuario: string;
  /** ISO 8601 */
  fecha_pedido: string;
  estado: string;
  fichero: string | null;
  observaciones: string | null;
}

export interface TablaPedidoLineas {
  numero_pedido: string;
  /** Posición de la línea dentro del pedido (0, 1, 2…). No es el "orden" FEDICOM, que puede repetirse. */
  posicion: number;
  orden: number;
  /** Tal como lo mandó la farmacia (CN7, EAN13 o el de Sage): se le responde con este. */
  codigo_articulo: string;
  /** CodigoArticulo de Sage (6 cifras). null en pedidos anteriores a la migración 0003 (eran iguales). */
  codigo_sage: string | null;
  descripcion_articulo: string | null;
  cantidad: number;
  cantidad_falta: number;
  precio: number | null;
  observaciones: string | null;
  /** Lista de incidencias FEDICOM en JSON. */
  incidencias: string | null;
}

export interface TablaDevoluciones {
  numero_devolucion: string;
  codigo_cliente: string;
  usuario: string;
  /** ISO 8601 */
  fecha_devolucion: string;
  estado: string;
  fichero: string | null;
  observaciones: string | null;
}

export interface TablaDevolucionLineas {
  numero_devolucion: string;
  posicion: number;
  orden: number;
  numero_albaran: string;
  /** dd/MM/yyyy */
  fecha_albaran: string;
  orden_linea_albaran: number | null;
  codigo_articulo: string;
  descripcion_articulo: string | null;
  cantidad: number;
  codigo_motivo: string;
  lote: string | null;
  /** dd/MM/yyyy */
  fecha_caducidad: string | null;
  observaciones: string | null;
}

/** FEDICOM 5.7: una línea confirmada de un albarán recibido. */
export interface TablaConfirmacionesAlbaran {
  codigo_cliente: string;
  /** «Serie/Número» de Sage */
  numero_albaran: string;
  /** dd/MM/yyyy */
  fecha_albaran: string;
  /** Tal como lo mandó la farmacia (CN7). */
  codigo_articulo: string;
  /** CodigoArticulo de Sage (CN6). */
  codigo_sage: string;
  lote: string | null;
  /** dd/MM/yyyy */
  fecha_caducidad: string | null;
  usuario: string;
  /** ISO 8601 */
  fecha_confirmacion: string;
}

export interface BaseDatos {
  pedidos: TablaPedidos;
  pedido_lineas: TablaPedidoLineas;
  devoluciones: TablaDevoluciones;
  devolucion_lineas: TablaDevolucionLineas;
  confirmaciones_albaran: TablaConfirmacionesAlbaran;
}
