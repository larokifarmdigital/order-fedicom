// Crea o actualiza un usuario en el fichero de usuarios (USUARIOS_FICHERO del .env), con la contraseña cifrada.
// Uso:  pnpm --filter @larokifarm/api crear-usuario -- <usuario> <contraseña> <codigoCliente> "<Nombre>" [farmacia|admin]
// Ejemplo: pnpm --filter @larokifarm/api crear-usuario -- laguna MiClave123 430000001 "Farmacia Laguna"
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// pnpm puede pasar el «--» separador como argumento: se ignora.
const [user, password, codigoCliente, nombre, rol = 'farmacia'] = process.argv.slice(2).filter((a) => a !== '--');
if (!user || !password || !codigoCliente || !nombre || !['farmacia', 'admin'].includes(rol)) {
  console.error('Uso: crear-usuario <usuario> <contraseña> <codigoCliente> "<Nombre>" [farmacia|admin]');
  process.exit(1);
}
if (password.length < 8) {
  console.error('La contraseña debe tener al menos 8 caracteres.');
  process.exit(1);
}

const fichero = resolve(process.env.USUARIOS_FICHERO || './data/usuarios.json');
const usuarios = existsSync(fichero) ? JSON.parse(readFileSync(fichero, 'utf8')) : [];
const nuevo = { user, passwordHash: await bcrypt.hash(password, 10), codigoCliente, nombre, rol, activo: true };

const i = usuarios.findIndex((u) => u.user.toLowerCase() === user.toLowerCase());
if (i >= 0) usuarios[i] = nuevo;
else usuarios.push(nuevo);
writeFileSync(fichero, JSON.stringify(usuarios, null, 2) + '\n');

console.log(`✔ Usuario «${user}» ${i >= 0 ? 'actualizado' : 'creado'} en ${fichero}`);
console.log('  No hace falta reiniciar: los usuarios se leen en cada inicio de sesión.');
