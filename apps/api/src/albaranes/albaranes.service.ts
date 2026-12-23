import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  aFechaFedicom,
  desdeFechaFedicom,
  fedicomError,
  type Albaran,
  type ConfirmacionAlbaran,
  type Incidencia,
  type LineaConfirmacionAlbaran,
} from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { FedicomException } from '../common/fedicom.exception.js';
import type { TablaConfirmacionesAlbaran } from '../db/esquema.js';
import { codigoSage, esEan13 } from '../pedidos/codigos-articulo.js';
import { PEDIDOS_REPOSITORY, type PedidosRepository } from '../pedidos/pedidos.repository.js';
import { partirNumeroAlbaran, SAGE_PORT, type AlbaranCompletoSage, type FiltroAlbaranes, type SagePort } from '../sage/sage.port.js';
import { aAlbaranFedicom, ficheroDeRuta } from './albaran-fedicom.js';
import { CONFIRMACIONES_REPOSITORY, type ConfirmacionesRepository } from './confirmaciones.repository.js';

/** FEDICOM 5.6: como mucho 50 por página. */
const LIMITE_MAXIMO = 50;
/** Un albarán por número se busca en los últimos 2 años (Sage reinicia la numeración cada año: gana el más reciente). */
const ANOS_BUSQUEDA_POR_NUMERO = 2;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const menosAnos = (d: Date, anos: number) => new Date(d.getFullYear() - anos, d.getMonth(), d.getDate());
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/**
 * Albaranes FEDICOM (5.6) y confirmación de recepción (5.7). Todo se LEE de Sage;
 * las confirmaciones se guardan en la BD propia.
 */
@Injectable()
export class AlbaranesService {
  private readonly logger = new Logger('Albaranes');

  constructor(
    @Inject(SAGE_PORT) private readonly sage: SagePort,
    @Inject(PEDIDOS_REPOSITORY) private readonly pedidos: PedidosRepository,
    @Inject(CONFIRMACIONES_REPOSITORY) private readonly confirmaciones: ConfirmacionesRepository,
  ) {}

  /** GET /albaranes. Devuelve la página pedida y el total (cabecera X-Total-Count). */
  async listar(q: Record<string, unknown>, sesion: SesionToken): Promise<{ total: number; albaranes: Albaran[] }> {
    const codigoCliente = this.clienteDeLaConsulta(texto(q.codigoCliente), sesion);

    const offset = q.offset === undefined ? 0 : Number(q.offset);
    if (!Number.isInteger(offset) || offset < 0) throw new FedicomException(400, 'ALB-ERR-007');
    const limitPedido = q.limit === undefined ? LIMITE_MAXIMO : Number(q.limit);
    if (!Number.isInteger(limitPedido) || limitPedido < 1) throw new FedicomException(400, 'ALB-ERR-008');

    const fecha = (valor: unknown, error: 'ALB-ERR-004' | 'ALB-ERR-005' | 'ALB-ERR-006') => {
      const t = texto(valor);
      if (t === undefined) return undefined;
      const d = desdeFechaFedicom(t);
      if (!d) throw new FedicomException(400, error);
      return d;
    };
    const fechaAlbaran = fecha(q.fechaAlbaran, 'ALB-ERR-004');
    const hasta = fecha(q.fechaHasta, 'ALB-ERR-006') ?? fechaAlbaran;
    // Por defecto, 1 año atrás (desde hoy o desde fechaHasta).
    const desde = fecha(q.fechaDesde, 'ALB-ERR-005') ?? fechaAlbaran ?? menosAnos(hasta ?? new Date(), 1);
    if (hasta && (hasta < desde || menosAnos(hasta, 1) > desde)) throw new FedicomException(400, 'ALB-ERR-009');

    const numeroAlbaran = texto(q.numeroAlbaran);
    if (numeroAlbaran !== undefined && !partirNumeroAlbaran(numeroAlbaran)) throw new FedicomException(400, 'ALB-ERR-003');

    const filtro: FiltroAlbaranes = {
      codigoCliente,
      desde: iso(desde),
      ...(hasta && { hasta: iso(hasta) }),
      ...(numeroAlbaran !== undefined && { numeroAlbaran }),
      ...(fechaAlbaran && { fechaAlbaran: iso(fechaAlbaran) }),
      offset,
      limit: Math.min(limitPedido, LIMITE_MAXIMO),
    };
    const pedido = await this.filtroPedido(codigoCliente, texto(q.numeroPedido), texto(q.numeroPedidoOrigen));
    if (pedido === null) return { total: 0, albaranes: [] };

    const { total, albaranes } = await this.sage.albaranesCompletos({ ...filtro, ...pedido });
    return { total, albaranes: await this.aFedicom(codigoCliente, albaranes) };
  }

