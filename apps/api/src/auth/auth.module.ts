import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { env } from '../config/env.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AdminGuard, JwtGuard } from './jwt.guard.js';
import { USUARIOS_REPOSITORY, UsuariosJsonRepository } from './usuarios.repository.js';

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: env.JWT_SECRET,
      signOptions: { expiresIn: env.JWT_EXPIRA as `${number}h` },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard, AdminGuard, { provide: USUARIOS_REPOSITORY, useClass: UsuariosJsonRepository }],
  exports: [JwtModule, JwtGuard, AdminGuard, USUARIOS_REPOSITORY],
})
export class AuthModule {}
