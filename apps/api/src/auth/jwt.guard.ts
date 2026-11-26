import { CanActivate, ExecutionContext, Injectable, createParamDecorator } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { FedicomException } from '../common/fedicom.exception.js';
import type { SesionToken } from './auth.service.js';

/** Exige "Authorization: Bearer <token>" (FEDICOM). Errores AUTH-001 / AUTH-002. */
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { sesion?: SesionToken }>();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new FedicomException(401, 'AUTH-001');
    try {
      req.sesion = await this.jwt.verifyAsync<SesionToken>(token, { algorithms: ['HS256'] });
      return true;
    } catch {
      throw new FedicomException(401, 'AUTH-002');
    }
  }
}

/** Solo usuarios con rol admin (panel de Larokifarm). Usar después de JwtGuard. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{ sesion?: SesionToken }>();
    if (req.sesion?.rol !== 'admin') throw new FedicomException(403, 'AUTH-006');
    return true;
  }
}

/** Inyecta la sesión del token en el controlador: metodo(@Sesion() s: SesionToken) */
export const Sesion = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<{ sesion: SesionToken }>().sesion,
);
