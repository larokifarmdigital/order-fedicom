import { clsx, type ClassValue } from 'clsx';

export const cn = (...clases: ClassValue[]) => clsx(clases);

export const euros = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
