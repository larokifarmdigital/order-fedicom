import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import sql from 'mssql';
import { env } from '../config/env.js';
import { sinColumnasPrivadas } from './columnas-privadas.js';
import {
  limpiarSuPedido,
  partirNumeroAlbaran,
  unirNumeroAlbaran,
  unirNumeroPedido,
  type AlbaranCompletoSage,
  type AlbaranEnBruto,
  type AlbaranResumen,
  type AlbaranSage,
  type ArticuloSage,
  type FiltroAlbaranes,
  type LineaAlbaranCompletaSage,
  type SagePort,
} from './sage.port.js';

/**
 * ADAPTADOR real: artículos, stock y albaranes desde SQL Server (Sage 200c). Solo LEE: nunca escribe en Sage.
 * Suma los almacenes de SAGE_ALMACENES, no devuelve costes ni márgenes y oculta artículos «basura»
 * (xxx, nooo) y sin precio. No se agrupa por PrecioMedio: duplicaría artículos.
 */
@Injectable()
export class SageSqlAdapter implements SagePort, OnModuleDestroy {
  private readonly logger = new Logger('Sage');
  private pool: sql.ConnectionPool | null = null;

  private async conexion(): Promise<sql.ConnectionPool> {
    if (this.pool?.connected) return this.pool;
    this.pool = await new sql.ConnectionPool({
      server: env.SAGE_HOST,
      port: env.SAGE_PORT,
      user: env.SAGE_USER,
      password: env.SAGE_PASSWORD,
      database: env.SAGE_DATABASE,
      options: { encrypt: false, trustServerCertificate: true },
      pool: { max: 5, min: 0, idleTimeoutMillis: 30_000 },
      requestTimeout: 15_000,
    }).connect();
    this.logger.log(`Conectado a SQL Server ${env.SAGE_HOST}`);
    return this.pool;
  }

  /** Consulta base. El prefijo se valida en env.ts (solo letras, números, _ y puntos). */
  private consultaBase(filtro: string, top?: number): string {
    const p = env.SAGE_PREFIJO_TABLAS;
    const almacenes = env.SAGE_ALMACENES.map((_, i) => `@alm${i}`).join(', ');
    return `
      SELECT ${top ? `TOP (${top})` : ''}
          a.CodigoArticulo                                   AS codigoArticulo,
          a.DescripcionArticulo                              AS descripcion,
          f.Descripcion                                      AS familia,
          a.PrecioVenta                                      AS precioVenta,
          a.PrecioVentaPublico                               AS pvp,
          SUM(lrk.UnidadSaldo) - SUM(lrk.PendienteServir)    AS stockDisponible
      FROM ${p}.VIS_StockLaroki1 lrk
      INNER JOIN ${p}.Articulos a
          ON a.CodigoArticulo = lrk.CodigoArticulo AND a.CodigoEmpresa = @empresa
      LEFT OUTER JOIN ${p}.Familias f
          ON f.CodigoFamilia = a.CodigoFamilia AND f.CodigoEmpresa = @empresa
      WHERE a.CodigoEmpresa = @empresa
        AND lrk.CodigoAlmacen IN (${almacenes})
        AND a.DescripcionArticulo NOT LIKE 'xxx%'
        AND a.DescripcionArticulo NOT LIKE 'nooo%'
        AND a.PrecioVenta > 0
        -- El fichero .ped de Sage solo admite códigos de 6 cifras (los demás son gastos, ajustes…).
        AND a.CodigoArticulo LIKE '[0-9][0-9][0-9][0-9][0-9][0-9]'
        ${filtro}
      GROUP BY a.CodigoArticulo, a.DescripcionArticulo, f.Descripcion, a.PrecioVenta, a.PrecioVentaPublico
      ORDER BY a.DescripcionArticulo`;
  }

  private async peticion(): Promise<sql.Request> {
    const req = (await this.conexion()).request();
    req.input('empresa', sql.Int, env.SAGE_CODIGO_EMPRESA);
    env.SAGE_ALMACENES.forEach((alm, i) => req.input(`alm${i}`, sql.VarChar(10), alm));
    return req;
  }

