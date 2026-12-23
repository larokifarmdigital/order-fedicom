import { HttpException } from '@nestjs/common';
import { describe, expect, it, beforeEach } from 'vitest';
import type { SesionToken } from '../auth/auth.service.js';
import { abrirSqlite, migrar } from '../db/conexion.js';
import { PedidosSqlRepository } from '../pedidos/pedidos.repository.js';
import type { FiltroAlbaranes, SagePort } from '../sage/sage.port.js';
import { AlbaranesService } from './albaranes.service.js';
import { ConfirmacionesSqlRepository } from './confirmaciones.repository.js';

const laguna: SesionToken = { sub: 'laguna', codigoCliente: '430000001', nombre: 'Laguna', rol: 'farmacia' };
const admin: SesionToken = { sub: 'admin', codigoCliente: 'LAROKIFARM', nombre: 'Admin', rol: 'admin' };

async function errorDe(promesa: Promise<unknown>): Promise<{ status: number; codigos: string[] }> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof HttpException) return { status: e.getStatus(), codigos: (e.getResponse() as { codigo: string }[]).map((c) => c.codigo) };
    throw e;
  }
  throw new Error('No ha fallado');
}

describe('AlbaranesService (FEDICOM 5.6 y 5.7)', () => {
  let servicio: AlbaranesService;
  let filtros: FiltroAlbaranes[];

  beforeEach(async () => {
    filtros = [];
    const db = abrirSqlite(':memory:');
    await migrar(db);
    const sage: SagePort = {
      buscarArticulos: async () => [],
      codigosPorEan: async () => new Map(),
      articulosPorCodigo: async () => new Map(),
      albaranesCliente: async () => [],
      albaran: async (cliente, numero, fecha) =>
        cliente === laguna.codigoCliente && numero === 'Conc/1' && fecha === '22/12/2026'
          ? { numeroAlbaran: 'Conc/1', fechaAlbaran: fecha, numeroPedido: null, suPedido: null, lineas: [{ ordenLinea: 5, codigoArticulo: '206487', descripcion: 'X', unidades: 2 }] }
          : null,
      albaranEnBruto: async () => null,
      albaranesCompletos: async (f) => {
        filtros.push(f);
        return { total: 0, albaranes: [] };
      },
      comprobarConexion: async () => true,
    };
    servicio = new AlbaranesService(sage, new PedidosSqlRepository(db), new ConfirmacionesSqlRepository(db));
  });

  it('codigoCliente obligatorio y solo el de la farmacia; el admin consulta cualquiera', async () => {
    expect(await errorDe(servicio.listar({}, laguna))).toEqual({ status: 400, codigos: ['ALB-ERR-002'] });
    expect(await errorDe(servicio.listar({ codigoCliente: '430000002' }, laguna))).toEqual({ status: 400, codigos: ['ALB-ERR-002'] });
    await servicio.listar({ codigoCliente: '430000002' }, admin);
    expect(filtros[0].codigoCliente).toBe('430000002');
  });

  it('por defecto: un año atrás, offset 0 y como mucho 50', async () => {
    await servicio.listar({ codigoCliente: laguna.codigoCliente, limit: '500' }, laguna);
    const hoy = new Date();
    const desde = `${hoy.getFullYear() - 1}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    expect(filtros[0]).toMatchObject({ offset: 0, limit: 50, desde });
  });

  it('valida fechas, offset, limit e intervalo de un año', async () => {
    const c = { codigoCliente: laguna.codigoCliente };
    expect((await errorDe(servicio.listar({ ...c, fechaDesde: '2026-01-01' }, laguna))).codigos).toEqual(['ALB-ERR-005']);
    expect((await errorDe(servicio.listar({ ...c, fechaHasta: '31/02/2026' }, laguna))).codigos).toEqual(['ALB-ERR-006']);
    expect((await errorDe(servicio.listar({ ...c, offset: '-1' }, laguna))).codigos).toEqual(['ALB-ERR-007']);
    expect((await errorDe(servicio.listar({ ...c, limit: '0' }, laguna))).codigos).toEqual(['ALB-ERR-008']);
    expect((await errorDe(servicio.listar({ ...c, fechaDesde: '01/01/2025', fechaHasta: '01/06/2026' }, laguna))).codigos).toEqual(['ALB-ERR-009']);
    await servicio.listar({ ...c, fechaDesde: '01/11/2026', fechaHasta: '30/11/2026' }, laguna);
    expect(filtros[0]).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('un pedido LK que no existe o no ha llegado a Sage no tiene albaranes (no se consulta Sage)', async () => {
    expect(await servicio.listar({ codigoCliente: laguna.codigoCliente, numeroPedido: 'LK202612230001' }, laguna)).toEqual({ total: 0, albaranes: [] });
    expect(filtros).toHaveLength(0);
    await servicio.listar({ codigoCliente: laguna.codigoCliente, numeroPedido: 'Conc/12656' }, laguna);
    expect(filtros[0].numeroPedidoSage).toBe('Conc/12656');
  });

  it('albarán que no existe → 404 ALB-ERR-001', async () => {
    expect(await errorDe(servicio.obtener('Conc/999', undefined, laguna))).toEqual({ status: 404, codigos: ['ALB-ERR-001'] });
  });

  it('confirmación: guarda las líneas buenas, marca las malas y no deja confirmar dos veces', async () => {
    const peticion = {
      numeroAlbaran: 'Conc/1',
      fechaAlbaran: '22/12/2026',
      lineas: [
        { codigoArticulo: '2064874', lote: 'L1', fechaCaducidad: '01/05/2028' },
        { codigoArticulo: '1111111', lote: 'L2' },
        { codigoArticulo: '2064874', lote: 'L3', fechaCaducidad: '2028-05-01' },
        { codigoArticulo: 'abc' },
      ],
    };
    const r = await servicio.confirmar(peticion, laguna);
    expect(r.lineas.map((l) => l.incidencias?.[0].codigo)).toEqual([undefined, 'LIN-CONF-ERR-005', 'LIN-CONF-ERR-003', 'LIN-CONF-ERR-001']);
    const otraVez = await servicio.confirmar({ ...peticion, lineas: [peticion.lineas[0]] }, laguna);
    expect(otraVez.lineas[0].incidencias?.[0].codigo).toBe('LIN-CONF-ERR-004');
  });

  it('confirmación: errores de cabecera', async () => {
    expect((await errorDe(servicio.confirmar({ fechaAlbaran: '22/12/2026', lineas: [{}] }, laguna))).codigos).toEqual(['CONF-ERR-001']);
    expect((await errorDe(servicio.confirmar({ numeroAlbaran: 'Conc/1', fechaAlbaran: 'ayer', lineas: [{}] }, laguna))).codigos).toEqual(['CONF-ERR-002']);
    expect((await errorDe(servicio.confirmar({ numeroAlbaran: 'Conc/1', fechaAlbaran: '22/12/2026', lineas: [] }, laguna))).codigos).toEqual(['CONF-ERR-004']);
    expect(await errorDe(servicio.confirmar({ numeroAlbaran: 'Conc/2', fechaAlbaran: '22/12/2026', lineas: [{ codigoArticulo: '206487' }] }, laguna))).toEqual({ status: 400, codigos: ['CONF-ERR-003'] });
    expect((await errorDe(servicio.confirmar({}, admin))).codigos).toEqual(['AUTH-006']);
  });
});
