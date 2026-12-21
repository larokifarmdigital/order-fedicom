import type { StaticImageData } from 'next/image';
import { cn } from '@/shared/lib/utils';

interface Props {
  /** El .svg importado de `shared/assets/icons` (un import por icono). */
  src: StaticImageData;
  /** Tamaño con clases de Tailwind (por defecto `size-4`). */
  className?: string;
  /** Por defecto toma el color del texto (currentColor). `marca` conserva los colores del propio SVG. */
  marca?: boolean;
}

/** Icono decorativo: el texto accesible va en el botón o enlace que lo contiene. */
export function Icon({ src, className, marca = false }: Props) {
  if (marca) {
    // eslint-disable-next-line @next/next/no-img-element -- un icono vectorial no necesita next/image
    return <img src={src.src} alt="" aria-hidden="true" className={cn('size-4 shrink-0', className)} />;
  }
  const mascara = `url("${src.src}") center / contain no-repeat`;
  return (
    <span
      aria-hidden="true"
      // En alto contraste el fondo se forzaría al del lienzo y el icono desaparecería: se pinta con el color de texto del sistema.
      className={cn('inline-block size-4 shrink-0 bg-current forced-color-adjust-none forced-colors:bg-[CanvasText]', className)}
      style={{ mask: mascara, WebkitMask: mascara }}
    />
  );
}
