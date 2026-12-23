# CLAUDE.md — Plataforma de pedidos FEDICOM v3 · Larokifarm

Última actualización: 2026-12-23

Contexto permanente del proyecto para Claude Code. Léelo entero antes de proponer o cambiar nada.

## Qué es

Larokifarm es un **distribuidor farmacéutico**. Sus 4 farmacias hacen pedidos hoy con FEDICOM v1/v2.
**Giro del cliente:** las farmacias pedirán desde **Farmatic** (su programa de farmacia) por FEDICOM v3 contra esta API, no desde nuestra web. Este proyecto les da:

1. Un **web service FEDICOM v3** (lo principal) que recibe pedidos y devoluciones (5.4) de Farmatic (y en el futuro de Unycop…).
2. Una **web propia** (PWA) con buscador de artículos, pedidos y devoluciones; queda sobre todo para el **admin** de Larokifarm (modo solo consulta; propuesta del backoffice en `docs/propuesta-backoffice.md`).

Configuración en Farmatic: URL base `http://servidor:3100` (sin `/api`), usuario y contraseña de la farmacia (`Data\users.json`) y `codigoCliente` (430000001…).

Flujo de un pedido:
```
Farmatic (o la web, por VPN) → API NestJS → consulta stock en SQL Server (Sage 200c, solo lectura)
                                          → guarda el pedido en su BD
                                          → escribe un FICHERO .ped en \\WMSLAROKIFARM\Fedicomv3\
Sage 200c lee esa carpeta cada 4 min → pasa el pedido a Mecalux (almacén) → el fichero va a \Historico\
```

## Despliegue (decidido)

