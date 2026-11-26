import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { FedicomException } from '../common/fedicom.exception.js';
import { USUARIOS_REPOSITORY, type UsuariosRepository } from './usuarios.repository.js';

/** Datos que viajan dentro del token. */
export interface SesionToken {
  sub: string;
  codigoCliente: string;
  nombre: string;
  rol: 'farmacia' | 'admin';
}

/** Tras MAX_FALLOS contraseñas incorrectas seguidas, el usuario queda bloqueado BLOQUEO_MS. */
export const MAX_FALLOS = 5;
export const BLOQUEO_MS = 15 * 60_000;

@Injectable()
export class AuthService {
  /** Fallos de login por usuario (en memoria: se reinicia con el servicio, suficiente para 5 usuarios). */
  private readonly fallos = new Map<string, { veces: number; hasta: number }>();

  constructor(
    @Inject(USUARIOS_REPOSITORY) private readonly usuarios: UsuariosRepository,
    private readonly jwt: JwtService,
  ) {}

  async login(user: unknown, password: unknown): Promise<string> {
    if (typeof user !== 'string' || !user.trim()) throw new FedicomException(400, 'AUTH-003');
    if (typeof password !== 'string' || !password) throw new FedicomException(400, 'AUTH-004');

    const clave = user.trim().toLowerCase();
    const previo = this.fallos.get(clave);
    if (previo && previo.veces >= MAX_FALLOS && Date.now() < previo.hasta) {
      throw new FedicomException(429, 'AUTH-005', 'Demasiados intentos fallidos. Inténtelo de nuevo en 15 minutos.');
    }

    const usuario = await this.usuarios.buscar(user.trim());
    const ok = usuario?.activo && (await bcrypt.compare(password, usuario.passwordHash));
    if (!usuario || !ok) {
      const veces = previo && Date.now() < previo.hasta ? previo.veces + 1 : 1;
      this.fallos.set(clave, { veces, hasta: Date.now() + BLOQUEO_MS });
      throw new FedicomException(401, 'AUTH-005');
    }
    this.fallos.delete(clave);

    const sesion: SesionToken = {
      sub: usuario.user,
      codigoCliente: usuario.codigoCliente,
      nombre: usuario.nombre,
      rol: usuario.rol,
    };
    return this.jwt.signAsync(sesion);
  }
}
