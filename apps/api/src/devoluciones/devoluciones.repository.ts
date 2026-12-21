import { Inject, Injectable } from '@nestjs/common';
import type { LineaDevolucion } from '@larokifarm/fedicom';
import { DB, type Db } from '../db/conexion.js';
import type { TablaDevolucionLineas, TablaDevoluciones } from '../db/esquema.js';
import { siguienteNumeroDelDia } from '../db/numeracion.js';
import type { EstadoEnvio } from '../common/envio-sage.js';

/** Estados de una devolución: exactamente los del envío a Sage (ver common/envio-sage.ts). */
export type EstadoDevolucion = EstadoEnvio;

export interface DevolucionGuardada {
  numeroDevolucion: string;
  codigoCliente: string;
  usuario: string;
  fechaDevolucion: string; // ISO
  estado: EstadoDevolucion;
  fichero: string | null;
  observaciones?: string;
  /** Solo las líneas aceptadas (las rechazadas no se guardan: no forman parte de la devolución). */
  lineas: LineaDevolucion[];
}

/** Lo justo para seguir el fichero de una devolución. */
export type DevolucionEnvio = Pick<DevolucionGuardada, 'numeroDevolucion' | 'fichero' | 'estado' | 'fechaDevolucion'>;

/** Unidades ya devueltas de un albarán, por artículo y línea del albarán. */
export interface UnidadesDevueltas {
  codigoArticulo: string;
  ordenLineaAlbaran: number | null;
  cantidad: number;
}

/** PUERTO de persistencia de devoluciones. */
export interface DevolucionesRepository {
  siguienteNumero(fecha: Date): Promise<string>;
  crear(d: DevolucionGuardada): Promise<void>;
  actualizarEstado(numeroDevolucion: string, estado: EstadoDevolucion): Promise<void>;
  eliminar(numeroDevolucion: string): Promise<void>;
  buscar(numeroDevolucion: string): Promise<DevolucionGuardada | null>;
  listarPorCliente(codigoCliente: string, limite: number): Promise<DevolucionGuardada[]>;
  listarTodos(limite: number): Promise<DevolucionGuardada[]>;
  listarPorEstados(estados: readonly EstadoDevolucion[]): Promise<DevolucionEnvio[]>;
  /** Lo que la farmacia ya ha devuelto (en cualquier estado) de ese albarán. */
  unidadesDevueltas(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<UnidadesDevueltas[]>;
}
export const DEVOLUCIONES_REPOSITORY = Symbol('DEVOLUCIONES_REPOSITORY');

const LINEAS_POR_TANDA = 100;

/**
 * ADAPTADOR: devoluciones en la BD propia (Kysely).
 * ⚠️ Al pasar a SQL Server: `.limit()` no existe allí; cambiar por `.top()`.
 */
@Injectable()
export class DevolucionesSqlRepository implements DevolucionesRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** DVyyyymmddNNNN (ej. DV202612180001). Ver db/numeracion.ts. */
  siguienteNumero(fecha: Date): Promise<string> {
    return siguienteNumeroDelDia(this.db, 'devolucion', fecha);
  }

