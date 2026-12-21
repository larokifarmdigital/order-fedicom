# Formato del fichero de devolución — v1

**Para:** quien configure la importación de devoluciones en Sage 200c.
**De:** plataforma de pedidos FEDICOM v3 de Larokifarm.
**Estado:** propuesta v1, pendiente de validar por el responsable de Sage.
Mismo estilo que el fichero de pedidos (`docs/formato-fichero-pedido.md`).

## 1. Cómo funciona

```
Farmacia → elige albarán, artículos, unidades y motivo → la plataforma comprueba contra Sage (solo lectura)
         → escribe un fichero por devolución en la carpeta de devoluciones
Sage → importa el fichero → mueve el fichero al histórico → el repartidor recoge el género → abono
```

La plataforma **nunca escribe en la base de datos de Sage**. Antes de aceptar cada línea comprueba, leyendo Sage:

- que el albarán existe y es de esa farmacia;
- que el artículo viene en ese albarán (y en qué línea);
- que no se devuelve más de lo servido (restando lo ya devuelto antes de ese albarán);
- que el albarán está dentro del plazo (hoy **30 días**, configurable: `DEVOLUCIONES_PLAZO_DIAS`);
- que el motivo está habilitado (FEDICOM: no se admiten los de caducidad ni alerta sanitaria, 11 y 13).

Lo que no cumple se le dice a la farmacia en el momento y **no aparece en el fichero**.

## 2. Carpetas

La ruta la dará Joan Carles (carpeta compartida en WMSLAROKIFARM). Mientras tanto, en la VM:

| Carpeta | Quién escribe | Uso |
|---|---|---|
| `…\Returns\` | Plataforma | Devoluciones nuevas, pendientes de importar |
| `…\Returns\History\` | Sage | Devoluciones ya importadas |
| `…\Returns\Errors\` | Sage | Devoluciones que Sage no ha podido importar |

## 3. El fichero

| | |
|---|---|
| **Un fichero por devolución** | `DEV_<numeroDevolucion>.txt`, p. ej. `DEV_DV202612180001.txt` |
| **Formato** | Texto plano, campos separados por **`;`** |
| **Codificación** | UTF-8 sin BOM |
| **Fin de línea** | `CRLF` (Windows) |
| **Primera fila** | Cabecera con los nombres de las columnas |
| **Resto de filas** | Una por cada línea **aceptada** |

Escritura atómica: primero `DEV_….tmp` y al terminar se renombra a `.txt`. **El importador solo debe leer `*.txt`.**

## 4. Columnas

| # | Columna | Tipo | Ejemplo | Descripción |
|---|---|---|---|---|
| 1 | `numeroDevolucion` | texto (14) | `DV202612180001` | Número de la plataforma. **Único**: `DV` + `yyyymmdd` + 4 cifras. |
| 2 | `codigoCliente` | texto (≤ 20) | `430000001` | Cliente de Sage (la farmacia). |
| 3 | `fechaDevolucion` | `dd/MM/yyyy HH:mm:ss` | `18/12/2026 12:08:05` | Hora de España. |
| 4 | `linea` | entero | `1` | Línea dentro de la devolución. |
| 5 | `numeroAlbaran` | texto | `Conc/12360` | **Serie/Número** del albarán de Sage donde se sirvió (sin serie: solo el número). |
| 6 | `fechaAlbaran` | `dd/MM/yyyy` | `18/12/2026` | Fecha del albarán. |
| 7 | `lineaAlbaran` | entero | `10` | `Orden` de la línea en `LineasAlbaranCliente` (identifica la línea exacta aunque el artículo se repita). |
| 8 | `codigoArticulo` | texto (≤ 20) | `399204` | `CodigoArticulo` de Sage. |
| 9 | `cantidad` | entero > 0 | `1` | Unidades que se devuelven. |
| 10 | `codigoMotivo` | texto (2) | `04` | Motivo FEDICOM (ver 5). |
| 11 | `lote` | texto | | Opcional. |
| 12 | `fechaCaducidad` | `dd/MM/yyyy` | | Opcional. |
| 13 | `observacionesLinea` | texto | `Caja rota` | Opcional, de esa línea. |
| 14 | `observaciones` | texto | | Opcional, de toda la devolución (se repite en cada fila). |

Los textos nunca contienen `;`, saltos de línea ni tabuladores (se cambian por un espacio).

## 5. Motivos (FEDICOM anexo 8.4)

| Código | Motivo |
|---|---|
| 03 | Falta género |
| 04 | Mal estado |
| 05 | Mal servido |
| 06 | No interesa |
| 07 | Mal anotado |
| 08 | Error en el precio |
| 09 | Defecto de calidad |
| 10 | Otros |
| 12 | Género sobrante |

No habilitados (FEDICOM 5.4): 11 (estupefaciente caducado o alerta sanitaria) y 13 (próximo a caducar).

## 6. Ejemplo

`DEV_DV202612180001.txt`:

```
numeroDevolucion;codigoCliente;fechaDevolucion;linea;numeroAlbaran;fechaAlbaran;lineaAlbaran;codigoArticulo;cantidad;codigoMotivo;lote;fechaCaducidad;observacionesLinea;observaciones
DV202612180001;430000001;18/12/2026 12:08:05;1;Conc/12360;18/12/2026;10;399204;1;04;;;;Prueba
```

## 7. Qué tiene que hacer Sage

1. Leer los `*.txt` de la carpeta de devoluciones (nunca los `*.tmp`).
2. Crear la devolución / abono del cliente `codigoCliente` contra el albarán indicado.
3. **Mover el fichero al histórico con el mismo nombre** (la plataforma lo marca «En almacén»).
4. Si no se puede importar: moverlo a `Errors\` (la plataforma lo marca «En revisión»).

## 8. Preguntas para el responsable de Sage / el cliente

1. ¿Las devoluciones entran en Sage por fichero como los pedidos? ¿Le vale este formato?
2. ¿El **plazo** de 30 días es correcto?
3. ¿Se aceptan **todos** los motivos de la tabla 5? ¿Los estupefacientes se devuelven por aquí?
4. ¿Se aceptan solas o las revisa alguien antes del abono?
5. ¿Se puede guardar nuestro `numeroDevolucion` en el abono de Sage? Así la plataforma podría mostrar el
   **número de abono** a la farmacia (como `SuPedido` en los pedidos).

---

*Formato v1. Implementación: `apps/api/src/devoluciones/fichero-devolucion.writer.ts`.*
