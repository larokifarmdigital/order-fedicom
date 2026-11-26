import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FicheroPedidoJsonProvisionalWriter } from './fichero-pedido.writer.js';
import type { PedidoGuardado } from './pedidos.repository.js';

const pedido: PedidoGuardado = {
  numeroPedido: 'LK202611250001',
  codigoCliente: '430000001',
  usuario: 'laguna',
  numeroPedidoOrigen: 'O1',
  fechaPedido: '2026-11-25T09:00:00.000Z',
  estado: 'ENVIANDO',
  fichero: 'PED_LK202611250001.json',
  lineas: [
    { orden: 1, codigoArticulo: 'A', cantidad: 5, cantidadFalta: 2 },
    { orden: 2, codigoArticulo: 'B', cantidad: 1, cantidadFalta: 1 },
  ],
};

describe('FicheroPedidoJsonProvisionalWriter', () => {
  let raiz: string;

  beforeEach(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'lk-writer-'));
  });
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true });
  });

  it('deja solo el fichero final (sin .tmp) y con las unidades servidas', async () => {
    const dir = join(raiz, 'Fedicomv3');
    await new FicheroPedidoJsonProvisionalWriter({ dir, historicoDir: '', tiempoLimiteMs: 2000 }).escribir(pedido);

    expect(await readdir(dir)).toEqual(['PED_LK202611250001.json']);
    const contenido = JSON.parse(await readFile(join(dir, 'PED_LK202611250001.json'), 'utf8')) as { lineas: unknown[] };
    expect(contenido.lineas).toEqual([{ codigoArticulo: 'A', cantidad: 3 }]);
  });

  it('si no se puede escribir, lanza el error y no deja .tmp', async () => {
    // "dir" es un fichero, no una carpeta: mkdir/writeFile fallan.
    const dir = join(raiz, 'no-es-carpeta');
    await writeFile(dir, 'x');
    await expect(
      new FicheroPedidoJsonProvisionalWriter({ dir, historicoDir: '', tiempoLimiteMs: 2000 }).escribir(pedido),
    ).rejects.toThrow();
    expect(await readdir(raiz)).toEqual(['no-es-carpeta']);
  });

  it('ubicar: carpeta / historico / desaparecido, y lanza si la carpeta no existe', async () => {
    const dir = join(raiz, 'Fedicomv3');
    const historicoDir = join(dir, 'Historico');
    const w = new FicheroPedidoJsonProvisionalWriter({ dir, historicoDir, tiempoLimiteMs: 2000 });

    await expect(w.ubicar('PED_X.json')).rejects.toThrow();
    await w.escribir(pedido);
    await rm(join(dir, 'PED_LK202611250001.json'));
    await writeFile(join(dir, 'PED_EN_CARPETA.json'), '{}');
    await mkdir(historicoDir);
    await writeFile(join(historicoDir, 'PED_RECOGIDO.json'), '{}');

    expect(await w.ubicar('PED_EN_CARPETA.json')).toBe('carpeta');
    expect(await w.ubicar('PED_RECOGIDO.json')).toBe('historico');
    expect(await w.ubicar('PED_LK202611250001.json')).toBe('desaparecido');
  });
});
