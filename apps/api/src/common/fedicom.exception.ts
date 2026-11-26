import { HttpException } from '@nestjs/common';
import { fedicomError, type CodigoFedicom, type ErrorFedicom } from '@larokifarm/fedicom';

/**
 * Excepción con el formato de error de FEDICOM: el cuerpo es una lista [{ codigo, descripcion }].
 * Ejemplo: throw new FedicomException(400, 'PED-ERR-008');
 */
export class FedicomException extends HttpException {
  constructor(status: number, codigo: CodigoFedicom, descripcion?: string) {
    super([fedicomError(codigo, descripcion)], status);
  }

  static varios(status: number, errores: ErrorFedicom[]): HttpException {
    return new HttpException(errores, status);
  }
}
