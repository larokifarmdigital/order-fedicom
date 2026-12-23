# API de pedidos — guía para quien llega nuevo

API en **NestJS** (TypeScript) que recibe pedidos y devoluciones de las farmacias de Larokifarm,
con el protocolo **FEDICOM v3** (`docs/fedicom/Fedicom-3.4.14.pdf`). La usan la web (`apps/web`) y,
en el futuro, programas de farmacia (Farmatic, Unycop…).

Lee primero el `CLAUDE.md` de la raíz (reglas del negocio). Este documento explica **el código**.

## 1. La idea en 30 segundos

```
Farmatic / web ──HTTP──▶ API ──lee (solo SELECT)──▶ SQL Server de Sage   (artículos, stock, albaranes)
                          │
                          ├──guarda──▶ BD propia (SQLite)                 (pedidos, devoluciones)
                          │
                          └──escribe──▶ ….ped / DEV_….txt en una carpeta ──▶ Sage los importa
```

- **Sage es de solo lectura.** Nunca se escribe en su BD. Los pedidos le llegan **por fichero**.
- La **BD propia** guarda lo nuestro: pedidos, devoluciones y su estado.
- Un **vigilante** mira cada 30 s si Sage ya recogió cada fichero y actualiza el estado.

## 2. Carpetas de `src/`

| Carpeta | Qué hay | Empieza leyendo |
|---|---|---|
| `main.ts`, `app.module.ts` | Arranque y lista de módulos | `app.module.ts` |
| `config/` | **Toda** la configuración (`.env` validado con zod). Si falta algo, la API no arranca y dice qué | `env.ts` |
| `auth/` | Login (`POST /api/authenticate`), token JWT, quién es cada farmacia | `auth.service.ts`, `jwt.guard.ts` |
| `sage/` | Lectura de Sage. **Puerto** + dos adaptadores (SQL real / CSV de ejemplo) | `sage.port.ts` |
| `catalogo/` | Búsqueda de artículos y disponibilidad | `catalogo.service.ts` |
| `pedidos/` | Pedidos FEDICOM 5.3 | `pedidos.service.ts` |
| `devoluciones/` | Devoluciones FEDICOM 5.4 (y los albaranes que usa la web para elegir qué devolver) | `devoluciones.service.ts`, `reglas-devolucion.ts` |
| `albaranes/` | Albaranes FEDICOM 5.6 (Farmatic los descarga) y confirmación de recepción 5.7 | `albaranes.service.ts`, `albaran-fedicom.ts` |
| `db/` | BD propia: conexión, tablas, migraciones, numeración | `esquema.ts`, `migraciones.ts` |
| `common/` | Piezas compartidas: errores FEDICOM, Mutex, tiempo límite, **envío de ficheros a Sage** | `envio-sage.ts` |
| `salud/` | `GET /api/web/salud` (¿está viva? ¿conecta con Sage?) | — |

## 3. Cómo viaja una petición (ejemplo: crear un pedido)

```
POST /api/pedidos
  │
  ├─ JwtGuard (auth/jwt.guard.ts) ......... ¿token válido? → sesión con codigoCliente y rol
  ├─ PedidosController (pedidos.controller.ts) solo recibe y responde (pone el código HTTP)
  └─ PedidosService.crear (pedidos.service.ts) — la lógica, en 5 pasos con nombre:
       1. validar()            → zod (pedido.schema.ts) → errores FEDICOM si algo está mal
       2. ¿reintento?          → mismo numeroPedidoOrigen = se devuelve el original (no se duplica)
       3. resolverLineas()     → repartirStock() (reparto-stock.ts): lo que se sirve y lo que falta
       4. guardar()            → BD propia, estado ENVIANDO (ANTES de escribir el fichero)
       5. enviarASage()        → enviarFichero() (common/envio-sage.ts) → EN_CARPETA
```

Las **devoluciones** siguen el mismo camino (`devoluciones.service.ts`), con sus reglas en
`reglas-devolucion.ts` (plazo, artículo en el albarán, no devolver más de lo servido…).

## 4. Patrones que vas a ver (y por qué)

