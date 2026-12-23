import { HttpException } from '@nestjs/common';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SesionToken } from '../auth/auth.service.js';
import { TiempoAgotadoError } from '../common/tiempo-limite.js';
import { abrirSqlite, migrar, type Db } from '../db/conexion.js';
import type { SagePort } from '../sage/sage.port.js';
import { FicheroPedidoPedWriter } from './fichero-pedido.writer.js';
import { PedidosSqlRepository } from './pedidos.repository.js';
import { PedidosService } from './pedidos.service.js';
import type { UsuariosRepository } from '../auth/usuarios.repository.js';

const laguna: SesionToken = { sub: 'laguna', codigoCliente: '430000001', nombre: 'Laguna', rol: 'farmacia' };

function sageFalso(stock: Record<string, number>): SagePort {
  return {
    buscarArticulos: async () => [],
    codigosPorEan: async () => new Map(),
    articulosPorCodigo: async (codigos) =>
      new Map(
        codigos
          .filter((c) => c in stock)
          .map((c) => [
            c,
            { codigoArticulo: c, descripcion: `Artículo ${c}`, familia: null, precioVenta: 2.5, pvp: 4, stockDisponible: stock[c] },
          ]),
      ),
    albaranesCliente: async () => [],
    albaran: async () => null,
    albaranEnBruto: async () => null,
    albaranesCompletos: async () => ({ total: 0, albaranes: [] }),
    comprobarConexion: async () => true,
  };
}

function entrada(numeroPedidoOrigen: string, lineas: { codigoArticulo: string; cantidad: number }[]) {
  return { codigoCliente: laguna.codigoCliente, numeroPedidoOrigen, lineas };
}

/** Captura el error FEDICOM que lanza una promesa. */
async function errorDe(promesa: Promise<unknown>): Promise<{ status: number; codigos: string[] }> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof HttpException) {
      const cuerpo = e.getResponse() as { codigo: string }[];
      return { status: e.getStatus(), codigos: cuerpo.map((c) => c.codigo) };
    }
    throw e;
  }
  throw new Error('Se esperaba un error');
}

