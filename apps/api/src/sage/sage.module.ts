import { Global, Module } from '@nestjs/common';
import { env } from '../config/env.js';
import { SAGE_PORT } from './sage.port.js';
import { SageCsvAdapter } from './sage-csv.adapter.js';
import { SageSqlAdapter } from './sage-sql.adapter.js';

/** Elige el adaptador según SAGE_MODO: "sql" (real) o "csv" (ejemplo). */
@Global()
@Module({
  providers: [
    {
      provide: SAGE_PORT,
      useClass: env.SAGE_MODO === 'sql' ? SageSqlAdapter : SageCsvAdapter,
    },
  ],
  exports: [SAGE_PORT],
})
export class SageModule {}
