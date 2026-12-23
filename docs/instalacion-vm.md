# Instalación en la máquina virtual (Windows)

Guía paso a paso para dejar la plataforma funcionando en la VM de Larokifarm.
Tiempo aproximado: 30 minutos.

> **Cuidado: en la VM hay automatizaciones del cliente en producción.**
> - Al salir del Escritorio remoto, **cierra la ventana** (desconectar). **Nunca** «Cerrar sesión», «Apagar» ni «Reiniciar».
> - No instales nada que pida reiniciar. Node y Git no lo piden.

## 1. Instalar Node.js y Git (una sola vez)

1. **Node.js 24 LTS**: <https://nodejs.org> → «Windows Installer (.msi)» 64 bits → Siguiente, Siguiente…
   No marques «Tools for Native Modules» (no hace falta).
2. **Git**: <https://git-scm.com/download/win> → instalar con las opciones por defecto.
3. Abre **Símbolo del sistema** (Inicio → escribe `cmd`). **Usa cmd, no PowerShell**: PowerShell puede
   bloquear los comandos de pnpm por su política de scripts.
4. Instala pnpm (solo para tu usuario, sin permisos de administrador):

   ```bat
   npm install -g pnpm@10.28.0
   ```

   Cierra y vuelve a abrir cmd. Comprueba: `node -v` (v24…), `git --version`, `pnpm -v` (10.28.0).

## 2. Bajar el proyecto e instalarlo

```bat
cd %USERPROFILE%
git clone <URL-del-repositorio> larokifarm-pedidos
cd larokifarm-pedidos
pnpm install
pnpm preparar
```

- `git clone` puede abrir el navegador para iniciar sesión en GitHub (repositorio privado).
- `pnpm install` necesita internet (descarga las dependencias). Tarda unos minutos.
- **`pnpm preparar`** crea en el **Escritorio** la carpeta `LarokifarmOrders`:

  ```
  LarokifarmOrders\
  ├── Orders\        pedidos nuevos (0002_ddmmaa_hhmmss_NNN.ped)  ← PROVISIONAL
  │   ├── History\   Sage mueve aquí lo que ha importado
  │   └── Errors\    Sage mueve aquí lo que no ha podido importar
  ├── Returns\       devoluciones nuevas (DEV_<número>.txt), con History\ y Errors\  ← PROVISIONAL
  ├── Data\          orders.sqlite (historial) y users.json   ← NO BORRAR
  └── README.txt
  ```

  y el fichero de configuración `apps\api\.env` ya apuntando a esas carpetas, con una clave nueva y
  Sage en modo real (`sql`). Si `apps\api\.env` ya existe, no lo toca.

## 3. Poner la contraseña de Sage

```bat
notepad apps\api\.env
```

Busca `SAGE_PASSWORD=` y escribe la contraseña de PIVOT detrás del `=`.
Si lleva `#`, espacios o comillas, ponla entre comillas simples: `SAGE_PASSWORD='abc#123'`. Guarda y cierra.

## 4. Compilar y arrancar

```bat
pnpm build
pnpm start
```

- `pnpm build` tarda 1–3 minutos.
- Con `pnpm start` debe salir: `API en http://localhost:3100/api (Sage: sql, …)` y `Conectado a SQL Server`.
  Si falta algo en la configuración, la API no arranca y dice qué variable revisar.
- **Deja esa ventana de cmd abierta.** Si te desconectas del Escritorio remoto (cerrando la ventana),
  sigue funcionando. Para pararla: `Ctrl + C` en esa ventana.

**Probar**: en el navegador de la VM, <http://localhost:3100> → entra con `laguna` / `demo1234`.
Al enviar un pedido aparece `0002_….ped` en `Escritorio\LarokifarmOrders\Orders\`.

## 5. Acceso desde otros equipos (tu portátil, las farmacias por la VPN)

El firewall de Windows bloquea las conexiones de entrada. Con permiso del cliente, abre **solo el puerto 3100
y solo para la red local** (cmd **como administrador**):

```bat
netsh advfirewall firewall add rule name="Larokifarm Pedidos" dir=in action=allow protocol=TCP localport=3100 remoteip=localsubnet
```

Después, desde otro equipo: `http://<IP-de-la-VM>:3100`.
(Si las farmacias llegan por la VPN desde otra subred, habrá que añadir su rango en `remoteip`.)

### Conectar Farmatic (FEDICOM v3)

En Farmatic, en el protocolo de comunicación del mayorista Larokifarm:

| Campo | Valor |
|---|---|
| URL | `http://<IP-de-la-VM>:3100` (sin `/api`; también vale con `/api`) |
| Usuario / contraseña | los de la farmacia en este software (`Data\users.json`, apartado 7) |
| Código de cliente | el de Sage: Laguna `430000001`, Torrents `430000002`… |

