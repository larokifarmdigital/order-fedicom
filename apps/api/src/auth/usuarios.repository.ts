import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../config/env.js';

export interface Usuario {
  user: string;
  passwordHash: string;
  /** Código de cliente en Sage (ej. 430000001). */
  codigoCliente: string;
  nombre: string;
  rol: 'farmacia' | 'admin';
  activo: boolean;
}

/** PUERTO: de dónde salen los usuarios. Hoy un JSON; más adelante, la BD propia. */
export interface UsuariosRepository {
  buscar(user: string): Promise<Usuario | null>;
  /** Todos los usuarios (p. ej. para poner nombre a cada farmacia en el historial del admin). */
  listar(): Promise<Usuario[]>;
}
export const USUARIOS_REPOSITORY = Symbol('USUARIOS_REPOSITORY');

const esquemaUsuarios = z.array(
  z.object({
    user: z.string().min(1),
    passwordHash: z.string().min(20),
    codigoCliente: z.string().min(1),
    nombre: z.string(),
    rol: z.enum(['farmacia', 'admin']).default('farmacia'),
    activo: z.boolean().default(true),
  }),
);

/**
 * ADAPTADOR provisional: usuarios en data/usuarios.json (no se sube a Git).
 * Crear usuarios con: pnpm --filter @larokifarm/api crear-usuario
 * Provisional hasta tener los usuarios en la BD propia (docs/pendientes.md).
 */
@Injectable()
export class UsuariosJsonRepository implements UsuariosRepository {
  private readonly logger = new Logger('Usuarios');

  private leer(): Usuario[] {
    const ruta = resolve(env.USUARIOS_FICHERO);
    if (!existsSync(ruta)) {
      this.logger.error(`No existe ${ruta}. Copia data/usuarios.ejemplo.json como data/usuarios.json`);
      return [];
    }
    return esquemaUsuarios.parse(JSON.parse(readFileSync(ruta, 'utf8')));
  }

  async listar(): Promise<Usuario[]> {
    return this.leer();
  }

  async buscar(user: string): Promise<Usuario | null> {
    // Se relee en cada login: así se pueden añadir usuarios sin reiniciar.
    return this.leer().find((u) => u.user.toLowerCase() === user.toLowerCase()) ?? null;
  }
}
