'use client';

import { AlertCircle, Loader2, PackageSearch, Search, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { useBuscarArticulos } from '../api/useBuscarArticulos';
import { ArticuloFila } from './ArticuloFila';

const MINIMO = 2;

export function BuscadorArticulos() {
  const [texto, setTexto] = useState('');
  const busqueda = useDeferredValue(texto);
  const activa = busqueda.trim().length >= MINIMO;
  const { data, isFetching, isPending, isError, error } = useBuscarArticulos(busqueda);

  return (
    <section aria-labelledby="titulo-buscador" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <h2 id="titulo-buscador" className="text-lg font-semibold tracking-tight">
        Buscar artículos
      </h2>
      <p className="mt-1 text-sm text-slate-600">Por nombre o código de artículo. La disponibilidad se actualiza cada 30 segundos.</p>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: ibuprofeno, 650001…"
          aria-label="Buscar artículos por nombre o código"
          autoFocus
          className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-11 pr-11 text-base text-slate-900 placeholder:text-slate-500 focus:border-marca-600 focus:outline-none focus:ring-4 focus:ring-marca-100 [&::-webkit-search-cancel-button]:hidden"
        />
        {isFetching && activa ? (
          <Loader2
            className="absolute right-3.5 top-1/2 size-5 -translate-y-1/2 animate-spin text-slate-500 motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : (
          texto && (
            <button
              type="button"
              onClick={() => setTexto('')}
              aria-label="Borrar búsqueda"
              className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      <div aria-live="polite" className="sr-only">
        {activa && data ? `${data.length} artículos encontrados` : ''}
      </div>

      {isError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {mensajeDeError(error)}
        </p>
      )}

      {!activa && (
        <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
          <PackageSearch className="size-10 text-marca-600" aria-hidden="true" />
          <p className="mt-3 font-medium text-slate-900">Empieza a escribir para buscar</p>
          <p className="mt-1 max-w-xs text-sm text-slate-600">Escribe al menos {MINIMO} letras del nombre o el código del artículo.</p>
        </div>
      )}

      {activa && isPending && <Esqueleto />}

      {activa && data?.length === 0 && (
        <div className="mt-6 rounded-xl bg-slate-50 px-6 py-10 text-center">
          <p className="font-medium text-slate-900">No hay artículos para «{busqueda.trim()}»</p>
          <p className="mt-1 text-sm text-slate-600">Prueba con otro nombre o con el código del artículo.</p>
        </div>
      )}

      {activa && !!data?.length && (
        <>
          <p className="mt-5 text-xs font-medium uppercase tracking-wide text-slate-600">
            {data.length} {data.length === 1 ? 'resultado' : 'resultados'}
          </p>
          <ul className="divide-y divide-slate-100">
            {data.map((a) => (
              <ArticuloFila key={a.codigoArticulo} articulo={a} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Esqueleto() {
  return (
    <ul className="mt-5 divide-y divide-slate-100" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center justify-between gap-6 py-4">
          <div className="flex-1 space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
          </div>
          <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
        </li>
      ))}
    </ul>
  );
}
