'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Pedido } from '@larokifarm/fedicom';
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

export function useHistorialPedidos() {
  return useQuery({ queryKey: ['pedidos'], queryFn: historialPedidos, refetchInterval: 60_000 });
}
