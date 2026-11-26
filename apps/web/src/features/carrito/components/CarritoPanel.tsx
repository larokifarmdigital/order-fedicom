'use client';

import { AlertCircle, Loader2, Send, ShoppingBasket, Trash2 } from 'lucide-react';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { useDisponibilidad } from '@/features/catalogo/api/useDisponibilidad';
import { construirPedido } from '@/features/pedidos/application/construirPedido';
import { useEnviarPedido } from '@/features/pedidos/api/usePedidos';
import { ResultadoPedido } from '@/features/pedidos/components/ResultadoPedido';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Input } from '@/shared/components/atoms/Input';
import { SelectorCantidad } from '@/shared/components/molecules/SelectorCantidad';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { euros } from '@/shared/lib/utils';
import { useCarritoStore } from '../store/carritoStore';

export const ID_CARRITO = 'pedido-actual';

export function CarritoPanel() {
  const { lineas, numeroOrigen, enviado, cambiarCantidad, quitar, vaciar, reservarNumeroOrigen } = useCarritoStore();
  const usuario = useSesionStore((s) => s.usuario);
  const disponibilidad = useDisponibilidad(lineas.map((l) => l.codigoArticulo));
  const enviar = useEnviarPedido();
  const [observaciones, setObservaciones] = useState('');

  const total = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);
  // Solo se muestra el resultado o el error del envío que corresponde al carrito actual.
  const resultado = enviar.data && enviado === enviar.data.numeroPedidoOrigen && lineas.length === 0 ? enviar.data : null;
  const errorEnvio = enviar.isError && numeroOrigen !== null && enviar.variables?.numeroPedidoOrigen === numeroOrigen;
  const noDisponibles = lineas.filter((l) => disponibilidad.data?.get(l.codigoArticulo) === false).length;

  const enviarPedido = () => {
    if (!usuario || !lineas.length) return;
    // Mismo número de origen en los reintentos del mismo carrito (evita pedidos duplicados).
    const numeroOrigen = reservarNumeroOrigen();
    // El carrito lo vacía useEnviarPedido al confirmarse el envío.
    enviar.mutate(construirPedido(usuario.codigoCliente, numeroOrigen, lineas, observaciones), {
      onSuccess: () => setObservaciones(''),
    });
  };

  return (
    <section
      id={ID_CARRITO}
      aria-labelledby="titulo-carrito"
      className="scroll-mt-24 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 id="titulo-carrito" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <ShoppingBasket className="size-5 text-marca-600" aria-hidden="true" />
          Pedido actual
        </h2>
        {lineas.length > 0 && (
          <button
            type="button"
            onClick={vaciar}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Vaciar
          </button>
        )}
      </div>

      {lineas.length === 0 && !resultado && (
        <div className="px-5 py-10 text-center">
          <ShoppingBasket className="mx-auto size-10 text-slate-300" aria-hidden="true" />
          <p className="mt-3 font-medium text-slate-900">Tu pedido está vacío</p>
          <p className="mt-1 text-sm text-slate-600">Busca artículos y pulsa «Añadir».</p>
        </div>
      )}

      {lineas.length > 0 && (
        <>
          <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto px-4 sm:px-5 lg:max-h-[calc(100dvh-26rem)]">
            {lineas.map((l) => {
              const disp = disponibilidad.data?.get(l.codigoArticulo);
              return (
                <li key={l.codigoArticulo} className="space-y-2.5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-snug text-slate-900">{l.descripcion}</p>
                      <p className="cifras mt-0.5 text-xs text-slate-600">
                        {euros(l.precio)} / ud. · Cód. {l.codigoArticulo}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => quitar(l.codigoArticulo)}
                      aria-label={`Quitar ${l.descripcion}`}
                      className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <SelectorCantidad
                      valor={l.cantidad}
                      onCambiar={(n) => cambiarCantidad(l.codigoArticulo, n)}
                      etiqueta={`Cantidad de ${l.descripcion}`}
                    />
                    <div className="flex flex-col items-end gap-1">
                      <span className="cifras text-sm font-semibold">{euros(l.precio * l.cantidad)}</span>
                      {disp === false && <Badge tono="rojo">No disponible</Badge>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-4 py-4 sm:px-5">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700">
                Observaciones <span className="font-normal text-slate-600">(opcional)</span>
              </span>
              <Input value={observaciones} maxLength={1000} onChange={(e) => setObservaciones(e.target.value)} />
            </label>

            <div className="space-y-1 text-sm">
              <p className="text-slate-600">
                {lineas.length} {lineas.length === 1 ? 'artículo' : 'artículos'} · {unidades} uds.
              </p>
              <p className="flex items-baseline justify-between">
                <span className="font-medium text-slate-900">Total estimado</span>
                <span className="cifras text-xl font-semibold text-slate-900">{euros(total)}</span>
              </p>
            </div>

            {noDisponibles > 0 && (
              <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                {noDisponibles === 1 ? '1 artículo no está disponible ahora' : `${noDisponibles} artículos no están disponibles ahora`}.
                Puedes enviarlo igual: lo que falte aparecerá como falta.
              </p>
            )}

            {errorEnvio && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {mensajeDeError(enviar.error)}
                  {sinRespuesta(enviar.error) &&
                    ' Puede que el pedido haya llegado: vuelve a pulsar «Enviar pedido» sin cambiar nada y no se duplicará.'}
                </span>
              </p>
            )}

            <Button tamano="grande" className="w-full" onClick={enviarPedido} disabled={enviar.isPending}>
              {enviar.isPending ? (
                <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Send className="size-5" aria-hidden="true" />
              )}
              {enviar.isPending ? 'Enviando…' : 'Enviar pedido'}
            </Button>
            <p className="text-center text-xs text-slate-600">La disponibilidad se confirma al enviar.</p>
          </div>
        </>
      )}

      {resultado && (
        <div className="p-4 sm:p-5">
          <ResultadoPedido pedido={resultado} recienEnviado />
        </div>
      )}
    </section>
  );
}

/** Sin respuesta del servidor (red, tiempo agotado) o respuesta inesperada: no se sabe si el pedido llegó. */
function sinRespuesta(error: unknown): boolean {
  return !isAxiosError(error) || !error.response;
}

/** Barra fija en móvil/tablet vertical: total y acceso rápido al pedido. */
export function BarraCarritoMovil() {
  const lineas = useCarritoStore((s) => s.lineas);
  if (!lineas.length) return null;
  const total = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden">
      <a
        href={`#${ID_CARRITO}`}
        className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-marca-600 px-4 font-medium text-white hover:bg-marca-700"
      >
        <span className="flex items-center gap-2">
          <ShoppingBasket className="size-5" aria-hidden="true" />
          Ver pedido ({lineas.length})
        </span>
        <span className="cifras">{euros(total)}</span>
      </a>
    </div>
  );
}
