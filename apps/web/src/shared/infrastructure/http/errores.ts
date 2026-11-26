import { isAxiosError } from 'axios';
import type { ErrorFedicom } from '@larokifarm/fedicom';

/** La API devuelve los errores en formato FEDICOM: [{ codigo, descripcion }]. */
export function mensajeDeError(error: unknown): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as ErrorFedicom[] | undefined;
    if (Array.isArray(data) && data.length) return data.map((e) => e.descripcion).join('. ');
    if (!error.response) return 'No se puede conectar con el servidor. Revisa la conexión (VPN).';
  }
  return 'Ha ocurrido un error inesperado.';
}
