import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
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

/**
 * ADAPTADOR PROVISIONAL — formato JSON de prueba.
 *
 * ⚠️ PENDIENTE: el formato real lo define el fichero que lee Sage
 * (probablemente el mismo que los pedidos FEDICOM v1/v2 actuales, texto de ancho fijo).
 * Cuando el cliente pase ficheros reales, crear un adaptador nuevo (p. ej. FicheroFedicom2Writer)
 * y registrarlo en pedidos.module.ts. Solo se escriben las unidades SERVIDAS.
 *
 * Escritura atómica: se escribe con extensión .tmp y se renombra al terminar,
 * para que Sage nunca lea un fichero a medio escribir.
 * Todo es asíncrono: si la carpeta de red va lenta, la API sigue atendiendo al resto.
 */
export class FicheroPedidoJsonProvisionalWriter implements FicheroPedidoWriter {
  constructor(private readonly opciones: OpcionesFicheroPedido) {}

  nombreFichero(numeroPedido: string): string {
    return `PED_${numeroPedido}.json`;
  }

  async escribir(pedido: PedidoGuardado): Promise<void> {
    const { dir, tiempoLimiteMs } = this.opciones;
    const nombre = this.nombreFichero(pedido.numeroPedido);
    const contenido = {
      numeroPedido: pedido.numeroPedido,
      codigoCliente: pedido.codigoCliente,
      fecha: pedido.fechaPedido,
      lineas: pedido.lineas
        .map((l) => ({ codigoArticulo: l.codigoArticulo, cantidad: l.cantidad - (l.cantidadFalta ?? 0) }))
        .filter((l) => l.cantidad > 0),
    };
    const destino = join(dir, nombre);
    const tmp = `${destino}.tmp`;

    const tarea = (async () => {
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(tmp, JSON.stringify(contenido, null, 2), 'utf8');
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
