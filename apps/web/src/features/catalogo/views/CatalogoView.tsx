import { BarraCarritoMovil, CarritoPanel } from '@/features/carrito/components/CarritoPanel';
import { BuscadorArticulos } from '../components/BuscadorArticulos';

export function CatalogoView() {
  return (
    <>
      <h1 className="sr-only">Hacer pedido</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <BuscadorArticulos />
        <div className="lg:sticky lg:top-24 lg:self-start">
          <CarritoPanel />
        </div>
      </div>
      <BarraCarritoMovil />
    </>
  );
}
