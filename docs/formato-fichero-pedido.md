# Formato del fichero de pedido — v3 (`.ped`)

**Para:** quien configure la importación de pedidos en Sage 200c.
**De:** plataforma de pedidos FEDICOM v3 de Larokifarm.
**Estado:** v3, pendiente de confirmar por el responsable de Sage (preguntas en el apartado 7).
**Cambios v3:** a petición del cliente, el fichero es **igual que el `.ped` que Sage ya importa hoy** del canal
FEDICOM v1/v2 (`\\wmslarokifarm\Conc_files\`), para reutilizar el mismo importador. Sustituye al `.txt` con `;` de la v2.

## 1. De dónde sale el formato

No hay documentación del `.ped`. Se ha deducido de **41 ficheros reales** del 18/11/2026, comparándolos línea a línea
con los pedidos `Conc/…` que Sage creó a partir de ellos (tabla `CabeceraPedidoCliente`, columna `Ruta` = fichero de origen).

## 2. Cómo funciona

```
Farmacia → plataforma FEDICOM v3 → escribe un .ped por pedido en la carpeta compartida
Sage → importa el fichero → crea el pedido de venta → mueve el fichero a \HISTORICO\
```

La plataforma **nunca escribe en la base de datos de Sage**: el fichero es la única vía de entrada.
Vigila la carpeta para saber si Sage ya ha recogido cada pedido (si el fichero pasa al histórico: «Recogido»;
si desaparece sin llegar al histórico, por ejemplo a `\Errors\`: «Revisar»).

## 3. Nombre del fichero

```
0002_221226_081651_000.ped
│    │      │      │
│    │      │      └── contador del día, 3 cifras, empieza en 000
│    │      └───────── hora hhmmss (hora de España)
│    └──────────────── fecha ddmmaa
└───────────────────── canal: 0002 = esta plataforma (configurable: PEDIDOS_PREFIJO_FICHERO)
```

- Misma estructura que el canal actual (`0001_221226_081651_008.ped`), pero **con otro primer bloque**: si los dos
  canales escriben en la misma carpeta, sus nombres nunca coinciden y un fichero no pisa a otro.
- El nombre no lleva el número de pedido `LK…`: la plataforma guarda qué fichero corresponde a cada pedido, y Sage
  guarda el nombre en `Ruta`. Así se puede seguir: pedido `LK…` → fichero → pedido `Conc/…` de Sage → albarán.
- **Escritura atómica:** se escribe como `….ped.tmp` y se renombra a `.ped` al terminar. El importador solo debe
  leer `*.ped`, nunca `*.tmp`.

## 4. Contenido

| | |
|---|---|
| **Un fichero** | un pedido de **una sola farmacia** |
| **Una línea** | un artículo, **21 caracteres** de ancho fijo, sin separadores |
| **Codificación** | ASCII (solo cifras) |
| **Fin de línea** | `CRLF` (Windows), también después de la última línea |
| **Cabecera** | no tiene |

| Posición | Largo | Campo | Ejemplo |
|---|---|---|---|
| 1–9 | 9 | `codigoCliente` (la farmacia en Sage) | `430000001` |
| 10–15 | 6 | `codigoArticulo` de Sage | `206487` |
| 16–18 | 3 | unidades **pedidas**, con ceros a la izquierda | `005` |
| 19–21 | 3 | unidades **en falta** (sin stock), con ceros a la izquierda | `003` |

**Sage crea la línea del pedido con «pedidas − falta».** Si todo está en falta (`001001`), la línea no entra en el
pedido de Sage. Comprobado en Sage: `005003` → línea de 2 unidades; `001000` → 1 unidad; `001001` → no aparece.

## 5. Reglas

- La falta la calcula la plataforma al recibir el pedido: stock de Sage (almacenes 000 y 001) menos lo que ya está
  en ficheros pendientes de importar. La farmacia ve en la web lo que se sirve y lo que falta.
- **Las líneas todo en falta también se escriben** (como hace el canal actual). Un pedido sin nada que servir no
  genera fichero.
- Máximo **999 unidades** por línea (3 cifras): la web y la API no dejan pedir más. El máximo histórico en Sage es 900.
- El artículo va siempre con el **código de Sage**. Farmatic manda CN7 o EAN13 (FEDICOM v3): la plataforma lo
  traduce (CN7 sin el dígito de control; EAN13 por `Articulos.CodigoAlternativo`) y responde a la farmacia con su código.
- Solo artículos con **código de 6 cifras** (casi todos: 38.904). Los demás (`GASTOS…`, `DEV-0`, `IVA1`…) no se
  ofrecen en la web.
- **No lleva** número de pedido, fecha, observaciones ni precios: el formato no tiene sitio. Se aplican las
  condiciones de Sage del cliente.

## 6. Ejemplo

`0002_221226_081651_000.ped` (Laguna pide 5 de 206487 y solo hay 2; 4 de 001275; 1 de 173384, sin stock):

```
430000001206487005003
430000001001275004000
430000001173384001001
```

## 7. Preguntas para el responsable de Sage

1. ¿El importador acepta **`0002`** como primer bloque, o significa algo (canal, empresa, concentrador)? ¿Qué código usamos?
2. ¿Dejamos los ficheros en la **misma carpeta** `\\wmslarokifarm\Conc_files\` o en una propia?
3. Si un fichero no se puede importar, ¿dónde lo deja Sage? (Para marcarlo «Revisar».)
4. ¿Sage puede **guardar el PDF de cada albarán en una carpeta**, con el número de albarán en el nombre?

---

*Formato v3. Si cambia, se sube la versión. Implementación: `apps/api/src/pedidos/fichero-pedido.writer.ts`
(`contenidoFichero` y `FicheroPedidoPedWriter`). Las devoluciones siguen en `DEV_<n>.txt`
(`docs/formato-fichero-devolucion.md`): no hay ejemplo real de cómo las importa Sage hoy.*
