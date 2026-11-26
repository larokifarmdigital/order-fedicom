import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { FEDICOM_VERSION, type ErrorFedicom } from '@larokifarm/fedicom';

/**
 * Convierte cualquier error en el formato FEDICOM: [{ codigo, descripcion }].
 * Así la app y cualquier software de farmacia reciben siempre la misma forma.
 */
@Catch()
export class FedicomExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errores');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let cuerpo: ErrorFedicom[] = [{ codigo: 'PED-ERR-999', descripcion: 'Error interno del servidor' }];

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      if (Array.isArray(r)) {
        cuerpo = r as ErrorFedicom[];
      } else {
        const mensaje = typeof r === 'string' ? r : ((r as { message?: string }).message ?? exception.message);
        cuerpo = [{ codigo: status === 404 ? 'NOT-FOUND' : 'PED-ERR-999', descripcion: String(mensaje) }];
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    res.setHeader('Content-Api-Version', FEDICOM_VERSION);
    res.status(status).json(cuerpo);
  }
}
