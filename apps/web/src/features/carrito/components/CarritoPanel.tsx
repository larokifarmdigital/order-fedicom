'use client';

import { isAxiosError } from 'axios';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { useDisponibilidad } from '@/features/catalogo/api/useDisponibilidad';
import { enfocarBuscador } from '@/features/catalogo/components/BuscadorArticulos';
import { construirPedido } from '@/features/pedidos/application/construirPedido';
import { useEnviarPedido } from '@/features/pedidos/api/usePedidos';
import { ResultadoPedido } from '@/features/pedidos/components/ResultadoPedido';
import iconoFlecha from '@/shared/assets/icons/arrow-right.svg';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoCargando from '@/shared/assets/icons/loader-circle.svg';
import iconoMas from '@/shared/assets/icons/plus.svg';
import iconoEnviar from '@/shared/assets/icons/send.svg';
import iconoCesta from '@/shared/assets/icons/shopping-basket.svg';
import iconoPapelera from '@/shared/assets/icons/trash-2.svg';
import iconoAviso from '@/shared/assets/icons/triangle-alert.svg';
import iconoCerrar from '@/shared/assets/icons/x.svg';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Input } from '@/shared/components/atoms/Input';
import { SelectorCantidad } from '@/shared/components/molecules/SelectorCantidad';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn, euros } from '@/shared/lib/utils';
import { useCarritoStore, type LineaCarrito } from '../store/carritoStore';

export const ID_CARRITO = 'pedido-actual';
const ID_TITULO = 'titulo-carrito';
const ID_ENVIAR = 'boton-enviar-pedido';
const ID_RESULTADO = 'resultado-pedido';

