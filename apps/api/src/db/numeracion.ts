import { sql } from 'kysely';
import type { Db } from './conexion.js';

/** Qué se numera, en qué tabla y columna, y con qué letras empieza. */
const SERIES = {
  pedido: { letras: 'LK', tabla: 'pedidos', columna: 'numero_pedido' },
  devolucion: { letras: 'DV', tabla: 'devoluciones', columna: 'numero_devolucion' },
} as const;

/**
 * Siguiente número del día: letras + yyyymmdd + 4 cifras (ej. LK202612180001, DV202612180001).
 * El contador empieza en 0001 cada día. Hay que llamarlo dentro del Mutex del servicio
 * para que dos peticiones simultáneas no obtengan el mismo número.
 */
export async function siguienteNumeroDelDia(db: Db, que: keyof typeof SERIES, fecha: Date): Promise<string> {
  const { letras, tabla, columna } = SERIES[que];
  const dos = (n: number) => String(n).padStart(2, '0');
  const prefijo = `${letras}${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}`;
  const { rows } = await sql<{ ultimo: string | null }>`
    SELECT MAX(${sql.ref(columna)}) AS ultimo FROM ${sql.table(tabla)} WHERE ${sql.ref(columna)} LIKE ${`${prefijo}%`}
  `.execute(db);
  const ultimo = rows[0]?.ultimo ? Number(rows[0].ultimo.slice(prefijo.length)) : 0;
  // El MAX compara texto: a partir de 10000 la numeración dejaría de ser fiable.
  if (ultimo >= 9999) throw new Error(`Se ha alcanzado el máximo de 9999 del día ${prefijo}`);
  return `${prefijo}${String(ultimo + 1).padStart(4, '0')}`;
}
