import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn, euros } from '@/shared/lib/utils';
import type { PedidoRespuesta } from '../infrastructure/pedidosRepositoryHttp';

/** Cifras del pedido: lo pedido, lo servido y lo que falta. */
export function resumenPedido(pedido: PedidoRespuesta) {
  let pedidas = 0;
  let servidas = 0;
  let importe = 0;
  for (const l of pedido.lineas) {
    const s = l.cantidad - (l.cantidadFalta ?? 0);
    pedidas += l.cantidad;
    servidas += s;
    importe += s * (l.precio ?? 0);
  }
  const lineasConFalta = pedido.lineas.filter((l) => (l.cantidadFalta ?? 0) > 0).length;
  return { pedidas, servidas, importe, lineasConFalta };
}

/** Resultado de un pedido recién enviado: qué se sirve y qué falta (con la incidencia FEDICOM). */
export function ResultadoPedido({ pedido, recienEnviado = false }: { pedido: PedidoRespuesta; recienEnviado?: boolean }) {
  const { servidas, importe, lineasConFalta } = resumenPedido(pedido);
  const codigos = new Set(pedido.incidencias?.map((i) => i.codigo));

  const nada = servidas === 0;
  const Icono = nada ? XCircle : lineasConFalta ? AlertTriangle : CheckCircle2;
  const titulo = nada ? 'No se ha podido servir nada' : lineasConFalta ? 'Pedido enviado con faltas' : 'Pedido enviado';

  return (
    <div className="space-y-4">
      {recienEnviado && (
        <div className="flex items-start gap-3">
          <Icono
            className={cn('size-7 shrink-0', nada ? 'text-red-600' : lineasConFalta ? 'text-amber-600' : 'text-emerald-600')}
            aria-hidden="true"
          />
          <div>
            <p role="status" className="text-base font-semibold text-slate-900">
              {titulo}
            </p>
            <p className="cifras text-sm text-slate-600">
              Nº {pedido.numeroPedido} · {pedido.fechaPedido}
            </p>
          </div>
        </div>
      )}

      {codigos.has('PED-ERR-008') && (
        <Aviso tono="ambar">Este pedido ya se había recibido antes. Se muestra el pedido original; no se ha enviado otra vez.</Aviso>
      )}
      {codigos.has('PED-WARN-001') && (
        <Aviso tono="gris">Pedido recibido. Falta confirmar que ha llegado al almacén: lo verás en «Mis pedidos» en unos minutos.</Aviso>
      )}

      <LineasPedido pedido={pedido} />

      <p className="flex items-baseline justify-between border-t border-slate-100 pt-3 text-sm">
        <span className="text-slate-600">
          Importe servido{lineasConFalta > 0 && ` · ${lineasConFalta} ${lineasConFalta === 1 ? 'línea' : 'líneas'} con faltas`}
        </span>
        <span className="cifras text-base font-semibold text-slate-900">{euros(importe)}</span>
      </p>
    </div>
  );
}

function Aviso({ tono, children }: { tono: 'ambar' | 'gris'; children: string }) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm',
        tono === 'ambar' ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700',
      )}
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

/** Líneas del pedido: servidas / pedidas y, si falta algo, el motivo. */
export function LineasPedido({ pedido }: { pedido: PedidoRespuesta }) {
  return (
    <ul className="divide-y divide-slate-100">
      {pedido.lineas.map((l) => {
        const servidas = l.cantidad - (l.cantidadFalta ?? 0);
        const falta = servidas < l.cantidad;
        return (
          <li key={`${l.orden}-${l.codigoArticulo}`} className="flex items-start justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium leading-snug text-slate-900">{l.descripcionArticulo ?? l.codigoArticulo}</p>
              <p className="cifras text-xs text-slate-600">Cód. {l.codigoArticulo}</p>
              {!!l.incidencias?.length && (
                <p className="mt-1 text-xs font-medium text-amber-800">{l.incidencias.map((i) => i.descripcion.trim()).join(' · ')}</p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className={cn('cifras text-sm font-semibold', falta ? 'text-amber-800' : 'text-slate-900')}>
                {servidas} <span className="font-normal text-slate-600">/ {l.cantidad}</span>
              </p>
              <p className="text-xs text-slate-600">servidas</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
