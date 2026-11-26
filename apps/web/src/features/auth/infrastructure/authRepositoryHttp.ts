import { z } from 'zod';
import type { PeticionAutenticacion } from '@larokifarm/fedicom';
import { publicApi } from '@/shared/infrastructure/http/publicApi';

const respuesta = z.object({ auth_token: z.string().min(10) });

/** FEDICOM 5.1 — POST /authenticate */
export async function autenticar(datos: PeticionAutenticacion): Promise<string> {
  const { data } = await publicApi.post('/authenticate', datos);
  return respuesta.parse(data).auth_token;
}
