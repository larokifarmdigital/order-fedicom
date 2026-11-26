import { cn } from '@/shared/lib/utils';

/** Marca provisional (cruz de farmacia). Sustituir por el logo de Larokifarm cuando lo tengamos. */
export function Logo({ className, claro = false }: { className?: string; claro?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 font-semibold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" className={claro ? 'fill-white' : 'fill-marca-600'} />
        <path d="M13 8h6v5h5v6h-5v5h-6v-5H8v-6h5z" className={claro ? 'fill-marca-600' : 'fill-white'} />
      </svg>
      <span className={claro ? 'text-white' : 'text-slate-900'}>
        Larokifarm <span className={claro ? 'font-normal text-marca-100' : 'font-normal text-slate-500'}>Pedidos</span>
      </span>
    </span>
  );
}
