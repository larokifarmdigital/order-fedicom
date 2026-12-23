import { Inject, Injectable } from '@nestjs/common';
import type { Incidencia, LineaPedido } from '@larokifarm/fedicom';
import { sql } from 'kysely';
import { DB, type Db } from '../db/conexion.js';
import type { TablaPedidoLineas, TablaPedidos } from '../db/esquema.js';
import { siguienteNumeroDelDia } from '../db/numeracion.js';
import type { EstadoEnvio } from '../common/envio-sage.js';

/**
 * Estados de un pedido: los del envío a Sage (ver common/envio-sage.ts) más
 * SIN_SERVICIO: no se podía servir ninguna línea, así que no se generó fichero.
 *
 * ENVIANDO y EN_CARPETA cuentan como unidades "pendientes": se restan del stock de Sage
 * (Sage aún no las ha descontado porque todavía no ha importado el pedido).
 */
export type EstadoPedido = EstadoEnvio | 'SIN_SERVICIO';
export const ESTADOS_PENDIENTES: readonly EstadoPedido[] = ['ENVIANDO', 'EN_CARPETA'];

/** Línea FEDICOM + el código de Sage al que se tradujo el que mandó la farmacia (ver codigos-articulo.ts). */
export type LineaGuardada = LineaPedido & { codigoSage?: string };

export interface PedidoGuardado {
  numeroPedido: string;
  codigoCliente: string;
  usuario: string;
  numeroPedidoOrigen: string;
  fechaPedido: string; // ISO
  estado: EstadoPedido;
  fichero: string | null;
  observaciones?: string;
  /** Líneas ya resueltas (con cantidadFalta, precio, incidencias), en formato FEDICOM. */
  lineas: LineaGuardada[];
}

/** Lo justo para seguir el fichero de un pedido (sin las líneas). */
export type PedidoEnvio = Pick<PedidoGuardado, 'numeroPedido' | 'fichero' | 'estado' | 'fechaPedido'>;

/** PUERTO de persistencia de pedidos. */
export interface PedidosRepository {
  siguienteNumero(fecha: Date): Promise<string>;
  buscarPorOrigen(codigoCliente: string, numeroPedidoOrigen: string): Promise<PedidoGuardado | null>;
  crear(p: PedidoGuardado): Promise<void>;
  actualizarEstado(numeroPedido: string, estado: EstadoPedido): Promise<void>;
  eliminar(numeroPedido: string): Promise<void>;
  buscar(numeroPedido: string): Promise<PedidoGuardado | null>;
  listarPorCliente(codigoCliente: string, limite: number): Promise<PedidoGuardado[]>;
  listarTodos(limite: number): Promise<PedidoGuardado[]>;
  /** Unidades servidas en pedidos ENVIANDO o EN_CARPETA, por código de Sage. */
  unidadesPendientes(codigos: string[]): Promise<Map<string, number>>;
  listarPorEstados(estados: readonly EstadoPedido[]): Promise<PedidoEnvio[]>;
  /** Nombre de fichero .ped → número LK y número de Farmatic (para enlazar los albaranes de Sage con nuestros pedidos). */
  porFicheros(ficheros: string[]): Promise<Map<string, { numeroPedido: string; numeroPedidoOrigen: string }>>;
}
export const PEDIDOS_REPOSITORY = Symbol('PEDIDOS_REPOSITORY');

/** SQL Server admite como máximo 2100 parámetros por consulta: las líneas se insertan por tandas. */
const LINEAS_POR_TANDA = 150;

/**
 * ADAPTADOR: pedidos en la BD propia (Kysely).
 * ⚠️ Al pasar a SQL Server: `.limit()` no existe allí; cambiar por `.top()`.
 */