describe('PedidosService.crear', () => {
  let db: Db;
  let repo: PedidosSqlRepository;
  let dir: string;
  let writer: FicheroPedidoPedWriter;

  const servicio = (stock: Record<string, number>) => new PedidosService(sageFalso(stock), repo, writer);
  const ficheros = async () => (await readdir(dir)).filter((f) => f.endsWith('.ped'));

  beforeEach(async () => {
    db = abrirSqlite(':memory:');
    await migrar(db);
    repo = new PedidosSqlRepository(db);
    dir = await mkdtemp(join(tmpdir(), 'lk-pedidos-'));
    await mkdir(join(dir, 'Historico'));
    writer = new FicheroPedidoPedWriter({ prefijo: '0002', dir, historicoDir: join(dir, 'Historico'), tiempoLimiteMs: 2000 });
  });

  afterEach(async () => {
    await db.destroy();
    await rm(dir, { recursive: true, force: true });
  });

  it('con stock: responde 201, escribe el fichero y queda EN_CARPETA', async () => {
    const { status, pedido } = await servicio({ '650001': 10 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 2 }]), laguna);

    expect(status).toBe(201);
    expect(pedido.lineas[0]).toMatchObject({ cantidad: 2, cantidadFalta: 0, precio: 2.5 });
    const guardado = await repo.buscar(pedido.numeroPedido!);
    expect(guardado?.fichero).toMatch(/^0002_\d{6}_\d{6}_000\.ped$/);
    expect(await ficheros()).toEqual([guardado?.fichero]);
    expect(guardado?.estado).toBe('EN_CARPETA');
  });

  it('stock insuficiente: marca la falta con LIN-PED-WARN-001 y el fichero la lleva en sus 3 últimas cifras', async () => {
    const { pedido } = await servicio({ '650001': 3 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 5 }]), laguna);

    expect(pedido.lineas[0].cantidadFalta).toBe(2);
    expect(pedido.lineas[0].incidencias?.map((i) => i.codigo)).toEqual(['LIN-PED-WARN-001']);
    const [fichero] = await ficheros();
    // Cliente + artículo + 5 pedidas + 2 en falta: Sage crea la línea con 3.
    expect(await readFile(join(dir, fichero), 'utf8')).toBe('430000001650001005002\r\n');
  });

  it('Farmatic manda CN7 o EAN13: se responde con ese código y el .ped lleva el de Sage', async () => {
    const sage = { ...sageFalso({ '650001': 10, '150113': 10 }), codigosPorEan: async () => new Map([['8412345678905', '650001']]) };
    const { pedido } = await new PedidosService(sage, repo, writer).crear(
      entrada('O1', [
        { codigoArticulo: '6500014', cantidad: 1 }, // CN7
        { codigoArticulo: '8412345678905', cantidad: 2 }, // EAN13 que Sage tiene
        { codigoArticulo: '8470001501134', cantidad: 3 }, // EAN13 847000 + CN6 + control
      ]),
      laguna,
    );

    expect(pedido.lineas.map((l) => [l.codigoArticulo, l.cantidadFalta])).toEqual([
      ['6500014', 0],
      ['8412345678905', 0],
      ['8470001501134', 0],
    ]);
    expect(pedido.lineas.some((l) => 'codigoSage' in l)).toBe(false);
    const [fichero] = await ficheros();
    expect(await readFile(join(dir, fichero), 'utf8')).toBe('430000001650001001000\r\n430000001650001002000\r\n430000001150113003000\r\n');
  });

  it('nada que servir: SIN_SERVICIO y sin fichero', async () => {
    const { status, pedido } = await servicio({}).crear(entrada('O1', [{ codigoArticulo: 'X', cantidad: 1 }]), laguna);

    expect(status).toBe(201);
    expect(pedido.lineas[0].incidencias?.map((i) => i.codigo)).toEqual(['LIN-PED-WARN-004']);
    expect(await ficheros()).toEqual([]);
    expect((await repo.buscar(pedido.numeroPedido!))?.estado).toBe('SIN_SERVICIO');
  });

  it('resta las unidades de pedidos que aún están en la carpeta', async () => {
    const s = servicio({ '650001': 5 });
    await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 3 }]), laguna);
    const { pedido } = await s.crear(entrada('O2', [{ codigoArticulo: '650001', cantidad: 3 }]), laguna);

    expect(pedido.lineas[0].cantidadFalta).toBe(1);
  });

  it('dos pedidos a la vez no se llevan la misma última unidad', async () => {
    const s = servicio({ '650001': 1 });
    const resultados = await Promise.all([
      s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna),
      s.crear(entrada('O2', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna),
    ]);

    const servidas = resultados.map((r) => r.pedido.lineas[0].cantidad - (r.pedido.lineas[0].cantidadFalta ?? 0));
    expect(servidas.sort()).toEqual([0, 1]);
  });

  it('reintento con el mismo numeroPedidoOrigen: 200 + PED-ERR-008 con el pedido original, sin segundo fichero', async () => {
    const s = servicio({ '650001': 10 });
    const original = await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 2 }]), laguna);
    const reintento = await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 7 }]), laguna);

    expect(reintento.status).toBe(200);
    expect(reintento.pedido.numeroPedido).toBe(original.pedido.numeroPedido);
    expect(reintento.pedido.lineas[0].cantidad).toBe(2);
    expect(reintento.pedido.incidencias?.map((i) => i.codigo)).toEqual(['PED-ERR-008']);
    expect(await ficheros()).toHaveLength(1);
  });

  it('se guarda ANTES de escribir: si la BD falla, no llega ningún fichero a Sage', async () => {
    vi.spyOn(repo, 'crear').mockRejectedValueOnce(new Error('BD caída'));
    const escribir = vi.spyOn(writer, 'escribir');

    await expect(servicio({ '650001': 10 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna)).rejects.toThrow('BD caída');
    expect(escribir).not.toHaveBeenCalled();
    expect(await ficheros()).toEqual([]);
  });

  it('si no se puede escribir el fichero: 503, se borra el pedido y el reintento funciona', async () => {
    vi.spyOn(writer, 'escribir').mockRejectedValueOnce(Object.assign(new Error('EACCES'), { code: 'EACCES' }));
    const s = servicio({ '650001': 10 });

    expect(await errorDe(s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna))).toEqual({
      status: 503,
      codigos: ['PED-ERR-999'],
    });
    expect(await repo.buscarPorOrigen(laguna.codigoCliente, 'O1')).toBeNull();

    const reintento = await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);
    expect(reintento.status).toBe(201);
  });

  it('si la carpeta no responde a tiempo: 202 + PED-WARN-001, queda ENVIANDO y sus unidades se reservan', async () => {
    vi.spyOn(writer, 'escribir').mockRejectedValueOnce(new TiempoAgotadoError('Escribir', 2000));
    const { status, pedido } = await servicio({ '650001': 10 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 4 }]), laguna);

    expect(status).toBe(202);
    expect(pedido.numeroPedido).toBeTruthy();
    expect(pedido.incidencias?.map((i) => i.codigo)).toEqual(['PED-WARN-001']);
    expect((await repo.buscar(pedido.numeroPedido!))?.estado).toBe('ENVIANDO');
    expect((await repo.unidadesPendientes(['650001'])).get('650001')).toBe(4);
  });

  it('si el rename falla pero el fichero SÍ quedó en la carpeta: se da por enviado (201), no se borra', async () => {
    vi.spyOn(writer, 'escribir').mockImplementationOnce(async (p) => {
      await writeFile(join(dir, p.fichero!), '{}');
      throw Object.assign(new Error('ECONNRESET'), { code: 'ECONNRESET' });
    });
    const { status, pedido } = await servicio({ '650001': 10 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);

    expect(status).toBe(201);
    expect((await repo.buscar(pedido.numeroPedido!))?.estado).toBe('EN_CARPETA');
  });

  it('si falla la escritura y no se puede comprobar la carpeta: 202 y queda ENVIANDO (nunca se borra a ciegas)', async () => {
    vi.spyOn(writer, 'escribir').mockRejectedValueOnce(new Error('EIO'));
    vi.spyOn(writer, 'ubicar').mockRejectedValueOnce(new Error('carpeta caída'));
    const { status, pedido } = await servicio({ '650001': 10 }).crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);

    expect(status).toBe(202);
    expect((await repo.buscar(pedido.numeroPedido!))?.estado).toBe('ENVIANDO');
  });

  it('reintento de un pedido aún ENVIANDO: PED-ERR-008 + PED-WARN-001', async () => {
    vi.spyOn(writer, 'escribir').mockRejectedValueOnce(new TiempoAgotadoError('Escribir', 2000));
    const s = servicio({ '650001': 10 });
    await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);
    const reintento = await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);

    expect(reintento.pedido.incidencias?.map((i) => i.codigo)).toEqual(['PED-ERR-008', 'PED-WARN-001']);
  });

  it('el mismo artículo en dos líneas comparte el stock', async () => {
    const { pedido } = await servicio({ '650001': 5 }).crear(
      entrada('O1', [
        { codigoArticulo: '650001', cantidad: 3 },
        { codigoArticulo: '650001', cantidad: 4 },
      ]),
      laguna,
    );
    expect(pedido.lineas.map((l) => l.cantidadFalta)).toEqual([0, 2]);
    expect(pedido.lineas[1].incidencias?.map((i) => i.codigo)).toEqual(['LIN-PED-WARN-001']);
  });

  it('el admin no puede hacer pedidos (AUTH-006)', async () => {
    const admin: SesionToken = { sub: 'admin', codigoCliente: 'LAROKIFARM', nombre: 'Admin', rol: 'admin' };
    const p = { ...entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), codigoCliente: 'LAROKIFARM' };
    expect(await errorDe(servicio({ '650001': 10 }).crear(p, admin))).toEqual({ status: 403, codigos: ['AUTH-006'] });
  });

  it('una farmacia no puede pedir con el código de otra (PED-ERR-002)', async () => {
    const otra = { ...entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), codigoCliente: '430000002' };
    expect(await errorDe(servicio({ '650001': 10 }).crear(otra, laguna))).toEqual({ status: 400, codigos: ['PED-ERR-002'] });
  });
});

