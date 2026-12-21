/**
 * Columnas de Sage que NUNCA salen hacia el navegador (regla del proyecto: costes, márgenes, proveedores…).
 * Se aplica a cualquier fila «en bruto» de Sage antes de devolverla.
 * Si aparece una columna sensible nueva, añadir aquí su patrón.
 */
const PRIVADAS = /(compra|coste|costo|medio|margen|saldo|proveedor|beneficio|comision|rappel)/i;

function aJson(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Buffer.isBuffer(v)) return `[binario ${v.length} bytes]`;
  return v;
}

/** Quita las columnas privadas y pasa los valores a JSON. */
export function sinColumnasPrivadas(fila: Record<string, unknown>): { datos: Record<string, unknown>; ocultas: number } {
  const datos: Record<string, unknown> = {};
  let ocultas = 0;
  for (const [columna, valor] of Object.entries(fila)) {
    if (PRIVADAS.test(columna)) ocultas++;
    else datos[columna] = aJson(valor);
  }
  return { datos, ocultas };
}
