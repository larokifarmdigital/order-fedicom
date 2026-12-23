import { z } from 'zod';
import type { Devolucion } from '@larokifarm/fedicom';
import { privateApi } from '@/shared/infrastructure/http/privateApi';

const incidencia = z.object({ codigo: z.string(), descripcion: z.string() });

const lineaDevolucion = z.object({
  orden: z.number().optional(),
  numeroAlbaran: z.string().optional(),
  fechaAlbaran: z.string().optional(),
  ordenLineaAlbaran: z.number().optional(),
  codigoArticulo: z.string().optional(),
  descripcionArticulo: z.string().optional(),
  cantidad: z.number().optional(),
  codigoMotivo: z.string().optional(),
  descripcionMotivo: z.string().optional(),
  observaciones: z.string().optional(),
  incidencias: z.array(incidencia).optional(),
});

export const devolucionSchema = z.object({
  /** Sin número = no se ha creado (sus líneas traen la incidencia que lo impidió). */
  numeroDevolucion: z.string().optional(),
  fechaDevolucion: z.string().optional(),
  codigoCliente: z.string(),
  observaciones: z.string().optional(),
  lineas: z.array(lineaDevolucion),
  incidencias: z.array(incidencia).optional(),
  estado: z.enum(['ENVIANDO', 'EN_CARPETA', 'RECOGIDO', 'REVISAR']).optional(),
  /** Solo en el historial del admin. */
  farmacia: z.string().optional(),
});
export type DevolucionRespuesta = z.infer<typeof devolucionSchema>;

/** numeroPedido: pedido de Sage del que sale el albarán; suPedido: referencia de la farmacia (puede ir vacía). */
const albaranResumen = z.object({
  numeroAlbaran: z.string(),
  fechaAlbaran: z.string(),
  numeroPedido: z.string().nullable(),
  suPedido: z.string().nullable(),
  lineas: z.number(),
  unidades: z.number(),
});
export type AlbaranResumen = z.infer<typeof albaranResumen>;

/** datosSage: si la API permite ver el albarán en bruto (solo pruebas). */
const listaAlbaranes = z.object({ plazoDias: z.number(), datosSage: z.boolean().optional(), albaranes: z.array(albaranResumen) });

const detalleAlbaran = z.object({
  numeroAlbaran: z.string(),
  fechaAlbaran: z.string(),
  numeroPedido: z.string().nullable(),
  suPedido: z.string().nullable(),
  lineas: z.array(
    z.object({
      ordenLineaAlbaran: z.number(),
      codigoArticulo: z.string(),
      descripcionArticulo: z.string(),
      unidades: z.number(),
      devolvible: z.number(),
    }),
  ),
});
export type DetalleAlbaran = z.infer<typeof detalleAlbaran>;

/** Propio — GET /web/albaranes?buscar= (albaranes dentro del plazo de devolución) */
export async function albaranes(buscar: string) {
  const { data } = await privateApi.get('/web/albaranes', { params: buscar ? { buscar } : {} });
  return listaAlbaranes.parse(data);
}

/** Propio — GET /web/albaranes/detalle?numero=&fecha= */
export async function detalleDeAlbaran(numero: string, fecha: string) {
  const { data } = await privateApi.get('/web/albaranes/detalle', { params: { numero, fecha } });
  return detalleAlbaran.parse(data);
}

/** SOLO PRUEBAS — GET /web/albaranes/sage: todas las columnas del albarán en Sage (sin costes ni márgenes). */
export async function albaranEnBruto(numero: string, fecha: string) {
  const { data } = await privateApi.get('/web/albaranes/sage', { params: { numero, fecha } });
  return z
    .object({ cabecera: z.record(z.string(), z.unknown()), lineas: z.array(z.record(z.string(), z.unknown())), columnasOcultas: z.number() })
    .parse(data);
}

/** FEDICOM 5.4.1 — POST /devoluciones. Responde una LISTA (201 todo correcto · 206 con líneas rechazadas). */
export async function crearDevolucion(devolucion: Devolucion): Promise<DevolucionRespuesta[]> {
  const { data } = await privateApi.post('/devoluciones', devolucion);
  return z.array(devolucionSchema).parse(data);
}

/** Propio — GET /web/devoluciones (historial) */
export async function historialDevoluciones(limite = 50): Promise<DevolucionRespuesta[]> {
  const { data } = await privateApi.get('/web/devoluciones', { params: { limite } });
  return z.array(devolucionSchema).parse(data);
}
