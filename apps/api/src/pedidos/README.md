# Pedidos (FEDICOM 5.3)

## Las rutas (todas con `Authorization: Bearer <token>`)

| Ruta | Qué hace | Quién la usa | Fichero |
|---|---|---|---|
| `POST /api/pedidos` | **Crear** un pedido (FEDICOM) | Web · programas de farmacia | `pedidos.controller.ts` |
| `GET /api/pedidos/:numero` | Consultar un pedido (FEDICOM) | Programas de farmacia | `pedidos.controller.ts` |
| `GET /api/web/pedidos?limite=50` | Historial (propio) | Web, «Mis pedidos» | `pedidos.controller.ts` |

Respuestas de crear: **201** nuevo · **200** + `PED-ERR-008` reintento (se devuelve el original) ·
**202** + `PED-WARN-001` guardado pero sin confirmar que el fichero llegó · **503** no se pudo enviar.

## Qué pasa por dentro al crear

```
pedidos.controller.ts        recibe el POST y pone el código HTTP
        │
pedidos.service.ts           crear():
        ├─ validar()          formato y farmacia = la del token                    (pedido.schema.ts)
        ├─ ¿reintento?        mismo numeroPedidoOrigen → el original               (pedidos.repository.ts)
        ├─ resolverLineas()   CN7/EAN13 → código Sage; stock real → servido/falta  (codigos-articulo.ts, reparto-stock.ts)
        ├─ guardar()          BD propia, estado ENVIANDO                           (pedidos.repository.ts)
        └─ enviarASage()      fichero 0002_…_NNN.ped en la carpeta                 (fichero-pedido.writer.ts)
                                                       │
recogida-sage.watcher.ts     cada 30 s: ¿Sage lo movió a History? → RECOGIDO; ¿desapareció? → REVISAR
```

## Los ficheros, en orden de lectura

| # | Fichero | Para qué |
|---|---|---|
| 1 | `pedidos.controller.ts` | Las rutas |
| 2 | `pedidos.service.ts` | La lógica, paso a paso |
| 3 | `reparto-stock.ts` | **La regla del negocio**: cuánto se sirve con el stock real. Función pura |
| 4 | `pedido.schema.ts` | Formato de lo que llega (zod) y su traducción a errores FEDICOM |
| 5 | `pedidos.repository.ts` | Guardar y leer en la BD propia; unidades pendientes de importar |
| 6 | `fichero-pedido.writer.ts` | El fichero `.ped` para Sage (formato: `docs/formato-fichero-pedido.md`) |
| 7 | `recogida-sage.watcher.ts` | El vigilante de la carpeta |
| 8 | `pedidos.module.ts` | Une todo (NestJS) |

Las devoluciones (`src/devoluciones/`) tienen exactamente la misma forma.
