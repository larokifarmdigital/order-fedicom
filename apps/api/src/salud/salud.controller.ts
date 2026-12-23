import { Controller, Get, Inject } from '@nestjs/common';
import { FEDICOM_VERSION } from '@larokifarm/fedicom';
import { env } from '../config/env.js';
import { SAGE_PORT, type SagePort } from '../sage/sage.port.js';

/** Propio (no FEDICOM): GET /api/web/salud — para comprobar que la API está viva y conectada a Sage. */
@Controller('web/salud')
export class SaludController {
  constructor(@Inject(SAGE_PORT) private readonly sage: SagePort) {}

  @Get()
  async salud() {
    return {
      ok: true,
      fedicom: FEDICOM_VERSION,
      sage: { modo: env.SAGE_MODO, conectado: await this.sage.comprobarConexion() },
      hora: new Date().toISOString(),
    };
  }
}
