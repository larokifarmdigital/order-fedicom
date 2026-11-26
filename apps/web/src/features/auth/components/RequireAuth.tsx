'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useSesionStore } from '../store/sesionStore';

/** Si no hay sesión, manda al login. (La seguridad real la pone la API: sin token válido no devuelve nada.) */
export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const token = useSesionStore((s) => s.token);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    // Esperar a que zustand cargue la sesión guardada en el navegador.
    const fin = useSesionStore.persist.onFinishHydration(() => setListo(true));
    if (useSesionStore.persist.hasHydrated()) setListo(true);
    return fin;
  }, []);

  useEffect(() => {
    if (listo && !token) router.replace('/login/');
  }, [listo, token, router]);

  if (!listo || !token) return null;
  return <>{children}</>;
}
