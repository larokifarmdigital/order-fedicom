import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

const tonos = {
  verde: 'bg-ok-soft text-ok',
  rojo: 'bg-error-soft text-error',
  ambar: 'bg-aviso-soft text-aviso',
  azul: 'bg-accent-soft text-accent-ink',
  gris: 'bg-surface-sunken text-ink-2',
} as const;

const puntos: Record<keyof typeof tonos, string> = {
  verde: 'bg-ok',
  rojo: 'bg-error',
  ambar: 'bg-aviso',
  azul: 'bg-accent',
  gris: 'bg-muted',
};

export type TonoBadge = keyof typeof tonos;

/** Etiqueta de estado. El punto de color acompaña al texto (el estado nunca se indica solo con color). */
export function Badge({ tono = 'gris', children }: { tono?: TonoBadge; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', tonos[tono])}>
      <span className={cn('size-1.5 shrink-0 rounded-full', puntos[tono])} aria-hidden="true" />
      {children}
    </span>
  );
}

/** Indicador compacto de stock para tablas: punto + «Sí» / «No». */
export function Disponibilidad({ disponible }: { disponible: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-semibold', disponible ? 'text-ok' : 'text-error')}>
      <span className={cn('size-2 shrink-0 rounded-full', disponible ? 'bg-ok' : 'bg-error')} aria-hidden="true" />
      {disponible ? 'Disponible' : 'Sin stock'}
    </span>
  );
}
