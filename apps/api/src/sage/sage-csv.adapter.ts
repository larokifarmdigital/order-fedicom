import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'csv-parse/sync';
import { aFechaFedicom } from '@larokifarm/fedicom';
import { env } from '../config/env.js';
import type { AlbaranCompletoSage, AlbaranEnBruto, AlbaranResumen, AlbaranSage, ArticuloSage, FiltroAlbaranes, SagePort } from './sage.port.js';

/**
 * ADAPTADOR de desarrollo: lee artículos de un CSV de ejemplo.
 * Sirve para programar y probar sin conexión a SQL Server (SAGE_MODO=csv).
 * Columnas: codigoArticulo;descripcion;familia;precioVenta;pvp;stockDisponible
 */
@Injectable()
export class SageCsvAdapter implements SagePort {
  private readonly logger = new Logger('SageCSV');
  private readonly articulos: ArticuloSage[];

  constructor() {
    const ruta = resolve(env.SAGE_CSV);
    const filas = parse(readFileSync(ruta, 'utf8'), {
      columns: true,
      delimiter: ';',
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];
    this.articulos = filas.map((f) => ({
      codigoArticulo: f.codigoArticulo,
      descripcion: f.descripcion,
      familia: f.familia || null,
      precioVenta: Number(f.precioVenta),
      pvp: Number(f.pvp),
      stockDisponible: Number(f.stockDisponible),
    }));
    this.logger.warn(`Modo CSV: ${this.articulos.length} artículos de ejemplo desde ${ruta}`);
  }

  async buscarArticulos(texto: string, limite: number): Promise<ArticuloSage[]> {
    const t = texto.toLowerCase();
    return this.articulos
      .filter((a) => a.descripcion.toLowerCase().includes(t) || a.codigoArticulo.includes(t))
      .slice(0, limite);
  }

  async articulosPorCodigo(codigos: string[]): Promise<Map<string, ArticuloSage>> {
    const set = new Set(codigos);
    return new Map(this.articulos.filter((a) => set.has(a.codigoArticulo)).map((a) => [a.codigoArticulo, a]));
  }

  /** El CSV de ejemplo no tiene EAN: los 847000… se traducen igual (ver pedidos/codigos-articulo.ts). */
  async codigosPorEan(): Promise<Map<string, string>> {
    return new Map();
  }

  /**
   * Albaranes de EJEMPLO, iguales para todas las farmacias y con fechas relativas a hoy:
   * DEMO/1001 (ayer), DEMO/1002 (hace 6 días, con un artículo repetido en dos líneas) y
   * DEMO/1003 (hace 45 días: fuera del plazo de devolución por defecto).
   */
  private albaranesEjemplo(): AlbaranSage[] {
    const a = this.articulos;
    const hace = (dias: number) => aFechaFedicom(new Date(Date.now() - dias * 86_400_000));
    const linea = (ordenLinea: number, i: number, unidades: number) => ({
      ordenLinea,
      codigoArticulo: a[i % a.length].codigoArticulo,
      descripcion: a[i % a.length].descripcion,
      unidades,
    });
    return [
      { numeroAlbaran: 'DEMO/1001', fechaAlbaran: hace(1), numeroPedido: 'DEMO/501', suPedido: null, lineas: [linea(5, 0, 2), linea(10, 1, 10), linea(15, 2, 5)] },
      { numeroAlbaran: 'DEMO/1002', fechaAlbaran: hace(6), numeroPedido: 'DEMO/502', suPedido: 'LK000000000002', lineas: [linea(5, 3, 3), linea(10, 4, 1), linea(15, 3, 2)] },
      { numeroAlbaran: 'DEMO/1003', fechaAlbaran: hace(45), numeroPedido: 'DEMO/503', suPedido: null, lineas: [linea(5, 5, 4)] },
    ];
  }

  async albaranesCliente(_codigoCliente: string, desde: string, buscar?: string): Promise<AlbaranResumen[]> {
    const aIso = (f: string) => f.split('/').reverse().join('-');
    const t = buscar?.trim().toLowerCase() ?? '';
    return this.albaranesEjemplo()
      .filter((x) => aIso(x.fechaAlbaran) >= desde)
      .filter(
        (x) =>
          !t ||
          x.numeroAlbaran.toLowerCase().includes(t) ||
          (x.numeroPedido ?? '').toLowerCase().includes(t) ||
          x.lineas.some((l) => l.codigoArticulo === t || l.descripcion.toLowerCase().includes(t)),
      )
      .map((x) => ({
        numeroAlbaran: x.numeroAlbaran,
        fechaAlbaran: x.fechaAlbaran,
        numeroPedido: x.numeroPedido,
        suPedido: x.suPedido,
        lineas: x.lineas.length,
        unidades: x.lineas.reduce((s, l) => s + l.unidades, 0),
      }));
  }

  async albaran(_codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranSage | null> {
    return this.albaranesEjemplo().find((x) => x.numeroAlbaran === numeroAlbaran && x.fechaAlbaran === fechaAlbaran) ?? null;
  }

  /** En modo ejemplo no hay columnas de Sage: se devuelve el albarán de ejemplo tal cual. */
  async albaranEnBruto(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranEnBruto | null> {
    const a = await this.albaran(codigoCliente, numeroAlbaran, fechaAlbaran);
    if (!a) return null;
    return { cabecera: { NumeroAlbaran: a.numeroAlbaran, FechaAlbaran: a.fechaAlbaran, CodigoCliente: codigoCliente, Origen: 'datos de ejemplo (SAGE_MODO=csv)' }, lineas: a.lineas.map((l) => ({ ...l })), columnasOcultas: 0 };
  }

  /** Los albaranes de ejemplo con el precio del CSV, IVA del 4 % y recargo del 0,5 %. */
  async albaranesCompletos(f: FiltroAlbaranes): Promise<{ total: number; albaranes: AlbaranCompletoSage[] }> {
    const aIso = (x: string) => x.split('/').reverse().join('-');
    const precios = new Map(this.articulos.map((a) => [a.codigoArticulo, a]));
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const todos = this.albaranesEjemplo()
      .filter((x) => aIso(x.fechaAlbaran) >= f.desde && (!f.hasta || aIso(x.fechaAlbaran) <= f.hasta))
      .filter((x) => f.numeroAlbaran === undefined || x.numeroAlbaran === f.numeroAlbaran || x.numeroAlbaran.endsWith(`/${f.numeroAlbaran}`))
      .filter((x) => !f.fechaAlbaran || aIso(x.fechaAlbaran) === f.fechaAlbaran)
      .filter((x) => f.numeroPedidoSage === undefined || x.numeroPedido === f.numeroPedidoSage)
      .filter(() => f.ficheroPedido === undefined);
    const albaranes = todos.slice(f.offset, f.offset + f.limit).map((x) => ({
      numeroAlbaran: x.numeroAlbaran,
      fechaAlbaran: x.fechaAlbaran,
      numeroFactura: null,
      fechaFactura: null,
      lineas: x.lineas.map((l) => {
        const a = precios.get(l.codigoArticulo);
        const importe = r2((a?.precioVenta ?? 0) * l.unidades);
        return {
          orden: l.ordenLinea,
          codigoArticulo: l.codigoArticulo,
          descripcion: l.descripcion,
          unidades: l.unidades,
          unidadesRegalo: 0,
          precio: a?.precioVenta ?? 0,
          pvp: a?.pvp ?? null,
          importeBruto: importe,
          importeNeto: importe,
          baseIva: importe,
          porcentajeIva: 4,
          cuotaIva: r2(importe * 0.04),
          porcentajeRecargo: 0.5,
          cuotaRecargo: r2(importe * 0.005),
          lote: `L${l.codigoArticulo}`,
          codigoAlmacen: '001',
          numeroPedido: x.numeroPedido,
          rutaPedido: null,
        };
      }),
    }));
    return { total: todos.length, albaranes };
  }

  async comprobarConexion(): Promise<boolean> {
    return true;
  }
}
