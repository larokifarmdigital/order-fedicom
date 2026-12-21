import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { aFechaFedicom, aFechaHoraFedicom, desdeFechaFedicom, fedicomError, type Devolucion, type Incidencia, type LineaDevolucion } from '@larokifarm/fedicom';
import type { SesionToken } from '../auth/auth.service.js';
import { nombresDeFarmacias } from '../auth/nombres-farmacias.js';
import { USUARIOS_REPOSITORY, type UsuariosRepository } from '../auth/usuarios.repository.js';
import { enviarFichero } from '../common/envio-sage.js';
import { mensaje } from '../common/errores.js';
import { FedicomException } from '../common/fedicom.exception.js';
import { Mutex } from '../common/mutex.js';
import { env } from '../config/env.js';
import { SAGE_PORT, type SagePort } from '../sage/sage.port.js';
import { devolucionEntrada, validarLinea } from './devolucion.schema.js';
import { DEVOLUCIONES_REPOSITORY, type DevolucionGuardada, type DevolucionesRepository, type UnidadesDevueltas } from './devoluciones.repository.js';
import { FICHERO_DEVOLUCION_WRITER, type FicheroDevolucionWriter } from './fichero-devolucion.writer.js';
import { comprobarLinea, conMotivo, dentroDePlazo, yaDevuelto } from './reglas-devolucion.js';

/** Resultado de crear: 201 si todas las líneas son válidas; 206 si alguna (o todas) tiene errores. */
export interface ResultadoDevolucion {
  status: 201 | 206;
  devoluciones: Devolucion[];
}

/** Línea de albarán tal como la ve la farmacia para elegir qué devolver (endpoint propio). */
export interface LineaAlbaranDevolvible {
  ordenLineaAlbaran: number;
  codigoArticulo: string;
  descripcionArticulo: string;
  /** Unidades servidas en el albarán. */
  unidades: number;
  /** Lo que aún se puede devolver: servidas − ya devueltas. */
  devolvible: number;
}

const DIA_MS = 86_400_000;

/**
 * Devoluciones (FEDICOM 5.4). Mismo esquema que los pedidos (ver pedidos.service.ts):
 *
 *   1. Validar cabecera (DEV-ERR-002/003) y que la farmacia devuelve lo suyo.
 *   2. Revisar cada línea: formato (devolucion.schema.ts) y reglas contra el albarán (reglas-devolucion.ts).
 *   3. Con las líneas aceptadas: guardar (ENVIANDO) → fichero DEV_….txt → EN_CARPETA.
 *   4. Responder una LISTA: la devolución creada y, aparte y sin número, las líneas rechazadas.
 *
 * Los pasos 2–3 van en un Mutex: así dos devoluciones simultáneas no superan juntas lo servido.
 */
@Injectable()
export class DevolucionesService {
  private readonly logger = new Logger('Devoluciones');
  private readonly mutex = new Mutex();

  constructor(
    @Inject(SAGE_PORT) private readonly sage: SagePort,
    @Inject(DEVOLUCIONES_REPOSITORY) private readonly repo: DevolucionesRepository,
    @Inject(FICHERO_DEVOLUCION_WRITER) private readonly fichero: FicheroDevolucionWriter,
    @Optional() @Inject(USUARIOS_REPOSITORY) private readonly usuarios?: UsuariosRepository,
  ) {}

  /** FEDICOM 5.4.1 — crear devolución. 201 todo correcto · 206 con líneas rechazadas. */
  async crear(body: unknown, sesion: SesionToken): Promise<ResultadoDevolucion> {
    const entrada = this.validar(body, sesion);

    return this.mutex.ejecutar(async () => {
      const { aceptadas, rechazadas } = await this.revisarLineas(entrada.codigoCliente, entrada.lineas);

      const devoluciones: Devolucion[] = [];
      if (aceptadas.length) {
        const d = await this.guardar(entrada.codigoCliente, sesion.sub, entrada.observaciones, aceptadas);
        devoluciones.push(await this.enviarASage(d));
      }
      if (rechazadas.length) {
        // FEDICOM: las líneas que no se crean se devuelven en otra devolución SIN número, con sus incidencias.
        devoluciones.push({ codigoCliente: entrada.codigoCliente, observaciones: entrada.observaciones, lineas: rechazadas.map(conMotivo) });
        this.logger.warn(`Devolución de ${entrada.codigoCliente}: ${rechazadas.length} línea(s) rechazada(s)`);
      }
      return { status: rechazadas.length ? 206 : 201, devoluciones };
    });
  }

  /** FEDICOM 5.4.2 — consultar devolución. Solo la propia farmacia (o un admin). */
  async consultar(numeroDevolucion: string, sesion: SesionToken): Promise<Devolucion> {
    const d = await this.repo.buscar(numeroDevolucion);
    if (!d || (sesion.rol !== 'admin' && d.codigoCliente !== sesion.codigoCliente)) throw new FedicomException(404, 'DEV-ERR-001');
    return aFedicom(d);
  }

