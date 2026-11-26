import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/utils';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';
type Tamano = 'normal' | 'grande';

const estilos: Record<Variante, string> = {
  primario: 'bg-marca-600 text-white shadow-sm hover:bg-marca-700 active:bg-marca-800 disabled:bg-slate-300 disabled:shadow-none',
  secundario: 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 active:bg-slate-100 disabled:text-slate-400',
  fantasma: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  peligro: 'bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50',
};

const tamanos: Record<Tamano, string> = {
  normal: 'min-h-10 px-4 text-sm',
  grande: 'min-h-12 px-5 text-base',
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
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed',
        estilos[variante],
        tamanos[tamano],
        className,
      )}
      {...props}
    />
  );
}
