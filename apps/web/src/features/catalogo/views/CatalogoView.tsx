import { BarraCarritoMovil, CarritoPanel } from '@/features/carrito/components/CarritoPanel';
import { BuscadorArticulos } from '../components/BuscadorArticulos';

/**
 * Pantalla de pedido. Escritorio (lg): catálogo a la izquierda y el pedido como tarjeta fija a la derecha.
 * Móvil/tablet: una columna; el pedido va debajo y se llega con la barra inferior.
 */
export function CatalogoView() {
  return (
    <>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-28 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-12">
        <BuscadorArticulos />
        <div className="lg:sticky lg:top-24 lg:self-start">
          <CarritoPanel />
        </div>
      </div>
      <BarraCarritoMovil />
    </>
  );
}
