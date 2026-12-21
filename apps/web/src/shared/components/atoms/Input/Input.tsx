import type { InputHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-xl border border-control bg-surface px-3 text-sm text-ink placeholder:text-muted',
        'focus:border-accent focus:outline-hidden focus:ring-4 focus:ring-accent-tint',
        className,
      )}
      {...props}
    />
  );
}
