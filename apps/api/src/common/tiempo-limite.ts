/** La operación no terminó a tiempo. OJO: puede que termine más tarde (no se cancela). */
export class TiempoAgotadoError extends Error {
  constructor(que: string, ms: number) {
    super(`${que}: sin respuesta tras ${ms} ms`);
    this.name = 'TiempoAgotadoError';
  }
}

/**
 * Espera a `promesa` como mucho `ms` milisegundos.
 * Se usa con la carpeta de red: si el servidor de ficheros se cuelga, la API sigue respondiendo.
 */
export async function conTiempoLimite<T>(promesa: Promise<T>, ms: number, que: string): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new TiempoAgotadoError(que, ms)), ms);
  });
  try {
    return await Promise.race([promesa, limite]);
  } finally {
    clearTimeout(temporizador);
  }
}
