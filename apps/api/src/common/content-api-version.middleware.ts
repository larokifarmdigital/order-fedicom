import type { NextFunction, Request, Response } from 'express';
import { FEDICOM_VERSION } from '@larokifarm/fedicom';

/** FEDICOM pide la cabecera Content-Api-Version en todas las respuestas. */
export function contentApiVersion(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Content-Api-Version', FEDICOM_VERSION);
  next();
}