  /** GET /albaranes/{numeroAlbaran}. El admin indica la farmacia con ?codigoCliente=. */
  async obtener(numeroAlbaran: string, codigoClienteConsulta: string | undefined, sesion: SesionToken): Promise<Albaran> {
    const codigoCliente = this.clienteDeLaConsulta(codigoClienteConsulta ?? (sesion.rol === 'admin' ? undefined : sesion.codigoCliente), sesion);
    if (!partirNumeroAlbaran(numeroAlbaran)) throw new FedicomException(404, 'ALB-ERR-001');
    const { albaranes } = await this.sage.albaranesCompletos({
      codigoCliente,
      desde: iso(menosAnos(new Date(), ANOS_BUSQUEDA_POR_NUMERO)),
      numeroAlbaran,
      offset: 0,
      limit: 1,
    });
    if (!albaranes.length) throw new FedicomException(404, 'ALB-ERR-001');
    return (await this.aFedicom(codigoCliente, albaranes))[0];
  }

  /** POST /albaranes/confirmacion. Responde lo mismo, con incidencias en las líneas que no se aceptan. */
  async confirmar(body: unknown, sesion: SesionToken): Promise<ConfirmacionAlbaran> {
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    const numeroAlbaran = texto(b.numeroAlbaran);
    if (numeroAlbaran === undefined || !partirNumeroAlbaran(numeroAlbaran)) throw new FedicomException(400, 'CONF-ERR-001');
    const fechaAlbaran = texto(b.fechaAlbaran);
    const fecha = fechaAlbaran ? desdeFechaFedicom(fechaAlbaran) : null;
    if (!fechaAlbaran || !fecha) throw new FedicomException(400, 'CONF-ERR-002');
    if (!Array.isArray(b.lineas) || !b.lineas.length || b.lineas.length > 1000) throw new FedicomException(400, 'CONF-ERR-004');

    const codigoCliente = sesion.codigoCliente;
    const albaran = await this.sage.albaran(codigoCliente, numeroAlbaran, aFechaFedicom(fecha));
    if (!albaran) throw new FedicomException(400, 'CONF-ERR-003');

    const brutas = b.lineas.map((l) => (typeof l === 'object' && l !== null ? l : {}) as Record<string, unknown>);
    const codigos = brutas.map((l) => (typeof l.codigoArticulo === 'string' ? l.codigoArticulo.trim() : ''));
    const eans = await this.sage.codigosPorEan(codigos.filter(esEan13));
    const enAlbaran = new Set(albaran.lineas.map((l) => l.codigoArticulo));
    const yaConfirmadas = new Set(
      (await this.confirmaciones.confirmadas(codigoCliente, albaran.numeroAlbaran, albaran.fechaAlbaran)).map((c) => `${c.codigo_sage}|${c.lote ?? ''}`),
    );

    const ahora = new Date().toISOString();
    const guardar: TablaConfirmacionesAlbaran[] = [];
    const lineas: LineaConfirmacionAlbaran[] = brutas.map((l, i) => {
      const codigoArticulo = codigos[i];
      const lote = l.lote === undefined || l.lote === null ? undefined : l.lote;
      const caducidad = l.fechaCaducidad === undefined || l.fechaCaducidad === null ? undefined : l.fechaCaducidad;
      const salida: LineaConfirmacionAlbaran = {
        codigoArticulo,
        ...(typeof lote === 'string' && { lote }),
        ...(typeof caducidad === 'string' && { fechaCaducidad: caducidad }),
      };
      const error = (incidencia: Incidencia) => ({ ...salida, incidencias: [incidencia] });

      if (!/^\d{6,7}$|^\d{13}$/.test(codigoArticulo)) return error(fedicomError('LIN-CONF-ERR-001'));
      if (lote !== undefined && (typeof lote !== 'string' || lote.length > 50)) return error(fedicomError('LIN-CONF-ERR-002'));
      const fechaCaducidad = typeof caducidad === 'string' ? desdeFechaFedicom(caducidad.trim()) : undefined;
      if (caducidad !== undefined && !fechaCaducidad) return error(fedicomError('LIN-CONF-ERR-003'));

      const sage = codigoSage(codigoArticulo, eans);
      if (!enAlbaran.has(sage)) return error(fedicomError('LIN-CONF-ERR-005'));
      const clave = `${sage}|${typeof lote === 'string' ? lote.trim() : ''}`;
      if (yaConfirmadas.has(clave)) return error(fedicomError('LIN-CONF-ERR-004'));
      yaConfirmadas.add(clave);

      guardar.push({
        codigo_cliente: codigoCliente,
        numero_albaran: albaran.numeroAlbaran,
        fecha_albaran: albaran.fechaAlbaran,
        codigo_articulo: codigoArticulo,
        codigo_sage: sage,
        lote: typeof lote === 'string' && lote.trim() ? lote.trim() : null,
        fecha_caducidad: fechaCaducidad ? aFechaFedicom(fechaCaducidad) : null,
        usuario: sesion.sub,
        fecha_confirmacion: ahora,
      });
      return salida;
    });

    await this.confirmaciones.guardar(guardar);
    this.logger.log(`Recepción del albarán ${albaran.numeroAlbaran} (${codigoCliente}): ${guardar.length} línea(s) confirmada(s), ${lineas.length - guardar.length} rechazada(s)`);
    return { numeroAlbaran, fechaAlbaran, lineas };
  }

