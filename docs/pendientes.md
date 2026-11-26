# Pendientes

## Bloqueantes (del cliente)

- [ ] **Formato del fichero de pedido** que lee Sage de `\\WMSLAROKIFARM\Fedicomv3\`. Pedir ficheros reales de los pedidos v1/v2 actuales y su especificación (probablemente FEDICOM 2, texto de ancho fijo). Hasta entonces: `FicheroPedidoJsonProvisionalWriter`.
- [ ] **Quién mueve el fichero a `\Historico\`**: ¿su proceso al leerlo o nuestro sistema? (Hoy suponemos que lo mueve su proceso y detectamos la recogida porque el fichero desaparece.)
- [ ] Mensaje del cliente cortado: "la información que pongas en el fichero de comunicación, pued…".
- [ ] Qué significan las descripciones con `!!!` y si existe un campo de baja en Sage para filtrar artículos.
- [ ] Cómo entran las **devoluciones** en Sage (¿también por fichero?).
- [ ] Confirmar que los códigos 430000001… son los que van en el fichero de pedido.

## Infraestructura (Rafa)

- [ ] Máquina virtual Windows: 2 vCPU, 4–8 GB RAM, 40–60 GB disco, IP interna fija.
- [ ] Acceso AnyDesk a la VM.
- [ ] Acceso desde la VM a SQL Server (192.168.71.102) y a `\\WMSLAROKIFARM\Fedicomv3\` con permiso de escritura.
- [ ] Puerto 443 accesible desde la VPN de las farmacias.
- [ ] Registros DNS en cdmon: `pedidos.larokifarm.es` → IP interna + CNAME para validación ACME.

## Desarrollo

- [x] BD propia para pedidos (Kysely + SQLite). F1.
- [ ] Pasar los usuarios a la BD propia (con el panel de administración, F6). Hoy siguen en `data/usuarios.json`.
- [ ] Decidir si la BD propia se queda en SQLite o pasa a una base nueva en el SQL Server (cuando exista la VM).
- [ ] Writer del fichero con el formato real.
- [ ] Devoluciones (FEDICOM 5.4): API + pantallas. Requiere `numeroAlbaran` y `fechaAlbaran` (la farmacia debe conocerlos).
- [ ] Panel de administración: farmacias y usuarios, pedidos con su estado, errores, estado de conexión con Sage y carpeta.
- [ ] PWA: manifest, service worker, cola de pedidos sin conexión (necesita HTTPS).
- [ ] Endpoint de versiones (FEDICOM 5.2).
- [ ] Logs a fichero con rotación y alertas si Sage no recoge ficheros en X minutos.
- [x] Limitar intentos de login: 5 fallos seguidos → 15 min bloqueado (429). En memoria.
- [x] Tests de la lógica de pedidos: faltas, pendientes, duplicados, concurrencia, fallos de carpeta (`pnpm test`). F1.
- [ ] Tests de contrato FEDICOM con los ejemplos del PDF.
- [ ] Script de despliegue en Windows (pull, build, reiniciar servicio) y guía de instalación.

## Antes de producción (revisión de seguridad)

- [ ] **Contraseñas reales**: hoy todos los usuarios (también `admin`) usan `demo1234`. Una distinta y larga por usuario.
- [ ] `helmet` (cabeceras de seguridad) y límite explícito del body JSON (`256kb`) en `main.ts`.
- [ ] Limitar la longitud de `q` en `/api/catalogo` (100 caracteres).
- [ ] `usuarios.json` mal editado → hoy da 500 en todos los logins. Capturar, avisar en el log y responder 503.
- [ ] Desactivar un usuario no invalida su token hasta que caduca (`JWT_EXPIRA`). Valorar comprobar `activo` en el guard.
- [ ] TLS hacia SQL Server (`encrypt`) si el servidor lo soporta.
- [ ] Al pasar a SQL Server: recortar `descripcion_articulo` a 200 caracteres (SQLite no aplica el `nvarchar(n)`; SQL Server da error).
- [ ] Barrido de ficheros `.tmp` huérfanos en la carpeta de Sage (si el proceso muere a mitad de escritura).
- [ ] `PEDIDOS_HISTORICO_DIR` obligatorio en producción (sin él, "no está en la carpeta" se da por recogido).

