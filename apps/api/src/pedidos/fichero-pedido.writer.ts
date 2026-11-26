import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { aFechaHoraFedicom } from '@larokifarm/fedicom';
import { conTiempoLimite } from '../common/tiempo-limite.js';
import type { PedidoGuardado } from './pedidos.repository.js';

/**
 * Dónde está el fichero de un pedido:
 *  - carpeta: Sage aún no lo ha recogido.
 *  - historico: Sage lo ha recogido.
 *  - desaparecido: no está en ninguna de las dos (¿Sage lo rechazó?).
 */
export type UbicacionFichero = 'carpeta' | 'historico' | 'desaparecido';

/**
 * PUERTO: escribe el fichero de pedido que Sage recoge de la carpeta compartida.
 * Separado del resto para poder cambiar el FORMATO sin tocar la lógica de pedidos.
 */
export interface FicheroPedidoWriter {
  /** Nombre que tendrá el fichero del pedido (se guarda en la BD antes de escribirlo). */
  nombreFichero(numeroPedido: string): string;
  /** Escribe el fichero. Lanza TiempoAgotadoError si la carpeta no responde a tiempo. */
  escribir(pedido: PedidoGuardado): Promise<void>;
  /** Lanza error si la carpeta no es accesible (así nunca se confunde "carpeta caída" con "fichero recogido"). */
  ubicar(nombreFichero: string): Promise<UbicacionFichero>;
}
export const FICHERO_PEDIDO_WRITER = Symbol('FICHERO_PEDIDO_WRITER');

export interface OpcionesFicheroPedido {
  /** Carpeta que lee Sage (producción: \\WMSLAROKIFARM\Fedicomv3). */
  dir: string;
  /** Carpeta donde Sage deja los ficheros ya leídos. Vacío = no se comprueba. */
  historicoDir: string;
  /** Tiempo máximo de espera a la carpeta de red. */
  tiempoLimiteMs: number;
}

/** Columnas del fichero, en este orden. Especificación: docs/formato-fichero-pedido.md (formato v1). */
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

/** Texto libre sin separadores ni saltos de línea: una fila del CSV nunca se parte. */
function limpio(texto: string | undefined): string {
  return (texto ?? '').replace(/[;\r\n\t]+/g, ' ').trim();
}

/**
 * Contenido del fichero (formato v1): CSV con `;`, UTF-8 sin BOM, saltos CRLF, una cabecera
 * y una fila por línea con unidades servidas. Solo se escriben las unidades SERVIDAS.
 */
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

/**
 * ADAPTADOR: fichero CSV que importa Sage (formato v1, lo definimos nosotros).
 *
 * Escritura atómica: se escribe como .csv.tmp y se renombra al terminar,
 * para que Sage nunca lea un fichero a medio escribir (el importador solo debe leer *.csv).
 */
export class FicheroPedidoCsvWriter implements FicheroPedidoWriter {
  constructor(private readonly opciones: OpcionesFicheroPedido) {}

  nombreFichero(numeroPedido: string): string {
    return `PED_${numeroPedido}.csv`;
  }

  async escribir(pedido: PedidoGuardado): Promise<void> {
    const { dir, tiempoLimiteMs } = this.opciones;
    const nombre = this.nombreFichero(pedido.numeroPedido);
    const destino = join(dir, nombre);
    const tmp = `${destino}.tmp`;

    const tarea = (async () => {
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(tmp, contenidoFichero(pedido), 'utf8');
        await rename(tmp, destino);
      } catch (e) {
        // Que no quede un .tmp a medias en la carpeta de Sage.
        await rm(tmp, { force: true }).catch(() => undefined);
        throw e;
      }
    })();
    await conTiempoLimite(tarea, tiempoLimiteMs, `Escribir ${nombre}`);
  }

  async ubicar(nombreFichero: string): Promise<UbicacionFichero> {
    const { dir, historicoDir, tiempoLimiteMs } = this.opciones;
    const tarea = (async (): Promise<UbicacionFichero> => {
      // Si la carpeta no responde, esto lanza error: mejor no decidir nada que marcar pedidos por error.
      await stat(dir);
      if (await existe(join(dir, nombreFichero))) return 'carpeta';
      // Sin carpeta de histórico configurada, se asume que lo que ya no está, Sage lo ha recogido.
      if (!historicoDir) return 'historico';
      await stat(historicoDir);
      return (await existe(join(historicoDir, nombreFichero))) ? 'historico' : 'desaparecido';
    })();
    return conTiempoLimite(tarea, tiempoLimiteMs, `Buscar ${nombreFichero}`);
  }
}

/** true si existe, false si no existe; cualquier otro error (red, permisos) se lanza. */
async function existe(ruta: string): Promise<boolean> {
  try {
    await stat(ruta);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw e;
  }
}
