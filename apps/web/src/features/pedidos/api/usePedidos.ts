'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Pedido } from '@larokifarm/fedicom';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { useCarritoStore } from '@/features/carrito/store/carritoStore';
import { crearPedido, historialPedidos } from '../infrastructure/pedidosRepositoryHttp';

export function useEnviarPedido() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pedido: Pedido) => crearPedido(pedido),
    // Aquí y no en el componente: se ejecuta aunque la farmacia cambie de pantalla mientras se envía.
    onSuccess: (_, pedido) => {
      useCarritoStore.getState().marcarEnviado(pedido.numeroPedidoOrigen);
      void qc.invalidateQueries({ queryKey: ['pedidos'] });
      void qc.invalidateQueries({ queryKey: ['catalogo'] });
      void qc.invalidateQueries({ queryKey: ['disponibilidad'] });
    },
  });
}

/** Historial: la farmacia, sus últimos 50; el admin, los últimos 200 de todas (para poder filtrar por farmacia). */
export function useHistorialPedidos() {
  const limite = useSesionStore((s) => (s.usuario?.rol === 'admin' ? 200 : 50));
  return useQuery({ queryKey: ['pedidos', limite], queryFn: () => historialPedidos(limite), refetchInterval: 60_000 });
}
