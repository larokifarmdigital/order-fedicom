import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import sql from 'mssql';
import { env } from '../config/env.js';
import type { ArticuloSage, SagePort } from './sage.port.js';

/**
 * ADAPTADOR real: lee artículos y stock de SQL Server (Sage 200c).
 * Basado en la consulta que facilitó el cliente, corregida para:
 *  - no agrupar por PrecioMedio (duplicaba artículos),
 *  - sumar los almacenes configurados (SAGE_ALMACENES),
 *  - no devolver costes ni márgenes,
 *  - ocultar artículos "basura" (xxx, nooo) y sin precio.
 * Solo LEE: nunca escribe en Sage.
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
