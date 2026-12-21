'use client';

import Link from 'next/link';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { MOTIVOS_DEVOLUCION, type LineaDevolucion } from '@larokifarm/fedicom';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import iconoFlecha from '@/shared/assets/icons/arrow-right.svg';
import iconoDesplegar from '@/shared/assets/icons/chevron-down.svg';
import iconoOk from '@/shared/assets/icons/circle-check.svg';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoCargando from '@/shared/assets/icons/loader-circle.svg';
import iconoBuscar from '@/shared/assets/icons/search.svg';
import iconoEnviar from '@/shared/assets/icons/send.svg';
import iconoAviso from '@/shared/assets/icons/triangle-alert.svg';
import iconoCerrar from '@/shared/assets/icons/x.svg';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Input } from '@/shared/components/atoms/Input';
import { SelectorCantidad } from '@/shared/components/molecules/SelectorCantidad';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { cn } from '@/shared/lib/utils';
import { useAlbaranes, useDetalleAlbaran, useEnviarDevolucion } from '../api/useDevoluciones';
import { DatosSageDialogo } from '../components/DatosSageDialogo';
import type { AlbaranResumen, DetalleAlbaran, DevolucionRespuesta } from '../infrastructure/devolucionesRepositoryHttp';

/** FEDICOM 5.4: caducidad y alerta sanitaria (11 y 13) no están habilitadas. */
export const MOTIVOS = Object.entries(MOTIVOS_DEVOLUCION).filter(([c]) => c !== '11' && c !== '13');

const MAXIMO_LISTA = 50;
const ID_TITULO_PASO = 'titulo-paso-devolucion';
const ID_ENVIAR = 'boton-enviar-devolucion';
const ID_RESULTADO = 'titulo-resultado-devolucion';
const ID_BOTON_SAGE = 'boton-ver-datos-sage';
const enfocar = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Nueva devolución en 3 pasos: elegir albarán → marcar unidades y motivo → confirmar y ver el resultado. */
export function NuevaDevolucionView() {
  const [albaran, setAlbaran] = useState<AlbaranResumen | null>(null);
  /** La API permite ver el albarán en bruto (solo pruebas). */
  const [datosSage, setDatosSage] = useState(false);
  const [resultado, setResultado] = useState<DevolucionRespuesta[] | null>(null);

  const elegir = (a: AlbaranResumen | null, conDatosSage = datosSage) => {
    setAlbaran(a);
    setDatosSage(conDatosSage);
    enfocar(ID_TITULO_PASO);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-8 sm:px-6">
      <Link href="/devoluciones/" className="inline-flex h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-muted hover:text-ink">
        <Icon src={iconoFlecha} className="rotate-180" />
        Mis devoluciones
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Nueva devolución</h1>

      {resultado ? (
        <Resultado
          devoluciones={resultado}
          onOtra={() => {
            setResultado(null);
            elegir(null);
          }}
        />
      ) : albaran ? (
        <LineasAlbaran albaran={albaran} datosSage={datosSage} onCambiar={() => elegir(null)} onEnviada={setResultado} />
      ) : (
        <ElegirAlbaran onElegir={elegir} />
      )}
    </div>
  );
}