@Injectable()
export class PedidosSqlRepository implements PedidosRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** LKyyyymmddNNNN (ej. LK202611250001). Ver db/numeracion.ts. */
  siguienteNumero(fecha: Date): Promise<string> {
    return siguienteNumeroDelDia(this.db, 'pedido', fecha);
  }

  async buscarPorOrigen(codigoCliente: string, numeroPedidoOrigen: string): Promise<PedidoGuardado | null> {
    const fila = await this.db
      .selectFrom('pedidos')
      .selectAll()
      .where('codigo_cliente', '=', codigoCliente)
      .where('numero_pedido_origen', '=', numeroPedidoOrigen)
      .executeTakeFirst();
    return fila ? (await this.conLineas([fila]))[0] : null;
  }

  async crear(p: PedidoGuardado): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('pedidos')
        .values({
          numero_pedido: p.numeroPedido,
          codigo_cliente: p.codigoCliente,
          numero_pedido_origen: p.numeroPedidoOrigen,
          usuario: p.usuario,
          fecha_pedido: p.fechaPedido,
          estado: p.estado,
          fichero: p.fichero,
          observaciones: p.observaciones ?? null,
        })
        .execute();
      const filas = p.lineas.map((l, posicion) => aFilaLinea(p.numeroPedido, posicion, l));
      for (let i = 0; i < filas.length; i += LINEAS_POR_TANDA) {
        await trx.insertInto('pedido_lineas').values(filas.slice(i, i + LINEAS_POR_TANDA)).execute();
      }
    });
  }

  async actualizarEstado(numeroPedido: string, estado: EstadoPedido): Promise<void> {
    await this.db.updateTable('pedidos').set({ estado }).where('numero_pedido', '=', numeroPedido).execute();
  }

  async eliminar(numeroPedido: string): Promise<void> {
    await this.db.deleteFrom('pedidos').where('numero_pedido', '=', numeroPedido).execute();
  }

  async buscar(numeroPedido: string): Promise<PedidoGuardado | null> {
    const fila = await this.db.selectFrom('pedidos').selectAll().where('numero_pedido', '=', numeroPedido).executeTakeFirst();
    return fila ? (await this.conLineas([fila]))[0] : null;
  }

  async listarPorCliente(codigoCliente: string, limite: number): Promise<PedidoGuardado[]> {
    const filas = await this.db
      .selectFrom('pedidos')
      .selectAll()
      .where('codigo_cliente', '=', codigoCliente)
      .orderBy('numero_pedido', 'desc')
      .limit(limite)
      .execute();
    return this.conLineas(filas);
  }

  async listarTodos(limite: number): Promise<PedidoGuardado[]> {
    const filas = await this.db.selectFrom('pedidos').selectAll().orderBy('numero_pedido', 'desc').limit(limite).execute();
    return this.conLineas(filas);
  }

  async unidadesPendientes(codigos: string[]): Promise<Map<string, number>> {
    if (!codigos.length) return new Map();
    // Antes de la migración 0003 no había codigo_sage: el código guardado ya era el de Sage.
    const codigo = sql<string>`coalesce(l.codigo_sage, l.codigo_articulo)`;
    const filas = await this.db
      .selectFrom('pedido_lineas as l')
      .innerJoin('pedidos as p', 'p.numero_pedido', 'l.numero_pedido')
      .select((eb) => [codigo.as('codigo'), eb.fn.sum<number>(eb('l.cantidad', '-', eb.ref('l.cantidad_falta'))).as('unidades')])
      .where('p.estado', 'in', [...ESTADOS_PENDIENTES])
      .where(codigo, 'in', codigos)
      .groupBy(codigo)
      .execute();
    return new Map(filas.map((f) => [f.codigo, Number(f.unidades)]));
  }

  async listarPorEstados(estados: readonly EstadoPedido[]): Promise<PedidoEnvio[]> {
    if (!estados.length) return [];
    const filas = await this.db
      .selectFrom('pedidos')
      .select(['numero_pedido', 'fichero', 'estado', 'fecha_pedido'])
      .where('estado', 'in', [...estados])
      .orderBy('numero_pedido')
      .execute();
    return filas.map((f) => ({
      numeroPedido: f.numero_pedido,
      fichero: f.fichero,
      estado: f.estado as EstadoPedido,
      fechaPedido: f.fecha_pedido,
    }));
  }

  /** Añade las líneas a cada pedido con una sola consulta. */
  async porFicheros(ficheros: string[]): Promise<Map<string, { numeroPedido: string; numeroPedidoOrigen: string }>> {
    if (!ficheros.length) return new Map();
    const filas = await this.db
      .selectFrom('pedidos')
      .select(['fichero', 'numero_pedido', 'numero_pedido_origen'])
      .where('fichero', 'in', ficheros)
      .execute();
    return new Map(filas.map((f) => [f.fichero ?? '', { numeroPedido: f.numero_pedido, numeroPedidoOrigen: f.numero_pedido_origen }]));
  }

  private async conLineas(filas: TablaPedidos[]): Promise<PedidoGuardado[]> {
    if (!filas.length) return [];
    const lineas = await this.db
      .selectFrom('pedido_lineas')
      .selectAll()
      .where(
        'numero_pedido',
        'in',
        filas.map((f) => f.numero_pedido),
      )
      .orderBy('numero_pedido')
      .orderBy('posicion')
      .execute();
    const porPedido = new Map<string, TablaPedidoLineas[]>();
    for (const l of lineas) porPedido.set(l.numero_pedido, [...(porPedido.get(l.numero_pedido) ?? []), l]);
    return filas.map((f) => ({
      numeroPedido: f.numero_pedido,
      codigoCliente: f.codigo_cliente,
      usuario: f.usuario,
      numeroPedidoOrigen: f.numero_pedido_origen,
      fechaPedido: f.fecha_pedido,
      estado: f.estado as EstadoPedido,
      fichero: f.fichero,
      observaciones: f.observaciones ?? undefined,
      lineas: (porPedido.get(f.numero_pedido) ?? []).map(deFilaLinea),
    }));
  }
}

function aFilaLinea(numeroPedido: string, posicion: number, l: LineaGuardada): TablaPedidoLineas {
  return {
    numero_pedido: numeroPedido,
    posicion,
    orden: l.orden ?? posicion + 1,
    codigo_articulo: l.codigoArticulo,
    codigo_sage: l.codigoSage ?? l.codigoArticulo,
    descripcion_articulo: l.descripcionArticulo ?? null,
    cantidad: l.cantidad,
    cantidad_falta: l.cantidadFalta ?? 0,
    precio: l.precio ?? null,
    observaciones: l.observaciones ?? null,
    incidencias: l.incidencias?.length ? JSON.stringify(l.incidencias) : null,
  };
}

function deFilaLinea(f: TablaPedidoLineas): LineaGuardada {
  return {
    orden: f.orden,
    codigoArticulo: f.codigo_articulo,
    codigoSage: f.codigo_sage ?? f.codigo_articulo,
    descripcionArticulo: f.descripcion_articulo ?? undefined,
    cantidad: f.cantidad,
    cantidadFalta: f.cantidad_falta,
    precio: f.precio === null ? undefined : Number(f.precio),
    observaciones: f.observaciones ?? undefined,
    incidencias: f.incidencias ? (JSON.parse(f.incidencias) as Incidencia[]) : undefined,
  };
}
