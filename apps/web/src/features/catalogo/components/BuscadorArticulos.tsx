'use client';

import { useDeferredValue, useEffect, useState, type ReactNode } from 'react';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoHistorial from '@/shared/assets/icons/history.svg';
import iconoCargando from '@/shared/assets/icons/loader-circle.svg';
import iconoBuscarCaja from '@/shared/assets/icons/package-search.svg';
import iconoBuscar from '@/shared/assets/icons/search.svg';
import iconoCerrar from '@/shared/assets/icons/x.svg';
import { Icon } from '@/shared/components/atoms/Icon';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn } from '@/shared/lib/utils';
import { useArticulosHabituales } from '../api/useArticulosHabituales';
import { useBuscarArticulos } from '../api/useBuscarArticulos';
import type { Articulo } from '../domain/models/Articulo';
import { ArticuloFila } from './ArticuloFila';
import { ID_BUSCADOR, enfocarBuscador, enfocarFila } from './navegacionTabla';

export { enfocarBuscador } from './navegacionTabla';

const MINIMO = 2;

function saludo() {
  const h = new Date().getHours();
  return h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

/** Buscador grande + lista limpia de artículos. Se usa con ratón o solo con teclado. */
export function BuscadorArticulos() {
  const usuario = useSesionStore((s) => s.usuario);
  const [texto, setTexto] = useState('');
  const [soloDisponibles, setSoloDisponibles] = useState(false);
  const busqueda = useDeferredValue(texto);
  const activa = busqueda.trim().length >= MINIMO;
  const { data, isFetching, isPending, isError, error } = useBuscarArticulos(busqueda);

  // Atajo «/»: ir al buscador desde cualquier parte de la pantalla (salvo si se está escribiendo en otro campo).
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      e.preventDefault();
      enfocarBuscador();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, []);

  const resultados = data ?? [];
  const disponibles = resultados.filter((a) => a.disponible).length;
  const visibles = soloDisponibles ? resultados.filter((a) => a.disponible) : resultados;

  return (
    <section aria-labelledby="titulo-catalogo" className="min-w-0">
      <h1 id="titulo-catalogo" className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">
        {saludo()}
        {usuario && <span className="text-muted">, {usuario.nombre}</span>}
      </h1>
      <p className="mt-1 text-[15px] text-muted">¿Qué necesitas pedir hoy?</p>

      {/* Buscador fijo bajo la cabecera al bajar por los resultados (no en pantallas bajas). */}
      <div className="sticky top-16 z-20 -mx-4 mt-5 bg-bg/90 px-4 py-3 backdrop-blur-md sm:mx-0 sm:px-0 [@media(max-height:500px)]:static">
        <div className="relative">
          <Icon src={iconoBuscar} className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            id={ID_BUSCADOR}
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && texto) {
                e.preventDefault();
                setTexto('');
              } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
                // ↓ o Enter: al primer artículo de la lista.
                if (enfocarFila(0)) e.preventDefault();
              }
            }}
            placeholder="Busca por nombre o código"
            aria-label="Buscar artículos por nombre o código"
            aria-describedby="ayuda-teclado"
            autoComplete="off"
            autoFocus
            className="h-14 w-full rounded-2xl border border-control bg-surface pl-14 pr-14 text-base text-ink shadow-elevada placeholder:text-muted focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center">
            {isFetching && activa ? (
              <Icon src={iconoCargando} className="mr-2 size-5 animate-spin text-muted motion-reduce:animate-none" />
            ) : texto ? (
              <button
                type="button"
                onClick={() => {
                  setTexto('');
                  enfocarBuscador();
                }}
                aria-label="Borrar búsqueda"
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
              >
                <Icon src={iconoCerrar} />
              </button>
            ) : (
              <kbd aria-hidden="true" className="cifras mr-1 rounded-md border border-hairline-strong bg-surface-2 px-2 py-0.5 text-xs text-muted max-sm:hidden">
                /
              </kbd>
            )}
          </div>
        </div>
        <p id="ayuda-teclado" className="sr-only">
          Flecha abajo o Enter para ir a los resultados; en la lista, flechas arriba y abajo para moverse y Escape para volver aquí.
        </p>
      </div>

      <div aria-live="polite" className="sr-only">
        {activa && data
          ? soloDisponibles
            ? `${visibles.length} artículos con stock mostrados`
            : `${resultados.length} artículos encontrados, ${disponibles} con stock`
          : ''}
      </div>

      {isError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-error-soft px-4 py-3 text-sm text-error">
          <Icon src={iconoAlerta} className="mt-0.5" />
          {mensajeDeError(error)}
        </p>
      )}

      {!activa && <SinBusqueda />}

      {activa && isPending && <Esqueleto />}

      {activa && data?.length === 0 && (
        <Vacio titulo={`No hay artículos para «${busqueda.trim()}»`} texto="Prueba con otro nombre o con el código del artículo." />
      )}

      {activa && !!resultados.length && (
        <Tarjeta
          cabecera={
            <>
              <p className="text-sm text-muted">
                <span className="cifras font-semibold text-ink">{resultados.length}</span> resultados ·{' '}
                <span className="cifras font-semibold text-ok">{disponibles}</span> con stock
              </p>
              <Interruptor activo={soloDisponibles} onCambiar={setSoloDisponibles}>
                Solo con stock
              </Interruptor>
            </>
          }
        >
          {visibles.length ? (
            <ListaArticulos articulos={visibles} titulo={`Resultados para «${busqueda.trim()}»`} />
          ) : (
            <div className="px-6 py-12 text-center">
              <p className="font-bold text-ink">Ninguno de estos artículos tiene stock ahora</p>
              <button
                type="button"
                onClick={() => setSoloDisponibles(false)}
                className="mt-2 inline-flex h-10 items-center rounded-xl px-3 text-sm font-semibold text-accent hover:bg-accent-soft"
              >
                Ver también los que no tienen stock
              </button>
            </div>
          )}
        </Tarjeta>
      )}
    </section>
  );
}

