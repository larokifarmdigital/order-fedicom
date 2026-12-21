'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useSesionStore } from '../store/sesionStore';

/** Pantallas para hacer pedidos: el admin no puede pedir (la API lo impide), así que se le lleva al historial. */
export function SoloFarmacia({ children }: { children: ReactNode }) {
  const router = useRouter();
  const esAdmin = useSesionStore((s) => s.usuario?.rol === 'admin');

  useEffect(() => {
    if (esAdmin) router.replace('/pedidos/');
  }, [esAdmin, router]);

  return esAdmin ? null : <>{children}</>;
}