Con esa misma conexión Farmatic puede **descargar los albaranes** de la farmacia (FEDICOM 5.6: líneas, lote,
precios, IVA y recargo, leídos de Sage) y **confirmar la recepción** (5.7: lote y caducidad, se guardan en la BD de
este software). El PDF del albarán todavía no está disponible.

Si el «test de conexión» falla, mira el log `Escritorio\LarokifarmOrders\Data\service.log`: cada llamada deja una
línea `[HTTP] POST /authenticate → 201` (o el error: 401 = usuario/contraseña, 404 = ruta que no existe). Si no aparece
ninguna línea, la petición no llega: firewall (puerto 3100) o VPN.

## 6. Cambiar a la carpeta compartida (cuando Joan Carles pase la ruta)

En los ejemplos, `<RUTA>` es la ruta que pase Joan Carles (algo como `\\WMSLAROKIFARM\<carpeta>`), y `<HISTORICO>`
la carpeta donde Sage mueve los pedidos importados (confirmarla con el responsable de Sage).

1. Comprueba que la VM puede escribir en ella (crea y borra un fichero de prueba; los `.tmp` Sage los ignora):

   ```bat
   echo prueba > "<RUTA>\prueba.tmp" && del "<RUTA>\prueba.tmp" && echo OK
   ```

2. Para la plataforma (`Ctrl + C`), abre `notepad apps\api\.env` y cambia **solo estas dos líneas**:

   ```env
   PEDIDOS_DIR=<RUTA>
   PEDIDOS_HISTORICO_DIR=<HISTORICO>
   ```

   Lo mismo para las devoluciones, con la carpeta que indiquen para ellas
   (`DEVOLUCIONES_DIR` y `DEVOLUCIONES_HISTORICO_DIR`). Formato: `docs/formato-fichero-devolucion.md`.

3. `pnpm start` otra vez. El mensaje de arranque muestra la carpeta de pedidos en uso.

La carpeta `Data\` del Escritorio se queda donde está (es el historial de la plataforma, no de Sage).
Las carpetas `Orders\` y `Returns\` del Escritorio ya no se usan; se pueden borrar cuando no quede nada pendiente en ellas.

> **Antes de cambiar**: confirmar con el responsable de Sage que el importador lee los `*.ped` con prefijo `0002` de esa carpeta (las devoluciones siguen en `DEV_….txt`).
> Si no, los pedidos se quedarán ahí sin llegar al almacén.

## 7. Usuarios de las farmacias

`Data\users.json` empieza con los usuarios de **demo** (contraseña `demo1234`). Antes de dar acceso a las farmacias,
cambia cada contraseña (mínimo 8 caracteres). El comando guarda el cambio directamente en `Data\users.json`:

```bat
pnpm --filter @larokifarm/api crear-usuario -- laguna NuevaClaveSegura 430000001 "Farmacia Laguna"
pnpm --filter @larokifarm/api crear-usuario -- torrents OtraClave 430000002 "Farmacia Torrents"
pnpm --filter @larokifarm/api crear-usuario -- admin ClaveAdmin LAROKIFARM "Larokifarm (administración)" admin
```

Si el usuario ya existe, se actualiza; si no, se crea. No hace falta reiniciar.

## 8. Actualizar a una versión nueva

```bat
cd %USERPROFILE%\larokifarm-pedidos
REM En la ventana donde corre: Ctrl + C
git pull
pnpm install
pnpm build
pnpm start
```

Los datos (`Data\`) y la configuración (`apps\api\.env`) no se tocan al actualizar.

## Problemas frecuentes

| Mensaje | Solución |
|---|---|
| `"pnpm" no se reconoce…` | Cierra y abre cmd después de `npm install -g pnpm`. |
| `…la ejecución de scripts está deshabilitada…` | Estás en PowerShell: usa **cmd**. |
| `Configuración inválida en .env: SAGE_PASSWORD…` | Falta la contraseña de PIVOT (paso 3). |
| `Sin conexión con SQL Server` | La VM no llega a `192.168.71.102:1433`, o la contraseña no es correcta. |
| `EADDRINUSE :3100` | Ya hay una plataforma arrancada (otra ventana de cmd). Ciérrala o cambia `PORT` en `.env`. |
| Los pedidos se quedan «Pendiente de confirmar» | La VM no puede escribir en la carpeta de pedidos (permisos). |

## Pendiente (producción)

- Ejecutarla como **servicio de Windows** (NSSM) para que arranque sola si se reinicia la VM.
- HTTPS con `pedidos.larokifarm.es` (ver `docs/pendientes.md`).
