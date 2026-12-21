import type { ReactNode } from 'react';
import { RequireAuth } from '@/features/auth';
import { Header } from '@/shared/components/organisms/Header';

/** Todas las páginas de este grupo exigen sesión. Cada vista decide su propio ancho y márgenes. */
export default function PrivadoLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Header />
      <main>{children}</main>
    </RequireAuth>
  );
}
