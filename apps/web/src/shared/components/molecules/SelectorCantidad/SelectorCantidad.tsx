'use client';

import { useState, type KeyboardEvent } from 'react';
import iconoMenos from '@/shared/assets/icons/minus.svg';
import iconoMas from '@/shared/assets/icons/plus.svg';
import { Icon } from '@/shared/components/atoms/Icon';

interface Props {
  valor: number;
  onCambiar: (n: number) => void;
  /** Para los lectores de pantalla: "Cantidad de <artículo>". */
  etiqueta: string;
  min?: number;
  max?: number;
  /** Pone el foco en la cantidad al aparecer. */
  enfocar?: boolean;
  /** Enter en la cantidad: confirma (p. ej. volver al buscador para el siguiente artículo). */
  onConfirmar?: () => void;
  /** Teclas extra en el campo (navegación por la tabla con las flechas). */
  onTecla?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

const botonClase =
  'grid size-10 place-items-center border-0 text-ink-2 transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-hairline-strong';

/**
 * − [n] +. Con teclado se teclea la cantidad directamente en el campo
 * (los botones − y + quedan fuera del Tab para no triplicar las paradas en cada fila).
 */
export function SelectorCantidad({ valor, onCambiar, etiqueta, min = 1, max = 9999, enfocar = false, onConfirmar, onTecla }: Props) {
  // Lo que se está tecleando: permite borrar el campo para escribir otra cantidad.
  const [borrador, setBorrador] = useState<string | null>(null);
  const valida = (n: number) => Number.isInteger(n) && n >= min && n <= max;

  return (
    <div className="inline-flex h-10 items-stretch overflow-hidden rounded-xl bg-surface ring-1 ring-inset ring-control">
      <button type="button" tabIndex={-1} className={botonClase} onClick={() => onCambiar(valor - 1)} disabled={valor <= min} aria-label={`Quitar una unidad (${etiqueta})`}>
        <Icon src={iconoMenos} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={borrador ?? valor}
        autoFocus={enfocar}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setBorrador(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && valida(n)) onCambiar(n);
        }}
        // Al salir, si lo tecleado no vale (vacío, 0…), vuelve a la cantidad que había.
        onBlur={() => setBorrador(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            setBorrador(null);
            onConfirmar?.();
            return;
          }
          onTecla?.(e);
        }}
        aria-label={etiqueta}
        className="cifras w-12 border-x border-hairline bg-transparent text-center text-sm font-semibold text-ink [appearance:textfield] focus:bg-accent-soft focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" tabIndex={-1} className={botonClase} onClick={() => onCambiar(valor + 1)} disabled={valor >= max} aria-label={`Añadir una unidad (${etiqueta})`}>
        <Icon src={iconoMas} />
      </button>
    </div>
  );
}
