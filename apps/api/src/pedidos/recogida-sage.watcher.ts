import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { resolve } from 'node:path';
import { crearCarpetas } from '../common/carpeta-sage.js';
import { vigilarFicheros } from '../common/envio-sage.js';
import { mensaje } from '../common/errores.js';
import { env } from '../config/env.js';
import { FICHERO_PEDIDO_WRITER, type FicheroPedidoWriter } from './fichero-pedido.writer.js';
import { PEDIDOS_REPOSITORY, type PedidosRepository } from './pedidos.repository.js';

export { MARGEN_ENVIANDO_MS } from '../common/envio-sage.js';

/**
 * Vigilante de pedidos: cada PEDIDOS_COMPROBAR_SEG segundos mira dónde están los ficheros PED_….txt
 * y avanza el estado de cada pedido (ver el esquema de estados en common/envio-sage.ts).
 */
@Injectable()
export class RecogidaSageWatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RecogidaSage');
  private timer: NodeJS.Timeout | null = null;
  /** Si una vuelta tarda más que el intervalo, no se solapa con la siguiente. */
  private comprobando = false;

  constructor(
    @Inject(PEDIDOS_REPOSITORY) private readonly repo: PedidosRepository,
    @Inject(FICHERO_PEDIDO_WRITER) private readonly fichero: FicheroPedidoWriter,
  ) {}

  onModuleInit() {
    // Se crea también el histórico: si no existe, ubicarFichero falla y los pedidos no avanzan de estado.
    void crearCarpetas(
      {
        dir: resolve(env.PEDIDOS_DIR),
        historicoDir: env.PEDIDOS_HISTORICO_DIR ? resolve(env.PEDIDOS_HISTORICO_DIR) : '',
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
          (await this.repo.listarPorEstados(['ENVIANDO', 'EN_CARPETA', 'REVISAR'])).map((p) => ({
            numero: p.numeroPedido,
            fichero: p.fichero,
            estado: p.estado,
            fecha: p.fechaPedido,
          })),
        ubicar: (f) => this.fichero.ubicar(f),
        actualizar: (numero, estado) => this.repo.actualizarEstado(numero, estado),
        logger: this.logger,
        nombre: 'Pedido',
        ahora,
      });
    } catch (e) {
      this.logger.error(`Error comprobando la carpeta de pedidos: ${mensaje(e)}`);
    } finally {
      this.comprobando = false;
    }
  }
}
