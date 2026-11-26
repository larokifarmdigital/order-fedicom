import { z } from 'zod';

/** Artículo del catálogo tal como lo devuelve GET /api/catalogo (endpoint propio, no FEDICOM). */
export const articuloSchema = z.object({
  codigoArticulo: z.string(),
  descripcion: z.string(),
  familia: z.string().nullable(),
  precio: z.number(),
  pvp: z.number(),
  disponible: z.boolean(),
});
export type Articulo = z.infer<typeof articuloSchema>;
