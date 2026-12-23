import { z } from 'zod';
import type { Pedido } from '@larokifarm/fedicom';
import { privateApi } from '@/shared/infrastructure/http/privateApi';

const incidencia = z.object({ codigo: z.string(), descripcion: z.string() });
const linea = z.object({
  orden: z.number().optional(),
  codigoArticulo: z.string(),
  descripcionArticulo: z.string().optional(),
  cantidad: z.number(),
  cantidadFalta: z.number().optional(),
  precio: z.number().optional(),
  incidencias: z.array(incidencia).optional(),
});
export const pedidoSchema = z.object({
  numeroPedido: z.string(),
  codigoCliente: z.string(),
  numeroPedidoOrigen: z.string(),
  fechaPedido: z.string(),
  observaciones: z.string().optional(),
  lineas: z.array(linea),
  /** Incidencias de cabecera: PED-ERR-008 (ya se había recibido) o PED-WARN-001 (pendiente de confirmar). */
  incidencias: z.array(incidencia).optional(),
  estado: z.enum(['SIN_SERVICIO', 'ENVIANDO', 'EN_CARPETA', 'RECOGIDO', 'REVISAR']).optional(),
  /** Solo en el historial del admin: nombre de la farmacia del pedido. */
  farmacia: z.string().optional(),
});
export type PedidoRespuesta = z.infer<typeof pedidoSchema>;

/** FEDICOM 5.3.1 — POST /pedidos */
export async function crearPedido(pedido: Pedido): Promise<PedidoRespuesta> {
  const { data } = await privateApi.post('/pedidos', pedido);
  return pedidoSchema.parse(data);
}

/** Propio — GET /web/pedidos (historial) */
export async function historialPedidos(limite = 50): Promise<PedidoRespuesta[]> {
  const { data } = await privateApi.get('/web/pedidos', { params: { limite } });
  return z.array(pedidoSchema).parse(data);
}
