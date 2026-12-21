import isologo from '@/shared/assets/icons/isologo-larokifarm.svg';
import logo from '@/shared/assets/icons/logo-larokifarm.svg';
import { cn } from '@/shared/lib/utils';

const VARIANTES = {
  /** Rombo + «Larokifarm». */
  logo: { src: logo, proporcion: 1579 / 454 },
  /** Solo el rombo. */
  isologo: { src: isologo, proporcion: 1 },
};

/**
 * Marca de Larokifarm con sus colores (rombo azul, la R en blanco). Sobre fondo azul,
 * ponerla encima de algo blanco: el rombo no se vería.
 */
export function Logo({
  variante = 'logo',
  alto = 28,
  decorativo = false,
  className,
}: {
  variante?: keyof typeof VARIANTES;
  alto?: number;
  /** true cuando el enlace que la contiene ya lleva el nombre accesible. */
  decorativo?: boolean;
  className?: string;
}) {
  const { src, proporcion } = VARIANTES[variante];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG de marca: no necesita next/image
    <img
      src={src.src}
      alt={decorativo ? '' : 'Larokifarm'}
      width={Math.round(alto * proporcion)}
      height={alto}
      className={cn('shrink-0', className)}
    />
  );
}