  async buscarArticulos(texto: string, limite: number): Promise<ArticuloSage[]> {
    const req = await this.peticion();
    req.input('texto', sql.NVarChar(100), `%${texto}%`);
    const r = await req.query<ArticuloSage>(
      this.consultaBase('AND (a.DescripcionArticulo LIKE @texto OR a.CodigoArticulo LIKE @texto)', limite),
    );
    return r.recordset.map(normalizar);
  }

  async articulosPorCodigo(codigos: string[]): Promise<Map<string, ArticuloSage>> {
    if (codigos.length === 0) return new Map();
    const req = await this.peticion();
    const params = codigos.map((c, i) => {
      req.input(`cod${i}`, sql.VarChar(20), c);
      return `@cod${i}`;
    });
    const r = await req.query<ArticuloSage>(this.consultaBase(`AND a.CodigoArticulo IN (${params.join(', ')})`));
    return new Map(r.recordset.map((a) => [a.codigoArticulo.trim(), normalizar(a)]));
  }

  async codigosPorEan(eans: string[]): Promise<Map<string, string>> {
    if (eans.length === 0) return new Map();
    const p = env.SAGE_PREFIJO_TABLAS;
    const req = await this.peticion();
    const params = eans.map((e, i) => {
      req.input(`ean${i}`, sql.VarChar(20), e);
      return `@ean${i}`;
    });
    const r = await req.query<{ codigoArticulo: string; ean: string }>(`
      SELECT a.CodigoArticulo AS codigoArticulo, LTRIM(RTRIM(a.CodigoAlternativo)) AS ean
      FROM ${p}.Articulos a
      WHERE a.CodigoEmpresa = @empresa
        AND a.CodigoArticulo LIKE '[0-9][0-9][0-9][0-9][0-9][0-9]'
        AND LTRIM(RTRIM(a.CodigoAlternativo)) IN (${params.join(', ')})
      ORDER BY a.CodigoArticulo`);
    // Si un EAN está repetido en dos artículos (pasa en muy pocos), se queda el primero.
    const mapa = new Map<string, string>();
    for (const f of r.recordset) if (!mapa.has(f.ean)) mapa.set(f.ean, f.codigoArticulo.trim());
    return mapa;
  }

  /** Parámetros comunes de las consultas de albaranes: empresa, cliente y series excluidas. */
  private async peticionAlbaranes(codigoCliente: string): Promise<{ req: sql.Request; series: string }> {
    const req = (await this.conexion()).request();
    req.input('empresa', sql.Int, env.SAGE_CODIGO_EMPRESA);
    req.input('cliente', sql.VarChar(20), codigoCliente);
    const excluidas = env.SAGE_SERIES_SIN_DEVOLUCION.map((serie, i) => {
      req.input(`exc${i}`, sql.VarChar(10), serie);
      return `@exc${i}`;
    });
    return { req, series: excluidas.length ? `AND c.SerieAlbaran NOT IN (${excluidas.join(', ')})` : '' };
  }

