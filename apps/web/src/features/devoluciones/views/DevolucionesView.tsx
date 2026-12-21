'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import iconoDesplegar from '@/shared/assets/icons/chevron-down.svg';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoMas from '@/shared/assets/icons/plus.svg';
import iconoDevolver from '@/shared/assets/icons/rotate-ccw.svg';
import { Badge, type TonoBadge } from '@/shared/components/atoms/Badge';
import { Icon } from '@/shared/components/atoms/Icon';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn } from '@/shared/lib/utils';
import { useHistorialDevoluciones } from '../api/useDevoluciones';
import type { DevolucionRespuesta } from '../infrastructure/devolucionesRepositoryHttp';

type Estado = NonNullable<DevolucionRespuesta['estado']>;

const estados: Record<Estado, { texto: string; tono: TonoBadge; ayuda: string }> = {
  ENVIANDO: { texto: 'Pendiente de confirmar', tono: 'gris', ayuda: 'Recibida; falta confirmar que ha llegado al almacén.' },
  EN_CARPETA: { texto: 'Enviada', tono: 'azul', ayuda: 'El almacén la recogerá en unos minutos.' },
  RECOGIDO: { texto: 'En almacén', tono: 'verde', ayuda: 'Larokifarm la ha registrado. El repartidor recogerá el género.' },
  REVISAR: { texto: 'En revisión', tono: 'ambar', ayuda: 'Larokifarm está revisando esta devolución.' },
};

const linkPrimario =
  'inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-[0_1px_2px_rgb(11_24_41/0.12)] hover:bg-accent-hover';

export function DevolucionesView() {
  const esAdmin = useSesionStore((s) => s.usuario?.rol === 'admin');
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">{esAdmin ? 'Devoluciones de las farmacias' : 'Mis devoluciones'}</h1>
          <p className="mt-1 text-[15px] text-muted">{esAdmin ? 'Las últimas 200 devoluciones de todas las farmacias.' : 'Tus últimas 50 devoluciones.'}</p>
        </div>
        {!esAdmin && (
          <Link href="/devoluciones/nueva/" className={linkPrimario}>
            <Icon src={iconoMas} />
            Nueva devolución
          </Link>
        )}
      </div>
      <Lista esAdmin={esAdmin} />
    </div>
  );
}

