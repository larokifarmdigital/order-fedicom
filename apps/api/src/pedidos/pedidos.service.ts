import { Inject, Injectable, Logger } from '@nestjs/common';
import { aFechaHoraFedicom, fedicomError, type LineaPedido, type Pedido } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { FedicomException } from '../common/fedicom.exception.js';
import { Mutex } from '../common/mutex.js';
import { TiempoAgotadoError } from '../common/tiempo-limite.js';
import { SAGE_PORT, type SagePort } from '../sage/sage.port.js';
import { FICHERO_PEDIDO_WRITER, type FicheroPedidoWriter } from './fichero-pedido.writer.js';
import { erroresFedicom, pedidoEntrada } from './pedido.schema.js';
import { PEDIDOS_REPOSITORY, type PedidoGuardado, type PedidosRepository } from './pedidos.repository.js';

/** Resultado de crear: el código HTTP depende de si es nuevo, un reintento o está pendiente. */
export interface ResultadoCrear {
  status: 200 | 201 | 202;
  pedido: Pedido;
}

@Injectable()
export class PedidosService {
  private readonly logger = new Logger('Pedidos');
  /** Los pedidos se procesan de uno en uno: nunca se asigna dos veces la misma unidad. */
  private readonly mutex = new Mutex();

  constructor(
    @Inject(SAGE_PORT) private readonly sage: SagePort,
    @Inject(PEDIDOS_REPOSITORY) private readonly repo: PedidosRepository,
    @Inject(FICHERO_PEDIDO_WRITER) private readonly fichero: FicheroPedidoWriter,
  ) {}

