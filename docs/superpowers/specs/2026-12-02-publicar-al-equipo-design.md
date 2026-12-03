# Flujo del equipo: link único y "Publicar al equipo" — diseño

Fecha: 2026-12-02 · Estado: decisiones del usuario incorporadas, pendiente de aprobación · Roadmap: `2026-12-02-roadmap-saas-mobile.md` (va antes del proyecto 2)

## Intención

El coach usa la evaluación como insumo de la **Retro**. Hoy el equipo puede ver sus resultados antes de ella: el portal (`equipo.html?t=…`) se sincroniza solo cada vez que el coach abre el panel. Además, el coach reparte dos links distintos, uno para la encuesta y otro para el portal.

Objetivo: **un solo link/QR permanente por equipo**. Ese link muestra la encuesta mientras el ciclo está abierto y un "gracias" al terminar. Muestra el resultado y el plan **solo cuando el coach pulsa "Publicar al equipo"**, normalmente durante o después de la Retro.

## Metas

- **Un link/QR fijo por equipo**, que se reparte por WhatsApp o Teams y no cambia entre ciclos.
- **La página decide qué mostrar según el momento:**

  | Situación | Qué ve el miembro |
  |---|---|
  | Ciclo abierto y no respondió en este dispositivo | Encuesta |
  | Ya respondió y no hay publicación de este ciclo | "Gracias, verán los resultados en la Retro"; debajo, el último resultado publicado si existe |
  | Hay ciclo publicado | Resultado + plan del último ciclo publicado |
  | Sin ciclo abierto y nada publicado | Mensaje neutro: "No hay evaluación abierta" |

  Si hay un ciclo abierto que el miembro no respondió y además un resultado publicado anterior, ve la encuesta y, debajo, un acceso a "Ver último resultado".
- **La publicación es por equipo y por ciclo.** El coach puede despublicar.
- **Lo que se publica:**
  - promedio total y nivel (medidor),
  - radar por dimensiones,
  - evolución **solo entre ciclos publicados**,
  - número de participantes del ciclo,
  - el plan, cuyo estado el equipo puede seguir cambiando.
- **Lo que no se publica:**
  - respuestas individuales,
  - nombres,
  - quién falta por responder,
  - el análisis con IA.
- **El modo "con nombre" (`nominal`) pasa a ser el predeterminado**, y en ese modo el nombre es obligatorio.
- **Si no hay ciclo abierto, no se aceptan respuestas.** Hoy se aceptan y quedan con `ciclo: ''`.
- **Los links y QR ya repartidos siguen funcionando:** `/?workspaceId=…&equipoId=…` y `equipo.html?t=…`.

## No-metas

- Login o identidad verificada del miembro.
- Notificaciones o aviso de nuevo ciclo (proyecto 4, apps).
- Resumen del análisis IA para el equipo (posible proyecto futuro, revisado por el coach).
- Apps Expo y base SaaS (proyectos 4 y 2). Este diseño solo deja la lógica en el servidor para que puedan reutilizarla.

## Anti-metas

Fallaría aunque "funcione" si:

- **El equipo puede ver resultados de un ciclo no publicado** por cualquier vía: pantalla, red, lectura directa de Firestore o sincronización automática.
- **Se puede deducir cómo respondió una persona** desde lo publicado. Ver la regla de mínimo de participantes.
- **Un QR ya impreso o compartido deja de funcionar.**

## Restricciones

- Firebase se mantiene. Las Functions son **v1** (`firebase-functions/v1`). Merge a `main` = despliegue completo a producción.
- Las respuestas guardan el ciclo por **nombre** (`ciclo`) y ya traen los puntajes calculados (`scoreTotalPct`, `scoreEventos`…).
- Ya existe la agregación en el cliente (`getTeamFilteredStats`, `getEvolutionData` en `assets/admin-api.js`), y `functions/` ya tiene `assessment-config` (DIMS) y `getLevel`.
- Las reglas tienen tests (`tests/rules`, `vitest.rules.config.mjs`).
- App Check está en monitoreo, sin aplicar: los callables nuevos no deben exigirlo todavía.

## Enfoques considerados

