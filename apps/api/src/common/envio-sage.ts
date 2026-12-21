import type { Logger } from '@nestjs/common';
import type { UbicacionFichero } from './carpeta-sage.js';
import { mensaje } from './errores.js';
import { TiempoAgotadoError } from './tiempo-limite.js';

/**
 * CÓMO LLEGA UN DOCUMENTO (pedido o devolución) A SAGE
 * ====================================================
 * La plataforma nunca escribe en la BD de Sage: deja un fichero .txt en una carpeta y Sage lo importa.
 *
 *   ENVIANDO ──(fichero escrito)──▶ EN_CARPETA ──(Sage lo mueve al histórico)──▶ RECOGIDO
 *       │                               │
 *       └───────(el fichero desaparece sin llegar al histórico)──────────────▶ REVISAR
 *
 *  - ENVIANDO: guardado en la BD; el fichero se está escribiendo (o no se sabe si llegó).
 *  - EN_CARPETA: el fichero está en la carpeta; Sage aún no lo ha importado.
 *  - RECOGIDO: Sage lo importó (el fichero está en el histórico).
 *  - REVISAR: el fichero ya no está y no llegó al histórico (¿Sage lo rechazó?). Lo revisa Larokifarm.
 *
 * Este fichero tiene las dos piezas comunes a pedidos y devoluciones:
 *  1. `enviarFichero`: escribir el fichero y, si algo falla, averiguar si llegó o no.
 *  2. `vigilarFicheros`: lo que hace el vigilante cada X segundos para avanzar los estados.
 */
export type EstadoEnvio = 'ENVIANDO' | 'EN_CARPETA' | 'RECOGIDO' | 'REVISAR';

/** Tiempo que se espera a un ENVIANDO cuyo fichero no aparece antes de darlo por perdido (su escritura puede seguir en curso). */
export const MARGEN_ENVIANDO_MS = 5 * 60_000;

/** Lo mínimo que necesita saber el vigilante de un documento. */
export interface DocumentoEnviado {
  numero: string;
  fichero: string | null;
  estado: string;
  /** ISO 8601: cuándo se creó. */
  fecha: string;
}

/** Decide el nuevo estado según dónde esté el fichero. null = no cambiar todavía. */
export function siguienteEstado(d: Pick<DocumentoEnviado, 'estado' | 'fecha'>, donde: UbicacionFichero, ahora: Date): EstadoEnvio | null {
  if (donde === 'carpeta') return 'EN_CARPETA';
  // Sin histórico configurado, "no está en la carpeta" se da por recogido: a un ENVIANDO hay que darle margen.
  if (d.estado === 'ENVIANDO' && ahora.getTime() - new Date(d.fecha).getTime() < MARGEN_ENVIANDO_MS) return null;
  return donde === 'historico' ? 'RECOGIDO' : 'REVISAR';
}

/**
 * Resultado de intentar dejar el fichero en la carpeta de Sage:
 *  - 'enviado': el fichero está en la carpeta → marcar EN_CARPETA.
 *  - 'pendiente': no se sabe si llegó → dejar ENVIANDO; el vigilante lo confirmará solo.
 *  - 'fallido': seguro que NO llegó → el documento se puede borrar y pedir que lo reintenten.
 */
export type ResultadoEnvio = 'enviado' | 'pendiente' | 'fallido';

/**
 * Escribe el fichero con prudencia. En una carpeta de red puede fallar la escritura DESPUÉS de haberse
 * hecho (p. ej. el rename), así que ante un error se mira dónde está el fichero antes de decidir.
 * Nunca lanza: devuelve qué ha pasado.
 */
export async function enviarFichero(
  op: { escribir: () => Promise<void>; ubicar: () => Promise<UbicacionFichero> },
  logger: Logger,
  quien: string,
): Promise<ResultadoEnvio> {
  try {
    await op.escribir();
    return 'enviado';
  } catch (e) {
    if (e instanceof TiempoAgotadoError) {
      // La escritura puede terminar más tarde: se deja pendiente.
      logger.warn(`${quien}: ${e.message}. Queda ENVIANDO.`);
      return 'pendiente';
    }
    logger.error(`${quien}: error escribiendo el fichero: ${mensaje(e)}`);
    const donde = await op.ubicar().catch(() => null);
    if (donde === 'carpeta') {
      logger.warn(`${quien}: el fichero sí está en la carpeta; se da por enviado.`);
      return 'enviado';
    }
    // Solo es seguro decir que no llegó si la carpeta responde y el fichero no está en ningún sitio.
    return donde === 'desaparecido' ? 'fallido' : 'pendiente';
  }
}

/**
 * Una vuelta del vigilante: para cada documento pendiente mira dónde está su fichero y actualiza el estado.
 * Un documento con problemas no bloquea a los demás; si la carpeta no responde, se deja para la próxima vuelta.
 */
export async function vigilarFicheros(op: {
  pendientes: () => Promise<DocumentoEnviado[]>;
  ubicar: (fichero: string) => Promise<UbicacionFichero>;
  actualizar: (numero: string, estado: EstadoEnvio) => Promise<void>;
  logger: Logger;
  /** «Pedido», «Devolución»… para los mensajes. */
  nombre: string;
  ahora?: Date;
}): Promise<void> {
  const ahora = op.ahora ?? new Date();
  for (const d of await op.pendientes()) {
    if (!d.fichero) continue;
    try {
      const nuevo = siguienteEstado(d, await op.ubicar(d.fichero), ahora);
      if (!nuevo || nuevo === d.estado) continue;
      await op.actualizar(d.numero, nuevo);
      const texto = `${op.nombre} ${d.numero}: ${d.estado} → ${nuevo}`;
      if (nuevo === 'REVISAR') op.logger.error(`${texto}. El fichero ${d.fichero} no está ni en la carpeta ni en el histórico.`);
      else op.logger.log(texto);
    } catch (e) {
      op.logger.error(`${op.nombre} ${d.numero}: error comprobando su fichero: ${mensaje(e)}`);
      if (e instanceof TiempoAgotadoError) break;
    }
  }
}
