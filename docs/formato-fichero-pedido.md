# Formato del fichero de pedido — v1

**Para:** quien configure la importación de pedidos en Sage 200c.
**De:** plataforma de pedidos FEDICOM v3 de Larokifarm.
**Estado:** propuesta v1, pendiente de validar por el responsable de Sage.

## 1. Cómo funciona

```
Farmacia → plataforma FEDICOM v3 → escribe un fichero por pedido en \\WMSLAROKIFARM\Fedicomv3\
Sage (cada 4 min) → importa el fichero → pasa el pedido a Mecalux → mueve el fichero a \Historico\
```

La plataforma **nunca escribe en la base de datos de Sage**: el fichero es la única vía de entrada.
La plataforma vigila la carpeta para saber si Sage ya ha recogido cada pedido.

## 2. Carpetas

| Carpeta | Quién escribe | Uso |
|---|---|---|
| `\\WMSLAROKIFARM\Fedicomv3\` | Plataforma | Pedidos nuevos, pendientes de importar |
| `\\WMSLAROKIFARM\Fedicomv3\Historico\` | Sage | Pedidos ya importados |
| `\\WMSLAROKIFARM\Fedicomv3\Errores\` *(propuesta)* | Sage | Pedidos que Sage no ha podido importar |

Son carpetas **nuevas**, distintas de las de FEDICOM v1/v2.

## 3. El fichero

| | |
|---|---|
| **Un fichero por pedido** | `PED_<numeroPedido>.csv`, p. ej. `PED_LK202611260002.csv` |
| **Formato** | Texto CSV, separador **`;`** (punto y coma) |
| **Codificación** | **UTF-8** sin BOM |
| **Fin de línea** | `CRLF` (Windows) |
| **Primera fila** | Cabecera con los nombres de las columnas |
| **Resto de filas** | Una por cada línea del pedido |

**Importante — escritura atómica:** el fichero se escribe primero como `PED_….csv.tmp` y, al terminar,
se renombra a `.csv`. **El importador solo debe leer ficheros `*.csv`** e ignorar los `*.tmp`:
así nunca lee un fichero a medio escribir.

## 4. Columnas

| # | Columna | Tipo | Ejemplo | Descripción |
|---|---|---|---|---|
| 1 | `numeroPedido` | texto (14) | `LK202611260002` | Número de pedido de la plataforma. **Único**: `LK` + fecha `yyyymmdd` + secuencia de 4 cifras. |
| 2 | `codigoCliente` | texto (≤ 20) | `430000001` | Código de cliente en Sage (la farmacia). |
| 3 | `numeroPedidoOrigen` | texto (≤ 10) | `DEMO937170` | Número que asigna el programa de la farmacia. Informativo. |
| 4 | `fechaPedido` | `dd/MM/yyyy HH:mm:ss` | `26/11/2026 10:55:37` | Fecha y hora del pedido, **hora de España**. |
| 5 | `linea` | entero | `1` | Número de línea dentro del pedido. |
| 6 | `codigoArticulo` | texto (≤ 20) | `650001` | `CodigoArticulo` de Sage. |
| 7 | `cantidad` | entero > 0 | `2` | **Unidades a servir.** |
| 8 | `observaciones` | texto (≤ 1000) | `Entregar antes de las 12` | Observaciones del pedido (se repiten en cada fila; pueden ir vacías). |

Los campos 1–4 y 8 son del pedido y se repiten en todas sus filas. Así cada fila se entiende sola
y el fichero se puede importar como una tabla.

## 5. Reglas

- **Solo se envían unidades servibles.** La plataforma comprueba el stock (almacenes 000 y 001) al recibir
  el pedido. Lo que no hay se le dice a la farmacia como falta y **no aparece en el fichero**.
  Una línea sin nada que servir no se escribe; un pedido sin nada que servir no genera fichero.
- **Sin precios.** El fichero no lleva precios ni descuentos: se aplican las condiciones de Sage del cliente.
- **Textos limpios.** Los textos libres nunca contienen `;`, saltos de línea ni tabuladores
  (se cambian por un espacio), así que una fila nunca se parte.
- **Un mismo artículo puede aparecer en dos líneas** del mismo pedido (con números de `linea` distintos).
- **`numeroPedido` no se repite nunca.** Si por cualquier motivo llegara dos veces el mismo, Sage debe
  ignorar el segundo.

## 6. Qué tiene que hacer Sage

1. Leer cada 4 minutos los `*.csv` de `\Fedicomv3\` (nunca los `*.tmp`).
2. Crear el pedido de venta del cliente `codigoCliente` con sus líneas.
3. **Mover el fichero a `\Historico\` con el mismo nombre.** La plataforma busca el fichero allí por su
   nombre para marcar el pedido como «Recibido en almacén».
4. Si un fichero no se puede importar: **moverlo a `\Errores\`** (no borrarlo ni dejarlo en la carpeta,
   para que no se reintente cada 4 minutos). La plataforma lo marcará «En revisión» y avisará a Larokifarm.

## 7. Ejemplo

`PED_LK202611260003.csv`:

```
numeroPedido;codigoCliente;numeroPedidoOrigen;fechaPedido;linea;codigoArticulo;cantidad;observaciones
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;1;650001;2;Entregar antes de las 12
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;2;650004;5;Entregar antes de las 12
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;4;650007;1;Entregar antes de las 12
```

(La línea 3 no aparece: no había existencias de ese artículo.)

## 8. Preguntas para el responsable de Sage

1. ¿Le va bien **CSV con `;` y UTF-8**? Si el importador necesita otra codificación (Windows-1252)
   u otro formato, se cambia en la plataforma sin problema.
2. ¿Qué **serie / tipo de pedido de venta** hay que usar para estos pedidos?
3. ¿El `codigoCliente` es directamente el código de cliente de Sage (`430000001`…), o hay que traducirlo?
4. ¿Hace falta enviar el **almacén** (000 / 001) en cada línea, o lo decide Sage?
5. ¿Le sirve la carpeta `\Errores\` para los pedidos que no se puedan importar?
6. ¿Algún dato más que necesite Sage o Mecalux (ruta de reparto, fecha de servicio…)?

---

*Formato v1. Si cambia, se sube la versión y se avisa antes de aplicarlo. Implementación:
`apps/api/src/pedidos/fichero-pedido.writer.ts` (`contenidoFichero`).*
