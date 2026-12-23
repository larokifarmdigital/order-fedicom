/**
 * Códigos del protocolo FEDICOM v3.4.14 (anexo 8 del PDF).
 * Se copian tal cual: los programas de farmacia esperan exactamente estos códigos.
 */

/** 8.1 Tipos de notificación */
export const TIPOS_NOTIFICACION = {
  '01': 'Teléfono',
  '02': 'Correo electrónico',
  '03': 'App',
} as const;

/** 8.2 Códigos de ubicación */
export const CODIGOS_UBICACION = {
  '01': 'Manual',
  '02': 'Robot',
  '03': 'Cubeta separada',
} as const;

/** 8.3 Códigos de estado de servicio */
export const ESTADOS_SERVICIO = {
  PP: 'Propuesta pendiente de aceptación',
  PR: 'Propuesta rechazada',
  PA: 'Propuesta aceptada',
  SC: 'Servicio confirmado',
  SR: 'Servicio rechazado',
} as const;

/** 8.4 Códigos de motivo de devolución. 01 y 02 no están habilitados (retrocompatibilidad). */
export const MOTIVOS_DEVOLUCION = {
  '03': 'Falta género',
  '04': 'Mal estado',
  '05': 'Mal servido',
  '06': 'No interesa',
  '07': 'Mal anotado',
  '08': 'Error en el precio',
  '09': 'Defecto de calidad',
  '10': 'Otros',
  '11': 'Estupefaciente caducado o retirado por alerta sanitaria',
  '12': 'Género sobrante',
  '13': 'Próximo a caducar',
} as const;
export type CodigoMotivoDevolucion = keyof typeof MOTIVOS_DEVOLUCION;

/** 8.6.1 Errores de autenticación */
export const ERRORES_AUTH = {
  'AUTH-001': 'Usuario no autentificado',
  'AUTH-002': 'Token inválido',
  'AUTH-003': 'El parámetro "user" es inválido',
  'AUTH-004': 'El parámetro "password" es inválido',
  'AUTH-005': 'Usuario o contraseña inválidos',
  'AUTH-006': 'El usuario no tiene permisos para realizar esta acción',
} as const;