**Puerto y adaptador.** Un *puerto* es una interfaz (`SagePort`, `PedidosRepository`…) con un `Symbol`
para inyectarla. El servicio solo conoce el puerto; el *adaptador* concreto se elige en el módulo.
Así los tests usan un Sage falso, y pasar de SQLite a SQL Server no toca la lógica.

```ts
// sage.port.ts                       // sage.module.ts elige el adaptador según SAGE_MODO
export interface SagePort { … }       useClass: env.SAGE_MODO === 'sql' ? SageSqlAdapter : SageCsvAdapter
export const SAGE_PORT = Symbol();
```

**Errores FEDICOM.** Nunca lances un `Error` genérico hacia el cliente: usa
`throw new FedicomException(404, 'PED-ERR-001')`. Los códigos y descripciones salen de
`packages/fedicom/src/codigos.ts` (copiados del PDF). El filtro (`common/fedicom-exception.filter.ts`)
los convierte en `[{ codigo, descripcion }]`.

**Mutex.** Pedidos y devoluciones se procesan **de uno en uno** (`common/mutex.ts`). Sin él, dos farmacias
podrían llevarse a la vez la última caja, o dos devoluciones superar juntas lo servido.

**Funciones puras para las reglas.** Lo que decide (`repartirStock`, `comprobarLinea`, `dentroDePlazo`,
`siguienteEstado`) no toca BD ni red: recibe datos y devuelve un resultado. Son las más fáciles de
entender y de probar; mira sus `*.spec.ts`.

**Estados del envío a Sage.** Están explicados una sola vez, con dibujo, en `common/envio-sage.ts`.

## 5. Recetas

**Añadir un endpoint propio** (no FEDICOM):
1. Método en el servicio del módulo (la lógica).
2. Método en el controlador con `@Get()`/`@Post()` (solo recibe y devuelve).
3. La ruta **empieza por `web/`** (`/api/web/…`) y lleva el comentario `Propio (no FEDICOM)`: así nunca choca
   con una ruta del protocolo (`/pedidos`, `/albaranes`…). Todo lo que no lleva `/web/` es FEDICOM.
4. Test en el `*.spec.ts` del servicio.

**Leer un dato nuevo de Sage:**
1. Añádelo a `SagePort` (`sage/sage.port.ts`).
2. Impleméntalo en `sage-sql.adapter.ts` (**solo `SELECT`**, siempre con parámetros `@x`, nunca concatenando texto del usuario) y en `sage-csv.adapter.ts` (datos de ejemplo).
3. **Nunca** devuelvas a la web `PrecioCompra`, `PrecioMedio`, `MargenD`, `MargenF`, `ValorSaldo`, `CodigoProveedor`.

**Cambiar la BD propia:**
1. Añade una migración **nueva** en `db/migraciones.ts` (`'0003-…'`). **Nunca** edites una ya aplicada.
2. Actualiza los tipos en `db/esquema.ts`.

**Nueva variable de configuración:** en `config/env.ts` (con su valor por defecto y comentario) y en `.env.example`.

## 6. Comandos

```bash
pnpm --filter @larokifarm/api dev        # arranca con recarga (puerto 3100)
pnpm --filter @larokifarm/api test       # tests (Vitest)
pnpm --filter @larokifarm/api typecheck  # comprobar tipos
```

Sin acceso a Sage (fuera de la oficina): `SAGE_MODO=csv` en `apps/api/.env` usa artículos y albaranes de ejemplo.

## 7. Reglas que no se rompen

- Sage **solo lectura**. Los pedidos y devoluciones entran a Sage **solo por fichero**.
- Ficheros **atómicos** (`.tmp` → `.ped` / `.txt`): Sage nunca lee uno a medias (`common/carpeta-sage.ts`).
- Una farmacia solo ve y crea lo **suyo** (`codigoCliente` del token). El admin consulta todo pero no crea.
- Rutas, campos y códigos FEDICOM se copian **tal cual** del PDF. Responden con y sin `/api` (`/authenticate`, `/pedidos`…): Farmatic usa solo `http://servidor:puerto` (`common/rutas-fedicom.middleware.ts`). Cada llamada deja una línea `[HTTP]` en el log (sin el cuerpo).
- TypeScript estricto, sin `any`; imports con `.js`; comentarios en español.