function Lista({ esAdmin }: { esAdmin: boolean }) {
  const { data, isLoading, isError, error } = useHistorialDevoluciones();
  const [farmacia, setFarmacia] = useState('');

  if (isLoading) {
    return (
      <ul className="mt-6 space-y-3" aria-label="Cargando devoluciones">
        {[0, 1].map((i) => (
          <li key={i} className="h-20 animate-pulse rounded-2xl border border-hairline bg-surface motion-reduce:animate-none" />
        ))}
      </ul>
    );
  }
  if (isError) {
    return (
      <p role="alert" className="mt-6 flex items-start gap-2 rounded-xl bg-error-soft px-4 py-3 text-sm text-error">
        <Icon src={iconoAlerta} className="mt-0.5" />
        {mensajeDeError(error)}
      </p>
    );
  }
  if (!data?.length) {
    return (
      <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-hairline-strong px-6 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-surface-2">
          <Icon src={iconoDevolver} className="size-7 text-muted" />
        </span>
        <p className="mt-4 text-base font-bold text-ink">{esAdmin ? 'Ninguna farmacia ha hecho devoluciones todavía' : 'No has hecho ninguna devolución'}</p>
        {!esAdmin && <p className="mt-1.5 max-w-sm text-sm text-muted">Si algo llegó mal o no lo necesitas, pulsa «Nueva devolución» y elige el albarán.</p>}
      </div>
    );
  }

  const farmacias = [...new Map(data.map((d) => [d.codigoCliente, d.farmacia ?? d.codigoCliente])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const visibles = farmacia ? data.filter((d) => d.codigoCliente === farmacia) : data;

  return (
    <>
      {esAdmin && (
        <label className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ink-2">
          Farmacia
          <select
            value={farmacia}
            onChange={(e) => setFarmacia(e.target.value)}
            className="h-11 rounded-full border border-control bg-surface pl-4 pr-9 text-sm font-semibold text-ink focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-accent"
          >
            <option value="">Todas ({data.length})</option>
            {farmacias.map(([codigo, nombre]) => (
              <option key={codigo} value={codigo}>
                {nombre} ({data.filter((d) => d.codigoCliente === codigo).length})
              </option>
            ))}
          </select>
        </label>
      )}
      <ul className="mt-4 space-y-3">
        {visibles.map((d) => (
          <Tarjeta key={d.numeroDevolucion} devolucion={d} esAdmin={esAdmin} />
        ))}
      </ul>
    </>
  );
}

function Tarjeta({ devolucion: d, esAdmin }: { devolucion: DevolucionRespuesta; esAdmin: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const estado = d.estado ? estados[d.estado] : null;
  const [fecha, hora] = (d.fechaDevolucion ?? '').split(' ');
  const unidades = d.lineas.reduce((t, l) => t + (l.cantidad ?? 0), 0);
  const albaranes = [...new Set(d.lineas.map((l) => l.numeroAlbaran))];
  const idDetalle = `detalle-${d.numeroDevolucion}`;

  return (
    <li className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-suave">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={abierto ? idDetalle : undefined}
        onClick={() => setAbierto((a) => !a)}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-2/60 sm:px-6"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-bold text-ink">
              {esAdmin ? (d.farmacia ?? d.codigoCliente) : fecha}
              {!esAdmin && <span className="font-normal text-muted"> · {hora?.slice(0, 5)}</span>}
            </span>
            {estado && <Badge tono={estado.tono}>{estado.texto}</Badge>}
          </span>
          <span className="mt-1 block text-sm text-muted">
            {esAdmin && `${fecha} ${hora?.slice(0, 5)} · `}
            <span className="font-mono">{d.numeroDevolucion}</span> · {d.lineas.length} {d.lineas.length === 1 ? 'artículo' : 'artículos'} ({unidades} uds.) · Albarán{' '}
            {albaranes.join(', ')}
          </span>
        </span>
        <Icon src={iconoDesplegar} className={cn('size-5 text-muted transition-transform motion-reduce:transition-none', abierto && 'rotate-180')} />
        <span className="sr-only">{abierto ? 'Ocultar detalle' : 'Ver detalle'}</span>
      </button>

      {abierto && (
        <div id={idDetalle} className="border-t border-hairline px-5 pb-5 pt-3 sm:px-6">
          {estado && <p className="mb-2 text-sm text-muted">{estado.ayuda}</p>}
          <table className="w-full border-collapse text-[13px]">
            <caption className="sr-only">Artículos de la devolución {d.numeroDevolucion}</caption>
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-hairline">
                <th scope="col" className="py-1.5 pr-3 font-semibold">
                  Artículo
                </th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">
                  Motivo
                </th>
                <th scope="col" className="w-16 py-1.5 text-right font-semibold">
                  Uds.
                </th>
              </tr>
            </thead>
            <tbody>
              {d.lineas.map((l, i) => (
                <tr key={i} className="border-b border-hairline last:border-0">
                  <td className="py-2 pr-3 align-top">
                    <p className="font-semibold leading-snug text-ink">{l.descripcionArticulo ?? l.codigoArticulo}</p>
                    <p className="text-xs text-muted">
                      <span className="font-mono">{l.codigoArticulo}</span> · Albarán <span className="font-mono">{l.numeroAlbaran}</span> ({l.fechaAlbaran})
                    </p>
                  </td>
                  <td className="py-2 pr-3 align-top text-ink-2">{l.descripcionMotivo ?? l.codigoMotivo}</td>
                  <td className="cifras py-2 text-right align-top font-semibold text-ink">{l.cantidad}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.observaciones && <p className="mt-3 text-sm text-muted">Observaciones: {d.observaciones}</p>}
        </div>
      )}
    </li>
  );
}
