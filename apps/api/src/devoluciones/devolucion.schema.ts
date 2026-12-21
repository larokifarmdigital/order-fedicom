import { z } from 'zod';
import { MOTIVOS_DEVOLUCION, desdeFechaFedicom, fedicomError, type Incidencia, type LineaDevolucion } from '@larokifarm/fedicom';

/**
 * Motivos admitidos. FEDICOM 5.4: «las devoluciones por motivo de caducidad o alerta sanitaria no están
 * habilitadas» (11 estupefaciente caducado/alerta y 13 próximo a caducar); 01 y 02 ya no existen.
 */
export const MOTIVOS_NO_HABILITADOS = ['11', '13'] as const;
export const MOTIVOS_HABILITADOS = Object.keys(MOTIVOS_DEVOLUCION).filter(
  (c) => !(MOTIVOS_NO_HABILITADOS as readonly string[]).includes(c),
);

/** Cabecera de POST /api/devoluciones (las líneas se validan una a una, más abajo). */
export const devolucionEntrada = z.object({
  codigoCliente: z.string().trim().min(1).max(20),
  observaciones: z.string().max(1000).optional(),
  lineas: z.array(z.unknown()).min(1).max(200),
});

const fecha = z.string().refine((t) => desdeFechaFedicom(t) !== null && t.length === 10);
const lineaEntrada = z.object({
  orden: z.number().int().min(0).optional(),
  numeroAlbaran: z.string().trim().min(1).max(30),
  fechaAlbaran: fecha,
  ordenLineaAlbaran: z.number().int().min(0).optional(),
  codigoArticulo: z.string().trim().min(1).max(20),
  cantidad: z.number().int().positive().max(9999),
  codigoMotivo: z.string().refine((c) => MOTIVOS_HABILITADOS.includes(c)),
  lote: z.string().trim().max(50).optional(),
  fechaCaducidad: fecha.optional(),
  valeEstupefaciente: z.string().trim().max(50).optional(),
  observaciones: z.string().max(500).optional(),
});

/** Código FEDICOM de cada campo de la línea (anexo 8.6.5). */
const ERROR_POR_CAMPO: Record<string, Incidencia> = {
  numeroAlbaran: fedicomError('LIN-DEV-ERR-001'),
  fechaAlbaran: fedicomError('LIN-DEV-ERR-002'),
  codigoArticulo: fedicomError('LIN-DEV-ERR-003'),
  cantidad: fedicomError('LIN-DEV-ERR-004'),
  codigoMotivo: fedicomError('LIN-DEV-ERR-005'),
  ordenLineaAlbaran: fedicomError('LIN-DEV-ERR-010'),
  valeEstupefaciente: fedicomError('LIN-DEV-ERR-008'),
};

/**
 * Valida una línea. Si es correcta, la devuelve normalizada; si no, devuelve sus incidencias y la línea
 * tal como llegó (FEDICOM 5.4.1: las líneas erróneas se devuelven con sus incidencias, sin crear la devolución).
 */
export function validarLinea(
  bruta: unknown,
  posicion: number,
): { ok: true; linea: LineaDevolucion } | { ok: false; linea: Partial<LineaDevolucion>; incidencias: Incidencia[] } {
  const r = lineaEntrada.safeParse(bruta);
  if (r.success) return { ok: true, linea: { ...r.data, orden: r.data.orden ?? posicion + 1 } };
  const campos = [...new Set(r.error.issues.map((i) => String(i.path[0] ?? '')))];
  const incidencias = campos.map(
    (c) => ERROR_POR_CAMPO[c] ?? fedicomError('DEV-ERR-999', `El parámetro "${c || 'línea'}" es inválido`),
  );
  const eco = typeof bruta === 'object' && bruta !== null ? (bruta as Partial<LineaDevolucion>) : {};
  return { ok: false, linea: { ...eco, orden: eco.orden ?? posicion + 1 }, incidencias: [...new Map(incidencias.map((i) => [i.codigo, i])).values()] };
}
