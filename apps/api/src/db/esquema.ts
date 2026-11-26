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
  codigo_articulo: string;
  descripcion_articulo: string | null;
  cantidad: number;
  cantidad_falta: number;
  precio: number | null;
  observaciones: string | null;
  /** Lista de incidencias FEDICOM en JSON. */
  incidencias: string | null;
}

export interface BaseDatos {
  pedidos: TablaPedidos;
  pedido_lineas: TablaPedidoLineas;
}
