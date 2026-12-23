import { HttpException } from '@nestjs/common';
import { mkdir, mkdtemp, readdir, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aFechaFedicom } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import type { UsuariosRepository } from '../auth/usuarios.repository.js';
import { abrirSqlite, migrar, type Db } from '../db/conexion.js';
import type { AlbaranSage, SagePort } from '../sage/sage.port.js';
import { DevolucionesSqlRepository } from './devoluciones.repository.js';
import { DevolucionesService } from './devoluciones.service.js';
import { DevolucionesWatcher } from './devoluciones.watcher.js';
import { FicheroDevolucionTxtWriter } from './fichero-devolucion.writer.js';

const laguna: SesionToken = { sub: 'laguna', codigoCliente: '430000001', nombre: 'Laguna', rol: 'farmacia' };
const torrents: SesionToken = { sub: 'torrents', codigoCliente: '430000002', nombre: 'Torrents', rol: 'farmacia' };
const admin: SesionToken = { sub: 'admin', codigoCliente: 'LAROKIFARM', nombre: 'Admin', rol: 'admin' };

const hace = (dias: number) => aFechaFedicom(new Date(Date.now() - dias * 86_400_000));
const AYER = hace(1);

/** Albaranes de Laguna: A/1 de ayer (B repetido en dos líneas) y A/2 de hace 60 días (fuera de plazo). */
const albaranes: AlbaranSage[] = [
  {
    numeroAlbaran: 'A/1',
    fechaAlbaran: AYER,
    numeroPedido: 'A/501',
    suPedido: null,
    lineas: [
      { ordenLinea: 5, codigoArticulo: 'A', descripcion: 'Artículo A', unidades: 3 },
      { ordenLinea: 10, codigoArticulo: 'B', descripcion: 'Artículo B', unidades: 2 },
      { ordenLinea: 15, codigoArticulo: 'B', descripcion: 'Artículo B', unidades: 4 },
    ],
  },
  { numeroAlbaran: 'A/2', fechaAlbaran: hace(60), numeroPedido: 'A/502', suPedido: null, lineas: [{ ordenLinea: 5, codigoArticulo: 'A', descripcion: 'Artículo A', unidades: 1 }] },
];

const sage: SagePort = {
  buscarArticulos: async () => [],
  codigosPorEan: async () => new Map(),
  articulosPorCodigo: async () => new Map(),
  albaranesCliente: async () => [],
  // Los albaranes son de Laguna: para otra farmacia «no existen».
  albaran: async (cliente, numero, fecha) =>
    cliente === laguna.codigoCliente ? (albaranes.find((a) => a.numeroAlbaran === numero && a.fechaAlbaran === fecha) ?? null) : null,
  albaranEnBruto: async () => null,
  albaranesCompletos: async () => ({ total: 0, albaranes: [] }),
  comprobarConexion: async () => true,
};

const linea = (extra: Record<string, unknown>) => ({ numeroAlbaran: 'A/1', fechaAlbaran: AYER, codigoArticulo: 'A', cantidad: 1, codigoMotivo: '06', ...extra });
const peticion = (lineas: unknown[], cliente = laguna.codigoCliente) => ({ codigoCliente: cliente, lineas });

async function errorDe(promesa: Promise<unknown>): Promise<{ status: number; codigos: string[] }> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof HttpException) return { status: e.getStatus(), codigos: (e.getResponse() as { codigo: string }[]).map((c) => c.codigo) };
    throw e;
  }
  throw new Error('Se esperaba un error');
}

