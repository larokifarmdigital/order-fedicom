import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Recursos FEDICOM v3 (apartado 5 del PDF). Los programas de farmacia los llaman sin /api. */
const RECURSOS_FEDICOM = ['authenticate', 'pedidos', 'devoluciones', 'albaranes', 'facturas', 'endpoint-fedicom-protocol-versions'];
const RE_RECURSO = new RegExp(`^/(${RECURSOS_FEDICOM.join('|')})(/|\\?|$)`);

/**
 * Farmatic (y otros programas) usan como URL base solo `http://servidor:puerto` y llaman a `/authenticate`,
 * `/pedidos`… sin `/api`. Esas rutas se pasan a `/api/…`.
 *
 * TRAMPA: `/pedidos/` y `/devoluciones/` también son páginas de la web. Un navegador que abre una página
 * hace GET sin token y pidiendo HTML: eso se deja a la web. El resto (POST, o GET con token) va a la API.
 */
export function rutasFedicomSinPrefijo(req: Request, _res: Response, next: NextFunction) {
  if (RE_RECURSO.test(req.url)) {
    const esPaginaWeb = req.method === 'GET' && !req.headers.authorization && (req.headers.accept ?? '').includes('text/html');
    if (!esPaginaWeb) req.url = `/api${req.url}`;
  }
  next();
}

const registro = new Logger('HTTP');

/**
 * Una línea por cada petición a la API: para ver qué llama Farmatic y qué le respondemos.
 * Nunca se registra el cuerpo (lleva la contraseña en /authenticate).
 */
export function registroPeticiones(req: Request, res: Response, next: NextFunction) {
  const ruta = req.originalUrl;
  if (!ruta.startsWith('/api/') && !RE_RECURSO.test(ruta)) return next();
  const inicio = Date.now();
  res.on('finish', () => {
    const programa = req.headers['software-id'] ? ` software-id=${String(req.headers['software-id'])}` : '';
    const linea = `${req.method} ${ruta} → ${res.statusCode} (${Date.now() - inicio} ms) desde ${req.ip ?? '?'}${programa}`;
    if (res.statusCode >= 400) registro.warn(linea);
    else registro.log(linea);
  });
  next();
}
