import { aFechaHoraFedicom } from '@larokifarm/fedicom';
import { escribirAtomico, limpio, ubicarFichero, type OpcionesCarpeta, type UbicacionFichero } from '../common/carpeta-sage.js';
import type { DevolucionGuardada } from './devoluciones.repository.js';

/** PUERTO: escribe el fichero de devolución que Sage recoge de su carpeta. */
export interface FicheroDevolucionWriter {
  nombreFichero(numeroDevolucion: string): string;
  /** Lanza TiempoAgotadoError si la carpeta no responde a tiempo. */
  escribir(devolucion: DevolucionGuardada): Promise<void>;
  ubicar(nombreFichero: string): Promise<UbicacionFichero>;
}
export const FICHERO_DEVOLUCION_WRITER = Symbol('FICHERO_DEVOLUCION_WRITER');

/** Columnas del fichero, en este orden. Especificación: docs/formato-fichero-devolucion.md (formato v1). */
export const COLUMNAS_FICHERO_DEVOLUCION = [
  'numeroDevolucion',
  'codigoCliente',
  'fechaDevolucion',
  'linea',
  'numeroAlbaran',
  'fechaAlbaran',
  'lineaAlbaran',
  'codigoArticulo',
  'cantidad',
  'codigoMotivo',
  'lote',
  'fechaCaducidad',
  'observacionesLinea',
  'observaciones',
] as const;

/** Formato v1: texto con `;`, UTF-8 sin BOM, CRLF, cabecera y una fila por línea aceptada. */
export function contenidoFicheroDevolucion(d: DevolucionGuardada): string {
  const fecha = aFechaHoraFedicom(new Date(d.fechaDevolucion));
  const filas = d.lineas.map((l) =>
    [
      d.numeroDevolucion,
      d.codigoCliente,
      fecha,
      String(l.orden ?? 0),
      limpio(l.numeroAlbaran),
      l.fechaAlbaran,
      l.ordenLineaAlbaran === undefined ? '' : String(l.ordenLineaAlbaran),
      l.codigoArticulo,
      String(l.cantidad),
      l.codigoMotivo,
      limpio(l.lote),
      l.fechaCaducidad ?? '',
      limpio(l.observaciones),
      limpio(d.observaciones),
    ].join(';'),
  );
  return [COLUMNAS_FICHERO_DEVOLUCION.join(';'), ...filas].join('\r\n') + '\r\n';
}

/** ADAPTADOR: DEV_<numeroDevolucion>.txt, escritura atómica (DEV_….tmp → .txt). */
export class FicheroDevolucionTxtWriter implements FicheroDevolucionWriter {
  constructor(private readonly opciones: OpcionesCarpeta) {}

  nombreFichero(numeroDevolucion: string): string {
    return `DEV_${numeroDevolucion}.txt`;
  }

  async escribir(d: DevolucionGuardada): Promise<void> {
    await escribirAtomico(this.opciones, this.nombreFichero(d.numeroDevolucion), contenidoFicheroDevolucion(d));
  }

  async ubicar(nombreFichero: string): Promise<UbicacionFichero> {
    return ubicarFichero(this.opciones, nombreFichero);
  }
}
