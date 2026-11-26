import type { InputHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500',
        'focus:border-marca-600 focus:outline-none focus-visible:outline-none focus:ring-4 focus:ring-marca-100',
        className,
      )}
      {...props}
    />
  );
}
