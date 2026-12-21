import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { resolve } from 'node:path';
import { crearCarpetas } from '../common/carpeta-sage.js';
import { vigilarFicheros } from '../common/envio-sage.js';
import { mensaje } from '../common/errores.js';
import { env } from '../config/env.js';
import { DEVOLUCIONES_REPOSITORY, type DevolucionesRepository } from './devoluciones.repository.js';
import { FICHERO_DEVOLUCION_WRITER, type FicheroDevolucionWriter } from './fichero-devolucion.writer.js';

/**
 * Vigilante de devoluciones: igual que el de pedidos (pedidos/recogida-sage.watcher.ts),
 * pero con los ficheros DEV_….txt de la carpeta de devoluciones.
 */
@Injectable()
export class DevolucionesWatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RecogidaDevoluciones');
  private timer: NodeJS.Timeout | null = null;
  private comprobando = false;

  constructor(
    @Inject(DEVOLUCIONES_REPOSITORY) private readonly repo: DevolucionesRepository,
    @Inject(FICHERO_DEVOLUCION_WRITER) private readonly fichero: FicheroDevolucionWriter,
  ) {}

  onModuleInit() {
    void crearCarpetas(
      {
        dir: resolve(env.DEVOLUCIONES_DIR),
        historicoDir: env.DEVOLUCIONES_HISTORICO_DIR ? resolve(env.DEVOLUCIONES_HISTORICO_DIR) : '',
        tiempoLimiteMs: env.PEDIDOS_TIEMPO_LIMITE_MS,
      },
      (m) => this.logger.warn(m),
    );
    this.timer = setInterval(() => void this.comprobar(), env.PEDIDOS_COMPROBAR_SEG * 1000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async comprobar(ahora = new Date()): Promise<void> {
    if (this.comprobando) return;
    this.comprobando = true;
    try {
      await vigilarFicheros({
        pendientes: async () =>
          (await this.repo.listarPorEstados(['ENVIANDO', 'EN_CARPETA', 'REVISAR'])).map((d) => ({
            numero: d.numeroDevolucion,
            fichero: d.fichero,
            estado: d.estado,
            fecha: d.fechaDevolucion,
          })),
        ubicar: (f) => this.fichero.ubicar(f),
        actualizar: (numero, estado) => this.repo.actualizarEstado(numero, estado),
        logger: this.logger,
        nombre: 'Devolución',
        ahora,
      });
    } catch (e) {
      this.logger.error(`Error comprobando la carpeta de devoluciones: ${mensaje(e)}`);
    } finally {
      this.comprobando = false;
    }
  }
}
