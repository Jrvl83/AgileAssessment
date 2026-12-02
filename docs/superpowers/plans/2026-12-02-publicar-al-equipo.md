# Publicar al equipo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un solo link `/e/<token>` por equipo que muestra encuesta → "gracias" → resultado, y el resultado solo aparece cuando el coach pulsa "Publicar al equipo" (lo publica el servidor).

**Architecture:**
- **Ficha pública:** `portales/{token}` es la ficha pública del equipo y **solo la escriben Cloud Functions** (Admin SDK).
- **Lógica pura** (agregación, orden de ciclos, selección de planes, estado de encuesta) en `functions/lib/publicacion.js`, con tests unitarios.
- **Entrada/salida con Firestore** en `functions/lib/portal-service.js`, con tests contra el emulador.
- **Callables y triggers** en `functions/index.js`.
- **Página del equipo:** `assessment-agile.html` (AssessmentApp) se vuelve la página única del equipo, reutilizando la vista de resultados extraída de `EquipoApp.vue`.

**Tech Stack:** Firebase (Firestore, Functions **v1** `firebase-functions/v1`, Hosting), Vue 3 + Vite, Vitest (+ happy-dom para componentes), `@firebase/rules-unit-testing` + emulador Firestore.

**Spec:** `docs/superpowers/specs/2026-12-02-publicar-al-equipo-design.md` (léelo antes de cada tarea).

## Global Constraints

- **Merge a `main` = despliegue completo a producción.** Trabajar en `feature/publicar-al-equipo`; no mergear sin avisar al usuario.
- **Functions:**
  - CommonJS, `require('firebase-functions/v1')`, Node 22.
  - No pueden importar módulos ESM del front; duplicar lo mínimo, como ya hace `functions/lib/migration.js`.
  - **No exigir App Check** en los callables nuevos (está en monitoreo).
- **`runSecurityMigration` se queda** en el código.
- **Modo de anonimato predeterminado:** `'nominal'` cuando el workspace no guardó `anonymityMode`.
- **Link nuevo:** `location.origin + '/e/' + token`. El token son 32 hex (16 bytes aleatorios).
- **Lo publicado nunca incluye:** respuestas individuales, nombres, quién falta ni `analisis_ia`.
- **Aviso de pocas respuestas:** umbral `< 3` respuestas, con confirmación (no bloqueo).
- **Respuestas que no entran en publicaciones:** las de `ciclo: ''` o sin ciclo.
- **localStorage de "ya respondió":** clave `assessment_${cicloId}_${teamId}`.
- **Textos de UI** en español, como el resto del producto.

## Review Focus

1. **El ciclo se cierra mientras alguien está respondiendo.** La regla rechaza el envío y la página debe decir "El ciclo se cerró antes de que enviaras tu respuesta. Avísale a tu coach.", no un "Error al guardar" genérico con Reintentar. Lo cubre la Tarea 6.
2. **Publicar un ciclo sin respuestas del equipo.** El callable debe rechazarlo con `failed-precondition` y el mensaje "Este equipo no tiene respuestas en ese ciclo"; nunca publicar un resultado vacío. Lo cubre la Tarea 3.
3. **Despublicar el único ciclo publicado.** `publicado` queda en `null` y la página vuelve a "gracias" o al mensaje neutro, sin quedarse con datos viejos en pantalla (el `onSnapshot` re-renderiza). Lo cubren las Tareas 3 y 6.
4. **Token inexistente, revocado/regenerado o equipo borrado.** La página muestra "Este link ya no es válido. Pide el link actualizado a tu coach.". Lo cubre la Tarea 6.
5. **Respuestas viejas con `ciclo: ''` o con el nombre de un ciclo borrado.** No entran en ninguna publicación ni en la migración. Lo cubre la Tarea 1.

---

### Task 1: Lógica pura de publicación (`functions/lib/publicacion.js`)

**Files:**
- Create: `functions/lib/publicacion.js`
- Test: `tests/publicacion.test.js` (cargar con `createRequire`, como `tests/safe-webhook.test.js`)

