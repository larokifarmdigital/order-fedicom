'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useCarritoStore } from '@/features/carrito/store/carritoStore';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { SelectorCantidad } from '@/shared/components/molecules/SelectorCantidad';
import { euros } from '@/shared/lib/utils';
import type { Articulo } from '../domain/models/Articulo';

export function ArticuloFila({ articulo }: { articulo: Articulo }) {
  const anadir = useCarritoStore((s) => s.anadir);
  const cambiarCantidad = useCarritoStore((s) => s.cambiarCantidad);
  const enCarrito = useCarritoStore((s) => s.lineas.find((l) => l.codigoArticulo === articulo.codigoArticulo));
  // Al pulsar "Añadir" el botón desaparece: el foco pasa a la cantidad para no perderlo.
  const [recienAnadido, setRecienAnadido] = useState(false);

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug text-slate-900">{articulo.descripcion}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span className="cifras">Cód. {articulo.codigoArticulo}</span>
          {articulo.familia && (
            <>
              <span aria-hidden="true">·</span>
              <span>{articulo.familia}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="cifras">PVP {euros(articulo.pvp)}</span>
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <span className="cifras text-base font-semibold text-slate-900">{euros(articulo.precio)}</span>
          {articulo.disponible ? <Badge tono="verde">Disponible</Badge> : <Badge tono="rojo">No disponible</Badge>}
        </div>
        <div className="flex w-36 justify-end">
          {enCarrito ? (
            <SelectorCantidad
              valor={enCarrito.cantidad}
              onCambiar={(n) => cambiarCantidad(articulo.codigoArticulo, n)}
              etiqueta={`Cantidad de ${articulo.descripcion}`}
              enfocar={recienAnadido}
            />
          ) : (
            <Button variante="secundario" onClick={() => {
                anadir(articulo);
                setRecienAnadido(true);
              }} aria-label={`Añadir ${articulo.descripcion} al pedido`}>
              <Plus className="size-4" aria-hidden="true" />
              Añadir
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