  /** Historial (endpoint propio). El admin ve las de todas las farmacias, con su nombre. */
  async historial(sesion: SesionToken, limite = 50) {
    if (sesion.rol !== 'admin') {
      return (await this.repo.listarPorCliente(sesion.codigoCliente, limite)).map((d) => ({ ...aFedicom(d), estado: d.estado }));
    }
    const [lista, nombres] = await Promise.all([this.repo.listarTodos(limite), nombresDeFarmacias(this.usuarios)]);
    return lista.map((d) => ({ ...aFedicom(d), estado: d.estado, farmacia: nombres.get(d.codigoCliente) ?? d.codigoCliente }));
  }

  /** Albaranes de la farmacia que aún se pueden devolver (dentro del plazo). Endpoint propio. */
  async albaranes(sesion: SesionToken, buscar?: string) {
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    const desde = aFechaFedicom(new Date(Date.now() - env.DEVOLUCIONES_PLAZO_DIAS * DIA_MS)).split('/').reverse().join('-');
    // datosSage: indica si MOSTRAR_DATOS_SAGE está activo (solo pruebas).
    return { plazoDias: env.DEVOLUCIONES_PLAZO_DIAS, datosSage: env.MOSTRAR_DATOS_SAGE, albaranes: await this.sage.albaranesCliente(sesion.codigoCliente, desde, buscar?.slice(0, 100)) };
  }

  /** SOLO PRUEBAS. Con MOSTRAR_DATOS_SAGE=false responde 404, como si no existiera. */
  async albaranEnBruto(sesion: SesionToken, numeroAlbaran: string, fechaAlbaran: string) {
    if (!env.MOSTRAR_DATOS_SAGE) throw new FedicomException(404, 'DEV-ERR-999', 'No disponible');
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    if (!desdeFechaFedicom(fechaAlbaran)) throw new FedicomException(400, 'LIN-DEV-ERR-002');
    const albaran = await this.sage.albaranEnBruto(sesion.codigoCliente, numeroAlbaran, fechaAlbaran);
    if (!albaran) throw new FedicomException(404, 'LIN-DEV-ERR-007');
    return albaran;
  }

  /** Líneas de un albarán con lo que aún se puede devolver de cada una. Endpoint propio. */
  async albaran(
    sesion: SesionToken,
    numeroAlbaran: string,
    fechaAlbaran: string,
  ): Promise<{ numeroAlbaran: string; fechaAlbaran: string; numeroPedido: string | null; suPedido: string | null; lineas: LineaAlbaranDevolvible[] }> {
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    if (!desdeFechaFedicom(fechaAlbaran)) throw new FedicomException(400, 'LIN-DEV-ERR-002');
    const albaran = await this.sage.albaran(sesion.codigoCliente, numeroAlbaran, fechaAlbaran);
    if (!albaran) throw new FedicomException(404, 'LIN-DEV-ERR-007');
    if (!dentroDePlazo(fechaAlbaran, env.DEVOLUCIONES_PLAZO_DIAS)) throw new FedicomException(400, 'LIN-DEV-ERR-006');
    const devueltas = await this.repo.unidadesDevueltas(sesion.codigoCliente, albaran.numeroAlbaran, fechaAlbaran);
    return {
      numeroAlbaran: albaran.numeroAlbaran,
      fechaAlbaran,
      numeroPedido: albaran.numeroPedido,
      suPedido: albaran.suPedido,
      lineas: albaran.lineas.map((l) => ({
        ordenLineaAlbaran: l.ordenLinea,
        codigoArticulo: l.codigoArticulo,
        descripcionArticulo: l.descripcion,
        unidades: l.unidades,
        devolvible: Math.max(0, l.unidades - yaDevuelto(devueltas, l.codigoArticulo, l.ordenLinea)),
      })),
    };
  }

  /** Paso 1: cabecera (zod → errores FEDICOM), el admin no devuelve y cada farmacia devuelve solo lo suyo. */
  private validar(body: unknown, sesion: SesionToken) {
    const r = devolucionEntrada.safeParse(body);
    if (!r.success) {
      const campos = [...new Set(r.error.issues.map((i) => String(i.path[0] ?? '')))];
      const codigo = (c: string) =>
        c === 'codigoCliente' ? fedicomError('DEV-ERR-002') : c === 'lineas' ? fedicomError('DEV-ERR-003') : fedicomError('DEV-ERR-999', `El parámetro "${c || 'body'}" es inválido`);
      throw FedicomException.varios(400, campos.map(codigo));
    }
    if (sesion.rol === 'admin') throw new FedicomException(403, 'AUTH-006');
    if (r.data.codigoCliente !== sesion.codigoCliente) throw new FedicomException(400, 'DEV-ERR-002');
    return r.data;
  }

