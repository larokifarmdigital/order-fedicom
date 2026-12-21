import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { conTiempoLimite } from './tiempo-limite.js';

/**
 * Carpetas de intercambio con Sage (pedidos y devoluciones funcionan igual):
 * la plataforma deja un fichero .txt, Sage lo importa y lo mueve al histórico.
 */

/**
 * Dónde está un fichero:
 *  - carpeta: Sage aún no lo ha recogido.
 *  - historico: Sage lo ha recogido.
 *  - desaparecido: no está en ninguna de las dos (¿Sage lo rechazó?).
 */
export type UbicacionFichero = 'carpeta' | 'historico' | 'desaparecido';

export interface OpcionesCarpeta {
  /** Carpeta que lee Sage. */
  dir: string;
  /** Carpeta donde Sage deja los ficheros ya leídos. Vacío = no se comprueba. */
  historicoDir: string;
  /** Tiempo máximo de espera a la carpeta de red. */
  tiempoLimiteMs: number;
}

/**
 * Crea la carpeta y su histórico si no existen (al arrancar). Si la carpeta de red no responde,
 * solo avisa: la API arranca igual y lo volverá a intentar al escribir.
 */
export async function crearCarpetas(op: OpcionesCarpeta, aviso: (m: string) => void): Promise<void> {
  for (const dir of [op.dir, op.historicoDir].filter(Boolean)) {
    try {
      await conTiempoLimite(mkdir(dir, { recursive: true }), op.tiempoLimiteMs, `Crear ${dir}`);
    } catch (e) {
      aviso(`No se pudo comprobar o crear la carpeta ${dir}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

/** Texto libre sin separadores ni saltos de línea: una fila del fichero nunca se parte. */
export function limpio(texto: string | undefined): string {
  return (texto ?? '').replace(/[;\r\n\t]+/g, ' ').trim();
}

/**
 * Escritura atómica: se escribe como `<base>.tmp` y se renombra a `<base>.txt` al terminar,
 * para que Sage nunca lea un fichero a medio escribir (el importador solo debe leer *.txt).
 * Sin ".txt" en el nombre temporal: así ningún filtro *.txt lo coge.
 * Lanza TiempoAgotadoError si la carpeta no responde a tiempo.
 */
export async function escribirAtomico(op: OpcionesCarpeta, base: string, contenido: string): Promise<void> {
  const destino = join(op.dir, `${base}.txt`);
  const tmp = join(op.dir, `${base}.tmp`);
  const tarea = (async () => {
    try {
      await mkdir(op.dir, { recursive: true });
      await writeFile(tmp, contenido, 'utf8');
      await rename(tmp, destino);
    } catch (e) {
      // Que no quede un .tmp a medias en la carpeta de Sage.
      await rm(tmp, { force: true }).catch(() => undefined);
      throw e;
    }
  })();
  await conTiempoLimite(tarea, op.tiempoLimiteMs, `Escribir ${base}.txt`);
}

/** Lanza error si la carpeta no es accesible (así nunca se confunde "carpeta caída" con "fichero recogido"). */
export async function ubicarFichero(op: OpcionesCarpeta, nombreFichero: string): Promise<UbicacionFichero> {
  const tarea = (async (): Promise<UbicacionFichero> => {
    // Si la carpeta no responde, esto lanza error: mejor no decidir nada que marcar ficheros por error.
    await stat(op.dir);
    if (await existe(join(op.dir, nombreFichero))) return 'carpeta';
    // Sin carpeta de histórico configurada, se asume que lo que ya no está, Sage lo ha recogido.
    if (!op.historicoDir) return 'historico';
    await stat(op.historicoDir);
    return (await existe(join(op.historicoDir, nombreFichero))) ? 'historico' : 'desaparecido';
  })();
  return conTiempoLimite(tarea, op.tiempoLimiteMs, `Buscar ${nombreFichero}`);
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
