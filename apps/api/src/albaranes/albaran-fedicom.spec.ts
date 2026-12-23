import { describe, expect, it } from 'vitest';
import type { LineaAlbaranCompletaSage } from '../sage/sage.port.js';
import { aAlbaranFedicom, ficheroDeRuta, tipoImpuesto } from './albaran-fedicom.js';

const linea = (o: Partial<LineaAlbaranCompletaSage>): LineaAlbaranCompletaSage => ({
  orden: 5,
  codigoArticulo: '723358',
  descripcion: 'ARTICULO',
  unidades: 4,
  unidadesRegalo: 0,
  precio: 4.59,
  pvp: 6.5,
  importeBruto: 18.36,
  importeNeto: 18.36,
  baseIva: 18.36,
  porcentajeIva: 4,
  cuotaIva: 0.7344,
  porcentajeRecargo: 0.5,
  cuotaRecargo: 0.0918,
  lote: 'BT1D4W3',
  codigoAlmacen: '001',
  numeroPedido: 'Conc/12656',
  rutaPedido: null,
  ...o,
});

describe('albarán de Sage → FEDICOM', () => {
  it('tipo de IVA según el porcentaje', () => {
    expect([21, 10, 4, 0].map(tipoImpuesto)).toEqual(['IVA-GENERAL', 'IVA-REDUCIDO', 'IVA-SUPERREDUCIDO', 'IVA-CERO']);
  });

  it('fichero al final de la Ruta de Sage', () => {
    expect(ficheroDeRuta('\\\\wmslarokifarm\\Conc_files\\HISTORICO\\0002_231226_004734_046.ped')).toBe('0002_231226_004734_046.ped');
    expect(ficheroDeRuta(null)).toBeNull();
  });

  it('líneas, lote, impuestos y totales', () => {
    const a = aAlbaranFedicom(
      '430000001',
      {
        numeroAlbaran: 'Conc/12501',
        fechaAlbaran: '23/12/2026',
        numeroFactura: null,
        fechaFactura: null,
        lineas: [linea({}), linea({ orden: 10, codigoArticulo: '111111', lote: null, unidades: 1, precio: 10, pvp: 15, importeBruto: 10, importeNeto: 10, baseIva: 10, porcentajeIva: 21, cuotaIva: 2.1, porcentajeRecargo: 5.2, cuotaRecargo: 0.52 })],
      },
      new Map(),
    );
    expect(a.lineas[0]).toMatchObject({
      orden: 5,
      codigoArticulo: '723358',
      lotes: [{ lote: 'BT1D4W3' }],
      cantidadServida: 4,
      precioPvp: 6.5,
      precioAlbaran: 4.59,
      precioNeto: 4.59,
      importeLineaNeto: 18.36,
      pedido: { numeroPedido: 'Conc/12656' },
      impuesto: { tipo: 'IVA-SUPERREDUCIDO', base: 18.36, porcentaje: 4, importe: 0.73, porcentajeRecargo: 0.5, importeRecargo: 0.09 },
    });
    expect(a.lineas[1].lotes).toBeUndefined();
    expect(a.totales).toMatchObject({ lineas: 2, lineasServidas: 2, cantidadServida: 5, precioPvp: 41, precioNeto: 28.36, precioAlbaran: 31.8 });
    expect(a.impuestos.map((i) => i.tipo)).toEqual(['IVA-SUPERREDUCIDO', 'IVA-GENERAL']);
    expect(a.pedidos).toEqual([{ numeroPedido: 'Conc/12656' }]);
    expect(a.numeroFactura).toBeUndefined();
  });

  it('si la línea sale de un .ped nuestro, lleva el pedido LK y el de Farmatic', () => {
    const a = aAlbaranFedicom(
      '430000001',
      { numeroAlbaran: 'Conc/1', fechaAlbaran: '23/12/2026', numeroFactura: 'FA/7', fechaFactura: '31/12/2026', lineas: [linea({ rutaPedido: '\\\\srv\\x\\HISTORICO\\0002_231226_100000_000.ped' })] },
      new Map([['0002_231226_100000_000.ped', { numeroPedido: 'LK202612230001', numeroPedidoOrigen: 'F123' }]]),
    );
    expect(a.lineas[0].pedido).toEqual({ numeroPedido: 'LK202612230001', numeroPedidoOrigen: 'F123' });
    expect(a).toMatchObject({ numeroFactura: 'FA/7', fechaFactura: '31/12/2026' });
  });
});