  /** Una farmacia solo consulta sus albaranes; el admin, los de la farmacia que indique. */
  private clienteDeLaConsulta(codigoCliente: string | undefined, sesion: SesionToken): string {
    if (!codigoCliente) throw new FedicomException(400, 'ALB-ERR-002', 'El parámetro "codigoCliente" es obligatorio');
    if (sesion.rol !== 'admin' && codigoCliente !== sesion.codigoCliente) throw new FedicomException(400, 'ALB-ERR-002');
    return codigoCliente;
  }

  /**
   * Filtro por pedido. Nuestros pedidos (LK… o el número de Farmatic) se buscan por su fichero .ped
   * (Sage guarda en Ruta de qué fichero salió cada pedido); cualquier otro número, como pedido de Sage (Conc/…).
   * null = ese pedido no existe o aún no ha llegado a Sage: no hay albaranes.
   */
  private async filtroPedido(
    codigoCliente: string,
    numeroPedido: string | undefined,
    numeroPedidoOrigen: string | undefined,
  ): Promise<Pick<FiltroAlbaranes, 'ficheroPedido' | 'numeroPedidoSage'> | null> {
    const ficheros = new Set<string>();
    let numeroPedidoSage: string | undefined;
    if (numeroPedido !== undefined) {
      if (/^LK\d+$/.test(numeroPedido)) {
        const p = await this.pedidos.buscar(numeroPedido);
        if (!p || p.codigoCliente !== codigoCliente || !p.fichero) return null;
        ficheros.add(p.fichero);
      } else {
        if (!partirNumeroAlbaran(numeroPedido)) return null;
        numeroPedidoSage = numeroPedido;
      }
    }
    if (numeroPedidoOrigen !== undefined) {
      const p = await this.pedidos.buscarPorOrigen(codigoCliente, numeroPedidoOrigen);
      if (!p?.fichero) return null;
      ficheros.add(p.fichero);
    }
    // Dos pedidos distintos a la vez: ningún albarán puede ser de los dos.
    if (ficheros.size > 1) return null;
    const [ficheroPedido] = ficheros;
    return { ...(ficheroPedido && { ficheroPedido }), ...(numeroPedidoSage && { numeroPedidoSage }) };
  }

  private async aFedicom(codigoCliente: string, albaranes: AlbaranCompletoSage[]): Promise<Albaran[]> {
    const ficheros = [...new Set(albaranes.flatMap((a) => a.lineas.map((l) => ficheroDeRuta(l.rutaPedido)).filter((f): f is string => !!f)))];
    const pedidos = await this.pedidos.porFicheros(ficheros);
    return albaranes.map((a) => aAlbaranFedicom(codigoCliente, a, pedidos));
  }
}