  /**
   * FEDICOM 5.3.1 — crear pedido.
   *
   * Orden de los pasos (importante para no duplicar pedidos en Sage):
   *  1. Se GUARDA el pedido en la BD (estado ENVIANDO). Si falla, no se ha enviado nada.
   *  2. Se escribe el fichero en la carpeta de Sage.
   *  3. Se marca EN_CARPETA.
   *
   * Respuestas:
   *  - 201: pedido nuevo.
   *  - 200 + PED-ERR-008: ese numeroPedidoOrigen ya se recibió; se devuelve el pedido ORIGINAL
   *    (FEDICOM 5.3.1: un reintento es "la misma llamada (POST), de igual forma que si fuera un duplicado").
   *  - 202 + PED-WARN-001: no se sabe aún si el fichero llegó a la carpeta; el pedido está guardado
   *    y el vigilante lo confirmará solo.
   *  - 503: seguro que no se escribió el fichero; el pedido se borra y la farmacia puede reintentar.
   */
  async crear(body: unknown, sesion: SesionToken): Promise<ResultadoCrear> {
    const r = pedidoEntrada.safeParse(body);
    if (!r.success) throw FedicomException.varios(400, erroresFedicom(r.error));
    const entrada = r.data;

    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    if (entrada.codigoCliente !== sesion.codigoCliente) throw new FedicomException(400, 'PED-ERR-002');

    return this.mutex.ejecutar(async () => {
      const existente = await this.repo.buscarPorOrigen(entrada.codigoCliente, entrada.numeroPedidoOrigen);
      if (existente) {
        this.logger.warn(`Reintento de ${existente.codigoCliente} (origen ${existente.numeroPedidoOrigen}): se devuelve ${existente.numeroPedido}`);
        const incidencias = [fedicomError('PED-ERR-008')];
        // Si el original aún no está confirmado en la carpeta, que la farmacia lo sepa.
        if (existente.estado === 'ENVIANDO') incidencias.push(fedicomError('PED-WARN-001'));
        return { status: 200, pedido: { ...aFedicom(existente), incidencias } };
      }

      // Stock real en este instante: Sage − lo enviado a la carpeta que Sage aún no ha importado.
      const codigos = [...new Set(entrada.lineas.map((l) => l.codigoArticulo))];
      const [articulos, pendientes] = await Promise.all([
        this.sage.articulosPorCodigo(codigos),
        this.repo.unidadesPendientes(codigos),
      ]);
      const restante = new Map(
        codigos.map((c) => [c, Math.max(0, (articulos.get(c)?.stockDisponible ?? 0) - (pendientes.get(c) ?? 0))]),
      );

      const lineas: LineaPedido[] = entrada.lineas.map((l, i) => {
        const articulo = articulos.get(l.codigoArticulo);
        const base: LineaPedido = {
          orden: l.orden ?? i + 1,
          codigoArticulo: l.codigoArticulo,
          cantidad: l.cantidad,
          observaciones: l.observaciones,
        };
        if (!articulo) {
          return { ...base, cantidadFalta: l.cantidad, incidencias: [fedicomError('LIN-PED-WARN-004')] };
        }
        const disponible = restante.get(l.codigoArticulo) ?? 0;
        const servidas = Math.min(l.cantidad, disponible);
        restante.set(l.codigoArticulo, disponible - servidas);
        const falta = l.cantidad - servidas;
        return {
          ...base,
          descripcionArticulo: articulo.descripcion,
          precio: articulo.precioVenta,
          cantidadFalta: falta,
          incidencias: falta > 0 ? [fedicomError('LIN-PED-WARN-001')] : undefined,
        };
      });

      // Guardar ANTES de escribir el fichero.
      const ahora = new Date();
      const numeroPedido = await this.repo.siguienteNumero(ahora);
      const hayServicio = lineas.some((l) => l.cantidad - (l.cantidadFalta ?? 0) > 0);
      const pedido: PedidoGuardado = {
        numeroPedido,
        codigoCliente: entrada.codigoCliente,
        usuario: sesion.sub,
        numeroPedidoOrigen: entrada.numeroPedidoOrigen,
        fechaPedido: ahora.toISOString(),
        estado: hayServicio ? 'ENVIANDO' : 'SIN_SERVICIO',
        fichero: hayServicio ? this.fichero.nombreFichero(numeroPedido) : null,
        observaciones: entrada.observaciones,
        lineas,
      };
      await this.repo.crear(pedido);

      if (!hayServicio) {
        this.logger.log(`Pedido ${numeroPedido} de ${pedido.codigoCliente}: SIN_SERVICIO`);
        return { status: 201, pedido: aFedicom(pedido) };
      }

      try {
        await this.fichero.escribir(pedido);
      } catch (e) {
        const pendiente: ResultadoCrear = { status: 202, pedido: { ...aFedicom(pedido), incidencias: [fedicomError('PED-WARN-001')] } };
        if (e instanceof TiempoAgotadoError) {
          // Puede que el fichero se escriba más tarde: se queda ENVIANDO y el vigilante lo confirmará.
          this.logger.warn(`Pedido ${numeroPedido}: ${e.message}. Queda ENVIANDO.`);
          return pendiente;
        }
        this.logger.error(`Pedido ${numeroPedido}: error escribiendo el fichero: ${mensaje(e)}`);
        // En una carpeta de red, el rename puede fallar DESPUÉS de haberse aplicado.
        // Solo se borra el pedido si es seguro que el fichero no está; si no, se deja ENVIANDO.
        const donde = await this.fichero.ubicar(pedido.fichero ?? '').catch(() => null);
        if (donde === 'carpeta') {
          this.logger.warn(`Pedido ${numeroPedido}: el fichero sí está en la carpeta; se da por enviado.`);
        } else if (donde === 'desaparecido') {
          try {
            await this.repo.eliminar(numeroPedido);
          } catch (e2) {
            this.logger.error(`Pedido ${numeroPedido}: no se pudo borrar tras el error: ${mensaje(e2)}`);
          }
          throw new FedicomException(
            503,
            'PED-ERR-999',
            'No se ha podido enviar el pedido al almacén. Inténtelo de nuevo en unos minutos.',
          );
        } else {
          return pendiente;
        }
      }

      // Fichero escrito: el pedido YA está enviado. Si falla solo esta actualización, el vigilante la corrige.
      pedido.estado = 'EN_CARPETA';
      try {
        await this.repo.actualizarEstado(numeroPedido, 'EN_CARPETA');
      } catch (e) {
        this.logger.error(`Pedido ${numeroPedido}: fichero escrito pero no se pudo marcar EN_CARPETA: ${mensaje(e)}`);
      }
      this.logger.log(`Pedido ${numeroPedido} de ${pedido.codigoCliente}: EN_CARPETA`);
      return { status: 201, pedido: aFedicom(pedido) };
    });
  }

  /** FEDICOM 5.3 — consultar pedido. Solo el propio cliente (o un admin). */
  async consultar(numeroPedido: string, sesion: SesionToken): Promise<Pedido> {
    const p = await this.repo.buscar(numeroPedido);
    if (!p || (sesion.rol !== 'admin' && p.codigoCliente !== sesion.codigoCliente)) {
      throw new FedicomException(404, 'PED-ERR-001');
    }
    return aFedicom(p);
  }

  async historial(sesion: SesionToken, limite = 50) {
    const lista =
      sesion.rol === 'admin' ? await this.repo.listarTodos(limite) : await this.repo.listarPorCliente(sesion.codigoCliente, limite);
    return lista.map((p) => ({ ...aFedicom(p), estado: p.estado }));
  }
}

/** Pedido guardado → respuesta FEDICOM (fechas en formato dd/MM/yyyy HH:mm:ss). */
function aFedicom(p: PedidoGuardado): Pedido {
  return {
    numeroPedido: p.numeroPedido,
    codigoCliente: p.codigoCliente,
    numeroPedidoOrigen: p.numeroPedidoOrigen,
    fechaPedido: aFechaHoraFedicom(new Date(p.fechaPedido)),
    observaciones: p.observaciones,
    lineas: p.lineas,
  };
}

function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
