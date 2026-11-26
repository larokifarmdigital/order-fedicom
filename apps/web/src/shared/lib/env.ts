import { z } from 'zod';

/** Variables de entorno públicas, validadas. (Next inyecta NEXT_PUBLIC_* en tiempo de compilación.) */
export const env = z
  .object({ NEXT_PUBLIC_API_URL: z.string().min(1).default('/api') })
  .parse({ NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL });
