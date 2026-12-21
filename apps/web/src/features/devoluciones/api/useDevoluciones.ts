'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Devolucion } from '@larokifarm/fedicom';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { albaranes, crearDevolucion, detalleDeAlbaran, historialDevoluciones } from '../infrastructure/devolucionesRepositoryHttp';

export function useAlbaranes(buscar: string) {
  const t = buscar.trim();
  return useQuery({ queryKey: ['albaranes', t], queryFn: () => albaranes(t), placeholderData: keepPreviousData });
}

export function useDetalleAlbaran(numero: string | null, fecha: string | null) {
  return useQuery({
    queryKey: ['albaran', numero, fecha],
    queryFn: () => detalleDeAlbaran(numero!, fecha!),
    enabled: !!numero && !!fecha,
  });
}

export function useEnviarDevolucion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: Devolucion) => crearDevolucion(d),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['devoluciones'] });
      // Lo que queda por devolver de ese albarán ha cambiado.
      void qc.invalidateQueries({ queryKey: ['albaran'] });
    },
  });
}

/** Historial: la farmacia, sus últimas 50; el admin, las últimas 200 de todas. */
export function useHistorialDevoluciones() {
  const limite = useSesionStore((s) => (s.usuario?.rol === 'admin' ? 200 : 50));
  return useQuery({ queryKey: ['devoluciones', limite], queryFn: () => historialDevoluciones(limite), refetchInterval: 60_000 });
}
