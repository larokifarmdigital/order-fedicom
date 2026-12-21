import { describe, expect, it } from 'vitest';
import { sinColumnasPrivadas } from './columnas-privadas.js';

describe('sinColumnasPrivadas (nunca salen costes ni márgenes)', () => {
  it('quita costes, márgenes, saldos y proveedor; deja el resto y convierte fechas', () => {
    const { datos, ocultas } = sinColumnasPrivadas({
      NumeroAlbaran: 12360,
      FechaAlbaran: new Date('2026-12-18T00:00:00Z'),
      PrecioVenta: 10,
      PrecioCompra: 6,
      PrecioMedio: 6.2,
      PrecioCoste: 6.1,
      MargenD: 0.4,
      ValorSaldo: 100,
      CodigoProveedor: 'P1',
    });
    expect(datos).toEqual({ NumeroAlbaran: 12360, FechaAlbaran: '2026-12-18T00:00:00.000Z', PrecioVenta: 10 });
    expect(ocultas).toBe(6);
  });
});
