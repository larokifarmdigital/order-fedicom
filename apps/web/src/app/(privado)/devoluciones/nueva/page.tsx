import { SoloFarmacia } from '@/features/auth';
import { NuevaDevolucionView } from '@/features/devoluciones';

export const metadata = { title: 'Nueva devolución · Larokifarm' };

export default function NuevaDevolucionPage() {
  return (
    <SoloFarmacia>
      <NuevaDevolucionView />
    </SoloFarmacia>
  );
}
