# Artículos que no se muestran en el catálogo

**Estado:** pendiente de confirmar con el cliente.
**Comprobado:** 17/12/2026, contra Sage real (solo lectura), almacenes 000 y 001.

## Reglas actuales

Implementadas en `apps/api/src/sage/sage-sql.adapter.ts` (`consultaBase`). Se oculta un artículo si:

1. La descripción **empieza** por `xxx`.
2. La descripción **empieza** por `nooo`.
3. El precio de venta es **0 o está vacío**.

## Resultado

| Motivo | Ocultos | Con stock |
|---|---|---|
| Empieza por `xxx` | 10 | 0 |
| Empieza por `nooo` | 1 | 0 |
| Precio 0 o vacío | 90 | **19** |
| **Visibles** | **17 527** | 3 161 |

- **`xxx`**: códigos sin nombre real (`000131 "xxx"`, `026452 "xxx"`…). Correcto ocultarlos.
- **`nooo`**: uno solo, `2096591 "noooooooORAL-B REC IO GENTLE CARE 2U"`. Correcto.
- **Precio 0**: aquí hay productos reales **con stock** que las farmacias no pueden pedir. Ejemplos:

| Código | Descripción | Stock |
|---|---|---|
| 151112 | BABE PASTA AL AGUA 100 ML | 6 |
| 542640 | ANTIMONIUM TARTARICUM 200K GRANULS BOIRON | 2 |
| 583966 | BOIRON LEDUM PALUSTRE 7CH GRANULOS DT. | 2 |
| 542210 | ANACARDIUM ORIENTALE 200K GLOBULOS | 1 |
| 544406 | ARSENICUM ALBUM 1MK GRANULOS BOIRON | 1 |
| 543389 | BOIRON CUPRUM METALLICUM 30CH GRANULOS | 1 |
| 566227 | BOIRON NATRUM SULFURICUM 5CH. GRANULOS | 1 |
| 552441 | COLLINSONIA CANADENSIS 5 CH | 1 |
| 556210 | GELSEMIUM SEMPERVIRENS 15CH | 1 |
| 556772 | GRAPHITES 15 CH GRANULOS BOIRON | 1 |
| 154312 | CINTA CORYSAN TIRA GOMA 2 UI | 1 |
| 158886 | HAIRGEN CHAMPU 200 ML BODERM | 1 |

(Sobre todo homeopatía Boiron.)

## Visibles que quizá no deberían

- **Material interno** con código `MAT-…`, p. ej. `MAT-003 "MAT @ CAJA PAPEL IMPRESORA NOnoooooooo"`.
  La regla de `nooo` solo mira el **inicio** de la descripción.
- **`!!!`** aparece en artículos normales (`AVENE @ !!! CLEANANCE GEL`, `ARKO @ !!! -15% …`).
  Parece marcar promociones, **no** basura: de momento **no** se ocultan.

## Preguntas para el cliente

1. ¿Por qué esos artículos con stock tienen **precio 0** en Sage? ¿Olvido (se les pone precio y aparecen
   solos) o es a propósito (no se venden a farmacias)?
2. ¿Ocultamos el material interno **`MAT-…`** y las descripciones que contienen `nooo` en cualquier posición?
3. ¿Confirmáis que **`!!!`** es promoción y debe verse?
