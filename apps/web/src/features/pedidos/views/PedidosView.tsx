'use client';

import { AlertCircle, ChevronDown, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Badge, type TonoBadge } from '@/shared/components/atoms/Badge';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { euros } from '@/shared/lib/utils';
import { useHistorialPedidos } from '../api/usePedidos';
import { LineasPedido, resumenPedido } from '../components/ResultadoPedido';
import type { PedidoRespuesta } from '../infrastructure/pedidosRepositoryHttp';

type Estado = NonNullable<PedidoRespuesta['estado']>;

const estados: Record<Estado, { texto: string; tono: TonoBadge; ayuda: string }> = {
  ENVIANDO: { texto: 'Pendiente de confirmar', tono: 'gris', ayuda: 'Recibido; falta confirmar que ha llegado al almacén.' },
  EN_CARPETA: { texto: 'Enviado a Larokifarm', tono: 'azul', ayuda: 'El almacén lo recogerá en unos minutos.' },
  RECOGIDO: { texto: 'Recibido en almacén', tono: 'verde', ayuda: 'El almacén ya lo está preparando.' },
  SIN_SERVICIO: { texto: 'Sin servicio', tono: 'rojo', ayuda: 'No había existencias de ningún artículo.' },
  REVISAR: { texto: 'En revisión', tono: 'ambar', ayuda: 'Larokifarm está revisando este pedido.' },
};

export function PedidosView() {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Mis pedidos</h1>
        <p className="mt-1 text-sm text-slate-600">Tus últimos 50 pedidos. El estado se actualiza solo cada minuto.</p>
      </div>
      <ListaPedidos />
    </div>
  );
}

function ListaPedidos() {
  const { data, isLoading, isError, error } = useHistorialPedidos();

  if (isLoading) {
    return (
      <ul className="space-y-3" aria-label="Cargando pedidos">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200 motion-reduce:animate-none" />
        ))}
      </ul>
    );
  }
  if (isError) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {mensajeDeError(error)}
      </p>
    );
  }
  if (!data?.length) {
    return (
      <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
        <ClipboardList className="mx-auto size-10 text-slate-300" aria-hidden="true" />
        <p className="mt-3 font-medium text-slate-900">Todavía no has hecho ningún pedido</p>
        <Link href="/catalogo/" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-marca-600 px-4 text-sm font-medium text-white hover:bg-marca-700">
          Hacer un pedido
        </Link>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {data.map((p) => (
        <TarjetaPedido key={p.numeroPedido} pedido={p} />
      ))}
    </ul>
  );
}

function TarjetaPedido({ pedido }: { pedido: PedidoRespuesta }) {
  const { pedidas, servidas, importe, lineasConFalta } = resumenPedido(pedido);
  const estado = pedido.estado ? estados[pedido.estado] : null;

  return (
    <li className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <details className="group">
        <summary className="flex list-none flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl p-4 hover:bg-slate-50 sm:p-5 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="cifras font-semibold text-slate-900">{pedido.numeroPedido}</span>
              {estado && <Badge tono={estado.tono}>{estado.texto}</Badge>}
            </div>
            <p className="cifras mt-1 text-sm text-slate-600">
              {pedido.fechaPedido}
              {estado && <span className="hidden sm:inline"> · {estado.ayuda}</span>}
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm">
            <div className="text-right">
              <p className="cifras font-medium text-slate-900">
                {servidas} / {pedidas} uds.
              </p>
              <p className={lineasConFalta ? 'text-xs font-medium text-amber-800' : 'text-xs text-slate-600'}>
                {lineasConFalta ? `${lineasConFalta} con faltas` : 'Todo servido'}
              </p>
            </div>
            <p className="cifras w-20 text-right font-semibold text-slate-900">{euros(importe)}</p>
            <ChevronDown className="size-5 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            <span className="sr-only">Ver detalle</span>
          </div>
        </summary>
        <div className="border-t border-slate-100 px-4 pb-4 sm:px-5">
          <LineasPedido pedido={pedido} />
          {pedido.observaciones && <p className="mt-2 text-sm text-slate-600">Observaciones: {pedido.observaciones}</p>}
        </div>
      </details>
    </li>
  );
}