describe('DevolucionesService (FEDICOM 5.4)', () => {
  let db: Db;
  let dir: string;
  let repo: DevolucionesSqlRepository;
  let writer: FicheroDevolucionTxtWriter;
  let s: DevolucionesService;

  beforeEach(async () => {
    db = abrirSqlite(':memory:');
    await migrar(db);
    dir = await mkdtemp(join(tmpdir(), 'lk-devol-'));
    await mkdir(join(dir, 'Historico'));
    repo = new DevolucionesSqlRepository(db);
    writer = new FicheroDevolucionTxtWriter({ dir, historicoDir: join(dir, 'Historico'), tiempoLimiteMs: 2000 });
    s = new DevolucionesService(sage, repo, writer);
  });

  afterEach(async () => {
    await db.destroy();
    await rm(dir, { recursive: true, force: true });
  });

  it('todo correcto: 201, una devolución con número, línea del albarán completada y fichero DEV_….txt', async () => {
    const r = await s.crear(peticion([linea({ cantidad: 2, observaciones: 'Caja rota' }), linea({ codigoArticulo: 'B', ordenLineaAlbaran: 15, cantidad: 4, codigoMotivo: '04' })]), laguna);

    expect(r.status).toBe(201);
    expect(r.devoluciones).toHaveLength(1);
    const [d] = r.devoluciones;
    expect(d.numeroDevolucion).toMatch(/^DV\d{8}0001$/);
    expect(d.lineas.map((l) => [l.codigoArticulo, l.ordenLineaAlbaran, l.descripcionArticulo, l.descripcionMotivo])).toEqual([
      ['A', 5, 'Artículo A', 'No interesa'],
      ['B', 15, 'Artículo B', 'Mal estado'],
    ]);

    expect(await readdir(dir)).toContain(`DEV_${d.numeroDevolucion}.txt`);
    const filas = (await readFile(join(dir, `DEV_${d.numeroDevolucion}.txt`), 'utf8')).trim().split('\r\n');
    expect(filas[0]).toBe(
      'numeroDevolucion;codigoCliente;fechaDevolucion;linea;numeroAlbaran;fechaAlbaran;lineaAlbaran;codigoArticulo;cantidad;codigoMotivo;lote;fechaCaducidad;observacionesLinea;observaciones',
    );
    expect(filas[1]).toContain(`;1;A/1;${AYER};5;A;2;06;;;Caja rota;`);
    expect((await repo.buscar(d.numeroDevolucion!))?.estado).toBe('EN_CARPETA');
  });

  it('líneas con errores: 206, las válidas se crean y las erróneas vuelven sin número con su incidencia', async () => {
    const r = await s.crear(
      peticion([
        linea({ cantidad: 1 }), // válida
        linea({ codigoArticulo: 'Z' }), // no está en el albarán
        linea({ cantidad: 4 }), // se sirvieron 3
        linea({ codigoArticulo: 'B' }), // B está en dos líneas y no se dice cuál
        linea({ codigoMotivo: '13' }), // próximo a caducar: no habilitado
        linea({ fechaAlbaran: '2026-12-01' }), // formato de fecha incorrecto
        linea({ numeroAlbaran: 'A/9' }), // no existe
        linea({ numeroAlbaran: 'A/2', fechaAlbaran: hace(60) }), // fuera de plazo
      ]),
      laguna,
    );

    expect(r.status).toBe(206);
    const [creada, rechazada] = r.devoluciones;
    expect(creada.numeroDevolucion).toBeDefined();
    expect(creada.lineas).toHaveLength(1);
    expect(rechazada.numeroDevolucion).toBeUndefined();
    expect(rechazada.lineas.map((l) => [l.orden, l.incidencias?.[0].codigo])).toEqual([
      [2, 'LIN-DEV-ERR-003'],
      [3, 'LIN-DEV-ERR-009'],
      [4, 'LIN-DEV-ERR-010'],
      [5, 'LIN-DEV-ERR-005'],
      [6, 'LIN-DEV-ERR-002'],
      [7, 'LIN-DEV-ERR-007'],
      [8, 'LIN-DEV-ERR-006'],
    ]);
  });

  it('todas las líneas erróneas: 206 sin devolución creada ni fichero', async () => {
    const r = await s.crear(peticion([linea({ cantidad: 9 })]), laguna);
    expect(r.status).toBe(206);
    expect(r.devoluciones).toHaveLength(1);
    expect(r.devoluciones[0].numeroDevolucion).toBeUndefined();
    expect((await readdir(dir)).filter((f) => f.startsWith('DEV_'))).toEqual([]);
  });

  it('no se puede devolver más de lo servido sumando devoluciones anteriores y la misma petición', async () => {
    await s.crear(peticion([linea({ cantidad: 2 })]), laguna);
    // Quedan 1: dos líneas de 1 en la misma petición → la segunda se rechaza.
    const r = await s.crear(peticion([linea({ cantidad: 1 }), linea({ cantidad: 1 })]), laguna);
    expect(r.status).toBe(206);
    expect(r.devoluciones[1].lineas[0].incidencias?.[0].codigo).toBe('LIN-DEV-ERR-009');

    const detalle = await s.albaran(laguna, 'A/1', AYER);
    expect(detalle.numeroPedido).toBe('A/501');
    expect(detalle.lineas.map((l) => [l.ordenLineaAlbaran, l.devolvible])).toEqual([
      [5, 0],
      [10, 2],
      [15, 4],
    ]);
  });

  it('seguridad: admin no crea (AUTH-006), otro cliente (DEV-ERR-002), sin líneas (DEV-ERR-003), albarán ajeno (LIN-DEV-ERR-007)', async () => {
    expect(await errorDe(s.crear(peticion([linea({})]), admin))).toEqual({ status: 403, codigos: ['AUTH-006'] });
    expect(await errorDe(s.crear(peticion([linea({})], torrents.codigoCliente), laguna))).toEqual({ status: 400, codigos: ['DEV-ERR-002'] });
    expect(await errorDe(s.crear(peticion([]), laguna))).toEqual({ status: 400, codigos: ['DEV-ERR-003'] });
    const r = await s.crear(peticion([linea({})], torrents.codigoCliente), torrents);
    expect(r.devoluciones[0].lineas[0].incidencias?.[0].codigo).toBe('LIN-DEV-ERR-007');
  });

  it('consultar e historial: cada farmacia lo suyo; el admin todo, con el nombre de la farmacia', async () => {
    const usuarios: UsuariosRepository = {
      buscar: async () => null,
      listar: async () => [{ user: 'laguna', passwordHash: 'x'.repeat(20), codigoCliente: '430000001', nombre: 'Farmacia Laguna', rol: 'farmacia', activo: true }],
    };
    s = new DevolucionesService(sage, repo, writer, usuarios);
    const { devoluciones } = await s.crear(peticion([linea({})]), laguna);
    const numero = devoluciones[0].numeroDevolucion!;

    expect((await s.consultar(numero, laguna)).numeroDevolucion).toBe(numero);
    expect((await s.consultar(numero, admin)).numeroDevolucion).toBe(numero);
    expect(await errorDe(s.consultar(numero, torrents))).toEqual({ status: 404, codigos: ['DEV-ERR-001'] });
    expect(await s.historial(torrents)).toEqual([]);
    expect((await s.historial(admin)).map((d) => ('farmacia' in d ? d.farmacia : ''))).toEqual(['Farmacia Laguna']);
  });

  it('vigilante: cuando Sage mueve el fichero al histórico, la devolución pasa a RECOGIDO', async () => {
    const { devoluciones } = await s.crear(peticion([linea({})]), laguna);
    const numero = devoluciones[0].numeroDevolucion!;
    await rename(join(dir, `DEV_${numero}.txt`), join(dir, 'Historico', `DEV_${numero}.txt`));

    await new DevolucionesWatcher(repo, writer).comprobar(new Date(Date.now() + 10 * 60_000));
    expect((await repo.buscar(numero))?.estado).toBe('RECOGIDO');
  });
});
