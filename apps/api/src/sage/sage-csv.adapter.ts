import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'csv-parse/sync';
import { env } from '../config/env.js';
import type { ArticuloSage, SagePort } from './sage.port.js';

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

  async comprobarConexion(): Promise<boolean> {
    return true;
  }
}