/** 8.6.2 Errores en pedidos */
export const ERRORES_PEDIDO = {
  'PED-ERR-001': 'El pedido solicitado no existe.',
  'PED-ERR-002': 'El parámetro "codigoCliente" es inválido',
  'PED-ERR-003': 'El parámetro "tipoPedido" es inválido',
  'PED-ERR-004': 'El parámetro "lineas" es inválido',
  'PED-ERR-005': 'El parámetro "numeroPedido" es inválido',
  'PED-ERR-006': 'El parámetro "numeroPedidoOrigen" es inválido',
  'PED-ERR-007': 'El parámetro "fechaServicio" es inválido',
  'PED-ERR-008': 'Pedido duplicado',
  'PED-ERR-009': "El parámetro 'tipo' de la notificación es inválido",
  'PED-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.6.3 Errores en líneas de pedido */
export const ERRORES_LINEA_PEDIDO = {
  'LIN-PED-ERR-001': 'El parámetro "codigoArticulo" es inválido',
  'LIN-PED-ERR-002': 'El parámetro "cantidad" es inválido',
  'LIN-PED-ERR-003': 'El parámetro "orden" es inválido',
  'LIN-PED-ERR-004': 'El parámetro "estadoServicio" es inválido',
  'LIN-PED-ERR-005': 'El parámetro "fechaLimiteServicio" es inválido',
  'LIN-PED-ERR-006': 'El parámetro "codigoUbicacion" es inválido',
  'LIN-PED-ERR-007': 'El parámetro "valeEstupefaciente" es inválido',
  'LIN-PED-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.5 Códigos de impuesto */
export const TIPOS_IMPUESTO = {
  'IVA-GENERAL': 'Impuesto sobre el Valor Añadido (España) General',
  'IVA-REDUCIDO': 'Impuesto sobre el Valor Añadido (España) Reducido',
  'IVA-SUPERREDUCIDO': 'Impuesto sobre el Valor Añadido (España) Superreducido',
  IGIC: 'Impuesto General Indirecto Canario',
  IPSI: 'Impuesto sobre la Producción, los Servicios y la Importación',
  'IVA-CERO': 'Sin IVA',
} as const;
export type TipoImpuesto = keyof typeof TIPOS_IMPUESTO;

/** 8.6.4 Errores en devoluciones */
export const ERRORES_DEVOLUCION = {
  'DEV-ERR-001': 'La devolución solicitada no existe',
  'DEV-ERR-002': 'El parámetro "codigoCliente" es inválido',
  'DEV-ERR-003': 'El parámetro "lineas" es inválido',
  'DEV-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.6.5 Errores en líneas de devolución */
export const ERRORES_LINEA_DEVOLUCION = {
  'LIN-DEV-ERR-001': 'El parámetro "numeroAlbaran" es inválido',
  'LIN-DEV-ERR-002': 'El parámetro "fechaAlbaran" es inválido',
  'LIN-DEV-ERR-003': 'El parámetro "codigoArticulo" es inválido',
  'LIN-DEV-ERR-004': 'El parámetro "cantidad" es inválido',
  'LIN-DEV-ERR-005': 'El parámetro "codigoMotivo" es inválido',
  'LIN-DEV-ERR-006': 'Plazo de devolución excedido',
  'LIN-DEV-ERR-007': 'El albarán no existe',
  'LIN-DEV-ERR-008': 'El parámetro "valeEstupefaciente" para artículos de tipo estupefacientes es inválido',
  'LIN-DEV-ERR-009': 'La cantidad para devolver excede lo permitido',
  'LIN-DEV-ERR-010': 'El parámetro ordenLineaAlbaran es inválido',
  'LIN-DEV-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.6.6 Errores de albaranes */
export const ERRORES_ALBARAN = {
  'ALB-ERR-001': 'El albarán solicitado no existe',
  'ALB-ERR-002': 'El parámetro "codigoCliente" es inválido',
  'ALB-ERR-003': 'El parámetro "numeroAlbaran" es inválido',
  'ALB-ERR-004': 'El parámetro "fechaAlbaran" es inválido',
  'ALB-ERR-005': 'El parámetro "fechaDesde" es inválido',
  'ALB-ERR-006': 'El parámetro "fechaHasta" es inválido',
  'ALB-ERR-007': 'El parámetro "offset" es inválido',
  'ALB-ERR-008': 'El parámetro "limit" es inválido',
  'ALB-ERR-009': 'El intervalo entre el parámetro "fechaDesde" y "fechaHasta" no puede ser superior a un año.',
  'ALB-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.6.8 Errores de retorno de lotes y caducidades (confirmación de albarán) */
export const ERRORES_CONFIRMACION = {
  'CONF-ERR-001': 'El parámetro "numeroAlbaran" es inválido',
  'CONF-ERR-002': 'El parámetro "fechaAlbaran" es inválido',
  'CONF-ERR-003': 'El albarán no existe',
  'CONF-ERR-004': 'El parámetro "líneas" es invalido',
  'CONF-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.6.9 Errores en líneas de retorno de lotes y caducidades */
export const ERRORES_LINEA_CONFIRMACION = {
  'LIN-CONF-ERR-001': 'El parámetro "codigoArticulo" es inválido',
  'LIN-CONF-ERR-002': 'El parámetro "lote" es inválido',
  'LIN-CONF-ERR-003': 'El parámetro "fechaCaducidad" es inválido',
  'LIN-CONF-ERR-004': 'La línea ya ha sido recibida anteriormente',
  'LIN-CONF-ERR-005': 'El articulo no se encuentra en el albarán indicado',
  'LIN-CONF-ERR-999': 'Error genérico y no tipificado',
} as const;

/** 8.7.1 Incidencias en pedidos */
export const INCIDENCIAS_PEDIDO = {
  'PED-WARN-001':
    'Pedido recibido pero pendiente de tramitar. Consulte o reintente más tarde para obtener toda la información',
  'PED-WARN-999': 'Incidencia genérica y no tipificada',
} as const;

/** 8.7.2 Incidencias en líneas de pedido */
export const INCIDENCIAS_LINEA_PEDIDO = {
  'LIN-PED-WARN-001': 'No hay existencias',
  'LIN-PED-WARN-002': 'No sirven',
  'LIN-PED-WARN-003': 'No trabajado',
  'LIN-PED-WARN-004': 'Desconocido',
  'LIN-PED-WARN-005': 'Estupefaciente',
  'LIN-PED-WARN-006': 'Por encargo',
  'LIN-PED-WARN-007': 'Próximo a dar de baja',
  'LIN-PED-WARN-008': 'Pasado a otro almacén',
  'LIN-PED-WARN-009': 'Nueva especialidad',
  'LIN-PED-WARN-010': 'Baja temporal',
  'LIN-PED-WARN-011': 'Baja',
  'LIN-PED-WARN-012': 'Cursado encargo',
  'LIN-PED-WARN-013': 'Suministro limitado',
  'LIN-PED-WARN-014': 'Retirado por sanidad',
  'LIN-PED-WARN-015': 'Estupefaciente sin vale',
  'LIN-PED-WARN-016': 'No es estupefaciente',
  'LIN-PED-WARN-017': 'Lote incorrecto',
  'LIN-PED-WARN-018': 'Fecha de caducidad incorrecta',
  'LIN-PED-WARN-019': 'Entrega total demorada',
  'LIN-PED-WARN-020': 'Entrega parcial demorada',
  'LIN-PED-WARN-021': 'El stock ha sido desbloqueado y la propuesta no aceptada',
  'LIN-PED-WARN-999': 'Incidencia genérica y no tipificada',
} as const;

/** Todos los códigos de error e incidencia en un único mapa. */
export const CODIGOS_FEDICOM = {
  ...ERRORES_AUTH,
  ...ERRORES_PEDIDO,
  ...ERRORES_LINEA_PEDIDO,
  ...ERRORES_DEVOLUCION,
  ...ERRORES_LINEA_DEVOLUCION,
  ...ERRORES_ALBARAN,
  ...ERRORES_CONFIRMACION,
  ...ERRORES_LINEA_CONFIRMACION,
  ...INCIDENCIAS_PEDIDO,
  ...INCIDENCIAS_LINEA_PEDIDO,
} as const;
export type CodigoFedicom = keyof typeof CODIGOS_FEDICOM;

/** Crea un error/incidencia con la descripción oficial (o una personalizada). */
export function fedicomError(codigo: CodigoFedicom, descripcion?: string) {
  return { codigo, descripcion: descripcion ?? CODIGOS_FEDICOM[codigo] };
}
