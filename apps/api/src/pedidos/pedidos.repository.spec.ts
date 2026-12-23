import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { abrirSqlite, migrar, type Db } from '../db/conexion.js';
import { PedidosSqlRepository, type EstadoPedido, type PedidoGuardado } from './pedidos.repository.js';

function pedido(numeroPedido: string, estado: EstadoPedido, extra: Partial<PedidoGuardado> = {}): PedidoGuardado {
  return {
    numeroPedido,
    codigoCliente: '430000001',
    usuario: 'laguna',
    numeroPedidoOrigen: numeroPedido.slice(-6),
    fechaPedido: '2026-11-25T09:00:00.000Z',
    estado,
    fichero: `PED_${numeroPedido}.txt`,
    lineas: [{ orden: 1, codigoArticulo: 'A', cantidad: 5, cantidadFalta: 1 }],
    ...extra,
  };
}

describe('PedidosSqlRepository', () => {
  let db: Db;
  let repo: PedidosSqlRepository;

  beforeEach(async () => {
    db = abrirSqlite(':memory:');
    await migrar(db);
    repo = new PedidosSqlRepository(db);
  });

  afterEach(async () => {
    await db.destroy();
  });

  it('numera los pedidos por día: LKyyyymmdd0001, 0002…', async () => {
    const dia = new Date(2026, 10, 25, 10, 0);
    expect(await repo.siguienteNumero(dia)).toBe('LK202611250001');
    await repo.crear(pedido('LK202611250001', 'EN_CARPETA'));
    expect(await repo.siguienteNumero(dia)).toBe('LK202611250002');
    expect(await repo.siguienteNumero(new Date(2026, 10, 26))).toBe('LK202611260001');
  });

  it('guarda y recupera el pedido con sus líneas e incidencias', async () => {
    const original = pedido('LK202611250001', 'EN_CARPETA', {
      observaciones: 'Urgente',
      lineas: [
        // Farmatic manda CN7; en Sage es el CN6.
        { orden: 1, codigoArticulo: '1417132', codigoSage: '141713', descripcionArticulo: 'Ibuprofeno', cantidad: 2, cantidadFalta: 0, precio: 1.25 },
        {
          orden: 2,
          codigoArticulo: 'B',
          cantidad: 3,
          cantidadFalta: 3,
          incidencias: [{ codigo: 'LIN-PED-WARN-001', descripcion: 'No hay existencias' }],
        },
      ],
    });
    await repo.crear(original);
    expect(await repo.unidadesPendientes(['141713', '1417132'])).toEqual(new Map([['141713', 2]]));

    const leido = await repo.buscar('LK202611250001');
    expect(leido?.observaciones).toBe('Urgente');
    expect(leido?.lineas).toEqual([
      { orden: 1, codigoArticulo: '1417132', codigoSage: '141713', descripcionArticulo: 'Ibuprofeno', cantidad: 2, cantidadFalta: 0, precio: 1.25 },
      {
        orden: 2,
        codigoArticulo: 'B',
        codigoSage: 'B',
        cantidad: 3,
        cantidadFalta: 3,
        incidencias: [{ codigo: 'LIN-PED-WARN-001', descripcion: 'No hay existencias' }],
      },
    ]);
  });

  it('la BD rechaza dos pedidos con el mismo numeroPedidoOrigen de la misma farmacia', async () => {
    await repo.crear(pedido('LK202611250001', 'EN_CARPETA', { numeroPedidoOrigen: 'X1' }));
    await expect(repo.crear(pedido('LK202611250002', 'EN_CARPETA', { numeroPedidoOrigen: 'X1' }))).rejects.toThrow(/UNIQUE/);
  });

  it('unidades pendientes: solo cuenta ENVIANDO y EN_CARPETA, y solo lo servido', async () => {
    await repo.crear(pedido('LK202611250001', 'ENVIANDO'));
    await repo.crear(pedido('LK202611250002', 'EN_CARPETA'));
    await repo.crear(pedido('LK202611250003', 'RECOGIDO'));
    await repo.crear(pedido('LK202611250004', 'REVISAR'));

    const pendientes = await repo.unidadesPendientes(['A', 'Z']);
    expect(pendientes.get('A')).toBe(8); // (5 − 1) × 2
    expect(pendientes.has('Z')).toBe(false);
  });

  it('cada farmacia solo ve sus pedidos, del más reciente al más antiguo', async () => {
    await repo.crear(pedido('LK202611250001', 'EN_CARPETA'));
    await repo.crear(pedido('LK202611250002', 'EN_CARPETA', { codigoCliente: '430000002' }));
    await repo.crear(pedido('LK202611250003', 'EN_CARPETA'));

    const lista = await repo.listarPorCliente('430000001', 10);
    expect(lista.map((p) => p.numeroPedido)).toEqual(['LK202611250003', 'LK202611250001']);
  });

  it('eliminar borra también las líneas', async () => {
    await repo.crear(pedido('LK202611250001', 'ENVIANDO'));
    await repo.eliminar('LK202611250001');
    expect(await repo.buscar('LK202611250001')).toBeNull();
    expect(await db.selectFrom('pedido_lineas').selectAll().execute()).toEqual([]);
  });
});
