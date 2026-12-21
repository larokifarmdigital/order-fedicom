'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { useCarritoStore } from '@/features/carrito/store/carritoStore';
import iconoDesplegar from '@/shared/assets/icons/chevron-down.svg';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoPedidos from '@/shared/assets/icons/clipboard-list.svg';
import iconoRepetir from '@/shared/assets/icons/rotate-ccw.svg';
import iconoCesta from '@/shared/assets/icons/shopping-basket.svg';
import { Badge, type TonoBadge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn, euros } from '@/shared/lib/utils';
import { useHistorialPedidos } from '../api/usePedidos';
import { LineasPedido, resumenPedido } from '../components/ResultadoPedido';
import type { PedidoRespuesta } from '../infrastructure/pedidosRepositoryHttp';

type Estado = NonNullable<PedidoRespuesta['estado']>;

const estados: Record<Estado, { texto: string; tono: TonoBadge; ayuda: string }> = {
  ENVIANDO: {
    texto: 'Pendiente de confirmar',
    tono: 'gris',
    ayuda: 'Recibido; falta confirmar que ha llegado al almacén.',
  },
  EN_CARPETA: {
    texto: 'Enviado',
    tono: 'azul',
    ayuda: 'El almacén lo recogerá en unos minutos.',
  },
  RECOGIDO: {
    texto: 'En almacén',
    tono: 'verde',
    ayuda: 'El almacén ya lo está preparando.',
  },
  SIN_SERVICIO: {
    texto: 'Sin servicio',
    tono: 'rojo',
    ayuda: 'No había existencias de ningún artículo.',
  },
  REVISAR: {
    texto: 'En revisión',
    tono: 'ambar',
    ayuda: 'Larokifarm está revisando este pedido.',
  },
};

const filtros = {
  todos: { texto: 'Todos', cumple: () => true },
  enCurso: {
    texto: 'En curso',
    cumple: (p: PedidoRespuesta) => p.estado === 'ENVIANDO' || p.estado === 'EN_CARPETA' || p.estado === 'REVISAR',
  },
  conFaltas: {
    texto: 'Con faltas',
    cumple: (p: PedidoRespuesta) => resumenPedido(p).lineasConFalta > 0,
  },
} as const;
type Filtro = keyof typeof filtros;

export function PedidosView() {
  const esAdmin = useSesionStore((s) => s.usuario?.rol === 'admin');
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">
        {esAdmin ? 'Pedidos de las farmacias' : 'Mis pedidos'}
      </h1>
      <p className="mt-1 text-[15px] text-muted">
        {esAdmin ? 'Los últimos 200 pedidos de todas las farmacias.' : 'Tus últimos 50 pedidos.'} El estado se actualiza solo.
      </p>
      <ListaPedidos esAdmin={esAdmin} />
    </div>
  );
}