- Todo **local**: la **VM Windows 10 Pro existente del cliente**, en un servidor físico de la oficina, 24 h. Tiene automatizaciones en producción: **desconectar la sesión, nunca cerrarla**.
- Las farmacias entran por la **VPN privada** de Larokifarm. **Nada expuesto a internet.**
- **Un solo proceso Node**: NestJS sirve la API (`/api/*`) **y** la web compilada (`apps/web/out`). Sin Apache.
- HTTPS con subdominio interno (ej. `pedidos.larokifarm.es` → IP interna) y Let's Encrypt (validación DNS; dominio en cdmon).
- Instalación en la VM: Node 24 + Git → `git clone` → `pnpm install` → `pnpm preparar` → contraseña PIVOT en `apps/api/.env` → `pnpm build` → `pnpm start` (guía: `docs/instalacion-vm.md`). `pnpm preparar` (`scripts/preparar.mjs`) crea en el Escritorio `LarokifarmOrders\{Orders,Returns}\{History,Errors}` y `Data\` (nombres de carpetas en inglés y sin guiones: costumbre del cliente) y el `.env` de producción; `Orders` es provisional hasta que Joan Carles pase la ruta de la carpeta compartida en WMSLAROKIFARM (cambiar `PEDIDOS_DIR` y `PEDIDOS_HISTORICO_DIR`; lo mismo con `DEVOLUCIONES_*` para `Returns`). En desarrollo las carpetas son `apps/api/tmp/{orders,returns}`.
- **Trampa**: `better-sqlite3` va en `ignoredBuiltDependencies` de `pnpm-workspace.yaml`, **no** en `onlyBuiltDependencies`. La v13 trae binarios precompilados (`prebuilds/win32-x64.node`) y la VM no tiene Visual Studio, así que `node-gyp rebuild` fallaba en `pnpm install`. No hace falta compilador en la VM; usar Node 24 LTS.
- La BD propia sigue en **SQLite** (decidido: no Neon).
- Más adelante, **servicio de Windows** (NSSM). Actualizar: `git pull` → `pnpm install` → `pnpm build` → reiniciar.
- La VM puede tener solo **4 GB de RAM**: nada de Docker en la VM; si compilar Next da problemas, se compila en el Mac.
- Desarrollo: en un **Mac**, desde la oficina (llega a SQL Server por la red local).

## Estructura (monorepo pnpm)

```
apps/api        NestJS 12 (ESM). Módulos: auth, sage, catalogo, pedidos, devoluciones, albaranes, salud (+ `common`, `db`, `config`)
apps/web        Next.js 16, export estático, por features (auth, catalogo, carrito, pedidos, devoluciones; rutas `/devoluciones` y `/devoluciones/nueva`)
packages/fedicom  Tipos y códigos del protocolo (sección 7 y anexo 8 del PDF; incluye Albaran, ConfirmacionAlbaran y los códigos ALB-ERR, CONF-ERR, LIN-CONF-ERR). Fuente única de verdad.
docs/           Arquitectura, pendientes, formatos de fichero, instalación en la VM, PDF de FEDICOM
scripts/        preparar.mjs (despliegue), demo
```

Por qué monorepo: un solo desarrollador, tipos FEDICOM compartidos entre front y back, un solo `git pull` en el servidor.

## Reglas del dominio (no negociables)

- **FEDICOM**: rutas, nombres de campos, códigos de error/incidencia y formato de errores `[{codigo, descripcion}]` se copian **exactamente** del PDF (`docs/fedicom/`). Fechas: `dd/MM/yyyy` y `dd/MM/yyyy HH:mm:ss`. Cabecera `Content-Api-Version` en todas las respuestas. Auth: `POST /api/authenticate` → `auth_token` (JWT) y `Authorization: Bearer`.
- **Rutas con y sin `/api`**: las rutas FEDICOM responden también sin prefijo (`/authenticate`, `/pedidos`…) porque Farmatic usa la URL base sin `/api`. Lo hace `common/rutas-fedicom.middleware.ts` reescribiendo a `/api`. Trampa: un GET sin `Authorization` que acepta `text/html` se deja a la web, porque `/pedidos/` y `/devoluciones/` también son páginas.
- `GET /endpoint-fedicom-protocol-versions` (FEDICOM 5.2) en `salud/versiones.controller.ts`.
- Cada petición a la API registra una línea `[HTTP]` (método, ruta, estado, ms, ip, software-id). **Nunca** el cuerpo.
- Endpoints que FEDICOM no define (catálogo, historial, albaranes para devolver, salud, admin) son **propios** y viven bajo `/api/web/…` (`web/catalogo`, `web/pedidos`, `web/devoluciones`, `web/albaranes`, `web/salud`). **Regla: todo lo que no lleva `/web/` es FEDICOM.** Los controladores de pedidos y devoluciones usan `@Controller()` con la ruta completa en cada método; el de la web de devoluciones es `AlbaranesDevolucionController`.
- **Albaranes FEDICOM 5.6 y 5.7** (`apps/api/src/albaranes/`, detalle en su README): `GET /albaranes` (máx. 50, `X-Total-Count`, por defecto último año), `GET /albaranes/{numeroAlbaran}` (también con la barra sin codificar: `:serie/:numero`; PDF → 406 `ALB-ERR-999`) y `POST /albaranes/confirmacion` (guarda en la tabla propia `confirmaciones_albaran`, migración `0004`). Todo se lee de Sage con `SagePort.albaranesCompletos`, **nunca** `PrecioCoste` ni `ImporteCoste`. `numeroAlbaran` = «Serie/Número»; Sage reinicia la numeración cada año, gana el más reciente. El total se calcula redondeando impuestos por grupo para coincidir con `ImporteLiquido` de Sage (mapeo puro en `albaran-fedicom.ts`, con test). Las líneas se enlazan con nuestros pedidos LK por `CabeceraPedidoCliente.Ruta` (acaba en el nombre del `.ped`) y `pedidos.fichero`. No se envía caducidad: `FechaCaduca` viene vacía en Sage.
- **Sage es solo lectura.** Nunca escribir en la BD de Sage. Los pedidos entran a Sage **solo** por fichero en la carpeta.
- **Nunca** enviar al navegador `PrecioCompra`, `PrecioMedio`, `MargenD`, `MargenF`, `ValorSaldo`, `CodigoProveedor`.
- **Stock**: `StockVirtual = Σ UnidadSaldo − Σ PendienteServir` de los almacenes **000 y 001**. La farmacia solo ve **disponible / no disponible**.
- **Stock real** = stock de Sage − unidades de pedidos ya escritos en la carpeta que Sage aún no ha importado (estado `EN_CARPETA`).
- **Concurrencia**: los pedidos se procesan **de uno en uno** (`Mutex`) para no asignar dos veces la última unidad.
- La pantalla es orientativa; **la comprobación definitiva es al enviar** el pedido. Si algo se agotó → `cantidadFalta` + `LIN-PED-WARN-001`.
- Una farmacia solo puede pedir y consultar **sus** pedidos y devoluciones (`codigoCliente` del token). El **admin** ve los de todas las farmacias (con el nombre de la farmacia), **no crea** (error AUTH-006) y la web lo lleva al historial.
- `MOSTRAR_DATOS_SAGE=true` (solo pruebas, en producción `false`) habilita la vista del albarán en bruto; las columnas privadas se filtran siempre en `sage/columnas-privadas.ts`.
- **Códigos de artículo**: Farmatic envía `codigoArticulo` como CN7 (con dígito de control) o EAN13; el `CodigoArticulo` de Sage es el CN de 6 dígitos. `pedidos/codigos-articulo.ts` (puro, con test) traduce: 7 dígitos → quita el control; 13 → `SagePort.codigosPorEan` (`Articulos.CodigoAlternativo`) o, si no está y empieza por `847000`, dígitos 7-12; otro → igual. La respuesta a la farmacia **devuelve siempre el código que envió** (regla FEDICOM); el de Sage se guarda en `pedido_lineas.codigo_sage` (migración `0003-codigo-sage`) y es el que usan el `.ped` y el stock pendiente (`coalesce` con `codigo_articulo` en filas antiguas). `LineaGuardada = LineaPedido & { codigoSage }`.
- Ocultar artículos "basura": descripción `xxx%`, `nooo%`, precio 0. (`!!!` parece promoción; ver `docs/articulos-ocultos.md`.)
- Escritura de ficheros **atómica** (`.tmp` + renombrar) para que Sage no lea un fichero a medias.

## Clientes (farmacias)

| Farmacia | codigoCliente |
|---|---|
| Laguna | 430000001 |
| Torrents | 430000002 |
| Broggi | 430000003 |
| Chamarro | 430000004 |

## Fuera de alcance por ahora

Códigos de barras, tarifas/descuentos por farmacia, facturas, PDF del albarán (hoy 406), servicio demorado (`PUT /pedidos`), mantener el canal v1/v2.

## Convenciones de código

- **Guía de la API para quien llega nuevo: `apps/api/README.md`** (carpetas, cómo viaja una petición, patrones y recetas). Lo común a pedidos y devoluciones vive en un solo sitio: estados y envío de ficheros a Sage en `common/envio-sage.ts`, numeración LK/DV en `db/numeracion.ts`, nombres de farmacia en `auth/nombres-farmacias.ts`. Las reglas de negocio son funciones puras con su test: `pedidos/reparto-stock.ts`, `devoluciones/reglas-devolucion.ts`.

- TypeScript estricto, sin `any`. Validación con **zod** en todas las entradas (API) y respuestas (web).
- API: BD propia con **Kysely** (hoy SQLite en `apps/api/data/pedidos.sqlite`; migraciones en `src/db/migraciones.ts`, nunca editar una ya aplicada). Puertos (interfaces + `Symbol`) y adaptadores por módulo (`SagePort` → `SageSqlAdapter` / `SageCsvAdapter`). Configuración solo en `apps/api/src/config/env.ts`.
- Web: estilo limpio y premium con la marca Larokifarm (tokens del backoffice; fuentes Gilroy y Geist Mono locales). **Iconos**: un `.svg` por icono en `src/shared/assets/icons/` usados con el componente `Icon`; sin lucide-react ni `<svg>` a mano. Organización **por feature** + Atomic Design en `shared/components`; axios en `shared/infrastructure/http` (publicApi / privateApi con interceptors); TanStack Query en `features/<x>/api`; zustand para sesión y carrito. Sin ceremonia vacía: use cases solo donde hay lógica.
- Imports ESM en la API **con extensión `.js`**.
- Comentarios y textos de la UI **en español**. Nombres de dominio en español (pedido, linea, farmacia…).
- Rutas de ficheros siempre con `path.join`/`resolve` (Mac en desarrollo, Windows en producción).
- Secretos solo en `.env` (nunca en Git).

## Comandos

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # y rellenar
cp apps/api/data/usuarios.ejemplo.json apps/api/data/usuarios.json
pnpm dev            # API :3100 + web :3001 (la web usa NEXT_PUBLIC_API_URL; en build, `apps/web/.env.production` = `/api`)
pnpm build          # fedicom + api + web (out/)
pnpm start          # producción: API + web en un solo puerto (:3100)
pnpm preparar       # VM: carpetas en el Escritorio + apps/api/.env de producción
pnpm --filter @larokifarm/api crear-usuario -- <user> <clave> <codigoCliente> "<Nombre>" [admin]   # crea/actualiza en USUARIOS_FICHERO
pnpm typecheck
pnpm test           # tests de la API (Vitest)
```

