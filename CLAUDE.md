# CLAUDE.md — Plataforma de pedidos FEDICOM v3 · Larokifarm

Contexto permanente del proyecto para Claude Code. Léelo entero antes de proponer o cambiar nada.

## Qué es

Larokifarm es un **distribuidor farmacéutico**. Sus 4 farmacias hacen pedidos hoy con FEDICOM v1/v2.
Este proyecto les da:

1. Una **web propia** (PWA) para buscar artículos, ver si están disponibles y enviar pedidos y devoluciones.
2. Un **web service FEDICOM v3** que recibe esos pedidos (y en el futuro los de cualquier programa de farmacia: Farmatic, Unycop…).
3. Un **panel de administración** para Larokifarm.

Flujo de un pedido:
```
Farmacia (navegador, por VPN) → API NestJS → consulta stock en SQL Server (Sage 200c, solo lectura)
                                          → guarda el pedido en su BD
                                          → escribe un FICHERO en \\WMSLAROKIFARM\Fedicomv3\
Sage 200c lee esa carpeta cada 4 min → pasa el pedido a Mecalux (almacén) → el fichero va a \Historico\
```

## Despliegue (decidido)

- Todo **local**: una **máquina virtual Windows** dentro de un servidor físico de la oficina, encendida 24 h.
- Las farmacias entran por la **VPN privada** de Larokifarm. **Nada expuesto a internet.**
- **Un solo proceso Node**: NestJS sirve la API (`/api/*`) **y** la web compilada (`apps/web/out`). Sin Apache.
- HTTPS con subdominio interno (ej. `pedidos.larokifarm.es` → IP interna) y Let's Encrypt (validación DNS; dominio en cdmon).
- Se ejecuta como **servicio de Windows** (NSSM o similar). Despliegue: `git pull` → `pnpm build` → reiniciar servicio.
- La VM puede tener solo **4 GB de RAM**: nada de Docker en la VM; si compilar Next da problemas, se compila en el Mac.
- Desarrollo: en un **Mac**, desde la oficina (llega a SQL Server por la red local).

## Estructura (monorepo pnpm)

```
apps/api        NestJS 12 (ESM). Módulos: auth, sage, catalogo, pedidos, salud
apps/web        Next.js 16, export estático, por features (auth, catalogo, carrito, pedidos)
packages/fedicom  Tipos y códigos del protocolo (sección 7 y anexo 8 del PDF). Fuente única de verdad.
docs/           Arquitectura, pendientes, PDF de FEDICOM
```

Por qué monorepo: un solo desarrollador, tipos FEDICOM compartidos entre front y back, un solo `git pull` en el servidor.

## Reglas del dominio (no negociables)

- **FEDICOM**: rutas, nombres de campos, códigos de error/incidencia y formato de errores `[{codigo, descripcion}]` se copian **exactamente** del PDF (`docs/fedicom/`). Fechas: `dd/MM/yyyy` y `dd/MM/yyyy HH:mm:ss`. Cabecera `Content-Api-Version` en todas las respuestas. Auth: `POST /api/authenticate` → `auth_token` (JWT) y `Authorization: Bearer`.
- Endpoints que FEDICOM no define (catálogo, historial, admin) son **propios** y se marcan como tales en comentarios.
- **Sage es solo lectura.** Nunca escribir en la BD de Sage. Los pedidos entran a Sage **solo** por fichero en la carpeta.
- **Nunca** enviar al navegador `PrecioCompra`, `PrecioMedio`, `MargenD`, `MargenF`, `ValorSaldo`, `CodigoProveedor`.
- **Stock**: `StockVirtual = Σ UnidadSaldo − Σ PendienteServir` de los almacenes **000 y 001**. La farmacia solo ve **disponible / no disponible**.
- **Stock real** = stock de Sage − unidades de pedidos ya escritos en la carpeta que Sage aún no ha importado (estado `EN_CARPETA`).
- **Concurrencia**: los pedidos se procesan **de uno en uno** (`Mutex`) para no asignar dos veces la última unidad.
- La pantalla es orientativa; **la comprobación definitiva es al enviar** el pedido. Si algo se agotó → `cantidadFalta` + `LIN-PED-WARN-001`.
- Una farmacia solo puede pedir y consultar **sus** pedidos (`codigoCliente` del token).
- Ocultar artículos "basura": descripción `xxx%`, `nooo%`, precio 0. (`!!!` pendiente de confirmar.)
- Escritura de ficheros **atómica** (`.tmp` + renombrar) para que Sage no lea un fichero a medias.

## Clientes (farmacias)

| Farmacia | codigoCliente |
|---|---|
| Laguna | 430000001 |
| Torrents | 430000002 |
| Broggi | 430000003 |
| Chamarro | 430000004 |

## Fuera de alcance por ahora

Códigos de barras, tarifas/descuentos por farmacia, albaranes, facturas, servicio demorado (`PUT /pedidos`), mantener el canal v1/v2.

## Convenciones de código

- TypeScript estricto, sin `any`. Validación con **zod** en todas las entradas (API) y respuestas (web).
- API: BD propia con **Kysely** (hoy SQLite en `apps/api/data/pedidos.sqlite`; migraciones en `src/db/migraciones.ts`, nunca editar una ya aplicada). Puertos (interfaces + `Symbol`) y adaptadores por módulo (`SagePort` → `SageSqlAdapter` / `SageCsvAdapter`). Configuración solo en `apps/api/src/config/env.ts`.
- Web: organización **por feature** + Atomic Design en `shared/components`; axios en `shared/infrastructure/http` (publicApi / privateApi con interceptors); TanStack Query en `features/<x>/api`; zustand para sesión y carrito. Sin ceremonia vacía: use cases solo donde hay lógica.
- Imports ESM en la API **con extensión `.js`**.
- Comentarios y textos de la UI **en español**. Nombres de dominio en español (pedido, linea, farmacia…).
- Rutas de ficheros siempre con `path.join`/`resolve` (Mac en desarrollo, Windows en producción).
- Secretos solo en `.env` (nunca en Git).

## Comandos

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # y rellenar
cp apps/api/data/usuarios.ejemplo.json apps/api/data/usuarios.json
pnpm dev            # API :3000 + web :3001
pnpm build          # fedicom + api + web (out/)
pnpm start          # producción: API + web en un solo puerto
pnpm typecheck
pnpm test           # tests de la API (Vitest)
```

`SAGE_MODO=csv` trabaja con datos de ejemplo; `SAGE_MODO=sql` con SQL Server real (solo desde la oficina).

## Estado y pendientes

Ver `docs/pendientes.md`. El **formato del fichero de pedido** lo definimos nosotros: `docs/formato-fichero-pedido.md` (v1, CSV `;`), implementado en `apps/api/src/pedidos/fichero-pedido.writer.ts`. Si cambia el formato, cambiar los dos y subir la versión.
