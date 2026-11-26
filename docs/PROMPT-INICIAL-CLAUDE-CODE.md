# Prompt inicial para Claude Code

Abre la carpeta del proyecto en la terminal, ejecuta `claude`, pulsa **Shift+Tab** hasta ver "plan mode" y pega esto:

---

Vas a ayudarme a construir la plataforma de pedidos FEDICOM v3 de Larokifarm. Soy el único desarrollador; vengo de React/Next y backend en la nube, y es la primera vez que despliego algo en un servidor local Windows, así que explícame las decisiones de infraestructura con claridad.

**Antes de escribir código, quiero un plan completo y aprobado por mí.**

1. Lee, en este orden: `CLAUDE.md`, `docs/arquitectura.md`, `docs/pendientes.md`, `README.md`, el PDF de FEDICOM en `docs/fedicom/` (sobre todo secciones 4, 5.1, 5.3, 5.4, 6.1–6.3, 7 y 8) y todo el código de `apps/` y `packages/`.
2. El repo ya tiene un esqueleto funcionando (login, catálogo, pedidos FEDICOM, fichero provisional, web con carrito). Revísalo con ojo crítico: dime qué está bien, qué cambiarías y por qué. No lo reescribas por gusto: solo cambia lo que aporte.
3. Valida o rebate estas decisiones, con pros y contras concretos para MI caso (1 desarrollador, 4 farmacias, VM Windows de 4 GB, acceso por VPN, sin internet):
   - Monorepo (api + web + paquete fedicom) **frente a** repos separados.
   - Next.js en export estático servido por NestJS (un solo proceso) **frente a** Next con servidor propio.
   - Persistencia: base de datos propia **en el mismo SQL Server** (con qué librería: Prisma, Drizzle, `mssql` a pelo…) **frente a** SQLite u otra opción. Ten en cuenta que no puedo instalar nada pesado en la VM.
   - Cómo ejecutar Node como servicio de Windows (NSSM, PM2, node-windows…) y cómo hacer los despliegues (`git pull` + build + reinicio, script `.ps1`).
   - HTTPS dentro de la VPN con dominio en cdmon (Let's Encrypt por DNS con win-acme/acme-dns, o alternativa).
   - Refresco de disponibilidad: polling cada 30 s frente a SSE.
4. Hazme un **plan por fases**, cada una con: objetivo, tareas concretas (archivos a crear o cambiar), qué podré enseñar al cliente al terminarla, estimación en horas y criterio de "hecho". Fases orientativas:
   - F1 Base: revisión del esqueleto, BD propia, migración de usuarios y pedidos desde los JSON, logs, tests de la lógica de pedidos.
   - F2 Sage real: conexión con `SAGE_MODO=sql`, validar la consulta contra la BD real (dejaré que me pidas ejecutar consultas en DBeaver), rendimiento e índices.
   - F3 Fichero de pedido: diseño para soportar el formato real cuando llegue (probablemente FEDICOM 2 de ancho fijo), recogida y movimiento a `\Historico\`.
   - F4 Web de farmacias: pulir UX, estados de carga y error, PWA y cola de pedidos sin conexión.
   - F5 Devoluciones (FEDICOM 5.4) de punta a punta.
   - F6 Panel de administración.
   - F7 Despliegue en la VM Windows: guía paso a paso para mí y para Rafa (informático), servicio, HTTPS, firewall, copias de seguridad, monitorización.
5. Lista los **riesgos** y las **preguntas que debo hacer al cliente** (revisa `docs/pendientes.md` y añade las que falten), ordenadas por urgencia.
6. Propón cómo organizar el trabajo en Git: ramas, commits y cuándo hacer pull en la VM.

Reglas:
- Respeta las reglas de dominio de `CLAUDE.md` (FEDICOM al pie de la letra, Sage solo lectura, nunca exponer costes ni márgenes, stock = Sage − pendientes en carpeta, pedidos en serie).
- Si algo del PDF es ambiguo o contradice el esqueleto, señálalo y pregúntame.
- Responde en español y con lenguaje claro.
- No escribas código hasta que apruebe el plan. Cuando lo apruebe, ve fase por fase y para al final de cada una para que lo pruebe.