  async albaranesCliente(codigoCliente: string, desde: string, buscar?: string): Promise<AlbaranResumen[]> {
    const p = env.SAGE_PREFIJO_TABLAS;
    const { req, series } = await this.peticionAlbaranes(codigoCliente);
    // Fecha como texto yyyy-mm-dd: sin conversiones de zona horaria.
    req.input('desde', sql.VarChar(10), desde);
    const texto = buscar?.trim() ?? '';
    const numero = /^\d{1,10}$/.test(texto.split('/').pop() ?? '') ? Number(texto.split('/').pop()) : null;
    let filtro = '';
    if (texto) {
      req.input('buscar', sql.NVarChar(100), `%${texto}%`);
      req.input('codigo', sql.VarChar(20), texto);
      req.input('numero', sql.Int, numero);
      // El albarán por su número o el de su pedido, o porque trae un artículo con ese código o ese texto en el nombre.
      filtro = `AND (c.NumeroAlbaran = @numero OR c.NumeroPedido = @numero OR EXISTS (
        SELECT 1 FROM ${p}.LineasAlbaranCliente b
        WHERE b.CodigoEmpresa = c.CodigoEmpresa AND b.EjercicioAlbaran = c.EjercicioAlbaran
          AND b.SerieAlbaran = c.SerieAlbaran AND b.NumeroAlbaran = c.NumeroAlbaran AND b.UnidadesServidas > 0
          AND (b.CodigoArticulo = @codigo OR b.DescripcionArticulo LIKE @buscar)))`;
    }
    const r = await req.query<{
      serie: string;
      numero: number;
      fecha: string;
      seriePedido: string | null;
      numeroPedido: number | null;
      suPedido: string | null;
      lineas: number;
      unidades: number;
    }>(`
      SELECT c.SerieAlbaran AS serie, c.NumeroAlbaran AS numero,
             CONVERT(varchar(10), c.FechaAlbaran, 103) AS fecha,
             c.SeriePedido AS seriePedido, c.NumeroPedido AS numeroPedido, c.SuPedido AS suPedido,
             COUNT(*) AS lineas, SUM(l.UnidadesServidas) AS unidades
      FROM ${p}.CabeceraAlbaranCliente c
      INNER JOIN ${p}.LineasAlbaranCliente l
        ON l.CodigoEmpresa = c.CodigoEmpresa AND l.EjercicioAlbaran = c.EjercicioAlbaran
       AND l.SerieAlbaran = c.SerieAlbaran AND l.NumeroAlbaran = c.NumeroAlbaran
      WHERE c.CodigoEmpresa = @empresa AND c.CodigoCliente = @cliente
        AND c.FechaAlbaran >= CAST(@desde AS date) AND l.UnidadesServidas > 0
        ${series}
        ${filtro}
      GROUP BY c.SerieAlbaran, c.NumeroAlbaran, c.FechaAlbaran, c.SeriePedido, c.NumeroPedido, c.SuPedido
      ORDER BY c.FechaAlbaran DESC, c.NumeroAlbaran DESC`);
    return r.recordset.map((f) => ({
      numeroAlbaran: unirNumeroAlbaran(f.serie, f.numero),
      fechaAlbaran: f.fecha,
      numeroPedido: unirNumeroPedido(f.seriePedido, f.numeroPedido),
      suPedido: limpiarSuPedido(f.suPedido),
      lineas: Number(f.lineas),
      unidades: Number(f.unidades),
    }));
  }

