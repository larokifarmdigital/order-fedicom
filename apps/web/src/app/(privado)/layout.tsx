import type { ReactNode } from 'react';
import { RequireAuth } from '@/features/auth';
import { Header } from '@/shared/components/organisms/Header';

/** Todas las páginas de este grupo exigen sesión. */
export default function PrivadoLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Header />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12">{children}</main>
    </RequireAuth>
  );
}
