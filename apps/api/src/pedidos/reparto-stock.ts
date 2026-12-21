import { fedicomError, type LineaPedido } from '@larokifarm/fedicom';
import type { ArticuloSage } from '../sage/sage.port.js';
import type { PedidoEntrada } from './pedido.schema.js';

/**
 * Decide cuánto se sirve de cada línea del pedido con el stock que hay AHORA.
 * Función pura (sin BD ni Sage): recibe los datos y devuelve las líneas resueltas.
 *
 *   stock real = stock de Sage − unidades de pedidos ya enviados que Sage aún no ha importado
 *
 * - Artículo que no existe en Sage → todo falta + LIN-PED-WARN-004.
 * - Sin stock suficiente → se sirve lo que hay; el resto es `cantidadFalta` + LIN-PED-WARN-001.
 * - Si el mismo artículo viene en dos líneas, la segunda solo recibe lo que dejó la primera.
 */
export function repartirStock(
  lineas: PedidoEntrada['lineas'],
  articulos: Map<string, ArticuloSage>,
  pendientes: Map<string, number>,
): LineaPedido[] {
  const restante = new Map<string, number>();
  for (const [codigo, articulo] of articulos) {
    restante.set(codigo, Math.max(0, articulo.stockDisponible - (pendientes.get(codigo) ?? 0)));
  }

  return lineas.map((l, i) => {
    const base: LineaPedido = { orden: l.orden ?? i + 1, codigoArticulo: l.codigoArticulo, cantidad: l.cantidad, observaciones: l.observaciones };
    const articulo = articulos.get(l.codigoArticulo);
    if (!articulo) return { ...base, cantidadFalta: l.cantidad, incidencias: [fedicomError('LIN-PED-WARN-004')] };

    const disponible = restante.get(l.codigoArticulo) ?? 0;
    const servidas = Math.min(l.cantidad, disponible);
    restante.set(l.codigoArticulo, disponible - servidas);
    const falta = l.cantidad - servidas;
    return {
      ...base,
      descripcionArticulo: articulo.descripcion,
      precio: articulo.precioVenta,
      cantidadFalta: falta,
      incidencias: falta > 0 ? [fedicomError('LIN-PED-WARN-001')] : undefined,
    };
  });
}

/** Unidades que se sirven de una línea (pedidas − falta). */
export const servidasDe = (l: LineaPedido) => l.cantidad - (l.cantidadFalta ?? 0);