function Tarjeta({ cabecera, children }: { cabecera: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-2 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-suave">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-hairline px-5 py-2 sm:px-6">{cabecera}</div>
      {children}
    </div>
  );
}

function ListaArticulos({ articulos, titulo }: { articulos: Articulo[]; titulo: string }) {
  return (
    <ul aria-label={titulo} className="divide-y divide-hairline">
      {articulos.map((a, i) => (
        <ArticuloFila key={a.codigoArticulo} articulo={a} indice={i} />
      ))}
    </ul>
  );
}

/** Interruptor accesible (role="switch"): toda la etiqueta es pulsable y el control mide 40×24 px. */
function Interruptor({ activo, onCambiar, children }: { activo: boolean; onCambiar: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={() => onCambiar(!activo)}
      className="inline-flex h-10 select-none items-center gap-2.5 rounded-xl text-sm font-semibold text-ink-2"
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full ring-1 ring-inset transition-colors',
          activo ? 'bg-accent ring-accent' : 'bg-surface-sunken ring-control',
        )}
      >
        <span
          className={cn(
            'size-[18px] rounded-full bg-white shadow-[0_1px_2px_rgb(11_24_41/0.3)] transition-transform motion-reduce:transition-none',
            activo ? 'translate-x-[19px]' : 'translate-x-[3px]',
          )}
        />
      </span>
      {children}
    </button>
  );
}

/** Antes de buscar: los artículos que la farmacia pide a menudo, o una ayuda si aún no ha pedido nada. */
function SinBusqueda() {
  const habituales = useArticulosHabituales();

  if (habituales.data?.length) {
    return (
      <Tarjeta
        cabecera={
          <h2 className="flex h-10 items-center gap-2 text-sm font-bold text-ink">
            <Icon src={iconoHistorial} className="text-accent" />
            Pides a menudo
          </h2>
        }
      >
        <ListaArticulos articulos={habituales.data} titulo="Artículos que pides a menudo" />
      </Tarjeta>
    );
  }

  return (
    <Vacio
      icono
      titulo="Busca un artículo para empezar"
      texto={`Escribe al menos ${MINIMO} letras del nombre o el código. También puedes usar el teclado: ↓ para ir a los resultados y Enter para añadir.`}
    />
  );
}

function Vacio({ titulo, texto, icono = false }: { titulo: string; texto?: string; icono?: boolean }) {
  return (
    <div className="mt-2 flex flex-col items-center rounded-2xl border border-dashed border-hairline-strong px-6 py-16 text-center">
      {icono && (
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft">
          <Icon src={iconoBuscarCaja} className="size-7 text-accent" />
        </span>
      )}
      <p className="text-base font-bold text-ink">{titulo}</p>
      {texto && <p className="mt-1.5 max-w-sm text-sm text-muted">{texto}</p>}
    </div>
  );
}

function Esqueleto() {
  return (
    <div aria-hidden="true" className="mt-2 overflow-hidden rounded-2xl border border-hairline bg-surface">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-6 border-b border-hairline px-6 py-5 last:border-0">
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-surface-sunken motion-reduce:animate-none" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          <div className="h-10 w-32 animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}
