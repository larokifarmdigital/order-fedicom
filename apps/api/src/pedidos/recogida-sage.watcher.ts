import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TiempoAgotadoError } from '../common/tiempo-limite.js';
import { env } from '../config/env.js';
import { FICHERO_PEDIDO_WRITER, type FicheroPedidoWriter, type UbicacionFichero } from './fichero-pedido.writer.js';
import { PEDIDOS_REPOSITORY, type EstadoPedido, type PedidoEnvio, type PedidosRepository } from './pedidos.repository.js';

/** Tiempo que se espera a un pedido ENVIANDO cuyo fichero no aparece antes de marcarlo REVISAR. */
export const MARGEN_ENVIANDO_MS = 5 * 60_000;

/**
 * Cada PEDIDOS_COMPROBAR_SEG segundos mira qué ha pasado con los ficheros de los pedidos:
 *  - Está en la carpeta → EN_CARPETA (confirma un ENVIANDO; recupera un REVISAR cuyo fichero aparece).
 *  - Está en \Historico\ → RECOGIDO: sus unidades dejan de restarse (Sage ya las descuenta).
 *  - No está en ningún sitio → REVISAR.
 * Un ENVIANDO solo cambia a RECOGIDO/REVISAR tras MARGEN_ENVIANDO_MS: su escritura puede seguir en curso.
 * Si la carpeta no responde, no se cambia nada.
 *
 * ⚠️ PENDIENTE de confirmar con el cliente quién mueve el fichero a \Historico\ y si conserva el nombre.
 */
@Injectable()
export class RecogidaSageWatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RecogidaSage');
  private timer: NodeJS.Timeout | null = null;
  private comprobando = false;

  constructor(
    @Inject(PEDIDOS_REPOSITORY) private readonly repo: PedidosRepository,
    @Inject(FICHERO_PEDIDO_WRITER) private readonly fichero: FicheroPedidoWriter,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.comprobar(), env.PEDIDOS_COMPROBAR_SEG * 1000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async comprobar(ahora = new Date()): Promise<void> {
    // Si una comprobación tarda más que el intervalo, no se solapa con la siguiente.
    if (this.comprobando) return;
    this.comprobando = true;
    try {
      for (const p of await this.repo.listarPorEstados(['ENVIANDO', 'EN_CARPETA', 'REVISAR'])) {
        if (!p.fichero) continue;
        try {
          const nuevo = siguienteEstado(p, await this.fichero.ubicar(p.fichero), ahora);
          if (!nuevo || nuevo === p.estado) continue;
          await this.repo.actualizarEstado(p.numeroPedido, nuevo);
          const texto = `Pedido ${p.numeroPedido}: ${p.estado} → ${nuevo}`;
          if (nuevo === 'REVISAR') this.logger.error(`${texto}. El fichero ${p.fichero} no está ni en la carpeta ni en Historico.`);
          else this.logger.log(texto);
        } catch (e) {
          // Un pedido con problemas no bloquea a los demás. Si la carpeta no responde, se deja para la próxima vuelta.
          this.logger.error(`Pedido ${p.numeroPedido}: error comprobando su fichero: ${mensaje(e)}`);
          if (e instanceof TiempoAgotadoError) break;
        }
      }
    } catch (e) {
      this.logger.error(`Error comprobando la carpeta: ${mensaje(e)}`);
    } finally {
      this.comprobando = false;
    }
  }
}

/** Decide el nuevo estado de un pedido según dónde esté su fichero. null = no cambiar. */
export function siguienteEstado(p: PedidoEnvio, donde: UbicacionFichero, ahora: Date): EstadoPedido | null {
  if (donde === 'carpeta') return 'EN_CARPETA';
  // Sin histórico configurado, "no está en la carpeta" se da por recogido: a un ENVIANDO hay que darle margen.
  if (p.estado === 'ENVIANDO' && ahora.getTime() - new Date(p.fechaPedido).getTime() < MARGEN_ENVIANDO_MS) return null;
  return donde === 'historico' ? 'RECOGIDO' : 'REVISAR';
}

function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
