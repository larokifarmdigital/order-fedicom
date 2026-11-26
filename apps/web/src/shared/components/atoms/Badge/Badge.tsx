import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

const tonos = {
  verde: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rojo: 'bg-red-50 text-red-700 ring-red-200',
  ambar: 'bg-amber-50 text-amber-800 ring-amber-200',
  azul: 'bg-sky-50 text-sky-800 ring-sky-200',
  gris: 'bg-slate-100 text-slate-700 ring-slate-200',
} as const;

const puntos: Record<keyof typeof tonos, string> = {
  verde: 'bg-emerald-500',
  rojo: 'bg-red-500',
  ambar: 'bg-amber-500',
  azul: 'bg-sky-500',
  gris: 'bg-slate-400',
};

export type TonoBadge = keyof typeof tonos;

/** Etiqueta de estado. El punto de color acompaña al texto (el estado nunca se indica solo con color). */
export function Badge({ tono = 'gris', children }: { tono?: TonoBadge; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        tonos[tono],
      )}
    >
      <span className={cn('size-1.5 rounded-full', puntos[tono])} aria-hidden="true" />
      {children}
    </span>
  );
}
