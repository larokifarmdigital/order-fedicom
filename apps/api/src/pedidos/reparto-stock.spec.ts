import { describe, expect, it } from 'vitest';
import type { ArticuloSage } from '../sage/sage.port.js';
import { repartirStock, servidasDe } from './reparto-stock.js';

const articulo = (codigo: string, stock: number): [string, ArticuloSage] => [
  codigo,
  { codigoArticulo: codigo, descripcion: `Artículo ${codigo}`, familia: null, precioVenta: 2, pvp: 3, stockDisponible: stock },
];

describe('repartirStock (cuánto se sirve de cada línea)', () => {
  it('con stock de sobra se sirve todo', () => {
    const [l] = repartirStock([{ codigoArticulo: 'A', cantidad: 3 }], new Map([articulo('A', 10)]), new Map());
    expect(servidasDe(l)).toBe(3);
    expect(l.incidencias).toBeUndefined();
  });

  it('lo enviado y aún no importado por Sage se resta del stock', () => {
    // Sage dice 5, pero hay 4 en pedidos que Sage aún no ha importado → quedan 1.
    const [l] = repartirStock([{ codigoArticulo: 'A', cantidad: 3 }], new Map([articulo('A', 5)]), new Map([['A', 4]]));
    expect(servidasDe(l)).toBe(1);
    expect(l.cantidadFalta).toBe(2);
    expect(l.incidencias?.[0].codigo).toBe('LIN-PED-WARN-001');
  });

  it('el mismo artículo en dos líneas: la segunda recibe solo lo que dejó la primera', () => {
    const lineas = repartirStock(
      [
        { codigoArticulo: 'A', cantidad: 2 },
        { codigoArticulo: 'A', cantidad: 2 },
      ],
      new Map([articulo('A', 3)]),
      new Map(),
    );
    expect(lineas.map(servidasDe)).toEqual([2, 1]);
  });

  it('artículo que no existe en Sage: todo falta con LIN-PED-WARN-004', () => {
    const [l] = repartirStock([{ codigoArticulo: 'Z', cantidad: 1 }], new Map(), new Map());
    expect(l.cantidadFalta).toBe(1);
    expect(l.incidencias?.[0].codigo).toBe('LIN-PED-WARN-004');
  });

  it('stock negativo en Sage cuenta como 0', () => {
    const [l] = repartirStock([{ codigoArticulo: 'A', cantidad: 1 }], new Map([articulo('A', -4)]), new Map());
    expect(servidasDe(l)).toBe(0);
  });
});
