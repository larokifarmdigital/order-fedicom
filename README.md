# Larokifarm · Pedidos FEDICOM v3

Web de pedidos para las farmacias de Larokifarm + web service FEDICOM v3 conectado a Sage 200c.

- `apps/api` — NestJS: autenticación, catálogo (stock de Sage), pedidos FEDICOM, fichero para Sage.
- `apps/web` — Next.js: login, buscador, carrito, envío y resultado, historial.
- `packages/fedicom` — tipos y códigos del protocolo (del PDF).
- `docs/` — arquitectura, pendientes y el PDF de FEDICOM.

Contexto completo para Claude Code: [`CLAUDE.md`](./CLAUDE.md).

## Arrancar en tu Mac (primera vez)

Requisitos: **Node 22+** y **pnpm** (`npm install -g pnpm`).

```bash
# 1. Dependencias
pnpm install

# 2. Configuración de la API
cp apps/api/.env.example apps/api/.env
cp apps/api/data/usuarios.ejemplo.json apps/api/data/usuarios.json
#    Edita apps/api/.env y pon un JWT_SECRET largo.

# 3. Configuración de la web
cp apps/web/.env.example apps/web/.env.local

# 4. Arrancar todo
pnpm dev
```

- Web: http://localhost:3001
- API: http://localhost:3100/api/web/salud

Usuarios de ejemplo (contraseña `demo1234`, **cámbiala antes de producción**):
`laguna`, `torrents`, `broggi`, `chamarro` y `admin`.

## Datos de ejemplo o datos reales de Sage

En `apps/api/.env`:

- `SAGE_MODO=csv` → usa `apps/api/data/articulos-ejemplo.csv` (20 artículos inventados). Funciona en cualquier sitio.
- `SAGE_MODO=sql` → usa SQL Server real. Solo desde la oficina. Rellena `SAGE_HOST`, `SAGE_USER`, `SAGE_PASSWORD`.
  Si la consulta falla por el servidor enlazado, cambia `SAGE_PREFIJO_TABLAS` de `SQLMURANO.Sage.dbo` a `Sage.dbo`.

Comprueba la conexión en http://localhost:3100/api/web/salud (`"conectado": true`).

## Crear usuarios

```bash
pnpm --filter @larokifarm/api crear-usuario -- laguna MiClaveSegura 430000001 "Farmacia Laguna"
```

Copia el resultado en `apps/api/data/usuarios.json`.

## Probar la API a mano

```bash
# Login (FEDICOM 5.1)
curl -X POST localhost:3100/api/authenticate -H 'Content-Type: application/json' \
  -d '{"user":"laguna","password":"demo1234"}'

# Pedido (FEDICOM 5.3)
curl -X POST localhost:3100/api/pedidos -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' \
  -d '{"codigoCliente":"430000001","numeroPedidoOrigen":"PRUEBA01","lineas":[{"codigoArticulo":"650001","cantidad":2}]}'
```

El fichero de pedido aparece en `apps/api/tmp/fedicomv3/`. Para simular que Sage lo recoge, muévelo a `Historico/`.

## Producción (VM Windows)

```bash
git pull
pnpm install
pnpm build          # genera apps/api/dist y apps/web/out
pnpm start          # NestJS sirve la web y la API en el mismo puerto
```

Instalación paso a paso en la máquina virtual Windows: **`docs/instalacion-vm.md`**.
`pnpm preparar` crea en el Escritorio `LarokifarmOrders` (`Orders`, `Orders/History`, `Orders/Errors`, `Data`) y `apps/api/.env`.
La web de producción llama a `/api` (`apps/web/.env.production`).
