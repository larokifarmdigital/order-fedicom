// Genera la entrada de un usuario para data/usuarios.json (con la contraseña cifrada).
// Uso:  pnpm --filter @larokifarm/api crear-usuario -- <usuario> <contraseña> <codigoCliente> "<Nombre>" [farmacia|admin]
// Ejemplo: pnpm --filter @larokifarm/api crear-usuario -- laguna MiClave123 430000001 "Farmacia Laguna"
import bcrypt from 'bcryptjs';

const [user, password, codigoCliente, nombre, rol = 'farmacia'] = process.argv.slice(2);
if (!user || !password || !codigoCliente || !nombre) {
  console.error('Uso: crear-usuario <usuario> <contraseña> <codigoCliente> "<Nombre>" [farmacia|admin]');
  process.exit(1);
}
const passwordHash = await bcrypt.hash(password, 10);
console.log('Añade esto a data/usuarios.json:\n');
console.log(JSON.stringify({ user, passwordHash, codigoCliente, nombre, rol, activo: true }, null, 2));