describe('PedidosService: consultar e historial (cada farmacia solo ve lo suyo)', () => {
  let db: Db;
  let dir: string;
  let s: PedidosService;
  const torrents: SesionToken = { sub: 'torrents', codigoCliente: '430000002', nombre: 'Torrents', rol: 'farmacia' };
  const admin: SesionToken = { sub: 'admin', codigoCliente: 'LAROKIFARM', nombre: 'Admin', rol: 'admin' };

  beforeEach(async () => {
    db = abrirSqlite(':memory:');
    await migrar(db);
    dir = await mkdtemp(join(tmpdir(), 'lk-consulta-'));
    const writer = new FicheroPedidoPedWriter({ prefijo: '0002', dir, historicoDir: '', tiempoLimiteMs: 2000 });
    s = new PedidosService(sageFalso({ '650001': 100 }), new PedidosSqlRepository(db), writer);
  });

  afterEach(async () => {
    await db.destroy();
    await rm(dir, { recursive: true, force: true });
  });

  it('consultar: la propia farmacia y el admin lo ven; otra farmacia recibe PED-ERR-001', async () => {
    const { pedido } = await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);
    const numero = pedido.numeroPedido!;

    expect((await s.consultar(numero, laguna)).numeroPedido).toBe(numero);
    expect((await s.consultar(numero, admin)).numeroPedido).toBe(numero);
    expect(await errorDe(s.consultar(numero, torrents))).toEqual({ status: 404, codigos: ['PED-ERR-001'] });
  });

  it('historial: cada farmacia ve solo los suyos; el admin, todos', async () => {
    await s.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);
    await s.crear({ ...entrada('O2', [{ codigoArticulo: '650001', cantidad: 1 }]), codigoCliente: torrents.codigoCliente }, torrents);

    expect((await s.historial(laguna)).map((p) => p.codigoCliente)).toEqual(['430000001']);
    expect((await s.historial(torrents)).map((p) => p.codigoCliente)).toEqual(['430000002']);
    expect(await s.historial(admin)).toHaveLength(2);
  });

  it('historial del admin: cada pedido lleva el nombre de su farmacia (la farmacia no lo necesita)', async () => {
    const usuarios: UsuariosRepository = {
      buscar: async () => null,
      listar: async () => [
        { user: 'laguna', passwordHash: 'x'.repeat(20), codigoCliente: '430000001', nombre: 'Farmacia Laguna', rol: 'farmacia', activo: true },
        { user: 'admin', passwordHash: 'x'.repeat(20), codigoCliente: 'LAROKIFARM', nombre: 'Admin', rol: 'admin', activo: true },
      ],
    };
    const writer = new FicheroPedidoPedWriter({ prefijo: '0002', dir, historicoDir: '', tiempoLimiteMs: 2000 });
    const conNombres = new PedidosService(sageFalso({ '650001': 100 }), new PedidosSqlRepository(db), writer, usuarios);
    await conNombres.crear(entrada('O1', [{ codigoArticulo: '650001', cantidad: 1 }]), laguna);
    await conNombres.crear({ ...entrada('O2', [{ codigoArticulo: '650001', cantidad: 1 }]), codigoCliente: torrents.codigoCliente }, torrents);

    const lista = await conNombres.historial(admin);
    // Torrents no está en la lista de usuarios: se muestra su código.
    expect(lista.map((p) => ('farmacia' in p ? p.farmacia : undefined)).sort()).toEqual(['430000002', 'Farmacia Laguna']);
    expect(await conNombres.historial(laguna)).toEqual([expect.not.objectContaining({ farmacia: expect.anything() })]);
  });
});
