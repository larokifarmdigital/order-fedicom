import { MOTIVOS_DEVOLUCION, desdeFechaFedicom, fedicomError, type Incidencia, type LineaDevolucion } from '@larokifarm/fedicom';
import type { AlbaranSage } from '../sage/sage.port.js';
import type { UnidadesDevueltas } from './devoluciones.repository.js';

/**
 * REGLAS DE UNA DEVOLUCIÓN (funciones puras: sin BD ni Sage, fáciles de probar).
 *
 * Una línea se acepta si:
 *  1. El albarán está dentro del plazo (DEVOLUCIONES_PLAZO_DIAS) ............ si no: LIN-DEV-ERR-006
 *  2. El albarán existe y es de esa farmacia (lo comprueba el servicio) ...... si no: LIN-DEV-ERR-007
 *  3. El artículo viene en el albarán ........................................ si no: LIN-DEV-ERR-003
 *  4. Si el artículo está en varias líneas, se indica cuál (ordenLineaAlbaran)  si no: LIN-DEV-ERR-010
 *  5. No se devuelve más de lo servido menos lo ya devuelto ................... si no: LIN-DEV-ERR-009
 * (El formato y los motivos permitidos se validan antes, en devolucion.schema.ts.)
 */

const DIA_MS = 86_400_000;

/** Regla 1: el albarán no tiene más de `plazoDias` días (días naturales, desde hoy a las 00:00). */
export function dentroDePlazo(fechaAlbaran: string, plazoDias: number, hoy = new Date()): boolean {
  const f = desdeFechaFedicom(fechaAlbaran);
  if (!f) return false;
  const inicioHoy = new Date(hoy);
  inicioHoy.setHours(0, 0, 0, 0);
  return Math.round((inicioHoy.getTime() - f.getTime()) / DIA_MS) <= plazoDias;
}

/** Unidades ya devueltas de una línea concreta del albarán. */
export function yaDevuelto(devueltas: UnidadesDevueltas[], codigoArticulo: string, ordenLinea: number): number {
  return devueltas
    .filter((d) => d.codigoArticulo === codigoArticulo && d.ordenLineaAlbaran === ordenLinea)
    .reduce((s, d) => s + d.cantidad, 0);
}

/**
 * Reglas 3, 4 y 5 para una línea, contra el albarán ya leído de Sage.
 * Si es válida, la completa con la línea exacta del albarán (ordenLineaAlbaran) y la descripción.
 */
export function comprobarLinea(
  l: LineaDevolucion,
  albaran: AlbaranSage,
  devueltas: UnidadesDevueltas[],
): { linea: LineaDevolucion } | { error: Incidencia } {
  const delArticulo = albaran.lineas.filter((x) => x.codigoArticulo === l.codigoArticulo);
  if (!delArticulo.length) return { error: fedicomError('LIN-DEV-ERR-003', 'El artículo no está en ese albarán') };

  let lineaAlbaran = delArticulo[0];
  if (l.ordenLineaAlbaran !== undefined) {
    const exacta = delArticulo.find((x) => x.ordenLinea === l.ordenLineaAlbaran);
    if (!exacta) return { error: fedicomError('LIN-DEV-ERR-010') };
    lineaAlbaran = exacta;
  } else if (delArticulo.length > 1) {
    // FEDICOM 6.3.3: el artículo está en varias líneas del albarán y no se ha dicho cuál.
    return { error: fedicomError('LIN-DEV-ERR-010', 'Se ha de informar el número de la línea del albarán') };
  }

  const devolvible = lineaAlbaran.unidades - yaDevuelto(devueltas, l.codigoArticulo, lineaAlbaran.ordenLinea);
  if (l.cantidad > devolvible) return { error: fedicomError('LIN-DEV-ERR-009') };

  return {
    linea: { ...l, numeroAlbaran: albaran.numeroAlbaran, ordenLineaAlbaran: lineaAlbaran.ordenLinea, descripcionArticulo: lineaAlbaran.descripcion },
  };
}

/** Añade la descripción oficial del motivo (salida FEDICOM `descripcionMotivo`). */
export function conMotivo(l: LineaDevolucion): LineaDevolucion {
  const descripcionMotivo = MOTIVOS_DEVOLUCION[l.codigoMotivo as keyof typeof MOTIVOS_DEVOLUCION];
  return descripcionMotivo ? { ...l, descripcionMotivo } : l;
}
