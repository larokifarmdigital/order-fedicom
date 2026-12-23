import { escribirAtomico, ubicarFichero, type OpcionesCarpeta, type UbicacionFichero } from '../common/carpeta-sage.js';
import type { PedidoGuardado } from './pedidos.repository.js';

export type { UbicacionFichero } from '../common/carpeta-sage.js';

/**
 * PUERTO: escribe el fichero de pedido que Sage recoge de la carpeta compartida.
 * Separado del resto para poder cambiar el FORMATO sin tocar la lógica de pedidos.
 */
export interface FicheroPedidoWriter {
  /** Nombre que tendrá el fichero del pedido (se guarda en la BD antes de escribirlo). */
  nombreFichero(numeroPedido: string, fecha: Date): string;
  /** Escribe el fichero con el nombre guardado en `pedido.fichero`. Lanza TiempoAgotadoError si la carpeta no responde a tiempo. */
  escribir(pedido: PedidoGuardado): Promise<void>;
  /** Dónde está el fichero (ver common/carpeta-sage.ts). */
  ubicar(nombreFichero: string): Promise<UbicacionFichero>;
}
export const FICHERO_PEDIDO_WRITER = Symbol('FICHERO_PEDIDO_WRITER');

export interface OpcionesFicheroPedido extends OpcionesCarpeta {
  /** Primer bloque del nombre (4 cifras). El canal FEDICOM actual usa 0001: el nuestro debe ser otro para no pisar sus ficheros. */
  prefijo: string;
}

const RE_ARTICULO = /^\d{6}$/;
const MAX_UNIDADES = 999;

const cifras = (n: number, largo: number) => String(n).padStart(largo, '0');

/**
 * Formato .ped del importador actual de Sage (docs/formato-fichero-pedido.md), deducido de sus ficheros reales.
 * Una línea por artículo, 21 caracteres sin separadores, CRLF:
 *   codigoCliente (9) + codigoArticulo (6) + unidades pedidas (3) + unidades en falta (3)
 * Sage crea la línea con "pedidas − falta"; las líneas todo en falta las ignora (se escriben igual, como hace el canal actual).
 */
export function contenidoFichero(pedido: PedidoGuardado): string {
  if (!/^\d{9}$/.test(pedido.codigoCliente)) throw new Error(`Pedido ${pedido.numeroPedido}: codigoCliente "${pedido.codigoCliente}" no cabe en el formato .ped`);
  const filas = pedido.lineas.flatMap((l) => {
    const codigo = l.codigoSage ?? l.codigoArticulo;
    const falta = l.cantidadFalta ?? 0;
    // Artículos que no existen en Sage (todo en falta) no se pueden escribir y Sage tampoco los importaría.
    if (!RE_ARTICULO.test(codigo)) {
      if (falta >= l.cantidad) return [];
      throw new Error(`Pedido ${pedido.numeroPedido}: el artículo "${codigo}" no cabe en el formato .ped (6 cifras)`);
    }
    if (l.cantidad > MAX_UNIDADES) throw new Error(`Pedido ${pedido.numeroPedido}: más de ${MAX_UNIDADES} unidades de ${codigo}`);
    return [`${pedido.codigoCliente}${codigo}${cifras(l.cantidad, 3)}${cifras(falta, 3)}`];
  });
  return filas.join('\r\n') + '\r\n';
}

/**
 * ADAPTADOR: `<prefijo>_ddmmaa_hhmmss_NNN.ped`, igual que el canal actual (`0001_221226_081651_008.ped`).
 * NNN = contador del día empezando en 000 (sale del número LK); con la hora, el nombre no se repite.
 * Escritura atómica (ver common/carpeta-sage.ts).
 */
export class FicheroPedidoPedWriter implements FicheroPedidoWriter {
  constructor(private readonly opciones: OpcionesFicheroPedido) {
    if (!/^\d{4}$/.test(opciones.prefijo)) throw new Error(`Prefijo de fichero de pedido no válido: "${opciones.prefijo}" (4 cifras)`);
  }

  nombreFichero(numeroPedido: string, fecha: Date): string {
    const delDia = (Number(numeroPedido.slice(-4)) - 1) % 1000;
    const d = fecha;
    const dia = `${cifras(d.getDate(), 2)}${cifras(d.getMonth() + 1, 2)}${cifras(d.getFullYear() % 100, 2)}`;
    const hora = `${cifras(d.getHours(), 2)}${cifras(d.getMinutes(), 2)}${cifras(d.getSeconds(), 2)}`;
    return `${this.opciones.prefijo}_${dia}_${hora}_${cifras(delDia, 3)}.ped`;
  }

  async escribir(pedido: PedidoGuardado): Promise<void> {
    if (!pedido.fichero) throw new Error(`Pedido ${pedido.numeroPedido}: sin nombre de fichero`);
    await escribirAtomico(this.opciones, pedido.fichero, contenidoFichero(pedido));
  }

  async ubicar(nombreFichero: string): Promise<UbicacionFichero> {
    return ubicarFichero(this.opciones, nombreFichero);
  }
}
