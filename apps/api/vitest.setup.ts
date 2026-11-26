import { Logger } from '@nestjs/common';

// Sin logs de Nest en los tests: la salida queda limpia y los fallos se ven mejor.
Logger.overrideLogger(false);
