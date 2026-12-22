import { z } from 'zod';
import { fedicomError, type ErrorFedicom } from '@larokifarm/fedicom';

/** Validación de POST /api/pedidos. */
const lineaEntrada = z.object({
  orden: z.number().int().min(0).optional(),
  codigoArticulo: z.string().trim().min(1).max(20),
  // Máximo 999: el fichero .ped de Sage tiene 3 cifras para las unidades.
  cantidad: z.number().int().positive().max(999),
  observaciones: z.string().max(500).optional(),
});

export const pedidoEntrada = z.object({
  codigoCliente: z.string().trim().min(1).max(20),
  numeroPedidoOrigen: z.string().trim().min(1).max(10),
  observaciones: z.string().max(1000).optional(),
  lineas: z.array(lineaEntrada).min(1).max(500),
});
export type PedidoEntrada = z.infer<typeof pedidoEntrada>;

/** Traduce los errores de zod a códigos FEDICOM (anexo 8.6.2 y 8.6.3). */
export function erroresFedicom(error: z.ZodError): ErrorFedicom[] {
  const errores = error.issues.map((i) => {
    const [campo, , subcampo] = i.path;
    if (campo === 'codigoCliente') return fedicomError('PED-ERR-002');
    if (campo === 'numeroPedidoOrigen') return fedicomError('PED-ERR-006');
    if (campo === 'lineas' && subcampo === 'codigoArticulo') return fedicomError('LIN-PED-ERR-001');
    if (campo === 'lineas' && subcampo === 'cantidad') return fedicomError('LIN-PED-ERR-002');
    if (campo === 'lineas' && subcampo === 'orden') return fedicomError('LIN-PED-ERR-003');
    if (campo === 'lineas') return fedicomError('PED-ERR-004');
    return fedicomError('PED-ERR-999', `${i.path.join('.')}: ${i.message}`);
  });
  return [...new Map(errores.map((e) => [e.codigo, e])).values()];
}
