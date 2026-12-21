# Propuesta: llevar los pedidos al backoffice

**Estado:** propuesta para más adelante. **Hoy** se trabaja todo en local: web propia, acceso por VPN,
VM dedicada a pedidos en el servidor de la oficina.
**Fecha:** 17/12/2026.

## 1. Qué se propone

Que las farmacias hagan los pedidos **desde el backoffice que ya usan** (con su login, sus farmacias y sus roles),
en lugar de una web aparte por VPN. Todo lo que toca Sage **se queda en la oficina**.

## 2. Cómo funciona

```
Farmacia ──▶ Backoffice (Vercel + Next + Auth.js + Neon)
                 │  servidor de Next (nunca el navegador)
                 │  HTTPS + token de servicio
                 ▼
            Cloudflare Tunnel (conexión de SALIDA desde la oficina, sin puertos abiertos)
                 ▼
            VM de pedidos (oficina): API de pedidos ──lee──────▶ SQL Server Sage (red interna)
                                                     └──escribe──▶ \\WMSLAROKIFARM\Fedicomv3\
```

- El flujo de un pedido **no cambia**: la API comprueba el stock en Sage, guarda el pedido, escribe el CSV en
  la carpeta, Sage lo importa y lo pasa a Mecalux. El backoffice solo sustituye la pantalla.
- El login FEDICOM v3 propio se mantiene para programas de farmacia (Farmatic, Unycop…).

## 3. Seguridad

**La base de datos de Sage nunca queda accesible desde internet.**

- **No se abre ningún puerto** de entrada. El túnel es una conexión que sale de la VM de pedidos
  y solo da paso a la API de pedidos (no al escritorio, carpetas ni otros servicios).
- **SQL Server sigue en la red interna.** Las credenciales de Sage solo están en la VM de pedidos:
  no pasan por Vercel ni por el navegador.
- La API solo ejecuta **consultas fijas con parámetros** (sin SQL libre).
- **Cloudflare Access**: solo el servidor del backoffice (con su token de servicio) puede llamar a la API.
  El resto de internet se bloquea antes de llegar a la oficina.
- **VM dedicada**: la VM de las automatizaciones del cliente no se toca y sigue sin salida a internet.
  La VM de pedidos puede limitarse a salir **solo hacia Cloudflare** (puertos 7844/443).

| Riesgo | Qué podría pasar | Protección |
|---|---|---|
| Ataque desde internet | Nada: no llega a la oficina | Cloudflare Access + sin puertos abiertos |
| Roban los secretos del backoffice | Ver catálogo y hacer pedidos falsos. **No** entrar en la BD | Secretos solo en Vercel, rotación, límite de pedidos por minuto, avisos |
| Roban la contraseña de un usuario | Solo sus farmacias | Igual que hoy en el backoffice |
| Comprometen la API | Con PIVOT de solo lectura, SQL Server **rechaza** cualquier escritura | Permisos en SQL Server (ver 4) |

## 4. Qué haría cada uno

| Qué | Quién |
|---|---|
| VM dedicada a pedidos en el servidor | Cliente |
| Salida de esa VM **solo** hacia Cloudflare | Cliente |
| Usuario **PIVOT de solo lectura** en SQL Server (solo `SELECT` en las tablas que se usan) | Cliente (administrador de SQL Server) |
| Importador de Sage: CSV, `SuPedido`, PDF de albaranes | Partner de Sage (hace falta igual sin backoffice) |
| Instalar API + Cloudflare Tunnel en la VM de pedidos | Desarrollador |
| Cloudflare Tunnel y Access (cuenta y dominio del desarrollador, **sin tocar el DNS de larokifarm.es**) | Desarrollador |
| Módulo de pedidos en el backoffice | Desarrollador |

## 5. Cambios técnicos

**Backoffice (Neon + Next + Auth.js)**

- `Business.sageCodigoCliente` (`String? @unique`): enlaza cada farmacia con su código de cliente de Sage.
  Sin código, la farmacia no puede usar Pedidos.
- Módulo «Pedidos»: catálogo, carrito, historial (se reutilizan las pantallas de `apps/web`).
- Selector de farmacia si el usuario lleva varias (`session.businessIds`).
- Las llamadas a la API las hace **el servidor de Next**:
  1. `auth()` → sesión.
  2. Comprobar que la farmacia elegida está en `session.businessIds`.
  3. Leer su `sageCodigoCliente`.
  4. Firmar un token corto (1 min, HS256) con `codigoCliente` y el email del usuario.
  5. Llamar por el túnel con ese token + las cabeceras del token de servicio de Cloudflare Access.

**API de pedidos (este proyecto)**

- Aceptar los tokens del backoffice con un secreto propio (`BACKOFFICE_JWT_SECRET`), distinto del de FEDICOM.
- Guardar en cada pedido el usuario del backoffice que lo hizo.
- Límite de pedidos por minuto por farmacia.
- Aplicar lo de «Antes de producción» de `docs/pendientes.md` (cabeceras de seguridad, límites, revocar sesiones).

## 6. Decisiones pendientes

1. ¿El **admin** del backoffice puede hacer pedidos en nombre de una farmacia, o solo verlos? (Hoy la API lo impide: AUTH-006.)
2. ¿Se retira la web propia (`apps/web`) o se mantiene como respaldo por VPN?
3. ¿El cliente acepta que la VM de pedidos tenga salida solo hacia Cloudflare?
