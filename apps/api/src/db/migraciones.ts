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
};
