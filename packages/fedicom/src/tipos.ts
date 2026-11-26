/**
 * Tipos del protocolo FEDICOM v3.4.14 (sección 7 del PDF "Tipos de datos").
 *
 * Convenciones del protocolo (sección 3.1):
 *  - date     → string "dd/MM/yyyy"            (ej. "24/03/2017")
 *  - datetime → string "dd/MM/yyyy HH:mm:ss"   (ej. "24/03/2017 12:02:32")
 *
 * Los campos marcados "Salida" solo los rellena el distribuidor (nuestra API)
 * en la respuesta; la farmacia no los envía.
 */

/** 7.23 Error y 7.24 Incidencia comparten la misma forma. */
export interface ErrorFedicom {
  codigo: string;
  descripcion: string;
}
export type Incidencia = ErrorFedicom;

/** 5.1 Autenticación */
export interface PeticionAutenticacion {
  user: string;
  password: string;
}
export interface RespuestaAutenticacion {
  auth_token: string;
}

/** 7.6 Notificación. tipo: ver anexo 8.1 (01 teléfono, 02 email, 03 app). */
export interface Notificacion {
  tipo: string;
  valor: string;
}

/** 7.7 Condición */
export interface Condicion {
  codigo: string;
  fechaInicio?: string;
  fechaFin?: string;
}

/** 7.8 Servicio aplazado */
export interface ServicioAplazado {
  fechaServicio: string;
  cantidad: number;
}

/** 7.3 Línea de pedido */
export interface LineaPedido {
  /** Entrada/Salida. Si no se envía, lo genera el distribuidor. */
  orden?: number;
  /** Obligatorio. CN7 o EAN13. */
  codigoArticulo: string;
  /** Salida */
  descripcionArticulo?: string;
  /** Salida */
  codigoArticuloSustituyente?: string;
  /** Anexo 8.2 (01 manual, 02 robot, 03 cubeta separada) */
  codigoUbicacion?: string;
  /** Obligatorio en POST. */
  cantidad: number;
  /** Salida: unidades que no se sirven de inmediato. */
  cantidadFalta?: number;
  /** Salida */
  cantidadBonificacion?: number;
  /** Salida */
  cantidadBonificacionFalta?: number;
  /** Salida: precio de venta a la farmacia. */
  precio?: number;
  descuentoPorcentaje?: number;
  descuentoImporte?: number;
  cargoPorcentaje?: number;
  cargoImporte?: number;
  valeEstupefaciente?: string;
  /** Salida */
  codigoAlmacenServicio?: string;
  condicion?: Condicion;
  /** Por defecto false. (Servicio demorado: fuera de alcance por ahora.) */
  servicioDemorado?: boolean;
  /** Anexo 8.3 */
  estadoServicio?: string;
  fechaLimiteServicio?: string;
  servicioAplazado?: ServicioAplazado;
  observaciones?: string;
  /** Salida: errores y/o incidencias de la línea. */
  incidencias?: Incidencia[];
}

/** 7.2 Pedido */
export interface Pedido {
  /** Salida en POST (lo asigna el distribuidor). */
  numeroPedido?: string;
  /** Obligatorio */
  codigoCliente: string;
  notificaciones?: Notificacion[];
  direccionEnvio?: string;
  codigoAlmacenServicio?: string;
  /** Obligatorio. Máximo 10 caracteres. Número que asigna el software de farmacia. */
  numeroPedidoOrigen: string;
  tipoPedido?: string;
  /** Salida */
  fechaPedido?: string;
  fechaServicio?: string;
  aplazamiento?: number;
  /** Salida */
  empresaFacturadora?: string;
  observaciones?: string;
  /** Obligatorio */
  lineas: LineaPedido[];
  /** Salida */
  incidencias?: Incidencia[];
  /** Salida */
  alertas?: string[];
}

/** 7.5 Línea de devolución */
export interface LineaDevolucion {
  orden?: number;
  /** Obligatorio */
  numeroAlbaran: string;
  /** Obligatorio. Formato date. */
  fechaAlbaran: string;
  ordenLineaAlbaran?: number;
  /** Obligatorio. Solo CN7. */
  codigoArticulo: string;
  /** Salida */
  descripcionArticulo?: string;
  /** Obligatorio */
  cantidad: number;
  lote?: string;
  fechaCaducidad?: string;
  /** Obligatorio. Ver anexo 8.4 (MOTIVOS_DEVOLUCION). */
  codigoMotivo: string;
  /** Salida */
  descripcionMotivo?: string;
  valeEstupefaciente?: string;
  observaciones?: string;
  /** Salida */
  incidencias?: Incidencia[];
}

/** 7.4 Devolución */
export interface Devolucion {
  /** Salida */
  numeroDevolucion?: string;
  /** Salida */
  fechaDevolucion?: string;
  /** Salida */
  codigoRecogida?: string;
  /** Obligatorio */
  codigoCliente: string;
  /** Salida */
  numeroAlbaranAbono?: string;
  /** Salida */
  fechaAlbaranAbono?: string;
  /** Salida */
  empresaFacturadora?: string;
  observaciones?: string;
  /** Obligatorio */
  lineas: LineaDevolucion[];
  /** Salida */
  incidencias?: Incidencia[];
}