**Interfaces:**
- Consumes: `DIMS` de `functions/assessment-config.js` (`{key,label,max,storeKey}`), y `getLevel(pct)` (moverlo de `functions/index.js` a este módulo y re-importarlo en index).
- Produces (CommonJS `module.exports`):
  - `getLevel(pct: number) => 'Inicial'|'En desarrollo'|'Maduro'|'Avanzado'`
  - `orderCycles(cycles: {id, nombre, activo, creadoEn?: number|null}[]) => same[]`
    - primero los que no tienen `creadoEn`, por `nombre` con `localeCompare`;
    - después los que lo tienen, por `creadoEn` ascendente.
  - `responsesForCycle(responses, cycle) => responses[]`
    - incluye `r.cicloId === cycle.id`, o bien `!r.cicloId && r.ciclo && r.ciclo === cycle.nombre`.
  - `aggregateResponses(responses, dims) => null | {participantes, avgTotal, level, avgDims: {[key]: {score, pct}}, dims: {key,label,max}[], radarValues: number[], radarLabels: string[]}`
    - misma matemática que `getTeamFilteredStats` (`assets/admin-api.js:187`): todos los roles;
    - `avgTotal = round(mean(scoreTotalPct))`;
    - `score` con 1 decimal;
    - `pct = round(avg/max*100)`.
  - `buildPublication({cycles, responses, publicaciones}) => {publicado, evolucion}`
    - `publicaciones` es `{[cicloId]: {publicadoAt, publicadoPor}}`;
    - `evolucion`: `[{cicloId, cicloNombre, avgTotal, count}]` en `orderCycles`, solo ciclos publicados con ≥1 respuesta;
    - `publicado`: el último de esa lista, con su agregado completo + `{cicloId, cicloNombre, publicadoAt}`, o `null`.
  - `selectPortalPlans(plans, publishedCycleNames: string[]) => {id, iniciativa, responsable, fechaObjetivo, estado, ciclo, dimension}[]`
    - incluye los planes con `ciclo` vacío o con `ciclo` en la lista;
    - `estado` por defecto `'pendiente'`.
  - `buildEncuesta({cycles, workspace, teamActive}) => {cicloAbierto: {id, nombre}|null, anonymityMode, equipoActivo: boolean}`
    - `anonymityMode = workspace.anonymityMode || 'nominal'`.
  - `migrationPublicaciones(cycles, responses) => {[cicloId]: {publicadoPor: 'migracion'}}`
    - incluye cada ciclo **inactivo** con ≥1 respuesta según `responsesForCycle`.

- [ ] **Step 1: Escribir los tests que fallan** (`tests/publicacion.test.js`):
  - `orderCycles`: `[{id:'b',nombre:'Q2'},{id:'n',nombre:'Q9',creadoEn:200},{id:'a',nombre:'Q1'},{id:'m',nombre:'Q3',creadoEn:100}]` → ids `['a','b','m','n']`.
  - `responsesForCycle`:
    - con `cicloId:'c1'` entra aunque `ciclo` sea otro nombre;
    - sin `cicloId` entra por nombre;
    - `ciclo:''` nunca entra (Review Focus 5).
  - `aggregateResponses`:
    - con dos respuestas `{scoreTotalPct:60, scoreEventos:6,…}` y `{scoreTotalPct:81, scoreEventos:9,…}` → `avgTotal: 71`, `avgDims.eventos: {score: 7.5, pct: 63}`, `participantes: 2`, `level: 'Maduro'`;
    - con `[]` → `null`.
  - `buildPublication`:
    - con ciclos c1 (cerrado, publicado) y c2 (abierto, no publicado) → `publicado.cicloId === 'c1'` y `evolucion` contiene solo c1;
    - con `publicaciones: {}` → `{publicado: null, evolucion: []}` (Review Focus 3).
  - `selectPortalPlans`: un plan de un ciclo no publicado queda fuera.
  - `buildEncuesta`: `workspace: {}` → `anonymityMode: 'nominal'`; sin ciclo activo → `cicloAbierto: null`.
  - `migrationPublicaciones`:
    - publica c1 (inactivo con respuestas);
    - no publica el activo;
    - no publica un ciclo inactivo sin respuestas;
    - ignora respuestas de un ciclo borrado.
