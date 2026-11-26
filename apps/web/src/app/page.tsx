'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** La raíz redirige al catálogo (que a su vez manda al login si no hay sesión). */
export default function Inicio() {
  const router = useRouter();
  useEffect(() => router.replace('/catalogo/'), [router]);
  return null;
}