- **A. Ocultar en pantalla.** El portal sigue recibiendo todo y la página lo esconde hasta publicar. Descartado: los datos llegan al dispositivo del miembro antes de la Retro, lo que viola la anti-meta principal.
- **B. El navegador del coach publica una "foto".** El panel calcula y escribe la ficha pública al pulsar "Publicar", como hace hoy "Sincronizar". Es el trabajo más corto, pero el cálculo queda en el panel web, la app Expo del coach tendría que repetirlo y una publicación puede quedar a medias si se cierra el navegador.
- **C. El servidor publica (elegido).** Un callable calcula el resultado desde `respuestas` y escribe la ficha pública. Triggers mantienen al día el estado de la encuesta y del plan. Los clientes no pueden escribir la ficha pública. Una sola lógica para la web y las futuras apps; la garantía de "no lo ven antes" la da el sistema.

El usuario eligió **C**.

## Diseño

### Ficha pública del equipo: `portales/{token}` (reutilizada)

Un documento por equipo, con un token aleatorio de 32 hex como id. Lo escribe **solo el servidor** (Admin SDK); las reglas pasan a `create/update/delete: if false` para clientes. Se mantienen `get` público y `list` del dueño.

Campos:

```
teamId, ownerId, teamName, branding {marca, logoUrl, colorAcento}
encuesta: {
  cicloAbierto: {id, nombre} | null,
  anonymityMode: 'full' | 'semi' | 'nominal',
  configId?                   // si el formulario lo necesita (ver "Al builder")
}
publicado: {                  // último ciclo publicado; null si no hay
  cicloId, cicloNombre, publicadoAt,
  participantes, avgTotal, level, avgDims, dims, radarValues, radarLabels
} | null
evolucion: [{cicloId, cicloNombre, avgTotal, count}]   // solo ciclos publicados, en orden
publicaciones: { [cicloId]: {publicadoAt, publicadoPor} }  // registro, para el panel
plans: [...]                  // ver "Plan"
updatedAt
```

### Link

- **Formato nuevo:** `/e/<token>`. La regla `**` de hosting ya lo envía a `assessment-agile.html`; la página lee el token de la ruta.
- **Link viejo de la encuesta** `/?workspaceId=…&equipoId=…`: la página llama al callable `resolverEnlaceEquipo({workspaceId, equipoId})`, que devuelve el token (y lo crea si falta) y la página redirige a `/e/<token>`.
- **Sin `equipoId`** (selector de equipo): se mantiene el selector. Al elegir equipo, se resuelve igual.
- **Portales viejos** `equipo.html?t=<token>`: redirigen a `/e/<token>` (es el mismo token).
- **Cada equipo tiene ficha automáticamente:**
  - trigger `equipos onCreate` para los equipos nuevos;
  - para los existentes, un backfill idempotente: callable de super_admin o ejecución en el despliegue.
  - Desaparece el botón "+ Portal".
- **"Regenerar link"** reemplaza a "Revocar portal": crea un token nuevo, copia la ficha, borra la vieja y actualiza `portalToken` en los planes. Es para un link filtrado. Avisa que el QR viejo deja de funcionar.

### Responder

- El estado de la encuesta sale de `encuesta.cicloAbierto` de la ficha.
- **Trigger `ciclos onWrite`:** actualiza `encuesta.cicloAbierto` en todas las fichas del `ownerId`.
- **Trigger `workspaces onWrite`:** actualiza `encuesta.anonymityMode` (y la marca/branding) cuando cambian.
- La respuesta agrega **`cicloId`**, sin quitar `ciclo` (nombre) por compatibilidad. La regla `validResponse` exige:
  - `get(ciclos/cicloId).data.activo == true`,
  - el mismo `ownerId`,
  - y `ciclo == ` el nombre de ese ciclo.

  Así no hay respuestas sin ciclo.
- **"Ya respondió"** se detecta por dispositivo (localStorage, clave por `cicloId` + equipo), como hoy. Si el miembro abre el link en otro aparato, vuelve a ver la encuesta. Se descartó identificarlo por nombre (choques entre homónimos y posibilidad de bloquear a otro).
- **No se puede volver a responder en el mismo dispositivo** (decisión del usuario). Hoy se ofrece "puedes volver a responder" y la segunda respuesta se suma al promedio. Ahora ve "Ya respondiste este ciclo", sin opción de repetir. Si alguien se equivocó, el coach borra su respuesta desde el panel. Se acepta que pueda responder desde otro aparato: sin login no se puede impedir; en modo "con nombre" el coach ve el duplicado.
- El botón final de la encuesta ("Ver resultados →") pasa a "Enviar", y "← Hacer otro assessment" desaparece de la pantalla de gracias.
- **Modo predeterminado `nominal`:** en el cliente, la página y el panel usan `nominal` cuando el workspace no tiene `anonymityMode` guardado. La etiqueta "Por defecto" de Configuración pasa a "Con nombre". Los workspaces que ya guardaron un modo lo conservan.
- **En `nominal`**, el campo nombre es obligatorio para empezar.