- [ ] **Step 2:** `npx vitest run tests/publicacion.test.js`. Esperado: FAIL (módulo no existe).
- [ ] **Step 3:** Implementar `functions/lib/publicacion.js` con las firmas de arriba. En `functions/index.js`, reemplazar la `getLevel` local por `require('./lib/publicacion').getLevel`.
- [ ] **Step 4:** `npx vitest run tests/publicacion.test.js`. Esperado: PASS. Después, `npm test`: todo verde.
- [ ] **Step 5: Commit** `feat(functions): lógica pura de publicación al equipo`.

### Task 2: Reglas Firestore

**Files:**
- Modify: `firestore.rules` (`validResponse` :69-109, `match /portales/{token}` :213-222)
- Test: `tests/rules/respuestas.test.js`, `tests/rules/reportes-portales.test.js`

**Interfaces:**
- Produces:
  - la respuesta admite y **exige** el campo `cicloId`;
  - `portales` no admite escritura de clientes.
- La regla de actualización de estado de `planes` por el equipo **no cambia**.

- [ ] **Step 1: Tests que fallan.**
  - En `respuestas.test.js`, sembrar `ciclos/c1 {nombre:'Q1', activo:true, ownerId:'coachA'}` y `ciclos/c0 {nombre:'Q0', activo:false, ownerId:'coachA'}`, y añadir `cicloId:'c1', ciclo:'Q1'` a la respuesta válida base. Nuevos casos:
    - `assertFails` sin `cicloId`;
    - `assertFails` con `cicloId:'c0'` (inactivo);
    - `assertFails` con `cicloId:'c1'` y `ciclo:'Otro'`;
    - `assertFails` con un ciclo de `coachB`.
  - En `reportes-portales.test.js`:
    - `assertFails` en create/update/delete de `portales` como `coachA` (dueño);
    - `get` anónimo sigue `assertSucceeds`;
    - el caso del equipo cambiando `estado` de `planes/p1` con `portalToken:'tok'` sigue `assertSucceeds`.
- [ ] **Step 2:** `npm run test:rules`. Esperado: fallan los casos nuevos.
- [ ] **Step 3: Implementar.**
  - `cicloId` entra en `hasOnly` y `hasAll`;
  - agregar `isShortString(d.cicloId)`, `exists(ciclos/cicloId)`, `get(...).data.activo == true`, `.ownerId == d.ownerId`, `.nombre == d.ciclo`;
  - en `portales`, `allow create, update, delete: if false;` (se mantienen `get` y `list`).
- [ ] **Step 4:** `npm run test:rules`. Esperado: todo PASS. Si algún test previo de respuestas usaba `ciclo:''`, actualizarlo al nuevo contrato.
- [ ] **Step 5: Commit** `feat(rules): respuestas exigen ciclo abierto; portales solo servidor`.

### Task 3: Servicio de fichas (`functions/lib/portal-service.js`)

**Files:**
- Create: `functions/lib/portal-service.js`
- Test: `tests/rules/portal-service.test.js`
  - corre con `npm run test:rules`;
  - usa `firebase-admin` de `functions/node_modules` vía `createRequire`, con `process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'` antes de `initializeApp({projectId:'demo-assessment'})`.

