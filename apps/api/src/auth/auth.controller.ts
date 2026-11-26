import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { PeticionAutenticacion, RespuestaAutenticacion } from '@larokifarm/fedicom';
import { AuthService } from './auth.service.js';

/** FEDICOM 5.1 — POST /api/authenticate */
@Controller('authenticate')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post()
  @HttpCode(201)
  async autenticar(@Body() body: Partial<PeticionAutenticacion>): Promise<RespuestaAutenticacion> {
    return { auth_token: await this.auth.login(body?.user, body?.password) };
  }
}
