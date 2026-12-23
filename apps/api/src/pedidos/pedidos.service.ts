import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { aFechaHoraFedicom, fedicomError, type Pedido } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { nombresDeFarmacias } from '../auth/nombres-farmacias.js';
import { USUARIOS_REPOSITORY, type UsuariosRepository } from '../auth/usuarios.repository.js';
import { enviarFichero } from '../common/envio-sage.js';
import { mensaje } from '../common/errores.js';
import { FedicomException } from '../common/fedicom.exception.js';
import { Mutex } from '../common/mutex.js';
import { SAGE_PORT, type SagePort } from '../sage/sage.port.js';
import { FICHERO_PEDIDO_WRITER, type FicheroPedidoWriter } from './fichero-pedido.writer.js';
import { erroresFedicom, pedidoEntrada, type PedidoEntrada } from './pedido.schema.js';
import { PEDIDOS_REPOSITORY, type LineaGuardada, type PedidoGuardado, type PedidosRepository } from './pedidos.repository.js';
import { codigoSage, esEan13 } from './codigos-articulo.js';
import { repartirStock, servidasDe } from './reparto-stock.js';

/** Resultado de crear: el código HTTP depende de si es nuevo, un reintento o está pendiente. */
export interface ResultadoCrear {
  status: 200 | 201 | 202;
  pedido: Pedido;
}

/**
 * Pedidos (FEDICOM 5.3). Lo usan la web y los programas de farmacia por igual.
 *
 * Crear un pedido, paso a paso:
 *   1. Validar la entrada y que la farmacia pide para sí misma.
 *   2. ¿Es un reintento (mismo numeroPedidoOrigen)? → se devuelve el original, no se duplica.
 *   3. Repartir el stock real (Sage − lo enviado y aún no importado) → cantidades servidas y faltas.
 *   4. GUARDAR el pedido (ENVIANDO) antes de escribir nada: si algo falla después, no se pierde.
 *   5. Escribir el fichero para Sage → EN_CARPETA. Si no se sabe si llegó, queda ENVIANDO (202).
 *
 * Los pasos 2–5 van dentro de un Mutex: los pedidos se procesan de uno en uno para no
 * asignar dos veces la última unidad.
 */
@Injectable()
export class PedidosService {
  private readonly logger = new Logger('Pedidos');
  private readonly mutex = new Mutex();

  constructor(
    @Inject(SAGE_PORT) private readonly sage: SagePort,
    @Inject(PEDIDOS_REPOSITORY) private readonly repo: PedidosRepository,
    @Inject(FICHERO_PEDIDO_WRITER) private readonly fichero: FicheroPedidoWriter,
    // Opcional: solo sirve para poner nombre a las farmacias en el historial del admin.
    @Optional() @Inject(USUARIOS_REPOSITORY) private readonly usuarios?: UsuariosRepository,
  ) {}