function ListaPedidos({ esAdmin }: { esAdmin: boolean }) {
  const { data, isLoading, isError, error } = useHistorialPedidos();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  /** Solo admin: código de cliente de la farmacia elegida ('' = todas). */
  const [farmacia, setFarmacia] = useState('');

  if (isLoading) {
    return (
      <ul className="mt-6 space-y-3" aria-label="Cargando pedidos">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-24 animate-pulse rounded-2xl border border-hairline bg-surface motion-reduce:animate-none" />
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
          <Icon src={iconoPedidos} className="size-7 text-muted" />
        </span>
        <p className="mt-4 text-base font-bold text-ink">
          {esAdmin ? 'Ninguna farmacia ha hecho pedidos todavía' : 'Todavía no has hecho ningún pedido'}
        </p>
        {!esAdmin && (
          <Link
            href="/catalogo/"
            className="mt-5 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            Hacer un pedido
          </Link>
        )}
      </div>
    );
  }

  // Admin: farmacias presentes en el historial, con su nombre, para el filtro.
  const farmacias = [...new Map(data.map((p) => [p.codigoCliente, p.farmacia ?? p.codigoCliente])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1], 'es'),
  );
  const deFarmacia = farmacia ? data.filter((p) => p.codigoCliente === farmacia) : data;
  const visibles = deFarmacia.filter(filtros[filtro].cumple);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {esAdmin && (
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2">
            Farmacia
            <select
              value={farmacia}
              onChange={(e) => setFarmacia(e.target.value)}
              className="h-11 rounded-full border border-control bg-surface pl-4 pr-9 text-sm font-semibold text-ink focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-accent"
            >
              <option value="">Todas ({data.length})</option>
              {farmacias.map(([codigo, nombre]) => (
                <option key={codigo} value={codigo}>
                  {nombre} ({data.filter((p) => p.codigoCliente === codigo).length})
                </option>
              ))}
            </select>
          </label>
        )}
        <div role="group" aria-label="Filtrar pedidos por estado" className="inline-flex rounded-full bg-surface-2 p-1">
          {(Object.keys(filtros) as Filtro[]).map((clave) => {
            const n = deFarmacia.filter(filtros[clave].cumple).length;
            const activo = filtro === clave;
            return (
              <button
                key={clave}
                type="button"
                aria-pressed={activo}
                onClick={() => setFiltro(clave)}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors',
                  activo ? 'bg-surface text-ink shadow-suave' : 'text-muted hover:text-ink',
                )}
              >
                {filtros[clave].texto}
                <span className={cn('cifras text-xs', activo ? 'text-accent' : 'text-muted')}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visibles.length ? (
        <ul className="mt-4 space-y-3">
          {visibles.map((p) => (
            <TarjetaPedido key={p.numeroPedido} pedido={p} esAdmin={esAdmin} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-2xl border border-hairline bg-surface px-6 py-12 text-center text-sm text-muted">
          No hay pedidos {filtro === 'enCurso' ? 'en curso' : 'con faltas'}.
        </p>
      )}
    </>
  );
}

function TarjetaPedido({ pedido, esAdmin }: { pedido: PedidoRespuesta; esAdmin: boolean }) {
  const { pedidas, servidas, importe, lineasConFalta } = resumenPedido(pedido);
  const estado = pedido.estado ? estados[pedido.estado] : null;
  const [abierto, setAbierto] = useState(false);
  const anadirLineas = useCarritoStore((s) => s.anadirLineas);
  const router = useRouter();
  const idDetalle = `detalle-${pedido.numeroPedido}`;
  const [fecha, hora] = pedido.fechaPedido.split(' ');

  /** Pasa líneas de este pedido al pedido actual y lleva a la pantalla de pedir para revisarlo y enviarlo. */
  const alCarrito = (soloFaltas: boolean) => {
    anadirLineas(
      pedido.lineas
        .map((l) => ({
          codigoArticulo: l.codigoArticulo,
          descripcion: l.descripcionArticulo ?? l.codigoArticulo,
          precio: l.precio ?? 0,
          cantidad: soloFaltas ? (l.cantidadFalta ?? 0) : l.cantidad,
        }))
        .filter((l) => l.cantidad > 0),
    );
    router.push('/catalogo/');
  };

  return (
    <li className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-suave">
      {/* Toda la cabecera es el botón que despliega el detalle. */}
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={abierto ? idDetalle : undefined}
        onClick={() => setAbierto((a) => !a)}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-2/60 sm:px-6"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            {/* Admin: lo primero, de qué farmacia es el pedido. */}
            {esAdmin ? (
              <span className="text-[15px] font-bold text-ink">{pedido.farmacia ?? pedido.codigoCliente}</span>
            ) : (
              <span className="text-[15px] font-bold text-ink">
                {fecha} <span className="font-normal text-muted">· {hora?.slice(0, 5)}</span>
              </span>
            )}
            {estado && <Badge tono={estado.tono}>{estado.texto}</Badge>}
          </span>
          <span className="mt-1 block text-sm text-muted">
            {esAdmin && (
              <>
                {fecha} {hora?.slice(0, 5)} ·{' '}
              </>
            )}
            <span className="font-mono">{pedido.numeroPedido}</span> · {servidas} de {pedidas} uds. servidas
            {lineasConFalta > 0 && <span className="font-semibold text-aviso"> · {lineasConFalta} con faltas</span>}
          </span>
        </span>
        <span className="cifras text-lg font-semibold text-ink">{euros(importe)}</span>
        <Icon
          src={iconoDesplegar}
          className={cn('size-5 text-muted transition-transform motion-reduce:transition-none', abierto && 'rotate-180')}
        />
        <span className="sr-only">{abierto ? 'Ocultar detalle' : 'Ver detalle'}</span>
      </button>

      {abierto && (
        <div id={idDetalle} className="border-t border-hairline px-5 pb-5 pt-3 sm:px-6">
          {estado && <p className="mb-2 text-sm text-muted">{estado.ayuda}</p>}
          <LineasPedido pedido={pedido} />
          {pedido.observaciones && <p className="mt-3 text-sm text-muted">Observaciones: {pedido.observaciones}</p>}
          {/* Repetir es para la farmacia: el admin no puede hacer pedidos. */}
          {!esAdmin && (
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {lineasConFalta > 0 && (
                <Button variante="secundario" onClick={() => alCarrito(true)}>
                  <Icon src={iconoCesta} />
                  Volver a pedir las faltas
                </Button>
              )}
              <Button variante="secundario" onClick={() => alCarrito(false)}>
                <Icon src={iconoRepetir} />
                Repetir pedido
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