  async crear(d: DevolucionGuardada): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('devoluciones')
        .values({
          numero_devolucion: d.numeroDevolucion,
          codigo_cliente: d.codigoCliente,
          usuario: d.usuario,
          fecha_devolucion: d.fechaDevolucion,
          estado: d.estado,
          fichero: d.fichero,
          observaciones: d.observaciones ?? null,
        })
        .execute();
      const filas = d.lineas.map((l, posicion) => aFilaLinea(d.numeroDevolucion, posicion, l));
      for (let i = 0; i < filas.length; i += LINEAS_POR_TANDA) {
        await trx.insertInto('devolucion_lineas').values(filas.slice(i, i + LINEAS_POR_TANDA)).execute();
      }
    });
  }

  async actualizarEstado(numeroDevolucion: string, estado: EstadoDevolucion): Promise<void> {
    await this.db.updateTable('devoluciones').set({ estado }).where('numero_devolucion', '=', numeroDevolucion).execute();
  }

  async eliminar(numeroDevolucion: string): Promise<void> {
    await this.db.deleteFrom('devoluciones').where('numero_devolucion', '=', numeroDevolucion).execute();
  }

  async buscar(numeroDevolucion: string): Promise<DevolucionGuardada | null> {
    const fila = await this.db.selectFrom('devoluciones').selectAll().where('numero_devolucion', '=', numeroDevolucion).executeTakeFirst();
    return fila ? (await this.conLineas([fila]))[0] : null;
  }

  async listarPorCliente(codigoCliente: string, limite: number): Promise<DevolucionGuardada[]> {
    const filas = await this.db
      .selectFrom('devoluciones')
      .selectAll()
      .where('codigo_cliente', '=', codigoCliente)
      .orderBy('numero_devolucion', 'desc')
      .limit(limite)
      .execute();
    return this.conLineas(filas);
  }

  async listarTodos(limite: number): Promise<DevolucionGuardada[]> {
    const filas = await this.db.selectFrom('devoluciones').selectAll().orderBy('numero_devolucion', 'desc').limit(limite).execute();
    return this.conLineas(filas);
  }

  async listarPorEstados(estados: readonly EstadoDevolucion[]): Promise<DevolucionEnvio[]> {
    if (!estados.length) return [];
    const filas = await this.db
      .selectFrom('devoluciones')
      .select(['numero_devolucion', 'fichero', 'estado', 'fecha_devolucion'])
      .where('estado', 'in', [...estados])
      .orderBy('numero_devolucion')
      .execute();
    return filas.map((f) => ({
      numeroDevolucion: f.numero_devolucion,
      fichero: f.fichero,
      estado: f.estado as EstadoDevolucion,
      fechaDevolucion: f.fecha_devolucion,
    }));
  }

  async unidadesDevueltas(codigoCliente: string, numeroAlbaran: string, fechaAlbaran: string): Promise<UnidadesDevueltas[]> {
    const filas = await this.db
      .selectFrom('devolucion_lineas as l')
      .innerJoin('devoluciones as d', 'd.numero_devolucion', 'l.numero_devolucion')
      .select((eb) => ['l.codigo_articulo', 'l.orden_linea_albaran', eb.fn.sum<number>('l.cantidad').as('cantidad')])
      .where('d.codigo_cliente', '=', codigoCliente)
      .where('l.numero_albaran', '=', numeroAlbaran)
      .where('l.fecha_albaran', '=', fechaAlbaran)
      .groupBy(['l.codigo_articulo', 'l.orden_linea_albaran'])
      .execute();
    return filas.map((f) => ({
      codigoArticulo: f.codigo_articulo,
      ordenLineaAlbaran: f.orden_linea_albaran,
      cantidad: Number(f.cantidad),
    }));
  }

  /** Añade las líneas a cada devolución con una sola consulta. */
  private async conLineas(filas: TablaDevoluciones[]): Promise<DevolucionGuardada[]> {
    if (!filas.length) return [];
    const lineas = await this.db
      .selectFrom('devolucion_lineas')
      .selectAll()
      .where(
        'numero_devolucion',
        'in',
        filas.map((f) => f.numero_devolucion),
      )
      .orderBy('numero_devolucion')
      .orderBy('posicion')
      .execute();
    const porDevolucion = new Map<string, TablaDevolucionLineas[]>();
    for (const l of lineas) porDevolucion.set(l.numero_devolucion, [...(porDevolucion.get(l.numero_devolucion) ?? []), l]);
    return filas.map((f) => ({
      numeroDevolucion: f.numero_devolucion,
      codigoCliente: f.codigo_cliente,
      usuario: f.usuario,
      fechaDevolucion: f.fecha_devolucion,
      estado: f.estado as EstadoDevolucion,
      fichero: f.fichero,
      observaciones: f.observaciones ?? undefined,
      lineas: (porDevolucion.get(f.numero_devolucion) ?? []).map(deFilaLinea),
    }));
  }
}

function aFilaLinea(numeroDevolucion: string, posicion: number, l: LineaDevolucion): TablaDevolucionLineas {
  return {
    numero_devolucion: numeroDevolucion,
    posicion,
    orden: l.orden ?? posicion + 1,
    numero_albaran: l.numeroAlbaran,
    fecha_albaran: l.fechaAlbaran,
    orden_linea_albaran: l.ordenLineaAlbaran ?? null,
    codigo_articulo: l.codigoArticulo,
    descripcion_articulo: l.descripcionArticulo ?? null,
    cantidad: l.cantidad,
    codigo_motivo: l.codigoMotivo,
    lote: l.lote ?? null,
    fecha_caducidad: l.fechaCaducidad ?? null,
    observaciones: l.observaciones ?? null,
  };
}

function deFilaLinea(f: TablaDevolucionLineas): LineaDevolucion {
  return {
    orden: f.orden,
    numeroAlbaran: f.numero_albaran,
    fechaAlbaran: f.fecha_albaran,
    ordenLineaAlbaran: f.orden_linea_albaran ?? undefined,
    codigoArticulo: f.codigo_articulo,
    descripcionArticulo: f.descripcion_articulo ?? undefined,
    cantidad: f.cantidad,
    codigoMotivo: f.codigo_motivo,
    lote: f.lote ?? undefined,
    fechaCaducidad: f.fecha_caducidad ?? undefined,
    observaciones: f.observaciones ?? undefined,
  };
}