**Interfaces:**
- Consumes: Task 1 (todas sus exportaciones).
- Produces (todas `async`, reciben `db` de Admin SDK y `FieldValue`):
  - `ensurePortal(db, teamId) => token: string`
    - busca `portales where teamId==` y, si no existe, crea `{teamId, ownerId, teamName, createdAt}` con token `crypto.randomBytes(16).toString('hex')`;
    - luego `rebuildPortal`.
  - `rebuildPortal(db, teamId) => void`
    - lee el equipo, los `ciclos` del owner, `workspaces/{owner}`, las `respuestas` del equipo (`where equipoId==`), los `planes` del equipo y las `publicaciones` actuales de la ficha;
    - escribe la ficha **con `set` sin merge**, conservando `teamId, ownerId, createdAt, publicaciones`;
    - campos: `teamName, branding{marca,logoUrl,colorAcento}, encuesta, publicado, evolucion, publicaciones, plans, updatedAt`;
    - al no usar merge, `data` desaparece.
  - `publish(db, {teamId, cicloId, uid}) => {participantes}`
    - si no hay respuestas del equipo en ese ciclo, lanza un `Error` con `code='sin-respuestas'`;
    - marca `publicaciones[cicloId] = {publicadoAt: now, publicadoPor: uid}` y luego `rebuildPortal`.
  - `unpublish(db, {teamId, cicloId}) => void`: borra `publicaciones[cicloId]` y luego `rebuildPortal`.
  - `regenerate(db, teamId) => newToken`
    - crea la ficha nueva con las mismas `publicaciones`;
    - actualiza `portalToken` en los `planes` del equipo;
    - borra la ficha vieja.
  - `syncPlanToken(db, planId, plan) => void`
    - si `plan.portalToken` ≠ token de la ficha del equipo, lo actualiza; si ya coincide, no escribe (evita bucles del trigger).
  - `migrateAll(db) => {fichas, publicados, limpiadas}`
    - para cada equipo: `ensurePortal`;
    - si la ficha no tiene `publicaciones`, asignar `migrationPublicaciones(...)`;
    - luego `rebuildPortal`;
    - **idempotente**: la segunda ejecución no cambia `publicaciones`.

- [ ] **Step 1: Tests que fallan** (sembrar con Admin SDK: equipo teamA de coachA, ciclos c1 cerrado y c2 abierto, respuestas en c1 (2) y c2 (1), ficha vieja `portales/tok {teamId:'teamA', ownerId:'coachA', data:{avgTotal:99}}`, plan p1 `ciclo:'Q1'`):
  - `migrateAll`:
    - `portales/tok` sin `data`;
    - `publicaciones` con c1 y sin c2;
    - `publicado.cicloId === 'c1'`, `publicado.participantes === 2`;
    - `encuesta.cicloAbierto.id === 'c2'`.
    - Segunda llamada: mismas `publicaciones`.
  - `publish` de c2 → `publicado.cicloId === 'c2'` y `evolucion.length === 2`. Después, `unpublish` de c2 → vuelve a c1.
  - `unpublish` de c1 y c2 → `publicado === null`, `evolucion: []` (Review Focus 3).
  - `publish` en un ciclo sin respuestas del equipo → rechaza con `code 'sin-respuestas'` (Review Focus 2).
  - `regenerate`:
    - el token viejo ya no existe;
    - el plan p1 tiene `portalToken` igual al nuevo;
    - se conservan las `publicaciones`.
  - `ensurePortal` dos veces → el mismo token.
