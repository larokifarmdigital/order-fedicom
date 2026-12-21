import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/utils';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';
type Tamano = 'compacto' | 'normal' | 'grande';

const estilos: Record<Variante, string> = {
  primario:
    'bg-accent text-white shadow-[0_1px_2px_rgb(11_24_41/0.12)] hover:bg-accent-hover active:bg-accent-ink disabled:bg-surface-sunken disabled:text-muted disabled:shadow-none',
  secundario: 'bg-surface text-ink-2 ring-1 ring-inset ring-control/60 hover:bg-surface-2 hover:ring-control active:bg-surface-sunken disabled:text-muted',
  fantasma: 'text-muted hover:bg-surface-2 hover:text-ink',
  peligro: 'text-error hover:bg-error-soft',
};

const tamanos: Record<Tamano, string> = {
  compacto: 'h-9 gap-1.5 px-3 text-[13px]',
  normal: 'h-10 gap-2 px-4 text-sm',
  grande: 'h-12 gap-2 px-6 text-[15px]',
};

export function Button({
  variante = 'primario',
  tamano = 'normal',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamano?: Tamano }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        estilos[variante],
        tamanos[tamano],
        className,
      )}
      {...props}
    />
  );
}
