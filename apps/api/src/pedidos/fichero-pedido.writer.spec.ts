import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FicheroPedidoCsvWriter } from './fichero-pedido.writer.js';
import type { PedidoGuardado } from './pedidos.repository.js';

const pedido: PedidoGuardado = {
  numeroPedido: 'LK202611250001',
  codigoCliente: '430000001',
  usuario: 'laguna',
  numeroPedidoOrigen: 'O1',
  fechaPedido: '2026-11-25T09:00:00.000Z',
  estado: 'ENVIANDO',
  fichero: 'PED_LK202611250001.csv',
  observaciones: 'Entregar;\nantes de las 12',
  lineas: [
    { orden: 1, codigoArticulo: 'A', cantidad: 5, cantidadFalta: 2 },
    { orden: 2, codigoArticulo: 'B', cantidad: 1, cantidadFalta: 1 },
  ],
};

describe('FicheroPedidoCsvWriter (formato v1)', () => {
  let raiz: string;

  beforeEach(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'lk-writer-'));
  });
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true });
  });

  it('deja solo el fichero final (sin .tmp) y con las unidades servidas', async () => {
    const dir = join(raiz, 'Fedicomv3');
    await new FicheroPedidoCsvWriter({ dir, historicoDir: '', tiempoLimiteMs: 2000 }).escribir(pedido);

    expect(await readdir(dir)).toEqual(['PED_LK202611250001.csv']);
    const contenido = await readFile(join(dir, 'PED_LK202611250001.csv'), 'utf8');
    // Formato v1 (docs/formato-fichero-pedido.md): la línea B (todo falta) no se escribe.
    expect(contenido).toBe(
      'numeroPedido;codigoCliente;numeroPedidoOrigen;fechaPedido;linea;codigoArticulo;cantidad;observaciones\r\n' +
        // Hora de Madrid; el ";" y el salto de línea de las observaciones se cambian por un espacio.
        'LK202611250001;430000001;O1;25/11/2026 10:00:00;1;A;3;Entregar antes de las 12\r\n',
    );
  });

  it('si no se puede escribir, lanza el error y no deja .tmp', async () => {
    // "dir" es un fichero, no una carpeta: mkdir/writeFile fallan.
    const dir = join(raiz, 'no-es-carpeta');
    await writeFile(dir, 'x');
    await expect(
      new FicheroPedidoCsvWriter({ dir, historicoDir: '', tiempoLimiteMs: 2000 }).escribir(pedido),
    ).rejects.toThrow();
    expect(await readdir(raiz)).toEqual(['no-es-carpeta']);
  });

  it('ubicar: carpeta / historico / desaparecido, y lanza si la carpeta no existe', async () => {
    const dir = join(raiz, 'Fedicomv3');
    const historicoDir = join(dir, 'Historico');
    const w = new FicheroPedidoCsvWriter({ dir, historicoDir, tiempoLimiteMs: 2000 });

    await expect(w.ubicar('PED_X.csv')).rejects.toThrow();
    await w.escribir(pedido);
    await rm(join(dir, 'PED_LK202611250001.csv'));
    await writeFile(join(dir, 'PED_EN_CARPETA.csv'), '{}');
    await mkdir(historicoDir);
    await writeFile(join(historicoDir, 'PED_RECOGIDO.csv'), '{}');

    expect(await w.ubicar('PED_EN_CARPETA.csv')).toBe('carpeta');
    expect(await w.ubicar('PED_RECOGIDO.csv')).toBe('historico');
    expect(await w.ubicar('PED_LK202611250001.csv')).toBe('desaparecido');
  });
});
