'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { buscarArticulos } from '../infrastructure/catalogoRepositoryHttp';

/** Búsqueda con refresco cada 30 s mientras la pantalla está abierta (stock "casi" en tiempo real). */
export function useBuscarArticulos(texto: string) {
  const t = texto.trim();
  return useQuery({
    queryKey: ['catalogo', t],
    queryFn: () => buscarArticulos(t),
    enabled: t.length >= 2,
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });
}
