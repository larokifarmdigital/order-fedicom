'use client';

import { useQuery } from '@tanstack/react-query';
import { useHistorialPedidos } from '@/features/pedidos/api/usePedidos';
import { disponibilidad } from '../infrastructure/catalogoRepositoryHttp';

const MAXIMO = 8;

/**
 * Los artículos que la farmacia pide más a menudo (según sus últimos pedidos),
 * con precio y disponibilidad actuales. Se muestran antes de buscar, para pedir en un clic.
 */
export function useArticulosHabituales() {
  const historial = useHistorialPedidos();

  const veces = new Map<string, number>();
  for (const pedido of historial.data ?? []) {
    for (const codigo of new Set(pedido.lineas.map((l) => l.codigoArticulo))) {
      veces.set(codigo, (veces.get(codigo) ?? 0) + 1);
    }
  }
  const codigos = [...veces.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAXIMO)
    .map(([codigo]) => codigo);

  return useQuery({
    queryKey: ['habituales', codigos],
    queryFn: async () => {
      // Mismo orden que la frecuencia (la API devuelve por descripción).
      const articulos = await disponibilidad(codigos);
      const porCodigo = new Map(articulos.map((a) => [a.codigoArticulo, a]));
      return codigos.flatMap((c) => porCodigo.get(c) ?? []);
    },
    enabled: codigos.length > 0,
    refetchInterval: 30_000,
  });
}