### Publicar

- **Callable `publicarEquipo({teamId, cicloId})`**, solo para el dueño del equipo o super_admin:
  1. lee las `respuestas` del equipo y ciclo (por `cicloId`, o por nombre en las antiguas que no lo tienen);
     Las respuestas con `ciclo: ''` no entran en ninguna publicación.
  2. agrega igual que `getTeamFilteredStats(teamId, 'Todos', ciclo)`: todos los roles, incluido "Otro";
  3. escribe `publicado` (si es el ciclo más reciente publicado), `evolucion`, `publicaciones[cicloId]` y `plans`;
  4. registra en `auditLog`.
- **Callable `despublicarEquipo({teamId, cicloId})`:** quita ese ciclo de `publicaciones` y `evolucion`. Recalcula `publicado` con el ciclo publicado anterior, o `null` si no queda ninguno.
- **Orden de ciclos** (para "más reciente" y para la evolución; decisión mía, aceptada):
  - `addCycle` guarda `creadoEn` (serverTimestamp);
  - los ciclos existentes, sin fecha, conservan el orden alfabético que usa hoy el panel (`admin-api.js:399`) y van antes que los nuevos;
  - orden final: primero los que no tienen `creadoEn`, por nombre; después los que lo tienen, por `creadoEn`.
- **Nombres de ciclo únicos por dueño desde ahora:** `addCycle` rechaza un nombre que ya existe. Los duplicados existentes no se corrigen; en ese caso las respuestas viejas, que solo tienen el nombre, podrían mezclarse, y se acepta.
- **Mínimo de participantes (decisión mía):** con menos de 3 respuestas, publicar pide confirmación explícita ("Con 2 respuestas, el equipo podría deducir cómo respondió cada uno"). No se bloquea, porque hay equipos muy chicos.
- **Republicar** el mismo ciclo recalcula, por ejemplo si llegaron respuestas tarde. Las respuestas que llegan después de publicar **no** se reflejan hasta republicar.

### Plan

- `plans` en la ficha = planes del equipo cuyo `ciclo` está publicado, más los que no tienen ciclo. Mismos campos que hoy.
- **Trigger `planes onWrite`** (extiende o acompaña a `onPlanUpdatedByTeam`):
  - asegura `portalToken` en el plan;
  - recalcula `plans` de la ficha, para que los cambios del coach o del equipo se vean sin "Sincronizar".
- La regla de actualización de estado por el equipo se mantiene tal cual (depende de `portalToken` y `portales/{token}.teamId`).

### Día del lanzamiento (migración)

Las fichas `portales/{token}` existentes guardan hoy en `data` los resultados de todos los ciclos, y esos datos se leen con un `get` público. El backfill (callable de super_admin, idempotente, se ejecuta una vez justo después del despliegue) hace lo siguiente:

1. Crea una ficha para cada equipo que no la tenga.
2. **Borra `data`** de todas las fichas. Es obligatorio: sin esto se rompe la anti-meta principal.
3. **Los ciclos ya cerrados cuentan como publicados** (decisión del usuario). Por cada equipo y cada ciclo inactivo con respuestas de ese equipo, escribe `publicaciones[cicloId]` (`publicadoPor: 'migracion'`) y calcula `evolucion` y `publicado` (el último cerrado según el orden de ciclos), con la misma agregación que `publicarEquipo`.
4. **El ciclo abierto, si lo hay, no queda publicado.**
5. Rellena `encuesta` y `plans`.

Así los equipos siguen viendo lo que ya veían y solo el ciclo en curso queda oculto hasta que el coach publique.

### Panel del coach

- **Fila o tarjeta de cada equipo:**
  - un botón **QR / link**, el único;
  - un estado de publicación del ciclo abierto o del último cerrado: `Sin publicar · 7 respuestas` / `Publicado 3 dic` ;
  - el botón **"Publicar al equipo"**, y "Despublicar" cuando corresponde.
