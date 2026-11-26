'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { disponibilidad } from '../infrastructure/catalogoRepositoryHttp';

const aMapa = (lista: { codigoArticulo: string; disponible: boolean }[]) =>
  new Map(lista.map((a) => [a.codigoArticulo, a.disponible]));

/** Disponibilidad de los artículos del carrito, refrescada cada 30 s. */
export function useDisponibilidad(codigos: string[]) {
  const clave = [...codigos].sort();
  return useQuery({
    queryKey: ['disponibilidad', clave],
    queryFn: () => disponibilidad(clave),
    enabled: clave.length > 0,
    refetchInterval: 30_000,
    // Al añadir un artículo no parpadean los avisos de "No disponible" mientras llega la respuesta.
    placeholderData: keepPreviousData,
    select: aMapa,
  });
}
