import { sql, type Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';

/**
 * Migraciones de la BD propia. Se aplican solas al arrancar la API.
 * Regla: una migración ya aplicada NO se modifica nunca; para cambiar algo, se añade otra nueva.
 *
 * Los tipos se escriben como nvarchar(n) para que el mismo esquema valga en SQLite y en SQL Server.
 */
const texto = (n: number) => sql`nvarchar(${sql.raw(String(n))})`;

export const migraciones: Record<string, Migration> = {
  '0001-pedidos': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('pedidos')
        .addColumn('numero_pedido', texto(20), (c) => c.primaryKey())
        .addColumn('codigo_cliente', texto(20), (c) => c.notNull())
        .addColumn('numero_pedido_origen', texto(10), (c) => c.notNull())
        .addColumn('usuario', texto(50), (c) => c.notNull())
        .addColumn('fecha_pedido', texto(30), (c) => c.notNull())
        .addColumn('estado', texto(20), (c) => c.notNull())
        .addColumn('fichero', texto(100))
        .addColumn('observaciones', texto(2000))
        // Una farmacia no puede tener dos pedidos con el mismo número de origen (FEDICOM: duplicado).
        .addUniqueConstraint('uq_pedidos_origen', ['codigo_cliente', 'numero_pedido_origen'])
        .execute();
      await db.schema.createIndex('ix_pedidos_estado').on('pedidos').column('estado').execute();
      await db.schema.createIndex('ix_pedidos_cliente').on('pedidos').columns(['codigo_cliente', 'numero_pedido']).execute();

      await db.schema
        .createTable('pedido_lineas')
        .addColumn('numero_pedido', texto(20), (c) => c.notNull().references('pedidos.numero_pedido').onDelete('cascade'))
        .addColumn('posicion', 'integer', (c) => c.notNull())
        .addColumn('orden', 'integer', (c) => c.notNull())
        .addColumn('codigo_articulo', texto(20), (c) => c.notNull())
        .addColumn('descripcion_articulo', texto(200))
        .addColumn('cantidad', 'integer', (c) => c.notNull())
        .addColumn('cantidad_falta', 'integer', (c) => c.notNull().defaultTo(0))
        .addColumn('precio', 'numeric(12, 4)')
        .addColumn('observaciones', texto(2000))
        .addColumn('incidencias', texto(2000))
        .addPrimaryKeyConstraint('pk_pedido_lineas', ['numero_pedido', 'posicion'])
        .execute();
      await db.schema.createIndex('ix_lineas_articulo').on('pedido_lineas').column('codigo_articulo').execute();
    },
  },

  '0002-devoluciones': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('devoluciones')
        .addColumn('numero_devolucion', texto(20), (c) => c.primaryKey())
        .addColumn('codigo_cliente', texto(20), (c) => c.notNull())
        .addColumn('usuario', texto(50), (c) => c.notNull())
        .addColumn('fecha_devolucion', texto(30), (c) => c.notNull())
        .addColumn('estado', texto(20), (c) => c.notNull())
        .addColumn('fichero', texto(100))
        .addColumn('observaciones', texto(2000))
        .execute();
      await db.schema.createIndex('ix_devoluciones_estado').on('devoluciones').column('estado').execute();
      await db.schema.createIndex('ix_devoluciones_cliente').on('devoluciones').columns(['codigo_cliente', 'numero_devolucion']).execute();

      await db.schema
        .createTable('devolucion_lineas')
        .addColumn('numero_devolucion', texto(20), (c) => c.notNull().references('devoluciones.numero_devolucion').onDelete('cascade'))
        .addColumn('posicion', 'integer', (c) => c.notNull())
        .addColumn('orden', 'integer', (c) => c.notNull())
        .addColumn('numero_albaran', texto(30), (c) => c.notNull())
        // dd/MM/yyyy (formato FEDICOM, como viene del albarán)
        .addColumn('fecha_albaran', texto(10), (c) => c.notNull())
        .addColumn('orden_linea_albaran', 'integer')
        .addColumn('codigo_articulo', texto(20), (c) => c.notNull())
        .addColumn('descripcion_articulo', texto(200))
        .addColumn('cantidad', 'integer', (c) => c.notNull())
        .addColumn('codigo_motivo', texto(2), (c) => c.notNull())
        .addColumn('lote', texto(50))
        .addColumn('fecha_caducidad', texto(10))
        .addColumn('observaciones', texto(2000))
        .addPrimaryKeyConstraint('pk_devolucion_lineas', ['numero_devolucion', 'posicion'])
        .execute();
      // Para sumar lo ya devuelto de un albarán (no devolver más de lo servido).
      await db.schema.createIndex('ix_devlineas_albaran').on('devolucion_lineas').columns(['numero_albaran', 'fecha_albaran']).execute();
    },
  },
  // Farmatic manda CN7 o EAN13: se guarda también el código de Sage, que es el que va al .ped y al stock.
  '0003-codigo-sage': {
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('pedido_lineas').addColumn('codigo_sage', texto(20)).execute();
      await db.schema.createIndex('ix_lineas_codigo_sage').on('pedido_lineas').column('codigo_sage').execute();
    },
  },
  // FEDICOM 5.7: lote y caducidad que la farmacia confirma al recibir un albarán (Sage no se toca).
  '0004-confirmaciones-albaran': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('confirmaciones_albaran')
        .addColumn('codigo_cliente', texto(20), (c) => c.notNull())
        // «Serie/Número» de Sage
        .addColumn('numero_albaran', texto(30), (c) => c.notNull())
        // dd/MM/yyyy
        .addColumn('fecha_albaran', texto(10), (c) => c.notNull())
        // Tal como lo mandó la farmacia (CN7) y el de Sage (CN6)
        .addColumn('codigo_articulo', texto(20), (c) => c.notNull())
        .addColumn('codigo_sage', texto(20), (c) => c.notNull())
        .addColumn('lote', texto(50))
        // dd/MM/yyyy
        .addColumn('fecha_caducidad', texto(10))
        .addColumn('usuario', texto(50), (c) => c.notNull())
        // ISO 8601
        .addColumn('fecha_confirmacion', texto(30), (c) => c.notNull())
        .execute();
      await db.schema
        .createIndex('ix_confirmaciones_albaran')
        .on('confirmaciones_albaran')
        .columns(['codigo_cliente', 'numero_albaran', 'fecha_albaran'])
        .execute();
    },
  },
};
