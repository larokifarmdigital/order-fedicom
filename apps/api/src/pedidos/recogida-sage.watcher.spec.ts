import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirSqlite, migrar, type Db } from '../db/conexion.js';
import { FicheroPedidoPedWriter } from './fichero-pedido.writer.js';
import { PedidosSqlRepository, type EstadoPedido } from './pedidos.repository.js';
import { MARGEN_ENVIANDO_MS, RecogidaSageWatcher } from './recogida-sage.watcher.js';

describe('RecogidaSageWatcher', () => {
  let db: Db;
  let repo: PedidosSqlRepository;
  let raiz: string;
  let carpeta: string;
  let historico: string;
  let vigilante: RecogidaSageWatcher;
  const creado = new Date('2026-11-25T09:00:00.000Z');

  async function crearPedido(numero: string, estado: EstadoPedido) {
    await repo.crear({
      numeroPedido: numero,
      codigoCliente: '430000001',
      usuario: 'laguna',
      numeroPedidoOrigen: numero.slice(-6),
      fechaPedido: creado.toISOString(),
      estado,
      fichero: `PED_${numero}.txt`,
      lineas: [{ orden: 1, codigoArticulo: '650001', cantidad: 1, cantidadFalta: 0 }],
    });
  }
  const estado = async (numero: string) => (await repo.buscar(numero))?.estado;
  const dejarEn = (dir: string, numero: string) => writeFile(join(dir, `PED_${numero}.txt`), '{}');

  beforeEach(async () => {
    db = abrirSqlite(':memory:');
    await migrar(db);
    repo = new PedidosSqlRepository(db);
    raiz = await mkdtemp(join(tmpdir(), 'lk-vigilante-'));
    carpeta = join(raiz, 'Fedicomv3');
    historico = join(carpeta, 'Historico');
    await mkdir(historico, { recursive: true });
    vigilante = new RecogidaSageWatcher(
      repo,
      new FicheroPedidoPedWriter({ prefijo: '0002', dir: carpeta, historicoDir: historico, tiempoLimiteMs: 2000 }),
    );
  });

  afterEach(async () => {
    await db.destroy();
    await rm(raiz, { recursive: true, force: true });
  });

  it('fichero en Historico → RECOGIDO', async () => {
    await crearPedido('LK202611250001', 'EN_CARPETA');
    await dejarEn(historico, 'LK202611250001');
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('RECOGIDO');
  });

  it('fichero aún en la carpeta → sigue EN_CARPETA; un ENVIANDO pasa a EN_CARPETA', async () => {
    await crearPedido('LK202611250001', 'EN_CARPETA');
    await crearPedido('LK202611250002', 'ENVIANDO');
    await dejarEn(carpeta, 'LK202611250001');
    await dejarEn(carpeta, 'LK202611250002');
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('EN_CARPETA');
    expect(await estado('LK202611250002')).toBe('EN_CARPETA');
  });

  it('fichero desaparecido sin pasar por Historico → REVISAR', async () => {
    await crearPedido('LK202611250001', 'EN_CARPETA');
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('REVISAR');
  });

  it('ENVIANDO sin fichero: espera el margen antes de marcar REVISAR', async () => {
    await crearPedido('LK202611250001', 'ENVIANDO');
    await vigilante.comprobar(new Date(creado.getTime() + 60_000));
    expect(await estado('LK202611250001')).toBe('ENVIANDO');
    await vigilante.comprobar(new Date(creado.getTime() + MARGEN_ENVIANDO_MS + 1));
    expect(await estado('LK202611250001')).toBe('REVISAR');
  });

  it('REVISAR que aparece más tarde en Historico → RECOGIDO', async () => {
    await crearPedido('LK202611250001', 'REVISAR');
    await dejarEn(historico, 'LK202611250001');
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('RECOGIDO');
  });

  it('si la carpeta de red no responde, no cambia nada', async () => {
    await crearPedido('LK202611250001', 'EN_CARPETA');
    await rm(carpeta, { recursive: true, force: true });
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('EN_CARPETA');
  });

  it('REVISAR cuyo fichero aparece en la carpeta → EN_CARPETA (vuelve a reservar stock)', async () => {
    await crearPedido('LK202611250001', 'REVISAR');
    await dejarEn(carpeta, 'LK202611250001');
    await vigilante.comprobar(creado);
    expect(await estado('LK202611250001')).toBe('EN_CARPETA');
  });

  it('sin histórico configurado, un ENVIANDO reciente no se da por RECOGIDO', async () => {
    const sinHistorico = new RecogidaSageWatcher(
      repo,
      new FicheroPedidoPedWriter({ prefijo: '0002', dir: carpeta, historicoDir: '', tiempoLimiteMs: 2000 }),
    );
    await crearPedido('LK202611250001', 'ENVIANDO');
    await sinHistorico.comprobar(new Date(creado.getTime() + 60_000));
    expect(await estado('LK202611250001')).toBe('ENVIANDO');
    await sinHistorico.comprobar(new Date(creado.getTime() + MARGEN_ENVIANDO_MS + 1));
    expect(await estado('LK202611250001')).toBe('RECOGIDO');
  });

  it('un pedido que da error no bloquea a los demás', async () => {
    await crearPedido('LK202611250001', 'EN_CARPETA');
    await crearPedido('LK202611250002', 'EN_CARPETA');
    await dejarEn(historico, 'LK202611250002');
    vi.spyOn(repo, 'actualizarEstado').mockRejectedValueOnce(new Error('BD ocupada'));
    await vigilante.comprobar(creado);
    // El primero falla al guardar; el segundo se procesa igual.
    expect(await estado('LK202611250002')).toBe('RECOGIDO');
  });
});
