'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCarritoStore } from '@/features/carrito/store/carritoStore';
import { autenticar } from '../infrastructure/authRepositoryHttp';
import { useSesionStore } from '../store/sesionStore';

export function useLogin() {
  const iniciarSesion = useSesionStore((s) => s.iniciarSesion);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: autenticar,
    onSuccess: (token) => {
      // Nada de la sesión anterior (otra farmacia en el mismo navegador) debe verse ni enviarse.
      qc.removeQueries();
      iniciarSesion(token);
      const usuario = useSesionStore.getState().usuario;
      if (usuario) useCarritoStore.getState().asignarCliente(usuario.codigoCliente);
    },
  });
}
