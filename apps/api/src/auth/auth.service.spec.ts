import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { AuthService, MAX_FALLOS, type SesionToken } from './auth.service.js';
import { JwtGuard } from './jwt.guard.js';
import type { Usuario, UsuariosRepository } from './usuarios.repository.js';

const jwt = new JwtService({ secret: 'secreto-solo-para-tests-0123456789', signOptions: { expiresIn: '1h' } });
let usuarios: Usuario[];

const repo: UsuariosRepository = {
  buscar: async (user) => usuarios.find((u) => u.user === user) ?? null,
  listar: async () => usuarios,
};

async function codigoDe(promesa: Promise<unknown>): Promise<{ status: number; codigo: string }> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof HttpException) {
      const [error] = e.getResponse() as { codigo: string }[];
      return { status: e.getStatus(), codigo: error.codigo };
    }
    throw e;
  }
  throw new Error('Se esperaba un error');
}

beforeAll(async () => {
  const passwordHash = await bcrypt.hash('buena', 4);
  usuarios = [
    { user: 'laguna', passwordHash, codigoCliente: '430000001', nombre: 'Laguna', rol: 'farmacia', activo: true },
    { user: 'baja', passwordHash, codigoCliente: '430000009', nombre: 'Baja', rol: 'farmacia', activo: false },
    { user: 'torrents', passwordHash, codigoCliente: '430000002', nombre: 'Torrents', rol: 'farmacia', activo: true },
  ];
});

describe('AuthService.login (FEDICOM 5.1)', () => {
  it('códigos AUTH-003 / AUTH-004 / AUTH-005', async () => {
    const auth = new AuthService(repo, jwt);
    expect(await codigoDe(auth.login('', 'x'))).toEqual({ status: 400, codigo: 'AUTH-003' });
    expect(await codigoDe(auth.login('laguna', ''))).toEqual({ status: 400, codigo: 'AUTH-004' });
    expect(await codigoDe(auth.login('nadie', 'buena'))).toEqual({ status: 401, codigo: 'AUTH-005' });
    expect(await codigoDe(auth.login('laguna', 'mala'))).toEqual({ status: 401, codigo: 'AUTH-005' });
    expect(await codigoDe(auth.login('baja', 'buena'))).toEqual({ status: 401, codigo: 'AUTH-005' });
  });

  it('login correcto: el token lleva codigoCliente y rol', async () => {
    const token = await new AuthService(repo, jwt).login('laguna', 'buena');
    const sesion = await jwt.verifyAsync<SesionToken>(token);
    expect(sesion).toMatchObject({ sub: 'laguna', codigoCliente: '430000001', rol: 'farmacia' });
  });

  it(`tras ${MAX_FALLOS} fallos se bloquea (429) aunque la contraseña sea buena; otros usuarios no se ven afectados`, async () => {
    const auth = new AuthService(repo, jwt);
    for (let i = 0; i < MAX_FALLOS; i++) await codigoDe(auth.login('torrents', 'mala'));
    expect(await codigoDe(auth.login('torrents', 'buena'))).toEqual({ status: 429, codigo: 'AUTH-005' });
    await expect(auth.login('laguna', 'buena')).resolves.toBeTruthy();
  });
});

describe('JwtGuard', () => {
  const guard = new JwtGuard(jwt);
  const contexto = (authorization?: string) => {
    const req: { headers: { authorization?: string }; sesion?: SesionToken } = { headers: { authorization } };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as Parameters<JwtGuard['canActivate']>[0];
    return { req, ctx };
  };

  it('sin cabecera o sin Bearer → AUTH-001; token manipulado → AUTH-002', async () => {
    expect(await codigoDe(guard.canActivate(contexto().ctx))).toEqual({ status: 401, codigo: 'AUTH-001' });
    expect(await codigoDe(guard.canActivate(contexto('Basic abc').ctx))).toEqual({ status: 401, codigo: 'AUTH-001' });
    const token = await jwt.signAsync({ sub: 'laguna', codigoCliente: '430000001', nombre: 'L', rol: 'farmacia' });
    expect(await codigoDe(guard.canActivate(contexto(`Bearer ${token}x`).ctx))).toEqual({ status: 401, codigo: 'AUTH-002' });
  });

  it('token válido → deja pasar y rellena la sesión', async () => {
    const token = await jwt.signAsync({ sub: 'laguna', codigoCliente: '430000001', nombre: 'L', rol: 'farmacia' });
    const { req, ctx } = contexto(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.sesion?.codigoCliente).toBe('430000001');
  });
});