- [ ] **Step 2:** `npm run test:rules`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `functions/lib/portal-service.js`.
- [ ] **Step 4:** `npm run test:rules`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(functions): servicio de fichas públicas del equipo`.

### Task 4: Callables y triggers en `functions/index.js`

**Files:**
- Modify: `functions/index.js`

**Interfaces:**
- Consumes: Task 3.
- Produces (los nombres los usan las Tareas 5 y 6):
  - **Callables:**
    - `resolverEnlaceEquipo({workspaceId, equipoId}) => {token}`
      - sin auth;
      - valida que `equipos/{equipoId}` exista, esté `activo` y tenga `ownerId == workspaceId`; si no, `not-found`.
    - `publicarEquipo({teamId, cicloId}) => {participantes}`
      - requiere ser dueño del equipo o super_admin;
      - `sin-respuestas` → `failed-precondition` con el mensaje de Review Focus 2;
      - registra `writeAudit({accion:'equipo.publicado'})`.
    - `despublicarEquipo({teamId, cicloId}) => {ok:true}`: mismo guard, con audit `equipo.despublicado`.
    - `regenerarEnlaceEquipo({teamId}) => {token}`: mismo guard.
    - `migrarPublicaciones() => counts`
      - solo `assertSuperAdmin`;
      - `runWith({timeoutSeconds:540, memory:'512MB'})`.
  - **Triggers:**
    - `onEquipoWrite`, sobre `equipos/{id}`:
      - create → `ensurePortal`;
      - update → `rebuildPortal`;
      - delete → borrar su ficha.
    - `onCicloWrite`, sobre `ciclos/{id}` → `rebuildPortal` de cada equipo del `ownerId` (antes o después).
    - `onWorkspaceWrite`, sobre `workspaces/{uid}` → `rebuildPortal` de cada equipo del uid, solo si cambió `anonymityMode`, `marca`, `logoUrl` o `colorAcento`.
    - `onPlanWrite`, sobre `planes/{id}` → `syncPlanToken` + `rebuildPortal` del equipo (on delete, solo `rebuildPortal`).
      - `onPlanUpdatedByTeam` se queda como está.
- Helper interno: `assertTeamOwner(context, teamId) => teamData`
  - `unauthenticated` si no hay auth;
  - `permission-denied` si no es dueño ni super_admin.

- [ ] **Step 1:** Implementar los callables y triggers de arriba, con la lógica delegada a `portal-service`.
- [ ] **Step 2:** `node -e "require('./functions/index.js')"` desde `functions/`. Esperado: carga sin error y lista los exports nuevos (`Object.keys(require('./index.js'))`).
- [ ] **Step 3:** `npm test && npm run test:rules`. Esperado: todo verde.
- [ ] **Step 4: Commit** `feat(functions): callables publicar/despublicar/enlace y triggers de ficha`.

### Task 5: Panel del coach

**Files:**
- Modify: `assets/admin-api.js`:
  - `addCycle` :545;
  - `fetchPortals` :1171;
  - borrar `syncPortalData`, `setPortalTokenOnPlans`, `clearPortalTokenOnPlans`, `createPortal`, `revokePortal`, `syncPortalAndRefresh` y el sync en background :456-462;
  - `anonymityMode` por defecto :420, :431.
- Modify: `assets/admin-state.js:51` (`anonymityMode: 'nominal'`).
- Modify: `assets/admin-render.js`:
  - `showQR` :2187 usa `/e/<token>`;
  - borrar `showExistingPortal`;
  - texto :759.
- Modify: `src/components/TeamsView.vue`, `src/components/CloseCycleModal.vue`, `src/components/AnalysisView.vue:40`, `src/components/ConfigView.vue` (etiqueta "Por defecto" en `nominal`).
- Create: `src/lib/publicacion-ui.js`
- Test: `tests/publicacion-ui.test.js`

**Interfaces:**
- Consumes: los callables de la Tarea 4 vía `fns.httpsCallable(name)` (cliente compat ya usado en admin-api).
- Produces:
  - `state.portals[teamId] = {token, publicaciones}`;
  - `publishTeam(teamId, cicloId, count)`, `unpublishTeam(teamId, cicloId)`, `regenerateTeamLink(teamId, teamName)` en admin-api;
  - en `src/lib/publicacion-ui.js`:
    - `targetCycle(cycles) => cycle|null`: el abierto; si no hay, el último cerrado según `orderCycles` (duplicar el orden de la Tarea 1 en el cliente: sin `creadoEn` por nombre, luego por `creadoEn`);
    - `publicationLabel(publicacion, count) => string`: `'Sin publicar · N respuestas'` o `'Publicado 3 dic'` (`toLocaleDateString('es', {day:'numeric', month:'short'})`);
    - `needsFewConfirm(count) => count < 3`.

- [ ] **Step 1: Tests que fallan** en `tests/publicacion-ui.test.js`:
  - `targetCycle` con abierto → el abierto; sin abierto → el último cerrado en orden;
  - `publicationLabel(undefined, 7) === 'Sin publicar · 7 respuestas'`;
  - `publicationLabel(undefined, 1) === 'Sin publicar · 1 respuesta'`;
  - `needsFewConfirm(2) === true`, `needsFewConfirm(3) === false`.
- [ ] **Step 2:** `npx vitest run tests/publicacion-ui.test.js`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `src/lib/publicacion-ui.js` y el panel:
  - **`addCycle`:**
    - guarda `creadoEn: serverTimestamp()`;
    - rechaza un nombre repetido (comparación sin mayúsculas ni espacios extremos) con el toast `Ya existe un ciclo llamado "X"`;
    - `state.cycles` conserva `creadoEn` y se ordena como `orderCycles`.
  - **Fila de equipo en `TeamsView`:**
    - botones `QR`, `Facilitar →`, `Activar/Desactivar` y `✕`;
    - etiqueta `publicationLabel(...)` del `targetCycle`;
    - `Publicar al equipo` si no está publicado; si ya lo está, `Republicar` (recalcula con las respuestas tardías) y `Despublicar`;
    - sin `+ Portal` ni `Portal ↗`.
  - **`publishTeam`:**
    - si `needsFewConfirm(count)`, `confirm('Con N respuestas, el equipo podría deducir cómo respondió cada persona. ¿Publicar igual?')`;
    - llama al callable;
    - toast `Resultados publicados a <equipo>`;
    - refresca `fetchPortals`.
    - Los errores muestran el `message` del callable.
  - **Sección "Portales de equipo activos" → "Links de equipo":**
    - por equipo, `Copiar link` (`/e/<token>`) y `Regenerar link`;
    - `confirm('¿Regenerar el link de "X"? El QR y el link actuales dejarán de funcionar.')`.
  - **`showQR(teamId, teamName)`:**
    - usa `state.portals[teamId].token`;
    - si falta, llama a `resolverEnlaceEquipo({workspaceId: uid, equipoId})`.
  - **Texto de `CloseCycleModal`, `AnalysisView:40` y `admin-render.js:759`:** "Publica los resultados a cada equipo después de la Retro."
- [ ] **Step 4:** `npm test` (todo verde) y `npm run build` (sin errores). `grep -rn "syncPortalData\|createPortal\|equipo.html?t=" src assets` → sin resultados.
- [ ] **Step 5: Commit** `feat(admin): publicar al equipo, link único y ciclos con fecha`.

### Task 6: Página única del equipo

**Files:**
- Create: `src/components/TeamResults.vue`
  - extraer de `EquipoApp.vue` las secciones Score+Radar, Dimensiones, Evolución y Plan, con `changePlanStatus`;
  - mostrar `participantes` en lugar de "N respuestas" y el nombre del ciclo publicado.
- Create: `src/lib/team-page-state.js`
- Modify: `src/components/AssessmentApp.vue`
- Modify: `src/components/EquipoApp.vue` (queda solo como redirección)
- Modify: `src/lib/assessment-scoring.js` (`buildResponseDoc` acepta y escribe `cicloId`)
- Test:
  - `tests/team-page-state.test.js`;
  - `tests/components/AssessmentApp.test.js`;
  - `tests/components/EquipoApp.test.js`;
  - `tests/assessment-scoring.test.js`.

**Interfaces:**
- Consumes:
  - la ficha (`encuesta`, `publicado`, `evolucion`, `plans`, `branding`, `teamName`, `teamId`, `ownerId`);
  - el callable `resolverEnlaceEquipo`;
  - `fns` de `src/firebase.js` con `httpsCallable` de `firebase/functions`.
- Produces:
  - `teamPageView({portal, answered: boolean}) => 'invalid'|'inactive'|'survey'|'thanks'|'results'|'none'`:
    - sin ficha → `'invalid'`;
    - `!encuesta.equipoActivo` → `'inactive'`;
    - ciclo abierto y no `answered` → `'survey'`;
    - ciclo abierto y `answered` → `'thanks'`;
    - sin ciclo abierto y con `publicado` → `'results'`;
    - si no → `'none'`.

    `'survey'` y `'thanks'` muestran debajo el último resultado publicado si existe: "Ver último resultado" en `survey`; directamente en `thanks`.
  - `TeamResults.vue` props: `{publicado, evolucion, plans}`.

- [ ] **Step 1: Tests que fallan:**
  - `team-page-state.test.js`: una aserción por cada rama de `teamPageView`, incluida ficha `null` → `'invalid'` (Review Focus 4).
  - `AssessmentApp.test.js`:
    - mockear `firebase/functions` y `onSnapshot`, con `location.pathname = '/e/tok'`;
    - ficha con `cicloAbierto` → muestra "Comenzar assessment";
    - con `localStorage['assessment_c2_teamA']='1'` → "Gracias" y **no** "Comenzar";
    - con `encuesta.anonymityMode: 'nominal'` → "Comenzar" deshabilitado hasta escribir el nombre;
    - snapshot inexistente → "Este link ya no es válido";
    - `?workspaceId=ws&equipoId=teamA` → llama a `resolverEnlaceEquipo` con `{workspaceId:'ws', equipoId:'teamA'}` y a `location.replace('/e/tok')`;
    - `addDoc` rechaza con `code: 'permission-denied'` y la ficha llega sin `cicloAbierto` → "El ciclo se cerró antes de que enviaras tu respuesta" (Review Focus 1);
    - el último botón de la encuesta dice "Enviar";
    - no existe "Hacer otro assessment".
  - `EquipoApp.test.js`: reemplazar por "con `?t=tok` llama a `location.replace('/e/tok')`".
  - `assessment-scoring.test.js`: `buildResponseDoc({..., cicloId:'c2'})` incluye `cicloId:'c2'`.
- [ ] **Step 2:** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Implementar.**
  - **`AssessmentApp`, al montar:**
    - `/e/<token>`: `onSnapshot(portales/token)` y vista por `teamPageView`;
    - `teamId`, `teamName` y `wsId = portal.ownerId` vienen de la ficha;
    - `anonymityMode = portal.encuesta.anonymityMode`;
    - `cicloId`/`cicloNombre` = `encuesta.cicloAbierto`;
    - se siguen leyendo `workspaces/{wsId}` (briefing, aiEnabled, health, guidance) y `configuraciones/{wsId}`, como hoy;
    - `?workspaceId&equipoId|teamId`: resolver y `location.replace`;
    - `?workspaceId` sin equipo: se mantiene el selector; al elegir equipo y pulsar comenzar, resolver y redirigir;
    - sin `workspaceId` ni token: `'invalid'`, con el texto de Review Focus 4.
  - **Nombre en `nominal`:** obligatorio para `canStart`.
  - **Envío:**
    - usa `cicloId` de la ficha;
    - en éxito, `localStorage.setItem('assessment_'+cicloId+'_'+teamId,'1')` y vista `'thanks'`;
    - borrar el aviso "Puedes volver a responder" y `restart`.
  - **`EquipoApp`:** solo `location.replace('/e/' + t)`.
- [ ] **Step 4:** `npm test` y `npm run build`. Esperado: verde y build OK. Verificar a mano con `npx vite preview` cargando `/e/<token>` de un emulador o de producción, solo lectura.
- [ ] **Step 5: Commit** `feat(equipo): página única del equipo con encuesta y resultado publicado`.

### Task 7: Lanzamiento

**Files:** ninguno (operación). Actualizar la memoria y el roadmap al final.

- [ ] **Step 1:** `npm test && npm run test:rules && npm run build`, todo verde. Pedir la revisión final de la rama.
- [ ] **Step 2: Avisar al usuario** que mergear publica en producción. Luego deben ejecutarse **en minutos**, uno tras otro:
  1. merge del PR;
  2. el despliegue automático;
  3. `migrarPublicaciones`, como super_admin, desde la consola del navegador del panel: `firebase.functions().httpsCallable('migrarPublicaciones')()`.

  Entre el despliegue y la migración, las fichas viejas aún tienen `data`, pero la página nueva no la lee.
- [ ] **Step 3: Verificación manual en producción** (la del spec):
  - el link viejo de Fénix redirige a `/e/<token>`;
  - se ven los ciclos cerrados;
  - se puede responder el abierto, aparece "Gracias" y no se puede repetir;
  - el ciclo abierto no se ve;
  - publicar desde el panel y ver el resultado;
  - despublicar.

  Además, `portales/<token>` en la consola de Firestore no tiene `data`.
- [ ] **Step 4:** Actualizar `project_roadmap_saas.md` en memoria: proyecto hecho y pendientes.
