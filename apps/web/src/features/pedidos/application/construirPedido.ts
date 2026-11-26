import type { Pedido } from '@larokifarm/fedicom';
import type { LineaCarrito } from '@/features/carrito/store/carritoStore';

/**
 * Convierte el carrito en un Pedido FEDICOM.
 * numeroPedidoOrigen: lo genera "el software de farmacia" (nosotros), máx. 10 caracteres.
 * Se crea UNA vez por envío y se reutiliza en los reintentos: si la red falla después de que
 * el servidor lo reciba, el reintento devuelve el pedido original con PED-ERR-008 en vez de duplicarlo.
 */
export function nuevoNumeroOrigen(): string {
  return Date.now().toString(36).toUpperCase().slice(-10);
}

export function construirPedido(codigoCliente: string, numeroPedidoOrigen: string, lineas: LineaCarrito[], observaciones?: string): Pedido {
  return {
    codigoCliente,
    numeroPedidoOrigen,
    observaciones: observaciones?.trim() || undefined,
    lineas: lineas.map((l, i) => ({ orden: i + 1, codigoArticulo: l.codigoArticulo, cantidad: l.cantidad })),
  };
}
