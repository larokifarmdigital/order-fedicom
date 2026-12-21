# Formato del fichero de pedido — v2

**Para:** quien configure la importación de pedidos en Sage 200c.
**De:** plataforma de pedidos FEDICOM v3 de Larokifarm.
**Estado:** propuesta v2, pendiente de validar por el responsable de Sage.
**Cambios v2:** el fichero pasa a ser **`.txt`** (antes `.csv`), a petición del cliente. El contenido no cambia.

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
| **Un fichero por pedido** | `PED_<numeroPedido>.txt`, p. ej. `PED_LK202611260002.txt` |
| **Formato** | Texto plano, campos separados por **`;`** (punto y coma) |
| **Codificación** | **UTF-8** sin BOM |
| **Fin de línea** | `CRLF` (Windows) |
| **Primera fila** | Cabecera con los nombres de las columnas |
| **Resto de filas** | Una por cada línea del pedido |

**Importante — escritura atómica:** el fichero se escribe primero como `PED_….tmp` y, al terminar,
se renombra a `.txt`. **El importador solo debe leer ficheros `*.txt`** e ignorar los `*.tmp`:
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

1. Leer cada 4 minutos los `*.txt` de `\Fedicomv3\` (nunca los `*.tmp`).
2. Crear el pedido de venta del cliente `codigoCliente` con sus líneas, **guardando `numeroPedido`
   en el campo `SuPedido`** del pedido. Así la plataforma puede encontrar después el pedido y su albarán en Sage
   (solo lectura) para avisar a la farmacia de que está servido.
3. **Mover el fichero a `\Historico\` con el mismo nombre.** La plataforma busca el fichero allí por su
   nombre para marcar el pedido como «Recibido en almacén».
4. Si un fichero no se puede importar: **moverlo a `\Errores\`** (no borrarlo ni dejarlo en la carpeta,
   para que no se reintente cada 4 minutos). La plataforma lo marcará «En revisión» y avisará a Larokifarm.

## 7. Ejemplo

`PED_LK202611260003.txt`:

```
numeroPedido;codigoCliente;numeroPedidoOrigen;fechaPedido;linea;codigoArticulo;cantidad;observaciones
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;1;650001;2;Entregar antes de las 12
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;2;650004;5;Entregar antes de las 12
LK202611260003;430000001;PV00001234;26/11/2026 11:02:15;4;650007;1;Entregar antes de las 12
```

(La línea 3 no aparece: no había existencias de ese artículo.)

## 8. Preguntas para el responsable de Sage

1. ¿Le va bien **texto `.txt` con `;` y UTF-8**? Si el importador necesita otra codificación (Windows-1252)
   u otro formato, se cambia en la plataforma sin problema.
2. ¿Qué **serie / tipo de pedido de venta** hay que usar para estos pedidos?
3. ¿El `codigoCliente` es directamente el código de cliente de Sage (`430000001`…), o hay que traducirlo?
4. ¿Hace falta enviar el **almacén** (000 / 001) en cada línea, o lo decide Sage?
5. ¿Le sirve la carpeta `\Errores\` para los pedidos que no se puedan importar?
6. ¿Se puede guardar nuestro `numeroPedido` en **`SuPedido`** del pedido de Sage? (Hoy va vacío.)
7. ¿Sage puede **guardar el PDF de cada albarán en una carpeta** (p. ej. `\\WMSLAROKIFARM\Fedicomv3\Albaranes\`),
   con el número de albarán en el nombre? La plataforma lo adjuntaría al pedido.
8. ¿Algún dato más que necesite Sage o Mecalux (ruta de reparto, fecha de servicio…)?

---

*Formato v2. Si cambia, se sube la versión y se avisa antes de aplicarlo. Implementación:
`apps/api/src/pedidos/fichero-pedido.writer.ts` (`contenidoFichero`).*
