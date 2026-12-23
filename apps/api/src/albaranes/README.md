# Albaranes (FEDICOM 5.6 y 5.7)

Farmatic **descarga** los albaranes de la farmacia para dar de alta la mercancía sin teclearla, y puede
**confirmar la recepción** (lote y caducidad). Todo se **lee** de Sage; las confirmaciones se guardan en la BD propia.

## Las rutas (todas con `Authorization: Bearer <token>`)

| Ruta | Qué hace |
|---|---|
| `GET /albaranes?codigoCliente=430000001&fechaDesde=01/11/2026&fechaHasta=30/11/2026&offset=0&limit=50` | Lista (máx. 50 por página, cabecera `X-Total-Count`). Filtros: `numeroAlbaran`, `fechaAlbaran`, `numeroPedido` (LK… o Conc/…), `numeroPedidoOrigen`. Por defecto, el último año |
| `GET /albaranes/Conc/12509` (o `Conc%2F12509`) | Un albarán (JSON). Con `Accept: application/pdf` → 406 (PDF aún no disponible) |
| `POST /albaranes/confirmacion` | Confirma lote y caducidad de las líneas recibidas. Responde 200 con incidencias en las líneas que no acepta |

Una farmacia solo ve los suyos (`codigoCliente` del token); el admin, los de la farmacia que indique.
Las rutas de albaranes de la **web** (para elegir qué devolver) son otras: `/api/web/albaranes…` en `devoluciones/`.

## De Sage a FEDICOM (`albaran-fedicom.ts`, con test)

| FEDICOM | Sage (`LineasAlbaranCliente`) |
|---|---|
| `numeroAlbaran` | `Serie/Número` (Conc/12509). Sage reinicia la numeración cada año: por número gana el más reciente |
| `codigoArticulo` | `CodigoArticulo` (CN6) |
| `lotes[].lote` | `Partida` (sin caducidad: Sage no la guarda en el albarán) |
| `precioPvf`, `precioAlbaran` | `Precio` |
| `precioNeto` | `ImporteNeto / UnidadesServidas` |
| `precioPvp` | PVP **actual** del artículo |
| `impuesto` | `BaseIva`, `%Iva`, `CuotaIva`, `%Recargo`, `CuotaRecargo` (tipo por el %: 4 superreducido, 10 reducido, 21 general) |
| `pedido` | Si la línea sale de un `.ped` nuestro (`CabeceraPedidoCliente.Ruta`): LK… y el número de Farmatic; si no, Conc/… |
| `totales.precioAlbaran` | neto + IVA + recargo, redondeados por tipo: coincide con `ImporteLiquido` de Sage |

Nunca se leen `PrecioCoste` ni `ImporteCoste`.

## Confirmación (`albaranes.service.ts` → `confirmar`)

CN7 / CN6 / EAN13 → código de Sage. Errores de línea: `LIN-CONF-ERR-001` código, `-002` lote, `-003` caducidad,
`-004` ya confirmada (mismo artículo y lote), `-005` no está en el albarán. Tabla `confirmaciones_albaran` (migración `0004`).