- **Cerrar ciclo** (`CloseCycleModal`): se corrige el texto que hoy promete sincronizar portales (también en `AnalysisView.vue:40` y en el legado `assets/admin-render.js:759`). Pasa a recordar "Publica los resultados a cada equipo después de la Retro".
- **Se eliminan** "Sincronizar", la sincronización automática al cargar (`admin-api.js` ~457), `createPortal`, `syncPortalData`, `setPortalTokenOnPlans` y `clearPortalTokenOnPlans` del cliente. Su función pasa al servidor.

### Página del equipo

- `assessment-agile.html` absorbe la vista de resultado de `EquipoApp.vue`: reutiliza sus componentes, como el medidor, el radar, la evolución y el plan con cambio de estado.
- Escucha la ficha con `onSnapshot` y cambia de vista según la tabla de Metas.
- `equipo.html` queda solo como redirección.

## Pruebas

- **Reglas (`tests/rules`):**
  - el cliente no puede escribir `portales`;
  - se rechaza una respuesta sin `cicloId` válido o con el ciclo inactivo;
  - la actualización de estado del plan por el equipo sigue funcionando.
- **Functions (unitarias, con la agregación extraída a un módulo puro):**
  - el agregado coincide con `getTeamFilteredStats` sobre los mismos datos;
  - publicar y despublicar mantienen `publicado` y `evolucion` coherentes;
  - el backfill es idempotente.
- **Página:** la vista correcta en cada fila de la tabla de Metas, y las redirecciones de los links viejos.
- **Migración:**
  - las fichas quedan sin `data`;
  - los ciclos cerrados aparecen publicados y el abierto no;
  - ejecutar dos veces no cambia nada.
- **Manual en producción tras el merge y el backfill:**
  - abrir un link viejo de Fénix: debe mostrar lo de ciclos cerrados y la encuesta del ciclo abierto;
  - responder: debe aparecer "Gracias" y no se puede repetir;
  - comprobar que el ciclo abierto no se ve;
  - publicar desde el panel y ver el resultado.

## Al builder

- **Respuestas antiguas sin `cicloId`:** se cruzan por nombre de ciclo con el mismo `ownerId`. Ver "Nombres de ciclo únicos" para el riesgo aceptado.
- **Configuración del formulario:** si el formulario hoy lee `configuraciones` o `workspaces` además de `anonymityMode` (preguntas personalizadas), puede seguir leyéndolos directamente. Lo único obligatorio es que el estado abierto/publicado salga de la ficha.
- **Admin legado:** `assets/admin-render.js` y los componentes Vue coexisten. Tocar solo lo que realmente renderiza el panel actual.
- **Backfill:** ver "Día del lanzamiento". Además, `resolverEnlaceEquipo` crea la ficha si falta, como red de seguridad.

## Cambios respecto a este diseño durante la implementación (2026-12-02)

- **Migración perezosa:** cada ficha se migra la primera vez que el servidor la toca (`rebuildRef`), no solo con `migrarPublicaciones`, para que el orden despliegue/migración no importe. `migrarPublicaciones` sigue existiendo: recorre todos los equipos, asigna `portalToken` a los planes, borra fichas huérfanas o duplicadas y quita `data`.
- **Ciclo recién cerrado:** si un ciclo se cierra antes de que su ficha se migre, no se publica solo.
- **Resultado congelado:** al publicar se guarda una foto del agregado en `publicaciones[cicloId].snapshot`; las respuestas tardías no cambian lo publicado hasta "Republicar" (botón nuevo en el panel).
- **Índice `portalIndex/{teamId}`** (solo servidor) para que cada equipo tenga una sola ficha aunque haya llamadas simultáneas.
- **Página del equipo:** si el ciclo abierto ya está publicado y el miembro respondió, ve el resultado (no "gracias"). La portada dice "Resultados en la Retro" en lugar de "Resultado inmediato". También se reconoce la clave antigua de "ya respondió" (por nombre de ciclo).
- **Lanzamiento:** ejecutar `await window.migrarPublicaciones()` en la consola del panel como super_admin justo después del despliegue automático; no abrir ni cerrar ciclos antes. Prueba local: `npm run smoke:publicar`.
