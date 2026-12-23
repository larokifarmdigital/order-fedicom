# Pendientes

## Bloqueantes (del cliente)

- [x] **Formato del fichero de pedido**: v3 = el mismo `.ped` que Sage ya importa del canal actual (deducido de ficheros reales), prefijo `0002`. `docs/formato-fichero-pedido.md`, implementado en `FicheroPedidoPedWriter`.
- [ ] Confirmar con el responsable de Sage el prefijo `0002` y la carpeta (preguntas del apartado 7 del formato).
- [ ] Enviar `docs/formato-fichero-pedido.md` a quien configure la importación en Sage y que responda sus preguntas (apartado 7). ¿Quién es?
- [x] **Quién mueve el fichero a `\Historico\`**: Sage, al importarlo (confirmado). Sage pasa el pedido a Mecalux.
- [x] Carpetas nuevas y separadas de v1/v2: `\\WMSLAROKIFARM\Fedicomv3\` y `\Historico\`. Las crea Rafa al empezar las pruebas.
- [x] No hay Sage de pruebas: las primeras pruebas reales serán pedidos pequeños, avisando al almacén.
- [ ] Conservar el nombre del fichero al moverlo a `\Historico\` y usar `\Errores\` para los rechazados (pedido en el documento de formato).
- [ ] Mensaje del cliente cortado: "la información que pongas en el fichero de comunicación, pued…".
- [ ] Qué significan las descripciones con `!!!` y si existe un campo de baja en Sage para filtrar artículos. Ver `docs/articulos-ocultos.md` (101 ocultos, 19 con stock y precio 0).
- [ ] Cómo entran las **devoluciones** en Sage: propuesta de fichero en `docs/formato-fichero-devolucion.md` (preguntas en su apartado 8: plazo de 30 días, motivos, revisión, número de abono).
- [ ] Confirmar que los códigos 430000001… son los que van en el fichero de pedido.

## Infraestructura (Rafa)

- [x] VM: el cliente dice usar la VM existente (Windows 10 Pro, 8 GB, en el servidor local, con sus automatizaciones). Entrar por Escritorio remoto y **desconectar, nunca cerrar sesión**. SQL Server accesible desde ella.
- [x] Contraseña de PIVOT en `.env`; conexión a Sage real probada desde el Mac (prefijo `Sage.dbo`).
- [ ] Pedir al cliente que **PIVOT sea de solo lectura en SQL Server** (solo `SELECT`).
- [ ] **Carpeta compartida** en WMSLAROKIFARM con escritura para el usuario `Aramersa` de la VM: pedida a Joan Carles por correo (que la cree y pase la ruta). Mientras tanto, carpeta provisional `Escritorio\LarokifarmOrders\Orders` (`pnpm preparar`).
- [ ] Puerto 443 accesible desde la VPN de las farmacias.
- [ ] Registros DNS en cdmon: `pedidos.larokifarm.es` → IP interna + CNAME para validación ACME.

## Desarrollo

- [x] BD propia para pedidos (Kysely + SQLite). F1.
- [ ] Pasar los usuarios a la BD propia (con el panel de administración, F6). Hoy siguen en `data/usuarios.json`.
- [ ] Decidir si la BD propia se queda en SQLite o pasa a una base nueva en el SQL Server (cuando exista la VM).
- [x] Writer del fichero con el formato real (`.ped`).
- [x] Devoluciones (FEDICOM 5.4): API (`POST/GET /api/devoluciones`, 201/206 con líneas rechazadas) + pantallas «Devoluciones» y «Nueva devolución». La farmacia elige el albarán de una lista leída de Sage (búsqueda por nº o artículo); no tiene que saber el número.
- [ ] Estado «Abonada» con el número de abono, cuando Sage guarde nuestro `numeroDevolucion` (pregunta 5 del formato de devolución).
- [ ] Panel de administración: farmacias y usuarios, pedidos con su estado, errores, estado de conexión con Sage y carpeta.
- [ ] PWA: manifest, service worker, cola de pedidos sin conexión (necesita HTTPS).
- [ ] Endpoint de versiones (FEDICOM 5.2).
- [ ] Logs a fichero con rotación y alertas si Sage no recoge ficheros en X minutos.
- [x] Limitar intentos de login: 5 fallos seguidos → 15 min bloqueado (429). En memoria.
- [x] Tests de la lógica de pedidos: faltas, pendientes, duplicados, concurrencia, fallos de carpeta (`pnpm test`). F1.
- [ ] Tests de contrato FEDICOM con los ejemplos del PDF.
- [x] Guía de instalación en la VM Windows: `docs/instalacion-vm.md` (`pnpm preparar`).
- [ ] Servicio de Windows (NSSM) para que arranque sola tras un reinicio.

## Más adelante

- [ ] Propuesta de llevar los pedidos al backoffice (Vercel + Auth.js) con Cloudflare Tunnel: `docs/propuesta-backoffice.md`.
- [x] Albaranes FEDICOM 5.6 (`GET /albaranes`, `GET /albaranes/{numero}`) leyendo Sage y confirmación de recepción 5.7 (`POST /albaranes/confirmacion`, en la BD propia). Rutas propias movidas a `/api/web/…`.
- [ ] PDF del albarán (FEDICOM 5.6.2 con `Accept: application/pdf`; hoy responde 406): ¿Sage puede dejarlo en una carpeta, o lo generamos?
- [ ] Caducidad del lote en los albaranes: Sage no la guarda en `LineasAlbaranCliente.FechaCaduca` (vacía); en `AcumuladoStock` solo está en ~2 % de los lotes.
- [ ] Confirmar con el partner de Sage que guarda `Ruta` también para nuestros `.ped` (enlaza albarán → pedido LK y el filtro `numeroPedido`/`numeroPedidoOrigen`).
- [ ] Devoluciones desde Farmatic con CN7: hoy se compara el código tal cual con el del albarán (CN6) y daría LIN-DEV-ERR-003.
- [ ] Ver en la web del admin las confirmaciones de recepción (tabla `confirmaciones_albaran`).
- [ ] Estado «Servido» del pedido leyendo el albarán de Sage.

## Antes de producción (revisión de seguridad)

- [ ] **Contraseñas reales**: hoy todos los usuarios (también `admin`) usan `demo1234`. Una distinta y larga por usuario.
- [ ] `helmet` (cabeceras de seguridad) y límite explícito del body JSON (`256kb`) en `main.ts`.
- [ ] Limitar la longitud de `q` en `/api/web/catalogo` (100 caracteres).
- [ ] `usuarios.json` mal editado → hoy da 500 en todos los logins. Capturar, avisar en el log y responder 503.
- [ ] Desactivar un usuario no invalida su token hasta que caduca (`JWT_EXPIRA`). Valorar comprobar `activo` en el guard.
- [ ] TLS hacia SQL Server (`encrypt`) si el servidor lo soporta.
- [ ] Al pasar a SQL Server: recortar `descripcion_articulo` a 200 caracteres (SQLite no aplica el `nvarchar(n)`; SQL Server da error).
- [ ] Barrido de ficheros `.tmp` huérfanos en la carpeta de Sage (si el proceso muere a mitad de escritura).
- [ ] `PEDIDOS_HISTORICO_DIR` obligatorio en producción (sin él, "no está en la carpeta" se da por recogido).

