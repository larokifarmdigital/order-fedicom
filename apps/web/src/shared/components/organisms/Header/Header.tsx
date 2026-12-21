'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import iconoSalir from '@/shared/assets/icons/log-out.svg';
import { Icon } from '@/shared/components/atoms/Icon';
import { Logo } from '@/shared/components/atoms/Logo';
import { cn } from '@/shared/lib/utils';

/** `corto`: texto en móvil, para que quepan las tres pestañas. `admin`: texto para el admin ('' = no la ve). */
const enlaces = [
  { href: '/catalogo/', texto: 'Hacer pedido', corto: 'Pedir', admin: '' },
  { href: '/pedidos/', texto: 'Mis pedidos', corto: 'Pedidos', admin: 'Pedidos' },
  { href: '/devoluciones/', texto: 'Devoluciones', corto: 'Devoluciones', admin: 'Devoluciones' },
];

/** Cabecera fija: marca, dos secciones y la farmacia con la que se ha entrado. */
export function Header() {
  const { usuario, cerrarSesion } = useSesionStore();
  const ruta = usePathname();
  const esAdmin = usuario?.rol === 'admin';
  const inicial =
    usuario?.nombre
      .replace(/^farmacia\s+/i, '')
      .charAt(0)
      .toUpperCase() ?? '';

  return (
    <header className="sticky top-0 z-30 border-b border-hairline/80 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-8 sm:px-6">
        <Link
          href={esAdmin ? '/pedidos/' : '/catalogo/'}
          aria-label={esAdmin ? 'Larokifarm, ir a los pedidos' : 'Larokifarm, ir a hacer pedido'}
          className="shrink-0 rounded-lg"
        >
          <Logo variante="isologo" alto={34} decorativo className="sm:hidden" />
          <Logo alto={30} decorativo className="hidden sm:block" />
        </Link>

        <nav aria-label="Principal" className="flex items-center gap-0.5 rounded-full bg-surface-2 p-1 sm:gap-1">
          {enlaces
            // El admin solo consulta: no puede hacer pedidos.
            .filter(({ admin }) => !esAdmin || admin)
            .map(({ href, texto, corto, admin }) => {
              // También activa en sus subpáginas (p. ej. /devoluciones/nueva/).
              const activo = ruta.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={activo ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-9 items-center rounded-full px-2 text-[13px] font-semibold whitespace-nowrap transition-colors sm:px-4 sm:text-sm',
                    activo ? 'bg-surface text-ink shadow-suave' : 'text-muted hover:text-ink',
                  )}
                >
                  {esAdmin ? (
                    admin
                  ) : (
                    <>
                      <span className="sm:hidden">{corto}</span>
                      <span className="max-sm:hidden">{texto}</span>
                    </>
                  )}
                </Link>
              );
            })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {usuario && (
            <div className="hidden items-center gap-2.5 md:flex">
              <span
                aria-hidden="true"
                className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent-ink"
              >
                {inicial}
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold text-ink">{usuario.nombre}</span>
                <span className="block text-xs text-muted">{esAdmin ? 'Administración' : `Cliente ${usuario.codigoCliente}`}</span>
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={cerrarSesion}
            className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Icon src={iconoSalir} />
            <span className="max-sm:sr-only">Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
}
