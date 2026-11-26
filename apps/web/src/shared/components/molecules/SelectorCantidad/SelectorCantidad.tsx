'use client';

import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';

interface Props {
  valor: number;
  onCambiar: (n: number) => void;
  /** Para los lectores de pantalla: "Cantidad de <artículo>". */
  etiqueta: string;
  min?: number;
  max?: number;
  /** Pone el foco en la cantidad al aparecer. */
  enfocar?: boolean;
}

const botonClase =
  'grid size-9 place-items-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300';

/** − [n] +  con botones grandes para usar en tablet. */
export function SelectorCantidad({ valor, onCambiar, etiqueta, min = 1, max = 9999, enfocar = false }: Props) {
  // Lo que se está tecleando: permite borrar el campo para escribir otra cantidad.
  const [borrador, setBorrador] = useState<string | null>(null);
  const valida = (n: number) => Number.isInteger(n) && n >= min && n <= max;

  return (
    <div className="inline-flex items-center rounded-xl bg-white ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-marca-600">
      <button type="button" className={botonClase} onClick={() => onCambiar(valor - 1)} disabled={valor <= min} aria-label={`Quitar una unidad (${etiqueta})`}>
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={borrador ?? valor}
        autoFocus={enfocar}
        onChange={(e) => {
          setBorrador(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && valida(n)) onCambiar(n);
        }}
        // Al salir, si lo tecleado no vale (vacío, 0…), vuelve a la cantidad que había.
        onBlur={() => setBorrador(null)}
        // Enter confirma sin perder el foco.
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            setBorrador(null);
          }
        }}
        aria-label={etiqueta}
        className="cifras h-9 w-12 bg-transparent text-center text-sm font-medium text-slate-900 [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" className={botonClase} onClick={() => onCambiar(valor + 1)} disabled={valor >= max} aria-label={`Añadir una unidad (${etiqueta})`}>
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
