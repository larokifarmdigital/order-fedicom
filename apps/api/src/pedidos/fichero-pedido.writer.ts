import { aFechaHoraFedicom } from '@larokifarm/fedicom';
import { escribirAtomico, limpio, ubicarFichero, type OpcionesCarpeta, type UbicacionFichero } from '../common/carpeta-sage.js';
import type { PedidoGuardado } from './pedidos.repository.js';

export type { UbicacionFichero } from '../common/carpeta-sage.js';

/**
 * PUERTO: escribe el fichero de pedido que Sage recoge de la carpeta compartida.
 * Separado del resto para poder cambiar el FORMATO sin tocar la lógica de pedidos.
 */
export interface FicheroPedidoWriter {
  /** Nombre que tendrá el fichero del pedido (se guarda en la BD antes de escribirlo). */
  nombreFichero(numeroPedido: string): string;
  /** Escribe el fichero. Lanza TiempoAgotadoError si la carpeta no responde a tiempo. */
  escribir(pedido: PedidoGuardado): Promise<void>;
  /** Dónde está el fichero (ver common/carpeta-sage.ts). */
  ubicar(nombreFichero: string): Promise<UbicacionFichero>;
}
export const FICHERO_PEDIDO_WRITER = Symbol('FICHERO_PEDIDO_WRITER');

/** Carpeta de pedidos (producción: la compartida en WMSLAROKIFARM) y su histórico. */
export type OpcionesFicheroPedido = OpcionesCarpeta;

/** Columnas del fichero, en este orden. Especificación: docs/formato-fichero-pedido.md. */
export const COLUMNAS_FICHERO = [
  'numeroPedido',
  'codigoCliente',
  'numeroPedidoOrigen',
  'fechaPedido',
  'linea',
  'codigoArticulo',
  'cantidad',
  'observaciones',
] as const;

/** Texto con ";", UTF-8 sin BOM, CRLF, cabecera y una fila por línea con unidades SERVIDAS (las faltas no van). */
export function contenidoFichero(pedido: PedidoGuardado): string {
  const fecha = aFechaHoraFedicom(new Date(pedido.fechaPedido));
  const filas = pedido.lineas
    .map((l) => ({ l, servidas: l.cantidad - (l.cantidadFalta ?? 0) }))
    .filter(({ servidas }) => servidas > 0)
    .map(({ l, servidas }) =>
      [
        pedido.numeroPedido,
        pedido.codigoCliente,
        limpio(pedido.numeroPedidoOrigen),
        fecha,
        String(l.orden ?? 0),
        l.codigoArticulo,
        String(servidas),
        limpio(pedido.observaciones),
      ].join(';'),
    );
  return [COLUMNAS_FICHERO.join(';'), ...filas].join('\r\n') + '\r\n';
}

/** ADAPTADOR: PED_<numeroPedido>.txt, escritura atómica (ver common/carpeta-sage.ts). */
export class FicheroPedidoTxtWriter implements FicheroPedidoWriter {
  constructor(private readonly opciones: OpcionesFicheroPedido) {}

  nombreFichero(numeroPedido: string): string {
    return `PED_${numeroPedido}.txt`;
  }

  async escribir(pedido: PedidoGuardado): Promise<void> {
    await escribirAtomico(this.opciones, `PED_${pedido.numeroPedido}`, contenidoFichero(pedido));
  }

  async ubicar(nombreFichero: string): Promise<UbicacionFichero> {
    return ubicarFichero(this.opciones, nombreFichero);
  }
}
