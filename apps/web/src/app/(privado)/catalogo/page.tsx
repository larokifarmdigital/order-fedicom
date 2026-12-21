import { SoloFarmacia } from '@/features/auth';
import { CatalogoView } from '@/features/catalogo';

export const metadata = { title: 'Nuevo pedido · Larokifarm' };

export default function CatalogoPage() {
  return (
    <SoloFarmacia>
      <CatalogoView />
    </SoloFarmacia>
  );
}
