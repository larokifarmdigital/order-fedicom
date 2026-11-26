# Demo FEDICOM v3 para el cliente

Objetivo: que Larokifarm vea que **la plataforma no es solo una web**, sino un **servicio FEDICOM v3**
al que podrá conectarse cualquier programa de farmacia (Farmatic, Unycop, Nixfarma…).

Duración: unos 15 minutos.

## Preparación (5 min antes)

```bash
pnpm build && pnpm start          # API + web en http://localhost:3000
```

Ten abiertos:

1. El navegador con la web en `http://localhost:3000` (usuario `laguna`).
2. Una terminal grande con fuente grande.
3. El PDF `docs/fedicom/Fedicom-3.4.14.pdf` en la **página 22** (5.3.1 Creación de un pedido).

## Guion

### 1. La web (3 min): "esto es lo que verá la farmacia"

Entra como `laguna`, busca un artículo, añade 2–3 al pedido (uno sin stock) y envíalo.
Enseña el resultado con faltas y «Mis pedidos».

> "Esto es lo que verán vuestras farmacias. Pero lo importante está debajo."

### 2. La API sin web (7 min): "esto es FEDICOM"

```bash
pnpm demo:fedicom
```

El script va paso a paso; pulsa **Intro** después de explicar cada uno.

| Paso | Qué enseñar | Dónde está en el PDF |
|---|---|---|
| 1. Contraseña incorrecta | `401` + `AUTH-005` con formato `[{codigo, descripcion}]` | 5.1 y anexo 8 |
| 2. Autenticación | `auth_token` | 5.1 |
| 3. Pedido sin token | `AUTH-001` | anexo 8 |
| 4. Crear pedido | `numeroPedido`, `fechaPedido` (`dd/MM/yyyy HH:mm:ss`), `precio`, `cantidadFalta`, `LIN-PED-WARN-001` | **5.3.1, pág. 22–24**: ponlo al lado |
| 5. Reenviar el mismo | `200` + `PED-ERR-008`: **no se duplica** | 5.3.1 y anexo 8 |
| 6. Consultar el pedido | El mismo pedido | 5.3.3 |
| 7. Otra farmacia lo intenta ver | `PED-ERR-001`: cada farmacia solo ve lo suyo | 5.3.3 |
| 8. Pedir por otra farmacia | `PED-ERR-002` | anexo 8 |

En todas las respuestas aparece `Content-Api-Version: 3.4.14`: es la cabecera que exige FEDICOM.

> "Esto no lo ha hecho la web: son las llamadas que haría Farmatic. Mismos nombres de campo,
> mismos códigos de error y mismo formato que el PDF oficial."

### 3. La carpeta de Sage (2 min)

Abre `apps/api/tmp/fedicomv3/`: ahí está el fichero del pedido. En producción esa carpeta es
`\\WMSLAROKIFARM\Fedicomv3\`. Cuando Sage lo mueva a `Historico`, el pedido pasa a
«Recibido en almacén» en la web (si quieres enseñarlo, muévelo a mano a `Historico/` y espera 30 s).

### 4. El cierre (3 min): qué falta y qué necesitamos

- **Hecho:** 5.1 Autenticación · 5.3.1 Crear pedido · 5.3.3 Consultar pedido.
- **Próximo:** stock real de Sage (F2), formato definitivo del fichero (F3), 5.4 Devoluciones.
- **Fuera de alcance:** modificar pedidos (servicio demorado), albaranes y facturas.
- **Para probar con datos reales:** la **máquina virtual Linux** encendida 24 h, acceso
  de solo lectura a SQL Server y las carpetas `Fedicomv3` y `Historico`.

> **La prueba definitiva:** si alguna de las 4 farmacias tiene un programa con FEDICOM v3,
> configurarlo con la URL, el usuario y la contraseña, y hacer un pedido sin tocar nada más.

## Notas

- Opciones del script: `node scripts/demo-fedicom.mjs [URL] [usuario] [contraseña]`.
  Por defecto: `http://localhost:3000 laguna demo1234`. Con `--seguido` no se para entre pasos.
- Cada ejecución crea un pedido nuevo de prueba en la BD local y en la carpeta.
- Los artículos `650001`–`650003` son los del CSV de ejemplo (`SAGE_MODO=csv`). Con Sage real,
  cambia los códigos del script por artículos reales.
