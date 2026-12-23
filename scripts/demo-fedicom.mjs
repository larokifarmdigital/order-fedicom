#!/usr/bin/env node
/**
 * Demo FEDICOM v3 para enseñar al cliente.
 *
 * Hace contra la API las mismas llamadas que haría un programa de farmacia
 * (Farmatic, Unycop…) siguiendo el PDF Fedicom-3.4.14, y enseña la respuesta
 * tal cual: código HTTP, cabecera Content-Api-Version y JSON.
 *
 * Uso:
 *   node scripts/demo-fedicom.mjs [URL] [usuario] [contraseña]
 *   (por defecto http://localhost:3100, laguna, demo1234)
 *
 * Pulsa Intro entre paso y paso para ir explicándolo. Con --seguido no espera.
 */
import { createInterface } from 'node:readline/promises';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const seguido = process.argv.includes('--seguido') || !process.stdin.isTTY;
const BASE = (args[0] ?? 'http://localhost:3100').replace(/\/$/, '');
const USUARIO = args[1] ?? 'laguna';
const PASSWORD = args[2] ?? 'demo1234';
const OTRO_USUARIO = USUARIO === 'torrents' ? 'laguna' : 'torrents';

const c = {
  titulo: (s) => `\x1b[1;36m${s}\x1b[0m`,
  gris: (s) => `\x1b[90m${s}\x1b[0m`,
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  mal: (s) => `\x1b[31m${s}\x1b[0m`,
  aviso: (s) => `\x1b[33m${s}\x1b[0m`,
};

const rl = seguido ? null : createInterface({ input: process.stdin, output: process.stdout });
let paso = 0;

async function pausa() {
  if (rl) await rl.question(c.gris('\n   [Intro para continuar] '));
}

