import 'dotenv/config';
import { z } from 'zod';

/**
 * Configuración validada al arrancar. Si falta algo obligatorio, la API no arranca
 * y dice qué variable falta (mejor fallar al inicio que a mitad de un pedido).
 */
const esquema = z
  .object({
    PORT: z.coerce.number().int().default(3100),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    // Fechas FEDICOM y numeración diaria (LK…, DV…) en hora de España, sea cual sea la zona de la VM.
    TZ: z.string().default('Europe/Madrid'),
    CORS_ORIGIN: z.string().optional().default(''),
    WEB_DIR: z.string().optional().default(''),
    HTTPS_KEY_PATH: z.string().optional().default(''),
    HTTPS_CERT_PATH: z.string().optional().default(''),

    JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),
    JWT_EXPIRA: z.string().default('12h'),
    USUARIOS_FICHERO: z.string().default('./data/usuarios.json'),

    SAGE_MODO: z.enum(['sql', 'csv']).default('csv'),
    SAGE_CSV: z.string().default('./data/articulos-ejemplo.csv'),
    SAGE_HOST: z.string().default(''),
    SAGE_PORT: z.coerce.number().int().default(1433),
    SAGE_USER: z.string().default(''),
    SAGE_PASSWORD: z.string().default(''),
    SAGE_DATABASE: z.string().default('Sage'),
    SAGE_PREFIJO_TABLAS: z
      .string()
      .regex(/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+){1,2}$/, 'Formato esperado: SERVIDOR.BaseDatos.dbo o BaseDatos.dbo')
      .default('Sage.dbo'),
    SAGE_CODIGO_EMPRESA: z.coerce.number().int().default(1),
    SAGE_ALMACENES: z
      .string()
      .default('000,001')
      .transform((s) => s.split(',').map((a) => a.trim()).filter(Boolean)),

    DB_FICHERO: z.string().default('./data/pedidos.sqlite'),

    PEDIDOS_DIR: z.string().default('./tmp/orders'),
    // Vacío = no se comprueba el histórico (lo que desaparece de la carpeta se da por recogido).
    PEDIDOS_HISTORICO_DIR: z.string().default('./tmp/orders/History'),
    // Primer bloque del nombre del .ped (4 cifras). 0001 es el canal FEDICOM actual: no usarlo.
    PEDIDOS_PREFIJO_FICHERO: z.string().regex(/^\d{4}$/, '4 cifras, p. ej. 0002').default('0002'),
    PEDIDOS_COMPROBAR_SEG: z.coerce.number().int().min(5).default(30),
    PEDIDOS_TIEMPO_LIMITE_MS: z.coerce.number().int().min(1000).default(10_000),

    // Devoluciones (FEDICOM 5.4): misma mecánica que los pedidos, en su propia carpeta.
    DEVOLUCIONES_DIR: z.string().default('./tmp/returns'),
    DEVOLUCIONES_HISTORICO_DIR: z.string().default('./tmp/returns/History'),
    // Días desde la fecha del albarán en los que se admite devolver (LIN-DEV-ERR-006). A confirmar con el cliente.
    DEVOLUCIONES_PLAZO_DIAS: z.coerce.number().int().min(1).max(365).default(30),
    // SOLO PRUEBAS: permite ver todas las columnas de un albarán de Sage. En producción, false.
    // Aun activo, nunca se envían costes ni márgenes (ver sage/columnas-privadas.ts).
    MOSTRAR_DATOS_SAGE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    // Series de albarán que no se pueden devolver (abonos/devoluciones de Sage), separadas por comas.
    SAGE_SERIES_SIN_DEVOLUCION: z
      .string()
      .default('DEV')
      .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
  })
  .superRefine((v, ctx) => {
    if (v.SAGE_MODO === 'sql') {
      for (const k of ['SAGE_HOST', 'SAGE_USER', 'SAGE_PASSWORD'] as const) {
        if (!v[k]) ctx.addIssue({ code: 'custom', path: [k], message: `Obligatorio con SAGE_MODO=sql` });
      }
    }
  });

const resultado = esquema.safeParse(process.env);
if (!resultado.success) {
  console.error('❌ Configuración inválida en .env:');
  for (const issue of resultado.error.issues) console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = resultado.data;
process.env.TZ = env.TZ;
export type Env = typeof env;