function ElegirAlbaran({ onElegir }: { onElegir: (a: AlbaranResumen, datosSage: boolean) => void }) {
  const [texto, setTexto] = useState('');
  const buscar = useDeferredValue(texto);
  const { data, isPending, isFetching, isError, error } = useAlbaranes(buscar);
  const visibles = data?.albaranes.slice(0, MAXIMO_LISTA) ?? [];

  return (
    <section aria-labelledby={ID_TITULO_PASO} className="mt-6">
      <h2 id={ID_TITULO_PASO} tabIndex={-1} className="text-[15px] font-bold text-ink focus:outline-none">
        1. ¿De qué albarán es lo que devuelves?
      </h2>
      <p className="mt-1 text-sm text-muted">
        Busca por número de albarán, de pedido o por el artículo (código o nombre).
        {data && ` Se pueden devolver los albaranes de los últimos ${data.plazoDias} días.`}
      </p>

      <div className="relative mt-4">
        <Icon src={iconoBuscar} className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Nº de albarán o de pedido, código o nombre del artículo"
          aria-label="Buscar albarán por número de albarán, de pedido o por artículo"
          autoComplete="off"
          autoFocus
          className="h-14 w-full rounded-2xl border border-control bg-surface pl-14 pr-12 text-base text-ink shadow-elevada placeholder:text-muted focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint [&::-webkit-search-cancel-button]:hidden"
        />
        {isFetching && <Icon src={iconoCargando} className="absolute right-5 top-1/2 size-5 -translate-y-1/2 animate-spin text-muted motion-reduce:animate-none" />}
      </div>

      <div aria-live="polite" className="sr-only">
        {data ? `${data.albaranes.length} albaranes` : ''}
      </div>

      {isError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-error-soft px-4 py-3 text-sm text-error">
          <Icon src={iconoAlerta} className="mt-0.5" />
          {mensajeDeError(error)}
        </p>
      )}

      {isPending && <div aria-hidden="true" className="mt-4 h-40 animate-pulse rounded-2xl border border-hairline bg-surface motion-reduce:animate-none" />}

      {data && !data.albaranes.length && (
        <p className="mt-4 rounded-2xl border border-dashed border-hairline-strong px-6 py-12 text-center text-sm text-muted">
          {buscar.trim() ? `Ningún albarán de los últimos ${data.plazoDias} días coincide con «${buscar.trim()}».` : 'No tienes albaranes en el plazo de devolución.'}
        </p>
      )}

      {!!visibles.length && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-suave">
          <ul aria-label="Albaranes" className="divide-y divide-hairline">
            {visibles.map((a) => (
              <li key={`${a.numeroAlbaran}-${a.fechaAlbaran}`}>
                <button
                  type="button"
                  onClick={() => onElegir(a, !!data?.datosSage)}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-2/60 sm:px-6"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-ink">
                      Albarán <span className="font-mono">{a.numeroAlbaran}</span>
                    </span>
                    <span className="block text-sm text-muted">
                      {a.fechaAlbaran}
                      {a.numeroPedido && (
                        <>
                          {' · '}Pedido <span className="font-mono text-ink-2">{a.numeroPedido}</span>
                        </>
                      )}
                      {a.suPedido && (
                        <>
                          {' · '}Tu ref. <span className="font-mono text-ink-2">{a.suPedido}</span>
                        </>
                      )}
                      {' · '}
                      {a.lineas} {a.lineas === 1 ? 'artículo' : 'artículos'} · {a.unidades} uds.
                    </span>
                  </span>
                  <Icon src={iconoDesplegar} className="size-5 -rotate-90 text-muted" />
                </button>
              </li>
            ))}
          </ul>
          {data && data.albaranes.length > MAXIMO_LISTA && (
            <p className="border-t border-hairline px-6 py-3 text-center text-sm text-muted">
              Se muestran {MAXIMO_LISTA} de {data.albaranes.length}. Escribe el número o el artículo para encontrarlo antes.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

interface Seleccion {
  cantidad: number;
  motivo: string;
}

function LineasAlbaran({
  albaran,
  datosSage,
  onCambiar,
  onEnviada,
}: {
  albaran: AlbaranResumen;
  datosSage: boolean;
  onCambiar: () => void;
  onEnviada: (r: DevolucionRespuesta[]) => void;
}) {
  const [viendoSage, setViendoSage] = useState(false);
  const usuario = useSesionStore((s) => s.usuario);
  const { data, isPending, isError, error } = useDetalleAlbaran(albaran.numeroAlbaran, albaran.fechaAlbaran);
  const enviar = useEnviarDevolucion();
  const [seleccion, setSeleccion] = useState<Record<number, Seleccion>>({});
  const [motivoComun, setMotivoComun] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  const marcadas = Object.entries(seleccion)
    .map(([orden, s]) => ({ orden: Number(orden), ...s }))
    .filter((s) => s.cantidad > 0);
  const sinMotivo = marcadas.filter((s) => !s.motivo).length;
  const unidades = marcadas.reduce((t, s) => t + s.cantidad, 0);

  /** Qué falta para poder enviar (se muestra y se anuncia; el botón no se deshabilita para que se pueda llegar a él). */
  const falta = !marcadas.length
    ? 'Marca al menos 1 unidad de algún artículo.'
    : sinMotivo
      ? sinMotivo === 1
        ? 'Falta el motivo de 1 artículo.'
        : `Falta el motivo de ${sinMotivo} artículos.`
      : '';

  const intentarEnviar = () => {
    if (!falta) return setConfirmando(true);
    // Lleva al primer sitio que hay que completar.
    const destino = marcadas.length
      ? document.querySelector<HTMLSelectElement>('select[data-sin-motivo]')
      : document.querySelector<HTMLInputElement>('input[type="number"]');
    destino?.focus();
  };

  const cancelarEnvio = () => {
    setConfirmando(false);
    enfocar(ID_ENVIAR);
  };

  const cambiar = (orden: number, cambio: Partial<Seleccion>) =>
    setSeleccion((s) => {
      // Una línea nueva empieza con el «motivo para todas».
      const previa: Seleccion = orden in s ? s[orden] : { cantidad: 0, motivo: motivoComun };
      return { ...s, [orden]: { ...previa, ...cambio } };
    });

  const aplicarMotivoATodas = (motivo: string) => {
    setMotivoComun(motivo);
    setSeleccion((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { ...v, motivo }])));
  };

  const enviarDevolucion = () => {
    setConfirmando(false);
    if (!usuario || !data) return;
    const lineas: LineaDevolucion[] = marcadas.map((m, i) => {
      const l = data.lineas.find((x) => x.ordenLineaAlbaran === m.orden)!;
      return {
        orden: i + 1,
        numeroAlbaran: data.numeroAlbaran,
        fechaAlbaran: data.fechaAlbaran,
        ordenLineaAlbaran: l.ordenLineaAlbaran,
        codigoArticulo: l.codigoArticulo,
        cantidad: m.cantidad,
        codigoMotivo: m.motivo,
      };
    });
    enviar.mutate(
      { codigoCliente: usuario.codigoCliente, observaciones: observaciones.trim() || undefined, lineas },
      {
        // Las líneas rechazadas vuelven tal como se enviaron: se les pone el nombre del artículo para mostrarlas.
        onSuccess: (r) =>
          onEnviada(
            r.map((d) => ({
              ...d,
              lineas: d.lineas.map((l) => ({
                ...l,
                descripcionArticulo: l.descripcionArticulo ?? data.lineas.find((x) => x.codigoArticulo === l.codigoArticulo)?.descripcionArticulo,
              })),
            })),
          ),
      },
    );
  };

  return (
    <section aria-labelledby={ID_TITULO_PASO} className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={ID_TITULO_PASO} tabIndex={-1} className="text-[15px] font-bold text-ink focus:outline-none">
          2. Marca qué devuelves del albarán <span className="font-mono">{albaran.numeroAlbaran}</span>{' '}
          <span className="font-normal text-muted">
            ({albaran.fechaAlbaran}
            {albaran.numeroPedido && (
              <>
                {' · '}pedido <span className="font-mono">{albaran.numeroPedido}</span>
              </>
            )}
            )
          </span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {datosSage && (
            <Button id={ID_BOTON_SAGE} variante="secundario" tamano="compacto" onClick={() => setViendoSage(true)}>
              Ver datos de Sage (pruebas)
            </Button>
          )}
          <Button variante="fantasma" tamano="compacto" onClick={onCambiar}>
            Cambiar de albarán
          </Button>
        </div>
      </div>
      {viendoSage && (
        <DatosSageDialogo
          numero={albaran.numeroAlbaran}
          fecha={albaran.fechaAlbaran}
          onCerrar={() => {
            setViendoSage(false);
            requestAnimationFrame(() => document.getElementById(ID_BOTON_SAGE)?.focus());
          }}
        />
      )}

      {isError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-error-soft px-4 py-3 text-sm text-error">
          <Icon src={iconoAlerta} className="mt-0.5" />
          {mensajeDeError(error)}
        </p>
      )}
      {isPending && <div aria-hidden="true" className="mt-4 h-48 animate-pulse rounded-2xl border border-hairline bg-surface motion-reduce:animate-none" />}

      {data && (
        <>
          <div className="mt-4 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-suave">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-3 sm:px-6">
              <p className="text-sm text-muted">Elige cuántas unidades devuelves y por qué.</p>
              <label className="flex items-center gap-2 text-sm font-semibold text-ink-2">
                Motivo para todas
                <SelectorMotivo valor={motivoComun} onCambiar={aplicarMotivoATodas} />
              </label>
            </div>
            <ul aria-label={`Artículos del albarán ${data.numeroAlbaran}`} className="divide-y divide-hairline">
              {data.lineas.map((l) => (
                <LineaDevolvible key={l.ordenLineaAlbaran} linea={l} seleccion={seleccion[l.ordenLineaAlbaran]} onCambiar={(c) => cambiar(l.ordenLineaAlbaran, c)} />
              ))}
            </ul>
          </div>

          <div className="mt-4 space-y-4 rounded-2xl border border-hairline bg-surface p-5 shadow-suave sm:p-6">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink-2">
                Observaciones <span className="font-normal text-muted">(opcional)</span>
              </span>
              <Input value={observaciones} maxLength={1000} onChange={(e) => setObservaciones(e.target.value)} />
            </label>

            {/* Siempre montado: así el lector de pantalla anuncia cuando cambia lo que falta. */}
            <div role="status">
              {falta && (
                <p className="flex items-start gap-2 rounded-xl bg-aviso-soft px-3.5 py-2.5 text-sm text-aviso">
                  <Icon src={iconoAviso} className="mt-0.5" />
                  {falta}
                </p>
              )}
            </div>
            {enviar.isError && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-error-soft px-3.5 py-2.5 text-sm text-error">
                <Icon src={iconoAlerta} className="mt-0.5" />
                {mensajeDeError(enviar.error)}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted">
                <span className="font-semibold text-ink">{marcadas.length}</span> {marcadas.length === 1 ? 'artículo' : 'artículos'} ·{' '}
                <span className="font-semibold text-ink">{unidades}</span> uds.
              </p>
              <Button id={ID_ENVIAR} tamano="grande" onClick={intentarEnviar} aria-disabled={!!falta} disabled={enviar.isPending} className="aria-disabled:bg-surface-sunken aria-disabled:text-muted aria-disabled:shadow-none">
                <Icon src={enviar.isPending ? iconoCargando : iconoEnviar} className={enviar.isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
                {enviar.isPending ? 'Enviando…' : 'Enviar devolución'}
              </Button>
            </div>
          </div>
        </>
      )}

      {confirmando && data && (
        <Confirmar
          albaran={data}
          articulos={marcadas.length}
          unidades={unidades}
          onConfirmar={enviarDevolucion}
          onCancelar={cancelarEnvio}
        />
      )}
    </section>
  );
}

function LineaDevolvible({
  linea,
  seleccion,
  onCambiar,
}: {
  linea: DetalleAlbaran['lineas'][number];
  seleccion?: Seleccion;
  onCambiar: (c: Partial<Seleccion>) => void;
}) {
  const cantidad = seleccion?.cantidad ?? 0;
  const agotada = linea.devolvible === 0;
  return (
    <li className={cn('flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-6', cantidad > 0 && 'bg-accent-soft/50')}>
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="text-[15px] font-semibold leading-snug text-ink">{linea.descripcionArticulo}</p>
        <p className="mt-1 text-[13px] text-muted">
          Cód. <span className="font-mono">{linea.codigoArticulo}</span> · Servidas {linea.unidades}
          {agotada ? ' · Ya devuelto todo' : linea.devolvible < linea.unidades ? ` · Puedes devolver ${linea.devolvible}` : ''}
        </p>
      </div>
      {!agotada && (
        <div className="flex flex-wrap items-center gap-3">
          <SelectorCantidad valor={cantidad} min={0} max={linea.devolvible} onCambiar={(n) => onCambiar({ cantidad: n })} etiqueta={`Unidades a devolver de ${linea.descripcionArticulo}`} />
          {cantidad > 0 && <SelectorMotivo valor={seleccion?.motivo ?? ''} onCambiar={(motivo) => onCambiar({ motivo })} etiqueta={`Motivo de ${linea.descripcionArticulo}`} />}
        </div>
      )}
    </li>
  );
}

function SelectorMotivo({ valor, onCambiar, etiqueta }: { valor: string; onCambiar: (m: string) => void; etiqueta?: string }) {
  return (
    <select
      value={valor}
      onChange={(e) => onCambiar(e.target.value)}
      aria-label={etiqueta}
      // Solo los de línea (con etiqueta) cuentan como «falta el motivo».
      data-sin-motivo={etiqueta && !valor ? '' : undefined}
      className={cn(
        'h-10 max-w-56 rounded-xl border bg-surface pl-3 pr-8 text-sm font-semibold focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-accent',
        valor ? 'border-control text-ink' : 'border-aviso text-aviso',
      )}
    >
      <option value="">Elige el motivo</option>
      {MOTIVOS.map(([codigo, texto]) => (
        <option key={codigo} value={codigo}>
          {texto}
        </option>
      ))}
    </select>
  );
}

function Confirmar(props: { albaran: DetalleAlbaran; articulos: number; unidades: number; onConfirmar: () => void; onCancelar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogo.current;
    d?.showModal();
    d?.querySelector<HTMLButtonElement>('[data-confirmar]')?.focus();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-confirmar-devolucion"
      onCancel={props.onCancelar}
      onClick={(e) => e.target === dialogo.current && props.onCancelar()}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-0 shadow-flotante backdrop:bg-ink/40"
    >
      <div className="space-y-5 p-6">
        <h2 id="titulo-confirmar-devolucion" className="text-lg font-bold text-ink">
          ¿Enviar la devolución?
        </h2>
        <p className="text-sm text-muted">
          {props.articulos} {props.articulos === 1 ? 'artículo' : 'artículos'} ({props.unidades} uds.) del albarán{' '}
          <span className="font-mono text-ink">{props.albaran.numeroAlbaran}</span>. El repartidor recogerá el género en tu próxima entrega.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button onClick={props.onConfirmar} data-confirmar className="sm:flex-1">
            <Icon src={iconoEnviar} />
            Sí, enviar
          </Button>
          <Button variante="secundario" onClick={props.onCancelar} className="sm:flex-1">
            Revisar
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/** Resultado: la devolución creada (con su número) y, aparte, las líneas que no se aceptaron y por qué. */
function Resultado({ devoluciones, onOtra }: { devoluciones: DevolucionRespuesta[]; onOtra: () => void }) {
  const creada = devoluciones.find((d) => d.numeroDevolucion);
  const rechazadas = devoluciones.filter((d) => !d.numeroDevolucion).flatMap((d) => d.lineas);
  useEffect(() => {
    enfocar(ID_RESULTADO);
  }, []);

  return (
    <div className="mt-6 space-y-4">
      {creada ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-ok-soft px-5 py-4">
          <Icon src={iconoOk} className="size-6 text-ok" />
          <div>
            <h2 id={ID_RESULTADO} tabIndex={-1} className="font-bold text-ink focus:outline-none">
              Devolución registrada
            </h2>
            <p className="text-sm text-ink-2">
              Nº <span className="font-mono">{creada.numeroDevolucion}</span> · {creada.lineas.length} {creada.lineas.length === 1 ? 'artículo' : 'artículos'}. El
              repartidor recogerá el género.
            </p>
          </div>
        </div>
      ) : (
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-error-soft px-5 py-4">
          <Icon src={iconoCerrar} className="size-6 text-error" />
          <h2 id={ID_RESULTADO} tabIndex={-1} className="font-bold text-ink focus:outline-none">
            No se ha podido registrar la devolución
          </h2>
        </div>
      )}

      {!!rechazadas.length && (
        <div className="rounded-2xl border border-hairline bg-surface p-5 shadow-suave sm:p-6">
          <p className="font-bold text-ink">{rechazadas.length === 1 ? 'Este artículo no se ha aceptado' : 'Estos artículos no se han aceptado'}</p>
          <ul className="mt-2 divide-y divide-hairline">
            {rechazadas.map((l, i) => (
              <li key={i} className="py-2.5 text-sm">
                <p className="font-semibold text-ink">{l.descripcionArticulo ?? l.codigoArticulo}</p>
                <p className="text-aviso">{l.incidencias?.map((x) => x.descripcion).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={onOtra}>Hacer otra devolución</Button>
        <Link
          href="/devoluciones/"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-surface px-4 text-sm font-semibold text-ink-2 ring-1 ring-inset ring-control/60 hover:bg-surface-2"
        >
          Ver mis devoluciones
          <Icon src={iconoFlecha} />
        </Link>
      </div>
    </div>
  );
}
