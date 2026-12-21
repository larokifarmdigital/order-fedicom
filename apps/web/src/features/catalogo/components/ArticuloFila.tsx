'use client';

import { useState, type KeyboardEvent } from 'react';
import { useCarritoStore } from '@/features/carrito/store/carritoStore';
import iconoMas from '@/shared/assets/icons/plus.svg';
import { Disponibilidad } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { SelectorCantidad } from '@/shared/components/molecules/SelectorCantidad';
import { cn, euros } from '@/shared/lib/utils';
import type { Articulo } from '../domain/models/Articulo';
import { enfocarBuscador, moverEntreFilas } from './navegacionTabla';

/** Solo lo necesario para decidir: nombre, precio, stock y «Añadir». */
export function ArticuloFila({ articulo, indice }: { articulo: Articulo; indice: number }) {
  const anadir = useCarritoStore((s) => s.anadir);
  const cambiarCantidad = useCarritoStore((s) => s.cambiarCantidad);
  const enCarrito = useCarritoStore((s) => s.lineas.find((l) => l.codigoArticulo === articulo.codigoArticulo));
  // Al pulsar «Añadir» el botón desaparece: el foco pasa a la cantidad para no perderlo.
  const [recienAnadido, setRecienAnadido] = useState(false);

  const alPulsarTecla = (e: KeyboardEvent<HTMLElement>) => moverEntreFilas(e, indice);

  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors sm:flex-nowrap sm:px-6',
        enCarrito ? 'bg-accent-soft/50' : 'hover:bg-surface-2/60',
      )}
    >
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="text-[15px] font-semibold leading-snug text-ink">{articulo.descripcion}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          <Disponibilidad disponible={articulo.disponible} />
          <span className="text-muted">
            Cód. <span className="font-mono">{articulo.codigoArticulo}</span>
          </span>
        </p>
      </div>

      <p className="cifras text-lg font-semibold text-ink sm:w-24 sm:text-right">{euros(articulo.precio)}</p>

      <div data-fila={indice} className="ml-auto flex w-32 justify-end sm:ml-0">
        {enCarrito ? (
          <SelectorCantidad
            valor={enCarrito.cantidad}
            onCambiar={(n) => cambiarCantidad(articulo.codigoArticulo, n)}
            etiqueta={`Cantidad de ${articulo.descripcion}`}
            enfocar={recienAnadido}
            onConfirmar={enfocarBuscador}
            onTecla={alPulsarTecla}
          />
        ) : (
          <Button
            variante="secundario"
            onKeyDown={alPulsarTecla}
            onClick={() => {
              anadir(articulo);
              setRecienAnadido(true);
            }}
            aria-label={`Añadir ${articulo.descripcion} al pedido`}
            className="w-full"
          >
            <Icon src={iconoMas} />
            Añadir
          </Button>
        )}
      </div>
    </li>
  );
}
