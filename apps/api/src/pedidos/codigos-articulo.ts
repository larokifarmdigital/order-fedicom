/**
 * Código de artículo que manda la farmacia → código de Sage.
 *
 * FEDICOM v3 acepta en los pedidos CN7 (código nacional con dígito de control: `2064874`) o EAN13
 * (código de barras: `8718117612253`). En Sage `CodigoArticulo` es el CN de 6 cifras (`206487`)
 * y el EAN13 está en `Articulos.CodigoAlternativo`.
 *
 *  - 6 cifras  → tal cual (la web manda el código de Sage).
 *  - 7 cifras  → CN7: se quita el dígito de control.
 *  - 13 cifras → EAN13: el que tenga Sage; si no lo tiene y es `847000` + CN6 + control, el CN6 de dentro.
 *  - otro      → tal cual (no existirá en Sage y la línea saldrá como falta).
 *
 * A la farmacia se le responde siempre con el código que mandó (lo exige FEDICOM).
 */
export const esEan13 = (codigo: string) => /^\d{13}$/.test(codigo);

export function codigoSage(codigo: string, eanEnSage: Map<string, string>): string {
  if (/^\d{7}$/.test(codigo)) return codigo.slice(0, 6);
  if (esEan13(codigo)) return eanEnSage.get(codigo) ?? (codigo.startsWith('847000') ? codigo.slice(6, 12) : codigo);
  return codigo;
}
