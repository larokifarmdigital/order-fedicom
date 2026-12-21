'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoCargando from '@/shared/assets/icons/loader-circle.svg';
import iconoCerrar from '@/shared/assets/icons/x.svg';
import { Icon } from '@/shared/components/atoms/Icon';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn } from '@/shared/lib/utils';
import { albaranEnBruto } from '../infrastructure/devolucionesRepositoryHttp';

const vacio = (v: unknown) => v === null || v === undefined || v === '' || v === 0;
const texto = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/**
 * SOLO PRUEBAS (MOSTRAR_DATOS_SAGE=true en la API): el albarán tal como está en Sage, con todas sus columnas
 * salvo costes y márgenes (los quita la API). Sirve para validar datos con Larokifarm, no para las farmacias.
 */
export function DatosSageDialogo({ numero, fecha, onCerrar }: { numero: string; fecha: string; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const { data, isPending, isError, error } = useQuery({ queryKey: ['albaran-sage', numero, fecha], queryFn: () => albaranEnBruto(numero, fecha) });
  const [pestana, setPestana] = useState<'cabecera' | 'lineas'>('cabecera');
  const [filtro, setFiltro] = useState('');
  const [ocultarVacios, setOcultarVacios] = useState(true);

  useEffect(() => {
    const d = dialogo.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const f = filtro.trim().toLowerCase();
  const pasaFiltro = (columna: string) => !f || columna.toLowerCase().includes(f);

  const camposCabecera = data ? Object.entries(data.cabecera).filter(([k, v]) => pasaFiltro(k) && !(ocultarVacios && vacio(v))) : [];
  const columnasLineas = data?.lineas.length
    ? Object.keys(data.lineas[0]).filter((k) => pasaFiltro(k) && !(ocultarVacios && data.lineas.every((l) => vacio(l[k]))))
    : [];

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-datos-sage"
      onCancel={onCerrar}
      className="m-auto h-[min(90dvh,800px)] w-[calc(100%-2rem)] max-w-6xl rounded-2xl bg-surface p-0 shadow-flotante backdrop:bg-ink/40"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
          <div>
            <h2 id="titulo-datos-sage" className="text-lg font-bold text-ink">
              Albarán <span className="font-mono">{numero}</span> en Sage <span className="font-normal text-muted">({fecha})</span>
            </h2>
            <p className="mt-0.5 text-sm text-aviso">
              Solo pruebas. Datos tal como están en Sage{data ? `; se ocultan ${data.columnasOcultas} columnas de costes y márgenes` : ''}.
            </p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink">
            <Icon src={iconoCerrar} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-hairline px-5 py-3">
          <div role="group" aria-label="Qué ver" className="inline-flex rounded-full bg-surface-2 p-1">
            {(['cabecera', 'lineas'] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pestana === p}
                onClick={() => setPestana(p)}
                className={cn('h-9 rounded-full px-4 text-sm font-semibold', pestana === p ? 'bg-surface text-ink shadow-suave' : 'text-muted hover:text-ink')}
              >
                {p === 'cabecera' ? 'Cabecera' : `Líneas${data ? ` (${data.lineas.length})` : ''}`}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar columnas (p. ej. Fecha, Lote, Unidades)"
            aria-label="Filtrar columnas por nombre"
            className="h-10 min-w-0 flex-1 basis-56 rounded-xl border border-control bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-accent"
          />
          <label className="inline-flex h-10 items-center gap-2 text-sm font-semibold text-ink-2">
            <input type="checkbox" checked={ocultarVacios} onChange={(e) => setOcultarVacios(e.target.checked)} className="size-5 accent-accent" />
            Ocultar vacíos
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {isPending && (
            <p className="flex items-center gap-2 p-5 text-sm text-muted">
              <Icon src={iconoCargando} className="animate-spin motion-reduce:animate-none" /> Leyendo Sage…
            </p>
          )}
          {isError && (
            <p role="alert" className="m-5 flex items-start gap-2 rounded-xl bg-error-soft px-4 py-3 text-sm text-error">
              <Icon src={iconoAlerta} className="mt-0.5" />
              {mensajeDeError(error)}
            </p>
          )}

          {data && pestana === 'cabecera' && (
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">Columnas de la cabecera del albarán</caption>
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="w-72 px-5 py-2 font-semibold">
                    Columna ({camposCabecera.length})
                  </th>
                  <th scope="col" className="px-5 py-2 font-semibold">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {camposCabecera.map(([k, v]) => (
                  <tr key={k} className="border-b border-hairline">
                    <th scope="row" className="px-5 py-1.5 text-left font-mono font-normal text-muted">
                      {k}
                    </th>
                    <td className="break-all px-5 py-1.5 font-mono text-ink">{texto(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && pestana === 'lineas' && (
            <table className="border-collapse text-[13px]">
              <caption className="sr-only">Líneas del albarán con todas sus columnas</caption>
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-muted">
                <tr>
                  {columnasLineas.map((k) => (
                    <th key={k} scope="col" className="whitespace-nowrap px-3 py-2 font-mono font-semibold">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.lineas.map((l, i) => (
                  <tr key={i} className="border-b border-hairline">
                    {columnasLineas.map((k) => (
                      <td key={k} className="whitespace-nowrap px-3 py-1.5 font-mono text-ink">
                        {texto(l[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </dialog>
  );
}