`SAGE_MODO=csv` trabaja con datos de ejemplo; `SAGE_MODO=sql` con SQL Server real (solo desde la oficina).

## Estado y pendientes

Ver `docs/pendientes.md`. **Devoluciones** (FEDICOM 5.4) en `apps/api/src/devoluciones/` (mismo patrón que pedidos: Mutex, ENVIANDO→EN_CARPETA→RECOGIDO/REVISAR, fichero `DEV_<n>.txt`, vigilante); valida cada línea contra el albarán de Sage (solo lectura, `SagePort.albaran`): existe y es del cliente, artículo y línea (`ordenLineaAlbaran`), no más de lo servido menos lo ya devuelto, plazo `DEVOLUCIONES_PLAZO_DIAS`, motivos 11 y 13 no habilitados. Responde una lista: 201, o 206 con las líneas rechazadas en otra devolución sin número. Formato: `docs/formato-fichero-devolucion.md`. Carpetas comunes con pedidos en `common/carpeta-sage.ts`. El **fichero de pedido** usa el formato `.ped` que Sage ya importa del canal FEDICOM v1/v2 (formato v3, `docs/formato-fichero-pedido.md`): nombre `<prefijo>_ddmmaa_hhmmss_NNN.ped`, con prefijo `PEDIDOS_PREFIJO_FICHERO` (por defecto `0002`; **`0001` es el canal actual, nunca usarlo**); contenido en líneas de ancho fijo de 21 caracteres `codigoCliente(9)+codigoArticulo(6)+pedidas(3)+falta(3)`, CRLF. Sage crea la línea con `pedidas − falta` (queda en `CabeceraPedidoCliente.Ruta`). Implementado en `apps/api/src/pedidos/fichero-pedido.writer.ts` (`FicheroPedidoPedWriter`; `escribirAtomico` recibe el nombre completo). Consecuencias: máximo **999 unidades por línea** (schema y web) y el catálogo SQL solo ofrece artículos con código de **6 dígitos**. Si cambia el formato, cambiar doc y writer y subir la versión. Los `.ped` reales contienen datos de farmacias: están en `.gitignore` (`*.ped`, `/0001_*`), no commitearlos. Las devoluciones siguen en `DEV_<n>.txt`.
- **Pendiente conocido**: las devoluciones de Farmatic con CN7 aún no se traducen a CN6 (ver `docs/pendientes.md`).