  async albaran(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranSage | null> {
    const partes = partirNumeroAlbaran(numeroAlbaran);
    const [dd, mm, yyyy] = fechaAlbaran.split('/');
    if (!partes || !yyyy) return null;
    const p = env.SAGE_PREFIJO_TABLAS;
    const { req, series } = await this.peticionAlbaranes(codigoCliente);
    req.input('numero', sql.Int, partes.numero);
    req.input('fecha', sql.VarChar(10), `${yyyy}-${mm}-${dd}`);
    req.input('serie', sql.VarChar(10), partes.serie);
    const r = await req.query<{
      serie: string;
      seriePedido: string | null;
      numeroPedido: number | null;
      suPedido: string | null;
      orden: number;
      codigo: string;
      descripcion: string;
      unidades: number;
    }>(`
      SELECT c.SerieAlbaran AS serie, c.SeriePedido AS seriePedido, c.NumeroPedido AS numeroPedido, c.SuPedido AS suPedido,
             l.Orden AS orden, l.CodigoArticulo AS codigo,
             l.DescripcionArticulo AS descripcion, l.UnidadesServidas AS unidades
      FROM ${p}.CabeceraAlbaranCliente c
      INNER JOIN ${p}.LineasAlbaranCliente l
        ON l.CodigoEmpresa = c.CodigoEmpresa AND l.EjercicioAlbaran = c.EjercicioAlbaran
       AND l.SerieAlbaran = c.SerieAlbaran AND l.NumeroAlbaran = c.NumeroAlbaran
      WHERE c.CodigoEmpresa = @empresa AND c.CodigoCliente = @cliente
        AND c.NumeroAlbaran = @numero AND CAST(c.FechaAlbaran AS date) = CAST(@fecha AS date)
        AND (@serie IS NULL OR c.SerieAlbaran = @serie)
        AND l.UnidadesServidas > 0
        ${series}
      ORDER BY l.Orden`);
    const filas = r.recordset;
    // Sin serie y con el mismo número en dos series: no se sabe cuál es.
    if (!filas.length || new Set(filas.map((f) => f.serie)).size > 1) return null;
    return {
      numeroAlbaran: unirNumeroAlbaran(filas[0].serie, partes.numero),
      fechaAlbaran,
      numeroPedido: unirNumeroPedido(filas[0].seriePedido, filas[0].numeroPedido),
      suPedido: limpiarSuPedido(filas[0].suPedido),
      lineas: filas.map((f) => ({
        ordenLinea: Number(f.orden),
        codigoArticulo: String(f.codigo).trim(),
        descripcion: String(f.descripcion ?? '').trim(),
        unidades: Number(f.unidades),
      })),
    };
  }

  async albaranEnBruto(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<AlbaranEnBruto | null> {
    const partes = partirNumeroAlbaran(numeroAlbaran);
    const [dd, mm, yyyy] = fechaAlbaran.split('/');
    if (!partes || !yyyy) return null;
    const p = env.SAGE_PREFIJO_TABLAS;
    const conexion = await this.conexion();
    const cab = conexion.request();
    cab.input('empresa', sql.Int, env.SAGE_CODIGO_EMPRESA);
    cab.input('cliente', sql.VarChar(20), codigoCliente);
    cab.input('numero', sql.Int, partes.numero);
    cab.input('serie', sql.VarChar(10), partes.serie);
    cab.input('fecha', sql.VarChar(10), `${yyyy}-${mm}-${dd}`);
    // Solo el albarán de ESTA farmacia.
    const cabeceras = await cab.query<Record<string, unknown>>(`
      SELECT TOP (2) c.* FROM ${p}.CabeceraAlbaranCliente c
      WHERE c.CodigoEmpresa = @empresa AND c.CodigoCliente = @cliente AND c.NumeroAlbaran = @numero
        AND CAST(c.FechaAlbaran AS date) = CAST(@fecha AS date) AND (@serie IS NULL OR c.SerieAlbaran = @serie)`);
    if (cabeceras.recordset.length !== 1) return null;
    const c = cabeceras.recordset[0];

    const lin = conexion.request();
    lin.input('empresa', sql.Int, env.SAGE_CODIGO_EMPRESA);
    lin.input('ejercicio', sql.SmallInt, Number(c.EjercicioAlbaran));
    lin.input('serie', sql.VarChar(10), String(c.SerieAlbaran));
    lin.input('numero', sql.Int, partes.numero);
    const lineas = await lin.query<Record<string, unknown>>(`
      SELECT l.* FROM ${p}.LineasAlbaranCliente l
      WHERE l.CodigoEmpresa = @empresa AND l.EjercicioAlbaran = @ejercicio AND l.SerieAlbaran = @serie AND l.NumeroAlbaran = @numero
      ORDER BY l.Orden`);

    const cabecera = sinColumnasPrivadas(c);
    const filas = lineas.recordset.map(sinColumnasPrivadas);
    return {
      cabecera: cabecera.datos,
      lineas: filas.map((f) => f.datos),
      columnasOcultas: cabecera.ocultas + (filas[0]?.ocultas ?? 0),
    };
  }

  async albaranesCompletos(f: FiltroAlbaranes): Promise<{ total: number; albaranes: AlbaranCompletoSage[] }> {
    const p = env.SAGE_PREFIJO_TABLAS;
    const { req, series } = await this.peticionAlbaranes(f.codigoCliente);
    req.input('desde', sql.VarChar(10), f.desde);
    req.input('offset', sql.Int, f.offset);
    req.input('limit', sql.Int, f.limit);
    const filtros: string[] = [];
    const filtrosLinea: string[] = [];
    if (f.hasta) {
      req.input('hasta', sql.VarChar(10), f.hasta);
      filtros.push('AND c.FechaAlbaran < DATEADD(day, 1, CAST(@hasta AS date))');
    }
    if (f.numeroAlbaran !== undefined) {
      const partes = partirNumeroAlbaran(f.numeroAlbaran);
      if (!partes) return { total: 0, albaranes: [] };
      req.input('numero', sql.Int, partes.numero);
      req.input('serie', sql.VarChar(10), partes.serie);
      filtros.push('AND c.NumeroAlbaran = @numero AND (@serie IS NULL OR c.SerieAlbaran = @serie)');
    }
    if (f.fechaAlbaran) {
      req.input('fechaAlbaran', sql.VarChar(10), f.fechaAlbaran);
      filtros.push('AND CAST(c.FechaAlbaran AS date) = CAST(@fechaAlbaran AS date)');
    }
    if (f.numeroPedidoSage !== undefined) {
      const partes = partirNumeroAlbaran(f.numeroPedidoSage);
      if (!partes) return { total: 0, albaranes: [] };
      req.input('numPedido', sql.Int, partes.numero);
      req.input('seriePedido', sql.VarChar(10), partes.serie);
      filtrosLinea.push('AND l.NumeroPedido = @numPedido AND (@seriePedido IS NULL OR l.SeriePedido = @seriePedido)');
    }
    if (f.ficheroPedido !== undefined) {
      // Ruta = ruta completa del fichero (…\HISTORICO\0002_….ped): termina en «\» + nombre. «_» es comodín en LIKE: se escapa.
      req.input('ruta', sql.NVarChar(300), `%\\${f.ficheroPedido.replace(/[[_%]/g, '[$&]')}`);
      filtrosLinea.push(`AND EXISTS (SELECT 1 FROM ${p}.CabeceraPedidoCliente pc
        WHERE pc.CodigoEmpresa = l.CodigoEmpresa AND pc.EjercicioPedido = l.EjercicioPedido
          AND pc.SeriePedido = l.SeriePedido AND pc.NumeroPedido = l.NumeroPedido AND pc.Ruta LIKE @ruta)`);
    }
    const cab = await req.query<{
      ejercicio: number;
      serie: string;
      numero: number;
      fecha: string;
      serieFactura: string | null;
      numeroFactura: number | null;
      fechaFactura: string | null;
      total: number;
    }>(`
      SELECT c.EjercicioAlbaran AS ejercicio, c.SerieAlbaran AS serie, c.NumeroAlbaran AS numero,
             CONVERT(varchar(10), c.FechaAlbaran, 103) AS fecha,
             c.SerieFactura AS serieFactura, c.NumeroFactura AS numeroFactura,
             CONVERT(varchar(10), c.FechaFactura, 103) AS fechaFactura,
             COUNT(*) OVER () AS total
      FROM ${p}.CabeceraAlbaranCliente c
      WHERE c.CodigoEmpresa = @empresa AND c.CodigoCliente = @cliente
        AND c.FechaAlbaran >= CAST(@desde AS date)
        ${series}
        ${filtros.join('\n        ')}
        AND EXISTS (SELECT 1 FROM ${p}.LineasAlbaranCliente l
          WHERE l.CodigoEmpresa = c.CodigoEmpresa AND l.EjercicioAlbaran = c.EjercicioAlbaran
            AND l.SerieAlbaran = c.SerieAlbaran AND l.NumeroAlbaran = c.NumeroAlbaran AND l.UnidadesServidas > 0
            ${filtrosLinea.join('\n            ')})
      ORDER BY c.FechaAlbaran DESC, c.NumeroAlbaran DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`);
    const cabeceras = cab.recordset;
    if (!cabeceras.length) return { total: 0, albaranes: [] };

    const lin = (await this.conexion()).request();
    lin.input('empresa', sql.Int, env.SAGE_CODIGO_EMPRESA);
    const claves = cabeceras.map((c, i) => {
      lin.input(`e${i}`, sql.SmallInt, c.ejercicio);
      lin.input(`s${i}`, sql.VarChar(10), c.serie);
      lin.input(`n${i}`, sql.Int, c.numero);
      return `(l.EjercicioAlbaran = @e${i} AND l.SerieAlbaran = @s${i} AND l.NumeroAlbaran = @n${i})`;
    });
    // Solo columnas de venta a la farmacia: nunca PrecioCoste ni ImporteCoste.
    const lineas = await lin.query<{
      ejercicio: number;
      serie: string;
      numero: number;
      orden: number;
      codigo: string;
      descripcion: string | null;
      unidades: number;
      regalo: number | null;
      precio: number;
      pvp: number | null;
      bruto: number;
      neto: number;
      baseIva: number;
      iva: number;
      cuotaIva: number;
      recargo: number;
      cuotaRecargo: number;
      lote: string | null;
      almacen: string | null;
      seriePedido: string | null;
      numeroPedido: number | null;
      ruta: string | null;
    }>(`
      SELECT l.EjercicioAlbaran AS ejercicio, l.SerieAlbaran AS serie, l.NumeroAlbaran AS numero,
             l.Orden AS orden, l.CodigoArticulo AS codigo, l.DescripcionArticulo AS descripcion,
             l.UnidadesServidas AS unidades, l.UnidadesRegalo AS regalo,
             l.Precio AS precio, a.PrecioVentaPublico AS pvp, l.ImporteBruto AS bruto, l.ImporteNeto AS neto,
             l.BaseIva AS baseIva, l.[%Iva] AS iva, l.CuotaIva AS cuotaIva, l.[%Recargo] AS recargo, l.CuotaRecargo AS cuotaRecargo,
             l.Partida AS lote, l.CodigoAlmacen AS almacen,
             l.SeriePedido AS seriePedido, l.NumeroPedido AS numeroPedido, pc.Ruta AS ruta
      FROM ${p}.LineasAlbaranCliente l
      LEFT JOIN ${p}.Articulos a ON a.CodigoEmpresa = l.CodigoEmpresa AND a.CodigoArticulo = l.CodigoArticulo
      LEFT JOIN ${p}.CabeceraPedidoCliente pc
        ON pc.CodigoEmpresa = l.CodigoEmpresa AND pc.EjercicioPedido = l.EjercicioPedido
       AND pc.SeriePedido = l.SeriePedido AND pc.NumeroPedido = l.NumeroPedido
      WHERE l.CodigoEmpresa = @empresa AND l.UnidadesServidas > 0 AND (${claves.join(' OR ')})
      ORDER BY l.Orden`);

    const texto = (v: string | null) => (v?.trim() ? v.trim() : null);
    const porAlbaran = new Map<string, LineaAlbaranCompletaSage[]>();
    for (const l of lineas.recordset) {
      const clave = `${l.ejercicio}|${l.serie}|${l.numero}`;
      porAlbaran.set(clave, [
        ...(porAlbaran.get(clave) ?? []),
        {
          orden: Number(l.orden),
          codigoArticulo: String(l.codigo).trim(),
          descripcion: String(l.descripcion ?? '').trim(),
          unidades: Number(l.unidades),
          unidadesRegalo: Number(l.regalo ?? 0),
          precio: Number(l.precio),
          pvp: l.pvp === null ? null : Number(l.pvp),
          importeBruto: Number(l.bruto),
          importeNeto: Number(l.neto),
          baseIva: Number(l.baseIva),
          porcentajeIva: Number(l.iva),
          cuotaIva: Number(l.cuotaIva),
          porcentajeRecargo: Number(l.recargo),
          cuotaRecargo: Number(l.cuotaRecargo),
          lote: texto(l.lote),
          codigoAlmacen: texto(l.almacen),
          numeroPedido: unirNumeroPedido(l.seriePedido, l.numeroPedido),
          rutaPedido: texto(l.ruta),
        },
      ]);
    }
    return {
      total: Number(cabeceras[0].total),
      albaranes: cabeceras.map((c) => ({
        numeroAlbaran: unirNumeroAlbaran(c.serie, c.numero),
        fechaAlbaran: c.fecha,
        numeroFactura: c.numeroFactura ? unirNumeroAlbaran(c.serieFactura ?? '', c.numeroFactura) : null,
        fechaFactura: c.numeroFactura ? c.fechaFactura : null,
        lineas: porAlbaran.get(`${c.ejercicio}|${c.serie}|${c.numero}`) ?? [],
      })),
    };
  }

  async comprobarConexion(): Promise<boolean> {
    try {
      await (await this.conexion()).request().query('SELECT 1 AS ok');
      return true;
    } catch (e) {
      this.logger.error(`Sin conexión con SQL Server: ${(e as Error).message}`);
      return false;
    }
  }

  async onModuleDestroy() {
    await this.pool?.close();
  }
}

function normalizar(a: ArticuloSage): ArticuloSage {
  return {
    codigoArticulo: String(a.codigoArticulo).trim(),
    descripcion: String(a.descripcion).trim(),
    familia: a.familia ? String(a.familia).trim() : null,
    precioVenta: Number(a.precioVenta),
    pvp: Number(a.pvp),
    stockDisponible: Number(a.stockDisponible),
  };
}
