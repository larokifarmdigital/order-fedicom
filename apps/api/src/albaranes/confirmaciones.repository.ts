import { Inject, Injectable } from '@nestjs/common';
import { DB, type Db } from '../db/conexion.js';
import type { TablaConfirmacionesAlbaran } from '../db/esquema.js';

/** Línea de albarán ya confirmada por la farmacia (FEDICOM 5.7). */
export type LineaConfirmada = Pick<TablaConfirmacionesAlbaran, 'codigo_sage' | 'lote'>;

/** PUERTO de persistencia de las confirmaciones de recepción. */
export interface ConfirmacionesRepository {
  /** Lo que la farmacia ya confirmó de ese albarán. */
  confirmadas(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<LineaConfirmada[]>;
  guardar(filas: TablaConfirmacionesAlbaran[]): Promise<void>;
}
export const CONFIRMACIONES_REPOSITORY = Symbol('CONFIRMACIONES_REPOSITORY');

/** ADAPTADOR: confirmaciones en la BD propia (Kysely). Sage no se toca. */
@Injectable()
export class ConfirmacionesSqlRepository implements ConfirmacionesRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  confirmadas(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<LineaConfirmada[]> {
    return this.db
      .selectFrom('confirmaciones_albaran')
      .select(['codigo_sage', 'lote'])
      .where('codigo_cliente', '=', codigoCliente)
      .where('numero_albaran', '=', numeroAlbaran)
      .where('fecha_albaran', '=', fechaAlbaran)
      .execute();
  }

  async guardar(filas: TablaConfirmacionesAlbaran[]): Promise<void> {
    if (filas.length) await this.db.insertInto('confirmaciones_albaran').values(filas).execute();
  }
}