  /** Paso 2: formato de cada línea y reglas contra su albarán (una consulta a Sage y a la BD por albarán). */
  private async revisarLineas(codigoCliente: string, brutas: unknown[]) {
    const aceptadas: LineaDevolucion[] = [];
    const rechazadas: LineaDevolucion[] = [];
    const rechazar = (linea: Partial<LineaDevolucion>, incidencias: Incidencia[]) => rechazadas.push({ ...(linea as LineaDevolucion), incidencias });

    // Formato.
    const porAlbaran = new Map<string, LineaDevolucion[]>();
    brutas.forEach((bruta, i) => {
      const v = validarLinea(bruta, i);
      if (!v.ok) return rechazar(v.linea, v.incidencias);
      const clave = `${v.linea.numeroAlbaran}|${v.linea.fechaAlbaran}`;
      porAlbaran.set(clave, [...(porAlbaran.get(clave) ?? []), v.linea]);
    });

    // Reglas, albarán por albarán.
    for (const lineas of porAlbaran.values()) {
      const { numeroAlbaran, fechaAlbaran } = lineas[0];
      if (!dentroDePlazo(fechaAlbaran, env.DEVOLUCIONES_PLAZO_DIAS)) {
        lineas.forEach((l) => rechazar(l, [fedicomError('LIN-DEV-ERR-006')]));
        continue;
      }
      const albaran = await this.sage.albaran(codigoCliente, numeroAlbaran, fechaAlbaran);
      if (!albaran) {
        lineas.forEach((l) => rechazar(l, [fedicomError('LIN-DEV-ERR-007')]));
        continue;
      }
      // Lo ya devuelto antes + lo que se va aceptando en esta misma petición.
      const devueltas: UnidadesDevueltas[] = await this.repo.unidadesDevueltas(codigoCliente, albaran.numeroAlbaran, fechaAlbaran);
      for (const l of lineas) {
        const res = comprobarLinea(l, albaran, devueltas);
        if ('error' in res) {
          rechazar(l, [res.error]);
          continue;
        }
        aceptadas.push(res.linea);
        devueltas.push({ codigoArticulo: res.linea.codigoArticulo, ordenLineaAlbaran: res.linea.ordenLineaAlbaran ?? null, cantidad: res.linea.cantidad });
      }
    }

    rechazadas.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
    return { aceptadas, rechazadas };
  }

  /** Paso 3a: se guarda ANTES de escribir el fichero (ENVIANDO). */
  private async guardar(codigoCliente: string, usuario: string, observaciones: string | undefined, lineas: LineaDevolucion[]): Promise<DevolucionGuardada> {
    const ahora = new Date();
    const numeroDevolucion = await this.repo.siguienteNumero(ahora);
    const d: DevolucionGuardada = {
      numeroDevolucion,
      codigoCliente,
      usuario,
      fechaDevolucion: ahora.toISOString(),
      estado: 'ENVIANDO',
      fichero: this.fichero.nombreFichero(numeroDevolucion),
      observaciones,
      lineas,
    };
    await this.repo.crear(d);
    return d;
  }

  /** Paso 3b: fichero para Sage. Ver common/envio-sage.ts para qué significa cada resultado. */
  private async enviarASage(d: DevolucionGuardada): Promise<Devolucion> {
    const n = d.numeroDevolucion;
    const resultado = await enviarFichero(
      { escribir: () => this.fichero.escribir(d), ubicar: () => this.fichero.ubicar(d.fichero ?? '') },
      this.logger,
      `Devolución ${n}`,
    );

    if (resultado === 'pendiente') {
      return { ...aFedicom(d), incidencias: [fedicomError('DEV-ERR-999', 'Devolución recibida. Falta confirmar que ha llegado al almacén.')] };
    }
    if (resultado === 'fallido') {
      await this.repo.eliminar(n).catch((e: unknown) => this.logger.error(`Devolución ${n}: no se pudo borrar tras el error: ${mensaje(e)}`));
      throw new FedicomException(503, 'DEV-ERR-999', 'No se ha podido enviar la devolución al almacén. Inténtelo de nuevo en unos minutos.');
    }

    d.estado = 'EN_CARPETA';
    await this.repo
      .actualizarEstado(n, 'EN_CARPETA')
      .catch((e: unknown) => this.logger.error(`Devolución ${n}: fichero escrito pero no se pudo marcar EN_CARPETA: ${mensaje(e)}`));
    this.logger.log(`Devolución ${n} de ${d.codigoCliente}: EN_CARPETA (${d.lineas.length} líneas)`);
    return aFedicom(d);
  }
}

/** Devolución guardada → respuesta FEDICOM. */
function aFedicom(d: DevolucionGuardada): Devolucion {
  return {
    numeroDevolucion: d.numeroDevolucion,
    fechaDevolucion: aFechaHoraFedicom(new Date(d.fechaDevolucion)),
    codigoCliente: d.codigoCliente,
    observaciones: d.observaciones,
    lineas: d.lineas.map(conMotivo),
  };
}
