#!/usr/bin/env node
/**
 * Prepara una instalación (VM de pruebas o producción). Sin dependencias: solo Node.
 *
 *   pnpm preparar                       → carpeta «LarokifarmOrders» en el Escritorio
 *   pnpm preparar -- --carpeta D:\Pedidos  → en otra ruta
 *
 * Crea:
 *   <carpeta>\Orders\           pedidos nuevos (aquí escribe la plataforma; provisional hasta tener la compartida)
 *   <carpeta>\Orders\History\  pedidos ya importados por Sage
 *   <carpeta>\Orders\Errors\   pedidos que Sage no pudo importar
 *   <carpeta>\Returns\          devoluciones nuevas (DEV_<numero>.txt), con su History\ y Errors\
 *   <carpeta>\Data\             BD de pedidos (orders.sqlite) y usuarios (users.json)
 *   <carpeta>\README.txt
 * (Nombres en inglés y sin guiones, como es costumbre en las carpetas del cliente.)
 * y apps/api/.env apuntando a esas rutas (si ya existe, NO lo toca).
 *
 * Cuando Joan Carles cree la carpeta compartida, solo hay que cambiar PEDIDOS_DIR y
 * PEDIDOS_HISTORICO_DIR en apps/api/.env y reiniciar (ver docs/instalacion-vm.md).
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const api = join(raiz, 'apps', 'api');

/** Escritorio real del usuario (en Windows puede estar redirigido a OneDrive). */
function escritorio() {
  if (platform() === 'win32') {
    try {
      const ruta = execFileSync('powershell', ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop')"], {
        encoding: 'utf8',
      }).trim();
      if (ruta) return ruta;
    } catch {
      // Sin PowerShell: se usa la ruta habitual.
    }
  }
  return join(homedir(), 'Desktop');
}

const i = process.argv.indexOf('--carpeta');
const base = resolve(i > -1 && process.argv[i + 1] ? process.argv[i + 1] : join(escritorio(), 'LarokifarmOrders'));

const carpetas = {
  pedidos: join(base, 'Orders'),
  historico: join(base, 'Orders', 'History'),
  errores: join(base, 'Orders', 'Errors'),
  devoluciones: join(base, 'Returns'),
  devolucionesHistorico: join(base, 'Returns', 'History'),
  devolucionesErrores: join(base, 'Returns', 'Errors'),
  datos: join(base, 'Data'),
};
for (const c of Object.values(carpetas)) mkdirSync(c, { recursive: true });
console.log(`✔ Carpetas creadas en ${base}`);

writeFileSync(
  join(base, 'README.txt'),
  [
    'Plataforma de pedidos FEDICOM v3 - Larokifarm',
    '',
    'Orders\\          Pedidos nuevos (un fichero 0002_ddmmaa_hhmmss_NNN.ped por pedido). Los recoge Sage.',
    'Orders\\History\\ Sage mueve aquí los pedidos que ya ha importado.',
    'Orders\\Errors\\  Sage mueve aquí los pedidos que no ha podido importar.',
    'Returns\\         Devoluciones nuevas (DEV_<numero>.txt), con History\\ y Errors\\ igual que los pedidos.',
    'Data\\            Base de datos de pedidos (orders.sqlite) y usuarios (users.json).',
    '',
    'NO borrar la carpeta Data: ahí está el historial de pedidos de las farmacias.',
    'Orders y Returns son PROVISIONALES: cuando exista la carpeta compartida de WMSLAROKIFARM se cambian las rutas',
    'en apps\\api\\.env (PEDIDOS_DIR, PEDIDOS_HISTORICO_DIR, DEVOLUCIONES_DIR, DEVOLUCIONES_HISTORICO_DIR) y se reinicia.',
    '',
  ].join('\r\n'),
);

// usuarios.json: se parte del ejemplo (contraseñas de demo: cambiarlas antes de dar acceso a las farmacias).
const usuarios = join(carpetas.datos, 'users.json');
if (!existsSync(usuarios)) {
  copyFileSync(join(api, 'data', 'usuarios.ejemplo.json'), usuarios);
  console.log(`✔ ${usuarios} creado desde el ejemplo (contraseñas de DEMO: cámbialas antes de dar acceso).`);
} else {
  console.log(`• ${usuarios} ya existía: no se toca.`);
}

// .env de la API: solo si no existe (nunca se sobrescribe una configuración ya hecha).
const ficheroEnv = join(api, '.env');
if (existsSync(ficheroEnv)) {
  console.log(`• ${ficheroEnv} ya existía: no se toca. Revisa que las rutas apunten a ${base}.`);
} else {
  const valores = {
    NODE_ENV: 'production',
    CORS_ORIGIN: '',
    WEB_DIR: '../web/out',
    JWT_SECRET: randomBytes(48).toString('hex'),
    USUARIOS_FICHERO: usuarios,
    SAGE_MODO: 'sql',
    SAGE_PREFIJO_TABLAS: 'Sage.dbo',
    DB_FICHERO: join(carpetas.datos, 'orders.sqlite'),
    PEDIDOS_DIR: carpetas.pedidos,
    PEDIDOS_HISTORICO_DIR: carpetas.historico,
    DEVOLUCIONES_DIR: carpetas.devoluciones,
    DEVOLUCIONES_HISTORICO_DIR: carpetas.devolucionesHistorico,
  };
  const contenido = readFileSync(join(api, '.env.example'), 'utf8').replace(/^([A-Z_]+)=.*$/gm, (linea, clave) =>
    clave in valores ? `${clave}=${valores[clave]}` : linea,
  );
  writeFileSync(ficheroEnv, contenido);
  console.log(`✔ ${ficheroEnv} creado (clave JWT nueva, Sage en modo sql, rutas de ${base}).`);
}

console.log(`
Siguiente:
  1. Abre apps\\api\\.env y pon la contraseña de PIVOT en SAGE_PASSWORD= (sin comillas salvo que lleve # o espacios).
  2. pnpm build
  3. pnpm start        → http://localhost:3100
`);