async function llamar({ titulo, pdf, explicacion, metodo, ruta, token, cuerpo, esperado }) {
  paso += 1;
  console.log(`\n${c.titulo(`━━ Paso ${paso}. ${titulo}`)}  ${c.gris(`(PDF ${pdf})`)}`);
  console.log(c.gris(`   ${explicacion}`));
  console.log(`\n   ${c.aviso('►')} ${metodo} ${ruta}`);
  if (token) console.log(c.gris(`     Authorization: Bearer ${token.slice(0, 24)}…`));
  if (cuerpo) console.log(sangrar(JSON.stringify(ocultarPassword(cuerpo), null, 2), 5));

  const res = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: {
      Accept: 'application/json',
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await res.text();
  let json;
  try {
    json = JSON.parse(texto);
  } catch {
    json = texto;
  }

  const coincide = res.status === esperado;
  console.log(`\n   ${c.aviso('◄')} HTTP ${(coincide ? c.ok : c.mal)(String(res.status))}  ${c.gris(`(esperado: ${esperado})`)}`);
  console.log(c.gris(`     Content-Api-Version: ${res.headers.get('content-api-version') ?? '— FALTA —'}`));
  console.log(sangrar(JSON.stringify(acortarToken(json), null, 2), 5));
  await pausa();
  return { status: res.status, json };
}

function sangrar(texto, n) {
  return texto
    .split('\n')
    .map((l) => ' '.repeat(n) + l)
    .join('\n');
}
function ocultarPassword(o) {
  return o && typeof o === 'object' && 'password' in o ? { ...o, password: '••••••••' } : o;
}
function acortarToken(o) {
  return o && typeof o === 'object' && 'auth_token' in o ? { auth_token: `${String(o.auth_token).slice(0, 40)}…` } : o;
}

async function main() {
  console.log(c.titulo('\nDemo FEDICOM v3.4.14 · Larokifarm'));
  console.log(c.gris(`API: ${BASE}   ·   Sin web: así llamaría un programa de farmacia.\n`));

  try {
    await fetch(`${BASE}/api/web/salud`);
  } catch {
    console.error(c.mal(`No se puede conectar con ${BASE}. Arranca la API (pnpm start o pnpm dev:api).`));
    process.exit(1);
  }

  await llamar({
    titulo: 'Contraseña incorrecta',
    pdf: '5.1 y anexo 8',
    explicacion: 'Un login fallido devuelve el error oficial AUTH-005, con el formato [{codigo, descripcion}].',
    metodo: 'POST',
    ruta: '/api/authenticate',
    cuerpo: { user: USUARIO, password: 'contraseña-mala' },
    esperado: 401,
  });

  const login = await llamar({
    titulo: 'Autenticación',
    pdf: '5.1',
    explicacion: 'El programa de farmacia se identifica y recibe un auth_token (JWT) para las siguientes llamadas.',
    metodo: 'POST',
    ruta: '/api/authenticate',
    cuerpo: { user: USUARIO, password: PASSWORD },
    esperado: 201,
  });
  const token = login.json?.auth_token;
  if (!token) {
    console.error(c.mal('No se obtuvo auth_token: revisa usuario y contraseña.'));
    process.exit(1);
  }

  const sinToken = {
    titulo: 'Pedido sin token',
    pdf: '5.3.1 y anexo 8',
    explicacion: 'Sin Authorization: Bearer no se puede pedir nada → AUTH-001.',
    metodo: 'POST',
    ruta: '/api/pedidos',
    cuerpo: { codigoCliente: 'x', numeroPedidoOrigen: 'x', lineas: [] },
    esperado: 401,
  };
  await llamar(sinToken);

  // codigoCliente sale del token: es el de la farmacia que ha entrado.
  const codigoCliente = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).codigoCliente;
  // Máximo 10 caracteres (PDF 7.2). Uno nuevo en cada demo para que no salga como duplicado.
  const numeroPedidoOrigen = `DEMO${Date.now().toString().slice(-6)}`;
  const pedido = {
    codigoCliente,
    numeroPedidoOrigen,
    observaciones: 'Pedido de demostración FEDICOM',
    lineas: [
      { codigoArticulo: '650001', cantidad: 2 },
      { codigoArticulo: '650002', cantidad: 10 },
      { codigoArticulo: '650003', cantidad: 5 },
      { codigoArticulo: '9999999', cantidad: 1 },
    ],
  };

  const creado = await llamar({
    titulo: 'Crear pedido',
    pdf: '5.3.1',
    explicacion:
      'Mismo formato que el ejemplo del PDF. Fíjate en la respuesta: numeroPedido, fechaPedido, precio, ' +
      'cantidadFalta y las incidencias LIN-PED-WARN-001 (sin existencias) y LIN-PED-WARN-004 (desconocido).',
    metodo: 'POST',
    ruta: '/api/pedidos',
    token,
    cuerpo: pedido,
    esperado: 201,
  });
  const numeroPedido = creado.json?.numeroPedido;

  await llamar({
    titulo: 'Reenviar el mismo pedido',
    pdf: '5.3.1 y anexo 8',
    explicacion:
      'Si el programa de farmacia reintenta (se cortó la red), no se duplica: devuelve el pedido ORIGINAL con PED-ERR-008.',
    metodo: 'POST',
    ruta: '/api/pedidos',
    token,
    cuerpo: pedido,
    esperado: 200,
  });

  if (numeroPedido) {
    await llamar({
      titulo: 'Consultar el pedido',
      pdf: '5.3.3',
      explicacion: 'Con el numeroPedido que devolvimos, la farmacia puede volver a consultarlo.',
      metodo: 'GET',
      ruta: `/api/pedidos/${encodeURIComponent(numeroPedido)}`,
      token,
      esperado: 200,
    });

    // Otra farmacia intenta ver ese pedido: no debe poder.
    const otro = await fetch(`${BASE}/api/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: OTRO_USUARIO, password: PASSWORD }),
    }).then((r) => r.json());
    if (otro?.auth_token) {
      await llamar({
        titulo: `Otra farmacia (${OTRO_USUARIO}) intenta ver ese pedido`,
        pdf: '5.3.3 y anexo 8',
        explicacion: 'Cada farmacia solo ve SUS pedidos: para las demás ese pedido "no existe" → PED-ERR-001.',
        metodo: 'GET',
        ruta: `/api/pedidos/${encodeURIComponent(numeroPedido)}`,
        token: otro.auth_token,
        esperado: 404,
      });
    }
  }

  await llamar({
    titulo: 'Pedir en nombre de otra farmacia',
    pdf: '5.3.1 y anexo 8',
    explicacion: 'El codigoCliente tiene que ser el de la farmacia que ha entrado → PED-ERR-002.',
    metodo: 'POST',
    ruta: '/api/pedidos',
    token,
    cuerpo: { ...pedido, codigoCliente: '430000099', numeroPedidoOrigen: `${numeroPedidoOrigen.slice(0, 9)}X` },
    esperado: 400,
  });

  console.log(`\n${c.ok('✔ Demo terminada.')}`);
  if (numeroPedido) {
    console.log(c.gris(`  El pedido ${numeroPedido} ya está en la carpeta de Sage y en «Mis pedidos» de la web.`));
  }
  rl?.close();
}

main().catch((e) => {
  console.error(c.mal(String(e?.stack ?? e)));
  rl?.close();
  process.exit(1);
});