/** Mueve el foco tras el siguiente pintado (el elemento puede no existir aún o acabar de desmontarse otro). */
const enfocar = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Panel del pedido en curso: líneas, totales y envío. En escritorio ocupa toda la altura, con su propio scroll. */
export function CarritoPanel() {
  const { lineas, numeroOrigen, enviado, cambiarCantidad, quitarVarios, vaciar, reservarNumeroOrigen } = useCarritoStore();
  const usuario = useSesionStore((s) => s.usuario);
  const disponibilidad = useDisponibilidad(lineas.map((l) => l.codigoArticulo));
  const enviar = useEnviarPedido();
  const [observaciones, setObservaciones] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  const noDisponibles = lineas.filter((l) => disponibilidad.data?.get(l.codigoArticulo) === false);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);
  const importe = (ls: LineaCarrito[]) => ls.reduce((s, l) => s + l.precio * l.cantidad, 0);
  // El total estimado solo cuenta lo que hay ahora: lo no disponible no se servirá.
  const totalNoDisponible = importe(noDisponibles);
  const total = importe(lineas) - totalNoDisponible;
  // Solo se muestra el resultado o el error del envío que corresponde al carrito actual.
  const resultado = enviar.data && enviado === enviar.data.numeroPedidoOrigen && lineas.length === 0 ? enviar.data : null;
  const errorEnvio = enviar.isError && numeroOrigen !== null && enviar.variables?.numeroPedidoOrigen === numeroOrigen;

  const enviarPedido = () => {
    setConfirmando(false);
    if (!usuario || !lineas.length) return;
    // Mismo número de origen en los reintentos del mismo carrito (evita pedidos duplicados).
    const numero = reservarNumeroOrigen();
    // Si el envío se confirma, useEnviarPedido llama a marcarEnviado, que vacía el carrito si no ha cambiado.
    enviar.mutate(construirPedido(usuario.codigoCliente, numero, lineas, observaciones), {
      onSuccess: () => {
        setObservaciones('');
        enfocar(ID_RESULTADO);
      },
    });
  };

  // Si falla el envío, el foco vuelve a «Enviar pedido» (junto al mensaje de error) cuando ya está habilitado.
  useEffect(() => {
    if (errorEnvio && !enviar.isPending) enfocar(ID_ENVIAR);
  }, [errorEnvio, enviar.isPending]);

  const cancelarEnvio = () => {
    setConfirmando(false);
    enfocar(ID_ENVIAR);
  };

  /** Al quitar líneas el botón pulsado desaparece: el foco va al título del pedido para no perderse. */
  const quitarYEnfocar = (codigos: string[]) => {
    quitarVarios(codigos);
    enfocar(ID_TITULO);
  };

  const otroPedido = () => {
    enviar.reset();
    enfocarBuscador();
  };

  return (
    <section
      id={ID_CARRITO}
      aria-labelledby={ID_TITULO}
      className="flex scroll-mt-20 flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-elevada lg:max-h-[calc(100dvh-7rem)]"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-hairline px-5">
        <h2 id={ID_TITULO} tabIndex={-1} className="flex items-center gap-2.5 text-lg font-bold text-ink focus:outline-none">
          Tu pedido
          {lineas.length > 0 && <span className="cifras grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white">{lineas.length}</span>}
        </h2>
        {lineas.length > 0 && (
          <Button
            variante="fantasma"
            tamano="compacto"
            onClick={() => {
              vaciar();
              enfocar(ID_TITULO);
            }}
            className="hover:bg-error-soft hover:text-error"
          >
            <Icon src={iconoPapelera} className="size-3.5" />
            Vaciar
          </Button>
        )}
      </div>

      {lineas.length === 0 && !resultado && (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-surface-2">
            <Icon src={iconoCesta} className="size-7 text-muted" />
          </span>
          <p className="mt-4 font-bold text-ink">Tu pedido está vacío</p>
          <p className="mt-1 max-w-[16rem] text-[13px] text-muted">Añade artículos desde el catálogo o repite un pedido desde el historial.</p>
        </div>
      )}

      {lineas.length > 0 && (
        <>
          <ul aria-label="Líneas del pedido" className="divide-y divide-hairline lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {lineas.map((l) => {
              const sinStock = disponibilidad.data?.get(l.codigoArticulo) === false;
              return (
                <li key={l.codigoArticulo} className={cn('grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 px-5 py-4', sinStock && 'bg-error-soft/40')}>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{l.descripcion}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      <span className="cifras">
                        {l.codigoArticulo} · {euros(l.precio)}/ud
                      </span>
                      {sinStock && <span className="font-semibold text-error"> · Sin stock</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => quitarYEnfocar([l.codigoArticulo])}
                    aria-label={`Quitar ${l.descripcion}`}
                    className="-mr-1.5 -mt-0.5 grid size-8 place-items-center self-start rounded-md text-muted hover:bg-error-soft hover:text-error"
                  >
                    <Icon src={iconoCerrar} />
                  </button>
                  <div className="justify-self-start">
                    <SelectorCantidad valor={l.cantidad} onCambiar={(n) => cambiarCantidad(l.codigoArticulo, n)} etiqueta={`Cantidad de ${l.descripcion}`} />
                  </div>
                  <span className={cn('cifras self-center text-right text-sm', sinStock ? 'text-muted line-through' : 'font-semibold text-ink')}>
                    {euros(l.precio * l.cantidad)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="shrink-0 space-y-4 border-t border-hairline bg-surface-2/50 px-5 py-5">
            {noDisponibles.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl bg-aviso-soft px-3.5 py-2.5 text-[13px] text-aviso">
                <Icon src={iconoAviso} className="mt-0.5" />
                <div>
                  <p>
                    {noDisponibles.length === 1 ? '1 artículo sin stock: ' : `${noDisponibles.length} artículos sin stock: `}
                    si lo envías igual, irá como falta.
                  </p>
                  <button
                    type="button"
                    onClick={() => quitarYEnfocar(noDisponibles.map((l) => l.codigoArticulo))}
                    className="-ml-1 mt-0.5 inline-flex h-8 items-center rounded-md px-1 font-semibold underline underline-offset-4 hover:bg-aviso/10"
                  >
                    Quitar {noDisponibles.length === 1 ? 'el que no tiene stock' : 'los que no tienen stock'}
                  </button>
                </div>
              </div>
            )}

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink-2">
                Observaciones <span className="font-normal text-muted">(opcional)</span>
              </span>
              <Input value={observaciones} maxLength={1000} onChange={(e) => setObservaciones(e.target.value)} className="h-9" />
            </label>

            <dl className="space-y-1 text-[13px]">
              <div className="flex justify-between text-muted">
                <dt>Líneas · unidades</dt>
                <dd className="cifras">
                  {lineas.length} · {unidades}
                </dd>
              </div>
              {totalNoDisponible > 0 && (
                <div className="flex justify-between text-muted">
                  <dt>Sin stock (no se suma)</dt>
                  <dd className="cifras line-through">{euros(totalNoDisponible)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-hairline pt-3">
                <dt className="text-[15px] font-bold text-ink">Total estimado</dt>
                <dd className="cifras text-2xl font-semibold tracking-tight text-ink">{euros(total)}</dd>
              </div>
            </dl>

            {errorEnvio && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-error-soft px-3.5 py-2.5 text-[13px] text-error">
                <Icon src={iconoAlerta} className="mt-0.5" />
                <span>
                  {mensajeDeError(enviar.error)}
                  {sinRespuesta(enviar.error) &&
                    ' Puede que el pedido haya llegado: vuelve a pulsar «Enviar pedido» sin cambiar nada y no se duplicará.'}
                </span>
              </p>
            )}

            <Button id={ID_ENVIAR} tamano="grande" className="w-full" onClick={() => setConfirmando(true)} disabled={enviar.isPending}>
              <Icon src={enviar.isPending ? iconoCargando : iconoEnviar} className={enviar.isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
              {enviar.isPending ? 'Enviando…' : 'Enviar pedido'}
            </Button>
            <p className="text-center text-xs text-muted">El stock se confirma al enviar.</p>
          </div>
        </>
      )}

      {resultado && (
        <div id={ID_RESULTADO} tabIndex={-1} className="space-y-4 p-5 focus:outline-none lg:flex-1 lg:overflow-y-auto">
          <ResultadoPedido pedido={resultado} recienEnviado />
          <div className="flex flex-col gap-2">
            <Button onClick={otroPedido}>
              <Icon src={iconoMas} />
              Hacer otro pedido
            </Button>
            <Link
              href="/pedidos/"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-surface px-4 text-sm font-semibold text-ink-2 ring-1 ring-inset ring-control/60 hover:bg-surface-2 hover:ring-control"
            >
              Ver en Mis pedidos
              <Icon src={iconoFlecha} />
            </Link>
          </div>
        </div>
      )}

      {confirmando && (
        <ConfirmarEnvio
          articulos={lineas.length}
          unidades={unidades}
          total={total}
          noDisponibles={noDisponibles.length}
          observaciones={observaciones}
          onConfirmar={enviarPedido}
          onCancelar={cancelarEnvio}
        />
      )}
    </section>
  );
}

/** Último vistazo antes de enviar: evita mandar un pedido por error (no se puede deshacer). */
function ConfirmarEnvio(props: {
  articulos: number;
  unidades: number;
  total: number;
  noDisponibles: number;
  observaciones: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    d?.showModal();
    // showModal enfoca el primer botón; el foco va a «Sí, enviar» para confirmar con Enter.
    d?.querySelector<HTMLButtonElement>('[data-confirmar]')?.focus();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-confirmar"
      onCancel={props.onCancelar}
      onClick={(e) => e.target === dialogo.current && props.onCancelar()}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-0 shadow-[0_2px_4px_rgb(11_24_41/0.05),0_24px_48px_-12px_rgb(11_24_41/0.25)] backdrop:bg-ink/40"
    >
      <div className="space-y-5 p-6">
        <h2 id="titulo-confirmar" className="text-lg font-bold text-ink">
          ¿Enviar el pedido?
        </h2>
        <dl className="divide-y divide-hairline rounded-xl border border-hairline text-sm">
          <div className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted">Líneas · unidades</dt>
            <dd className="cifras font-semibold text-ink">
              {props.articulos} · {props.unidades}
            </dd>
          </div>
          <div className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted">Total estimado</dt>
            <dd className="cifras font-semibold text-ink">{euros(props.total)}</dd>
          </div>
          {props.observaciones.trim() && (
            <div className="flex justify-between gap-4 px-3 py-2">
              <dt className="shrink-0 text-muted">Observaciones</dt>
              <dd className="min-w-0 break-words text-right text-ink">{props.observaciones.trim()}</dd>
            </div>
          )}
        </dl>
        {props.noDisponibles > 0 && props.noDisponibles === props.articulos ? (
          <p className="flex items-start gap-2 rounded-xl bg-error-soft px-3.5 py-2.5 text-[13px] font-semibold text-error">
            <Icon src={iconoAlerta} className="mt-0.5" />
            Ningún artículo tiene stock ahora: no se servirá nada. Revisa el pedido antes de enviarlo.
          </p>
        ) : props.noDisponibles > 0 && (
          <p className="flex items-start gap-2 rounded-xl bg-aviso-soft px-3.5 py-2.5 text-[13px] text-aviso">
            <Icon src={iconoAviso} className="mt-0.5" />
            {props.noDisponibles === 1 ? '1 artículo sin stock: irá como falta.' : `${props.noDisponibles} artículos sin stock: irán como falta.`}
          </p>
        )}
        {/* «Sí, enviar» primero en el DOM (y arriba en móvil): el orden de Tab coincide con el visual. */}
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button onClick={props.onConfirmar} data-confirmar className="sm:flex-1">
            <Icon src={iconoEnviar} />
            Sí, enviar
          </Button>
          <Button variante="secundario" onClick={props.onCancelar} className="sm:flex-1">
            Seguir editando
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/** Sin respuesta del servidor (red, tiempo agotado) o respuesta inesperada: no se sabe si el pedido llegó. */
function sinRespuesta(error: unknown): boolean {
  return !isAxiosError(error) || !error.response;
}

/** Barra fija en móvil/tablet: total y acceso rápido al pedido. */
export function BarraCarritoMovil() {
  const lineas = useCarritoStore((s) => s.lineas);
  // Misma consulta (en caché) que el panel: el total no cuenta lo no disponible.
  const disponibilidad = useDisponibilidad(lineas.map((l) => l.codigoArticulo));
  if (!lineas.length) return null;
  const total = lineas
    .filter((l) => disponibilidad.data?.get(l.codigoArticulo) !== false)
    .reduce((s, l) => s + l.precio * l.cantidad, 0);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-surface/95 px-4 py-3 backdrop-blur-md lg:hidden">
      <a href={`#${ID_CARRITO}`} className="flex h-12 items-center justify-between gap-3 rounded-xl bg-accent px-5 font-semibold text-white shadow-elevada hover:bg-accent-hover">
        <span className="flex items-center gap-2">
          <Icon src={iconoCesta} />
          Ver pedido
          <span className="cifras rounded bg-accent-ink px-1.5 text-xs">{lineas.length}</span>
        </span>
        <span className="cifras">{euros(total)}</span>
      </a>
    </div>
  );
}
