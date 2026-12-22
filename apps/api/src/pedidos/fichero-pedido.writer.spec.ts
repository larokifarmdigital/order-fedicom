import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { contenidoFichero, FicheroPedidoPedWriter } from './fichero-pedido.writer.js';
import type { PedidoGuardado } from './pedidos.repository.js';

const pedido: PedidoGuardado = {
  numeroPedido: 'LK202611250009',
  codigoCliente: '430000001',
  usuario: 'laguna',
  numeroPedidoOrigen: 'O1',
  fechaPedido: '2026-11-25T09:00:00.000Z',
  estado: 'ENVIANDO',
  fichero: '0002_251126_100000_008.ped',
  observaciones: 'No van en el .ped',
  lineas: [
    { orden: 1, codigoArticulo: '206487', cantidad: 5, cantidadFalta: 3 },
    { orden: 2, codigoArticulo: '001275', cantidad: 4, cantidadFalta: 0 },
    { orden: 3, codigoArticulo: '173384', cantidad: 1, cantidadFalta: 1 },
  ],
};

const opciones = (dir: string, historicoDir = '') => ({ prefijo: '0002', dir, historicoDir, tiempoLimiteMs: 2000 });

describe('FicheroPedidoPedWriter (formato .ped de Sage)', () => {
  let raiz: string;

  beforeEach(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'lk-writer-'));
  });
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true });
  });

  it('nombre: <prefijo>_ddmmaa_hhmmss_NNN.ped, con NNN empezando en 000 cada día', () => {
    const w = new FicheroPedidoPedWriter(opciones(raiz));
    const fecha = new Date(2026, 11, 22, 8, 16, 51);
    expect(w.nombreFichero('LK202612220001', fecha)).toBe('0002_221226_081651_000.ped');
    expect(w.nombreFichero('LK202612220009', fecha)).toBe('0002_221226_081651_008.ped');
    expect(() => new FicheroPedidoPedWriter({ ...opciones(raiz), prefijo: 'LK' })).toThrow();
  });

  it('contenido: cliente(9) + artículo(6) + pedidas(3) + falta(3), CRLF, también las líneas todo en falta', () => {
    expect(contenidoFichero(pedido)).toBe('430000001206487005003\r\n430000001001275004000\r\n430000001173384001001\r\n');
  });

  it('artículo que no existe (todo en falta) no se escribe; uno servido que no cabe en el formato es un error', () => {
    const conDesconocido = { ...pedido, lineas: [...pedido.lineas, { orden: 4, codigoArticulo: 'X', cantidad: 2, cantidadFalta: 2 }] };
    expect(contenidoFichero(conDesconocido).split('\r\n')).toHaveLength(4);
    expect(() => contenidoFichero({ ...pedido, lineas: [{ orden: 1, codigoArticulo: 'GASTOS', cantidad: 1, cantidadFalta: 0 }] })).toThrow();
    expect(() => contenidoFichero({ ...pedido, lineas: [{ orden: 1, codigoArticulo: '206487', cantidad: 1000, cantidadFalta: 0 }] })).toThrow();
  });

  it('deja solo el fichero final (sin .tmp) con el nombre guardado en el pedido', async () => {
    const dir = join(raiz, 'Orders');
    await new FicheroPedidoPedWriter(opciones(dir)).escribir(pedido);
    expect(await readdir(dir)).toEqual(['0002_251126_100000_008.ped']);
    expect(await readFile(join(dir, '0002_251126_100000_008.ped'), 'utf8')).toBe(contenidoFichero(pedido));
  });

  it('si no se puede escribir, lanza el error y no deja .tmp', async () => {
    // "dir" es un fichero, no una carpeta: mkdir/writeFile fallan.
    const dir = join(raiz, 'no-es-carpeta');
    await writeFile(dir, 'x');
    await expect(new FicheroPedidoPedWriter(opciones(dir)).escribir(pedido)).rejects.toThrow();
    expect(await readdir(raiz)).toEqual(['no-es-carpeta']);
  });

  it('ubicar: carpeta / historico / desaparecido, y lanza si la carpeta no existe', async () => {
    const dir = join(raiz, 'Orders');
    const historicoDir = join(dir, 'History');
    const w = new FicheroPedidoPedWriter(opciones(dir, historicoDir));

    await expect(w.ubicar('X.ped')).rejects.toThrow();
    await w.escribir(pedido);
    await rm(join(dir, pedido.fichero!));
    await writeFile(join(dir, 'EN_CARPETA.ped'), '');
    await mkdir(historicoDir);
    await writeFile(join(historicoDir, 'RECOGIDO.ped'), '');

    expect(await w.ubicar('EN_CARPETA.ped')).toBe('carpeta');
    expect(await w.ubicar('RECOGIDO.ped')).toBe('historico');
    expect(await w.ubicar(pedido.fichero!)).toBe('desaparecido');
  });
});
