import type { Albaran, Impuesto, LineaAlbaran, PedidoAlbaran, TipoImpuesto } from '@larokifarm/fedicom';
import type { AlbaranCompletoSage, LineaAlbaranCompletaSage } from '../sage/sage.port.js';

/**
 * Albarán de Sage → objeto <Albaran> de FEDICOM (7.12). Función pura, sin BD ni Sage.
 *
 *  - Precios unitarios: precioPvf y precioAlbaran = Precio de Sage; precioNeto = ImporteNeto / unidades (sin impuestos).
 *  - precioPvp = PVP ACTUAL del artículo (Sage no guarda el del día del albarán).
 *  - Impuesto: el IVA y el recargo de equivalencia de la línea; el tipo FEDICOM sale del porcentaje (anexo 8.5).
 *  - Lote = Partida. Sage no guarda la caducidad en el albarán, así que no se envía.
 *  - Pedido: si la línea sale de un .ped nuestro, el número LK y el de Farmatic; si no, el pedido de Sage (Conc/…).
 *  - codigoArticulo: el CN6 de Sage (FEDICOM admite CN6, CN7 o EAN13 en albaranes).
 */

/** Pedido nuestro al que corresponde un fichero .ped. */
export interface PedidoDelFichero {
  numeroPedido: string;
  numeroPedidoOrigen: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** 21 → general, 10 → reducido, 4 (o 5) → superreducido, 0 → sin IVA. */
export function tipoImpuesto(porcentaje: number): TipoImpuesto {
  if (porcentaje <= 0) return 'IVA-CERO';
  if (porcentaje <= 5) return 'IVA-SUPERREDUCIDO';
  if (porcentaje <= 10) return 'IVA-REDUCIDO';
  return 'IVA-GENERAL';
}

/** Nombre del fichero al final de CabeceraPedidoCliente.Ruta (`\\servidor\carpeta\HISTORICO\0002_….ped`). */
export function ficheroDeRuta(ruta: string | null): string | null {
  const nombre = ruta?.split(/[\\/]/).pop()?.trim();
  return nombre || null;
}

function pedidoDeLinea(l: LineaAlbaranCompletaSage, pedidos: Map<string, PedidoDelFichero>): PedidoAlbaran | undefined {
  const nuestro = pedidos.get(ficheroDeRuta(l.rutaPedido) ?? '');
  if (nuestro) return { numeroPedido: nuestro.numeroPedido, numeroPedidoOrigen: nuestro.numeroPedidoOrigen };
  return l.numeroPedido ? { numeroPedido: l.numeroPedido } : undefined;
}

function aLinea(l: LineaAlbaranCompletaSage, pedidos: Map<string, PedidoDelFichero>): LineaAlbaran {
  const pedido = pedidoDeLinea(l, pedidos);
  return {
    orden: l.orden,
    codigoArticulo: l.codigoArticulo,
    descripcionArticulo: l.descripcion || undefined,
    ...(pedido && { pedido }),
    ...(l.lote && { lotes: [{ lote: l.lote }] }),
    cantidadServida: l.unidades,
    ...(l.unidadesRegalo > 0 && { cantidadBonificada: l.unidadesRegalo }),
    ...(l.pvp !== null && { precioPvp: l.pvp }),
    precioPvf: l.precio,
    precioAlbaran: l.precio,
    precioNeto: l.unidades ? r4(l.importeNeto / l.unidades) : 0,
    importeLineaBruto: r2(l.importeBruto),
    importeLineaNeto: r2(l.importeNeto),
    impuesto: {
      tipo: tipoImpuesto(l.porcentajeIva),
      base: r2(l.baseIva),
      porcentaje: l.porcentajeIva,
      importe: r2(l.cuotaIva),
      porcentajeRecargo: l.porcentajeRecargo,
      importeRecargo: r2(l.cuotaRecargo),
    },
  };
}

/** Suma los impuestos por tipo y porcentaje. */
function totalImpuestos(lineas: LineaAlbaranCompletaSage[]): Impuesto[] {
  const grupos = new Map<string, Impuesto>();
  for (const l of lineas) {
    const clave = `${l.porcentajeIva}|${l.porcentajeRecargo}`;
    const g = grupos.get(clave) ?? { tipo: tipoImpuesto(l.porcentajeIva), base: 0, porcentaje: l.porcentajeIva, importe: 0, porcentajeRecargo: l.porcentajeRecargo, importeRecargo: 0 };
    g.base += l.baseIva;
    g.importe += l.cuotaIva;
    g.importeRecargo = (g.importeRecargo ?? 0) + l.cuotaRecargo;
    grupos.set(clave, g);
  }
  return [...grupos.values()]
    .sort((a, b) => a.porcentaje - b.porcentaje)
    .map((g) => ({ ...g, base: r2(g.base), importe: r2(g.importe), importeRecargo: r2(g.importeRecargo ?? 0) }));
}

export function aAlbaranFedicom(codigoCliente: string, a: AlbaranCompletoSage, pedidos: Map<string, PedidoDelFichero>): Albaran {
  const lineas = a.lineas.map((l) => aLinea(l, pedidos));
  const impuestos = totalImpuestos(a.lineas);
  const suma = (f: (l: LineaAlbaranCompletaSage) => number) => a.lineas.reduce((s, l) => s + f(l), 0);
  const conPvp = a.lineas.every((l) => l.pvp !== null);
  const bonificadas = a.lineas.filter((l) => l.unidadesRegalo > 0).length;

  const pedidosCabecera = new Map<string, PedidoAlbaran>();
  for (const l of lineas) if (l.pedido?.numeroPedido) pedidosCabecera.set(l.pedido.numeroPedido, l.pedido);

  return {
    codigoCliente,
    numeroAlbaran: a.numeroAlbaran,
    fechaAlbaran: a.fechaAlbaran,
    ...(a.numeroFactura && { numeroFactura: a.numeroFactura }),
    ...(a.numeroFactura && a.fechaFactura && { fechaFactura: a.fechaFactura }),
    ...(a.lineas[0]?.codigoAlmacen && { codigoAlmacen: a.lineas[0].codigoAlmacen }),
    ...(pedidosCabecera.size && { pedidos: [...pedidosCabecera.values()] }),
    lineas,
    totales: {
      lineas: lineas.length,
      lineasServidas: lineas.filter((l) => l.cantidadServida > 0).length,
      ...(bonificadas && { lineasBonificadas: bonificadas, cantidadBonificada: suma((l) => l.unidadesRegalo) }),
      cantidadServida: suma((l) => l.unidades),
      ...(conPvp && { precioPvp: r2(suma((l) => (l.pvp ?? 0) * l.unidades)) }),
      precioPvf: r2(suma((l) => l.importeBruto)),
      precioNeto: r2(suma((l) => l.importeNeto)),
      // Importe total del albarán: neto + IVA + recargo, con los impuestos redondeados por tipo (como Sage).
      precioAlbaran: r2(suma((l) => l.importeNeto) + impuestos.reduce((s, i) => s + i.importe + (i.importeRecargo ?? 0), 0)),
      impuestos,
    },
    impuestos,
  };
}