  /**
   * FEDICOM 5.3.1 — crear pedido. Respuestas:
   *  - 201: pedido nuevo (enviado a la carpeta, o SIN_SERVICIO si no había nada que servir).
   *  - 200 + PED-ERR-008: ese numeroPedidoOrigen ya se recibió; se devuelve el ORIGINAL
   *    (FEDICOM: un reintento es «la misma llamada, de igual forma que si fuera un duplicado»).
   *  - 202 + PED-WARN-001: guardado, pero aún no se sabe si el fichero llegó; el vigilante lo confirmará.
   *  - 503: seguro que el fichero no se escribió; el pedido se borra y la farmacia puede reintentar.
   */
  async crear(body: unknown, sesion: SesionToken): Promise<ResultadoCrear> {
    const entrada = this.validar(body, sesion);

    return this.mutex.ejecutar(async () => {
      const original = await this.repo.buscarPorOrigen(entrada.codigoCliente, entrada.numeroPedidoOrigen);
      if (original) return this.respuestaReintento(original);

      const pedido = await this.guardar(entrada, sesion, await this.resolverLineas(entrada));
      if (pedido.estado === 'SIN_SERVICIO') {
        this.logger.log(`Pedido ${pedido.numeroPedido} de ${pedido.codigoCliente}: SIN_SERVICIO`);
        return { status: 201, pedido: aFedicom(pedido) };
      }
      return this.enviarASage(pedido);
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

  /**
   * Historial (endpoint propio). La farmacia ve los suyos; el admin, los de todas,
   * con el nombre de la farmacia (`farmacia`) para distinguirlos.
   */
  async historial(sesion: SesionToken, limite = 50) {
    if (sesion.rol !== 'admin') {
      const lista = await this.repo.listarPorCliente(sesion.codigoCliente, limite);
      return lista.map((p) => ({ ...aFedicom(p), estado: p.estado }));
    }
    const [lista, nombres] = await Promise.all([this.repo.listarTodos(limite), nombresDeFarmacias(this.usuarios)]);
    return lista.map((p) => ({ ...aFedicom(p), estado: p.estado, farmacia: nombres.get(p.codigoCliente) ?? p.codigoCliente }));
  }

  /** Paso 1: formato (zod → errores FEDICOM), el admin no pide y cada farmacia pide solo para sí. */
  private validar(body: unknown, sesion: SesionToken): PedidoEntrada {
    const r = pedidoEntrada.safeParse(body);
    if (!r.success) throw FedicomException.varios(400, erroresFedicom(r.error));
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    if (r.data.codigoCliente !== sesion.codigoCliente) throw new FedicomException(400, 'PED-ERR-002');
    return r.data;
  }

  /** Paso 2: reintento de un pedido ya recibido → el original, avisando si aún no está confirmado. */
  private respuestaReintento(original: PedidoGuardado): ResultadoCrear {
    this.logger.warn(`Reintento de ${original.codigoCliente} (origen ${original.numeroPedidoOrigen}): se devuelve ${original.numeroPedido}`);
    const incidencias = [fedicomError('PED-ERR-008')];
    if (original.estado === 'ENVIANDO') incidencias.push(fedicomError('PED-WARN-001'));
    return { status: 200, pedido: { ...aFedicom(original), incidencias } };
  }

  /**
   * Paso 3: código de la farmacia (CN7/EAN13) → código de Sage; stock de Sage y lo pendiente de importar
   * → líneas con lo que se sirve y lo que falta. Cada línea conserva el código que mandó la farmacia.
   */
  private async resolverLineas(entrada: PedidoEntrada): Promise<LineaGuardada[]> {
    const eans = [...new Set(entrada.lineas.map((l) => l.codigoArticulo).filter(esEan13))];
    const eanEnSage = await this.sage.codigosPorEan(eans);
    const enSage = entrada.lineas.map((l) => ({ ...l, codigoArticulo: codigoSage(l.codigoArticulo, eanEnSage) }));

    const codigos = [...new Set(enSage.map((l) => l.codigoArticulo))];
    const [articulos, pendientes] = await Promise.all([this.sage.articulosPorCodigo(codigos), this.repo.unidadesPendientes(codigos)]);
    return repartirStock(enSage, articulos, pendientes).map((l, i) => ({
      ...l,
      codigoArticulo: entrada.lineas[i].codigoArticulo,
      codigoSage: l.codigoArticulo,
    }));
  }

  /** Paso 4: se guarda ANTES de escribir el fichero (ENVIANDO, o SIN_SERVICIO si no hay nada que servir). */
  private async guardar(entrada: PedidoEntrada, sesion: SesionToken, lineas: LineaGuardada[]): Promise<PedidoGuardado> {
    const ahora = new Date();
    const numeroPedido = await this.repo.siguienteNumero(ahora);
    const hayServicio = lineas.some((l) => servidasDe(l) > 0);
    const pedido: PedidoGuardado = {
      numeroPedido,
      codigoCliente: entrada.codigoCliente,
      usuario: sesion.sub,
      numeroPedidoOrigen: entrada.numeroPedidoOrigen,
      fechaPedido: ahora.toISOString(),
      estado: hayServicio ? 'ENVIANDO' : 'SIN_SERVICIO',
      fichero: hayServicio ? this.fichero.nombreFichero(numeroPedido, ahora) : null,
      observaciones: entrada.observaciones,
      lineas,
    };
    await this.repo.crear(pedido);
    return pedido;
  }

  /** Paso 5: fichero para Sage. Ver common/envio-sage.ts para qué significa cada resultado. */
  private async enviarASage(pedido: PedidoGuardado): Promise<ResultadoCrear> {
    const n = pedido.numeroPedido;
    const resultado = await enviarFichero(
      { escribir: () => this.fichero.escribir(pedido), ubicar: () => this.fichero.ubicar(pedido.fichero ?? '') },
      this.logger,
      `Pedido ${n}`,
    );

    if (resultado === 'pendiente') {
      return { status: 202, pedido: { ...aFedicom(pedido), incidencias: [fedicomError('PED-WARN-001')] } };
    }
    if (resultado === 'fallido') {
      await this.repo.eliminar(n).catch((e: unknown) => this.logger.error(`Pedido ${n}: no se pudo borrar tras el error: ${mensaje(e)}`));
      throw new FedicomException(503, 'PED-ERR-999', 'No se ha podido enviar el pedido al almacén. Inténtelo de nuevo en unos minutos.');
    }

    // El fichero ya está en la carpeta: el pedido YA está enviado. Si falla solo esto, el vigilante lo corrige.
    pedido.estado = 'EN_CARPETA';
    await this.repo
      .actualizarEstado(n, 'EN_CARPETA')
      .catch((e: unknown) => this.logger.error(`Pedido ${n}: fichero escrito pero no se pudo marcar EN_CARPETA: ${mensaje(e)}`));
    this.logger.log(`Pedido ${n} de ${pedido.codigoCliente}: EN_CARPETA`);
    return { status: 201, pedido: aFedicom(pedido) };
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
    // codigoSage es interno: a la farmacia se le responde con el código que mandó.
    lineas: p.lineas.map(({ codigoSage: _interno, ...l }) => l),
  };
}
