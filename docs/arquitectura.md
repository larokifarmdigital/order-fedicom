# Arquitectura y decisiones

## Visión general

```
                 VPN privada de Larokifarm
Farmacias  ──────────────────────────────────►  VM Windows (24 h)
(navegador)        https://pedidos…:443          └─ Node (NestJS)
                                                     ├─ /            → web estática (apps/web/out)
                                                     ├─ /api/*       → API FEDICOM v3 + endpoints propios
                                                     ├─ lee  → SQL Server Sage 200c (192.168.71.102, usuario PIVOT, solo lectura)
                                                     └─ escribe → \\WMSLAROKIFARM\Fedicomv3\PED_xxx
                                                                         │ Sage lee cada 4 min
                                                                         ▼
                                                                 Sage 200c → Mecalux
```

## Decisiones

| # | Decisión | Motivo |
|---|---|---|
| 1 | Monorepo pnpm (api + web + paquete fedicom) | Un desarrollador, tipos compartidos, un `git pull` |
| 2 | Next.js con `output: 'export'` servido por NestJS | Un solo proceso Node en una VM de 4 GB; sin Apache |
| 3 | Stock leído en tiempo real de SQL Server | El cliente quiere disponibilidad real; 4 farmacias = carga baja |
| 4 | Stock mostrado como disponible / no disponible | Petición del cliente |
| 5 | Restar unidades "en carpeta" no importadas por Sage | Sage tarda hasta 4 min en descontar; evita vender la misma unidad dos veces |
| 6 | Pedidos procesados en serie (mutex) | Concurrencia sobre la última unidad |
| 7 | Puertos/adaptadores para Sage, usuarios, pedidos y fichero | Cambiar CSV↔SQL, JSON↔BD y formato del fichero sin tocar la lógica |
| 8 | JWT en cabecera (no cookie) | FEDICOM exige `Authorization: Bearer`; mismo mecanismo para la app y para terceros |
| 9 | Refresco de disponibilidad cada 30 s + revalidación al enviar | Suficiente para 4 farmacias; SSE solo si el cliente lo pide |
| 10 | BD propia con Kysely: hoy SQLite (`data/pedidos.sqlite`), mañana opcionalmente una base nueva en el SQL Server | Aún no hay servidor; el mismo código sirve para los dos cambiando solo el dialecto |
| 11 | Al crear un pedido: guardar en BD → escribir fichero → marcar EN_CARPETA | Si algo falla a mitad, Sage nunca recibe un pedido que no tengamos registrado |
| 12 | Reintento con el mismo `numeroPedidoOrigen` → 200 + pedido original + `PED-ERR-008` | FEDICOM 5.3.1: el reintento es "la misma llamada (POST), de igual forma que si fuera un duplicado" |
| 13 | Carpeta de red con tiempo límite; si no responde → 202 + `PED-WARN-001` | Un servidor de ficheros colgado no debe congelar la web |

### Estados de un pedido

`SIN_SERVICIO` (nada que servir, sin fichero) · `ENVIANDO` (guardado, fichero en curso) · `EN_CARPETA` (Sage aún no lo ha leído) ·
`RECOGIDO` (fichero en `\Historico\`) · `REVISAR` (el fichero desapareció sin llegar a `\Historico\`).
`ENVIANDO` y `EN_CARPETA` restan del stock. El vigilante (`recogida-sage.watcher.ts`) pasa de un estado a otro cada `PEDIDOS_COMPROBAR_SEG`.
Si el fichero de un `REVISAR` vuelve a aparecer en la carpeta, pasa a `EN_CARPETA` (y vuelve a restar stock).
Un `ENVIANDO` solo pasa a `RECOGIDO`/`REVISAR` después de 5 minutos: su escritura puede seguir en curso.

Si falla la escritura del fichero, **nunca se borra el pedido a ciegas** (en una carpeta de red el `rename` puede fallar
después de haberse hecho): se mira la carpeta. Está el fichero → enviado (201). Seguro que no está → se borra y 503
(la farmacia reintenta). No se puede comprobar → queda `ENVIANDO` y 202 + `PED-WARN-001`.

## Por qué no repos separados

Repos separados tienen sentido con equipos distintos o despliegues independientes. Aquí hay un solo desarrollador,
un único servidor y los tipos FEDICOM deben ser idénticos en front y back: el monorepo evita duplicarlos
y desincronizarlos.
