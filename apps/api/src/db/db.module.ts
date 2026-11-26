import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { abrirSqlite, DB, migrar, type Db } from './conexion.js';

@Global()
@Module({
  providers: [
    {
      provide: DB,
      useFactory: async (): Promise<Db> => {
        const fichero = resolve(env.DB_FICHERO);
        const db = abrirSqlite(fichero);
        const aplicadas = await migrar(db);
        const logger = new Logger('BD');
        logger.log(`BD propia: ${fichero}`);
        if (aplicadas.length) logger.log(`Migraciones aplicadas: ${aplicadas.join(', ')}`);
        return db;
      },
    },
  ],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Db) {}

  async onApplicationShutdown() {
    await this.db.destroy();
  }
}
