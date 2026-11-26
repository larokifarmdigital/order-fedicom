'use client';

import { ClipboardList, LogOut, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { Logo } from '@/shared/components/atoms/Logo';
import { cn } from '@/shared/lib/utils';

const enlaces = [
  { href: '/catalogo/', texto: 'Hacer pedido', icono: Search },
  { href: '/pedidos/', texto: 'Mis pedidos', icono: ClipboardList },
];

export function Header() {
  const { usuario, cerrarSesion } = useSesionStore();
  const ruta = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href="/catalogo/" aria-label="Larokifarm Pedidos, ir a hacer pedido" className="rounded-lg">
          <Logo />
        </Link>

        <nav aria-label="Principal" className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto">
          {enlaces.map(({ href, texto, icono: Icono }) => {
            const activo = ruta === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={activo ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors sm:flex-none',
                  activo ? 'bg-marca-50 text-marca-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                <Icono className="size-4" aria-hidden="true" />
                {texto}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {usuario && (
            <div className="hidden text-right leading-tight md:block">
              <p className="text-sm font-medium text-slate-900">{usuario.nombre}</p>
              <p className="cifras text-xs text-slate-600">Cliente {usuario.codigoCliente}</p>
            </div>
          )}
          <button
            type="button"
            onClick={cerrarSesion}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}
