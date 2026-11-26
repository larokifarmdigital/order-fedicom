import Database from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import { Migrator } from 'kysely/migration';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BaseDatos } from './esquema.js';
import { migraciones } from './migraciones.js';

export type Db = Kysely<BaseDatos>;
export const DB = Symbol('DB');

/**
 * Abre la BD SQLite (un fichero). ":memory:" crea una BD temporal (tests).
 * Para pasar a SQL Server bastará con crear aquí un MssqlDialect: el resto del código no cambia.
 */
export function abrirSqlite(fichero: string): Db {
  if (fichero !== ':memory:') mkdirSync(dirname(fichero), { recursive: true });
  const sqlite = new Database(fichero);
  // WAL: lecturas y escrituras a la vez sin bloquearse; foreign_keys: SQLite no las activa por defecto.
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  return new Kysely<BaseDatos>({ dialect: new SqliteDialect({ database: sqlite }) });
}

/** Aplica las migraciones pendientes. Si alguna falla, lanza el error (la API no debe arrancar). */
export async function migrar(db: Db): Promise<string[]> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migraciones } });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error instanceof Error ? error : new Error(String(error));
  return (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);
}
