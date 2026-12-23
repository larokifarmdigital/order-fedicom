# Devoluciones (FEDICOM 5.4)

La farmacia devuelve artículos **de un albarán** (lo que le llegó), no de un pedido.
El albarán lo crea Sage; aquí solo se **lee**.

## Las rutas (todas con `Authorization: Bearer <token>`)

| Ruta | Qué hace | Quién la usa | Fichero |
|---|---|---|---|
| `GET /api/web/albaranes?buscar=` | Albaranes de la farmacia dentro del plazo (buscar por nº o artículo) | Web, paso 1 | `albaranes.controller.ts` |
| `GET /api/web/albaranes/detalle?numero=Conc/12360&fecha=18/12/2026` | Líneas del albarán y cuánto queda por devolver de cada una | Web, paso 2 | `albaranes.controller.ts` |
| `POST /api/devoluciones` | **Crear** la devolución (FEDICOM) | Web, paso 3 · programas de farmacia | `devoluciones.controller.ts` |
| `GET /api/devoluciones/:numero` | Consultar una devolución (FEDICOM) | Programas de farmacia | `devoluciones.controller.ts` |
| `GET /api/web/devoluciones` | Historial (propio) | Web, «Mis devoluciones» | `devoluciones.controller.ts` |

Las dos de albaranes son **propias** (no FEDICOM): existen para que la web pueda mostrar los albaranes y la farmacia
no tenga que saberse el número. Un programa de farmacia manda directamente `POST /api/devoluciones` con el número.

## Ejemplo: crear una devolución

```http
POST /api/devoluciones
{
  "codigoCliente": "430000001",
  "lineas": [
    { "numeroAlbaran": "Conc/12360", "fechaAlbaran": "18/12/2026", "ordenLineaAlbaran": 10,
      "codigoArticulo": "399204", "cantidad": 1, "codigoMotivo": "04" }
  ]
}
```

Respuesta: **una lista**. La devolución creada (con `numeroDevolucion`) y, si alguna línea no vale, otra **sin número**
con esas líneas y el motivo en `incidencias`. Código **201** si todo vale; **206** si alguna línea no.

## Qué pasa por dentro al crear

```
devoluciones.controller.ts   recibe el POST y pone 201/206
        │
devoluciones.service.ts      crear():
        ├─ validar()          cabecera bien formada y farmacia = la del token     (devolucion.schema.ts)
        ├─ revisarLineas()    cada línea: formato                                 (devolucion.schema.ts)
        │                     + reglas contra el albarán de Sage                  (reglas-devolucion.ts)
        ├─ guardar()          en la BD propia, estado ENVIANDO                    (devoluciones.repository.ts)
        └─ enviarASage()      fichero DEV_<número>.txt en la carpeta              (fichero-devolucion.writer.ts)
                                                       │
devoluciones.watcher.ts      cada 30 s: ¿Sage lo movió a History? → RECOGIDO; ¿desapareció? → REVISAR
```

## Los ficheros, en orden de lectura

| # | Fichero | Para qué |
|---|---|---|
| 1 | `devoluciones.controller.ts`, `albaranes.controller.ts` | Las rutas. Solo reciben y responden |
| 2 | `devoluciones.service.ts` | La lógica, paso a paso |
| 3 | `reglas-devolucion.ts` | **Las reglas del negocio** (plazo, artículo en el albarán, máximo devolvible). Funciones puras |
| 4 | `devolucion.schema.ts` | Formato de lo que llega (zod) y motivos permitidos |
| 5 | `devoluciones.repository.ts` | Guardar y leer en la BD propia |
| 6 | `fichero-devolucion.writer.ts` | El fichero `DEV_….txt` para Sage (formato: `docs/formato-fichero-devolucion.md`) |
| 7 | `devoluciones.watcher.ts` | El vigilante de la carpeta |
| 8 | `devoluciones.module.ts` | Une todo (NestJS): qué controladores y qué piezas usa el módulo |
| — | `devoluciones.service.spec.ts` | Tests: cada caso (correcto, errores, seguridad, vigilante) |

Los albaranes se leen de Sage con `SagePort.albaranesCliente()` y `SagePort.albaran()` (`src/sage/`).
Lo común con pedidos (estados, envío del fichero) está en `src/common/envio-sage.ts`.

## Probarlo a mano

```bash
TOKEN=$(curl -s localhost:3100/api/authenticate -H 'Content-Type: application/json' \
  -d '{"user":"laguna","password":"demo1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).auth_token')

curl -s "localhost:3100/api/web/albaranes?buscar=caudalie" -H "Authorization: Bearer $TOKEN"
curl -s "localhost:3100/api/web/albaranes/detalle?numero=Conc/12360&fecha=18/12/2026" -H "Authorization: Bearer $TOKEN"
```
