# Organizaciones, suscripción y cierre de D11 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada dato pertenece a una organización con estado de suscripción que solo el servidor cambia, y nada del cliente es legible sin login salvo la ficha y el reporte por token.

**Architecture:**
- **Aislamiento por organización:** cada documento lleva `orgId`. La organización y el rol van en custom claims (`orgId`, `rol`, `superAdmin`), y las reglas comparan contra ellos.
- **Estado de suscripción:** vive en `organizaciones/{orgId}`. Las reglas y las funciones lo leen en cada petición para calcular el "estado efectivo" (con vencimiento).
- **Encuesta pública:** lee solo `portales/{token}`, que el servidor amplía con briefing y configuración. El envío pasa por la callable `enviarRespuesta`, que valida, recalcula el puntaje y limita.

**Tech Stack:** Firebase (Firestore, Auth custom claims, Functions **v1** `firebase-functions/v1`, Node 22, CommonJS), Vue 3 + Vite, Vitest (+ happy-dom), `@firebase/rules-unit-testing` + emulador de Firestore.

**Spec:** `docs/superpowers/specs/2026-12-02-organizaciones-y-cierre-publico-design.md` (léelo antes de cada tarea).

## Global Constraints

- **Trabajar en `feature/organizaciones`.** Merge a `main` = despliegue completo a producción: no mergear sin avisar al usuario.
- **Functions:**
  - CommonJS, `require('firebase-functions/v1')`.
  - No importar ESM del front. La lógica compartida va en archivos CommonJS en la raíz, copiados a `functions/` por `scripts/copy-assessment-config.js` (mismo patrón que `assessment-config.js`).
- **Claims exactos:** `orgId` (string), `rol` (`'dueno'`), `superAdmin` (`true`, solo super_admin). Solo los ponen las funciones.
- **`superAdmin` se deriva solo de `usuarios/{uid}.role === 'super_admin'`.** Nunca de un parámetro.
- **Estados:** `'activa' | 'prueba' | 'vencida' | 'suspendida'`. **Origen:** `'manual' | 'apple' | 'google'`.
- **Estado efectivo:**
  - `suspendida` gana siempre.
  - Si `venceEn != null && venceEn <= ahora`, el estado es `vencida`.
  - Si no, el `estado` guardado.
  - Sin organización = `suspendida`.
- **"Escribible":** estado efectivo ∈ {`activa`, `prueba`}. **"Legible":** estado efectivo ≠ `suspendida`.
- **orgId de coaches existentes = su uid. Coaches nuevos** (`createWorkspaceAdmin`) = id aleatorio de `db.collection('organizaciones').doc().id`. No asumir `orgId === uid` en ningún código nuevo.
- **`ownerId` se sigue escribiendo** (= uid del creador o, en respuestas, el `ownerId` del equipo), pero ninguna regla ni función autoriza con él.
- **El super_admin conserva:** leer, editar y borrar todo, sin sujeción a estados.
- **Lista cerrada de campos de `workspaces/{orgId}`:** `briefingTexto`, `aiEnabled`, `teamHealthEnabled`, `guidanceText`, `anonymityMode`, `assessmentCadenceWeeks`, `marca`, `logoUrl`, `colorAcento`.
- **Mensajes públicos genéricos:**
  - Link inválido, eliminado, suspendido o permiso denegado: "Este link ya no es válido. Pide el link actualizado a tu coach."
  - Encuesta no disponible: "La encuesta no está disponible en este momento. Avísale a tu coach."
- **Aviso de solo lectura en el panel:** "Tu suscripción no está activa: modo solo lectura."
- **App Check:** `enforceAppCheck: true` **solo** en `enviarRespuesta`. El resto sigue sin exigirlo.
- **`runSecurityMigration` y `migrarPublicaciones` se quedan** en el código.
- **Textos de UI** en español.

## Cambios respecto al spec (decididos al planificar)

- **Sin job diario programado.** La ficha guarda `encuesta.venceEn` (ms o `null`) y la página trata un vencimiento pasado como "no disponible". `enviarRespuesta` y las reglas ya calculan el estado efectivo con la fecha. Así se evita Cloud Scheduler, que exigiría un permiso nuevo a la cuenta de despliegue. El campo `estado` guardado no se normaliza.
- **`enviarRespuesta` no dispara webhook.** Hoy la encuesta no lo dispara (el webhook es por cierre de ciclo y por reporte, desde el panel), así que se mantiene ese comportamiento.
- **La suspensión antigua** (`usuarios.activo === false`) se migra a organización `suspendida`. Los botones Suspender/Reactivar del panel pasan a usar `cambiarEstadoSuscripcion`.

## Review Focus

1. **Coach existente que inicia sesión justo después del deploy, con token sin claims.**
   - El panel debe llamar `sincronizarSesion`, refrescar el token y cargar datos.
   - No debe mostrar un panel vacío ni "No se encontró tu cuenta".
   - Antes de la migración, `sincronizarSesion` falla con `failed-precondition`, y el panel muestra "Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos."
   - Lo prueba la Tarea 9.
2. **Ciclo cerrado o suscripción vencida mientras un miembro responde.**
   - `enviarRespuesta` devuelve `failed-precondition` con `details.motivo`.
   - La página muestra el mensaje de "no disponible", no un error genérico con "Reintentar".
   - Lo prueban las Tareas 6 y 11.
3. **Pregunta personalizada o pregunta base deshabilitada por override.**
   - Las claves `custom_*` de la org se aceptan en `customAnswers`.
   - Una clave base deshabilitada no suma al puntaje.
   - Una clave inexistente se rechaza.
   - Lo prueba la Tarea 2.
4. **`prueba` con `venceEn` en el pasado.**
   - Reglas, funciones y ficha la tratan como `vencida`: lectura sí, escritura no, encuesta no disponible.
   - Lo prueban las Tareas 1, 3 y 5.
5. **Super_admin sin organización propia.**
   - Debe poder iniciar sesión, ver Usuarios y operar sobre cualquier org.
   - El claim `superAdmin` sin `orgId` no rompe `sincronizarSesion` ni las reglas.
   - Lo prueban las Tareas 3 y 4.

---

### Task 1: Estado efectivo de suscripción (`functions/lib/suscripcion.js`)

**Files:**
- Create: `functions/lib/suscripcion.js`
- Test: `tests/suscripcion.test.js` (cargar con `createRequire`, como `tests/safe-webhook.test.js`)

**Interfaces:**
- Produces (CommonJS):
  - `ESTADOS = ['activa','prueba','vencida','suspendida']`, `ORIGENES = ['manual','apple','google']`
  - `estadoEfectivo(org: object|null, nowMs: number) => 'activa'|'prueba'|'vencida'|'suspendida'`. Acepta `venceEn` como `Timestamp` (`toMillis()`), número o `null`.
  - `esEscribible(estado) => boolean`, `esLegible(estado) => boolean`
  - `nuevaSuscripcion({ estado, venceEn = null, origen = 'manual', por }) => object`, con `actualizadoEn: FieldValue.serverTimestamp()`. Lanza `Error('estado-invalido')` si el estado no es válido, y `Error('vence-requerido')` si `estado === 'prueba'` sin `venceEn`.

- [ ] **Step 1: Write the failing tests**

```js
it('null org → suspendida', () => expect(estadoEfectivo(null, NOW)).toBe('suspendida'));
it('suspendida gana aunque no venza', () => expect(estadoEfectivo(org('suspendida', null), NOW)).toBe('suspendida'));
it('prueba vencida → vencida', () => expect(estadoEfectivo(org('prueba', NOW - 1), NOW)).toBe('vencida'));
it('activa con venceEn futuro → activa', () => expect(estadoEfectivo(org('activa', NOW + 1000), NOW)).toBe('activa'));
it('venceEn Timestamp-like', () => expect(estadoEfectivo(org('activa', { toMillis: () => NOW - 5 }), NOW)).toBe('vencida'));
it('esEscribible/esLegible', () => {
  expect(['activa','prueba'].every(esEscribible)).toBe(true);
  expect(esEscribible('vencida')).toBe(false);
  expect(esLegible('vencida')).toBe(true);
  expect(esLegible('suspendida')).toBe(false);
});
it('nuevaSuscripcion valida', () => {
  expect(() => nuevaSuscripcion({ estado: 'x', por: 'u' })).toThrow('estado-invalido');
  expect(() => nuevaSuscripcion({ estado: 'prueba', por: 'u' })).toThrow('vence-requerido');
});
// helper: org(estado, venceEn) => ({ suscripcion: { estado, venceEn } })
```

- [ ] **Step 2:** Run `npx vitest run tests/suscripcion.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `functions/lib/suscripcion.js`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(functions): estado efectivo de suscripción`.

---

### Task 2: Puntaje compartido y validación de respuestas

**Files:**
- Create: `assessment-scoring.cjs` (raíz, CommonJS). Mover aquí `calcResults` y `buildResponseDoc` desde `src/lib/assessment-scoring.js`, con `require('./assessment-config')`. Añadir `getLevel` si no está.
- Modify: `src/lib/assessment-scoring.js` → solo reexporta desde `../../assessment-scoring.cjs` (mismos nombres, para que `AssessmentApp.vue` y los tests no cambien).
- Modify: `vite.config.mjs` → `commonjsOptions.include` añade `/assessment-scoring\.cjs$/`.
- Modify: `scripts/copy-assessment-config.js` → copia también `assessment-scoring.cjs` a `functions/assessment-scoring.cjs`. Añadir `functions/assessment-scoring.cjs` a `.gitignore` si `functions/assessment-config.js` lo está.
- Create: `functions/lib/respuesta.js`
- Test: `tests/respuesta.test.js`. `tests/assessment-scoring.test.js` debe seguir pasando sin cambios.

**Interfaces:**
- Produces: `validarYConstruir(input, ctx) => { doc }`. Lanza `RespuestaInvalida` (clase exportada, con `.campo`).
  - `input`: lo que envía el cliente: `participante`, `rol`, `teamAge`, `teamSize`, `dedicatedPO`, `workMode`, `teamTypeAnswer` (`'Sí'|'No'|''`), `answers`, `comments`, `customAnswers`, `healthAnswers`, `completionSeconds`.
  - `ctx`:
    - `{ teamId, teamName, orgId, ownerId, ciclo: {id, nombre}, overrides, customQuestions, healthEnabled }`
    - `customQuestions` = mapa `configuraciones.customQuestions` de la org.
  - `doc`: el documento final de `respuestas`, sin `fecha` (la pone la callable).
    - Sale de `buildResponseDoc` + `orgId`.
    - El puntaje, el nivel, `teamHealthScore` y `flaggedFast` se calculan siempre en el servidor.
- Reglas de validación (además de las que ya aplica `firestore.rules`):
  - Cada clave de `answers` debe existir en `SECTIONS` con el formato `${secId}_${qi}`. Para `tecnico` con `teamTypeAnswer === 'No'`, valen los índices de `altQuestions`.
  - Cada valor debe ser entero 0–3.
  - `customAnswers`: claves ∈ `customQuestions` y valores enteros 0–3.
  - `healthAnswers` se ignora si `!healthEnabled`. Si no, claves `h_0..h_{HEALTH_QUESTIONS.length-1}` y valores 0–3.
    - Verificar el formato de clave real en `AssessmentApp.vue` / `HEALTH_QUESTIONS` y usar ese.
  - `rol` ∈ `['Product Owner','Dev Team','Scrum Master','Otro']`.
  - Strings ≤ 200 y comentarios ≤ 2000, con las claves de sección que hoy exigen las reglas.
  - `completionSeconds` entero 0..2592000 o ausente.

- [ ] **Step 1: Write the failing tests**

```js
it('ignora puntaje enviado por el cliente y lo recalcula', () => {
  const { doc } = validarYConstruir({ ...base, answers: all(3), scoreTotalPct: 1 }, ctx);
  expect(doc.scoreTotalPct).toBe(100);
  expect(doc.orgId).toBe('org1');
});
it('rechaza valor fuera de 0–3', () => expect(() => validarYConstruir({ ...base, answers: { eventos_0: 4 } }, ctx)).toThrow(RespuestaInvalida));
it('rechaza clave desconocida', () => expect(() => validarYConstruir({ ...base, answers: { eventos_99: 1 } }, ctx)).toThrow(RespuestaInvalida));
it('acepta custom de la org y rechaza custom ajena', () => {
  expect(() => validarYConstruir({ ...base, customAnswers: { c1: 2 } }, { ...ctx, customQuestions: { c1: {} } })).not.toThrow();
  expect(() => validarYConstruir({ ...base, customAnswers: { zz: 2 } }, ctx)).toThrow(RespuestaInvalida);
});
it('pregunta deshabilitada por override no suma', () => {
  const o = { eventos_0: { disabled: true } };
  const a = validarYConstruir({ ...base, answers: { ...all(3), eventos_0: 0 } }, { ...ctx, overrides: o }).doc;
  expect(a.scoreEventos).toBe(12);
});
it('health ignorado si el workspace no lo activa', () => {
  expect(validarYConstruir({ ...base, healthAnswers: { h_0: 3 } }, ctx).doc.teamHealthScore).toBeUndefined();
});
it('flaggedFast lo calcula el servidor', () => expect(validarYConstruir({ ...base, completionSeconds: 30 }, ctx).doc.flaggedFast).toBe(true));
```

- [ ] **Step 2:** Run `npx vitest run tests/respuesta.test.js tests/assessment-scoring.test.js`. Expected: `respuesta` FAIL; `assessment-scoring` PASS.
- [ ] **Step 3:** Move the scoring to `assessment-scoring.cjs`, make the reexport, update the copy script and Vite. Implement `functions/lib/respuesta.js`.
- [ ] **Step 4:** Run `node scripts/copy-assessment-config.js && npx vitest run && npm run build`. Expected: all tests PASS, build OK.
- [ ] **Step 5:** Commit `feat: puntaje compartido CJS y validación de respuestas en servidor`.

---

### Task 3: Reglas de Firestore por organización

**Files:**
- Modify: `firestore.rules` (reescritura de helpers y de cada `match`, según la tabla de "Reglas de Firestore" del spec + la decisión de super_admin)
- Modify: `tests/rules/helpers.js`
  - `asUser(env, uid, claims = {})` → `authenticatedContext(uid, claims)`
  - nuevo `asCoach(env, uid, orgId)` con claims `{ orgId, rol: 'dueno' }`
  - nuevo `asRoot(env)` con claims `{ superAdmin: true }`
  - `seedBase` crea `organizaciones/orgA` (activa), `orgB` (activa), `orgV` (prueba con `venceEn` en el pasado), `orgS` (suspendida), y pone `orgId` en `teamA`/`teamOff`.
- Modify: todos los `tests/rules/*.test.js` (sustituir `ownerId` como criterio por `orgId`)
- Create: `tests/rules/organizaciones.test.js`

**Interfaces:**
- Helpers de reglas:
  - `orgClaim()`, `isSuperAdmin()` (claim `superAdmin == true`), `orgDoc(id)` (`get`).
  - `estadoEf(id)`: estado efectivo como en la Tarea 1, comparando `venceEn` con `request.time`.
  - `escribible(id)`, `legible(id)`.
  - `mismaOrg(d)`: `request.auth != null && d.orgId == orgClaim()`.
- **Sin creación de `respuestas` desde el cliente.**
- `planes`, actualización por portal: se mantiene como hoy **y** `escribible(resource.data.orgId)`.
- `get` público de `portales`/`reportes`: `estadoEf(resource.data.orgId) != 'suspendida'`.
- `workspaces/{id}` y `configuraciones/{id}`:
  - lectura: `orgClaim() == id || isSuperAdmin()`
  - escritura: `orgClaim() == id && escribible(id)`
  - `workspaces` con `request.resource.data.keys().hasOnly([...lista de Global Constraints])`

- [ ] **Step 1: Write the failing tests** (`organizaciones.test.js`, y adaptar los existentes)

```js
it('anónimo no lee equipos/ciclos/workspaces/configuraciones', async () => {
  for (const p of ['equipos/teamA', 'ciclos/c1', 'workspaces/orgA', 'configuraciones/orgA'])
    await assertFails(getDoc(doc(asAnon(env), p)));
});
it('coach de orgB no lee ni lista datos de orgA', async () => {
  await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'equipos/teamA')));
  await assertFails(getDocs(query(collection(asCoach(env, 'coachB', 'orgB'), 'equipos'), where('orgId', '==', 'orgA'))));
});
it('nadie crea respuestas desde el cliente', async () => {
  await assertFails(addDoc(collection(asAnon(env), 'respuestas'), { orgId: 'orgA' }));
  await assertFails(addDoc(collection(asCoach(env, 'coachA', 'orgA'), 'respuestas'), { orgId: 'orgA' }));
});
it('org vencida (prueba pasada) lee pero no crea equipos', async () => {
  const c = asCoach(env, 'coachV', 'orgV');
  await assertSucceeds(getDoc(doc(c, 'equipos/teamV')));
  await assertFails(addDoc(collection(c, 'equipos'), { nombre: 'x', activo: true, orgId: 'orgV', ownerId: 'coachV' }));
});
it('org suspendida no lee', async () => await assertFails(getDoc(doc(asCoach(env, 'coachS', 'orgS'), 'equipos/teamS'))));
it('no se puede cambiar orgId de un equipo', async () => {
  await assertFails(updateDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA'), { orgId: 'orgB' }));
});
it('nadie escribe organizaciones; el dueño la lee', async () => {
  await assertSucceeds(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA')));
  await assertFails(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA'), { suscripcion: { estado: 'activa' } }, { merge: true }));
});
it('workspaces rechaza campos fuera de lista', async () => {
  await assertFails(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'workspaces/orgA'), { webhookUrl: 'https://x' }, { merge: true }));
  await assertSucceeds(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'workspaces/orgA'), { briefingTexto: 'hola' }, { merge: true }));
});
it('get anónimo de portal/reporte: denegado si suspendida, permitido si vencida', async () => {
  await assertFails(getDoc(doc(asAnon(env), 'portales/tokS')));
  await assertSucceeds(getDoc(doc(asAnon(env), 'portales/tokV')));
  await assertFails(getDoc(doc(asAnon(env), 'reportes/repS')));
});
it('super_admin sin orgId edita y borra en cualquier org', async () => {
  await assertSucceeds(updateDoc(doc(asRoot(env), 'equipos/teamA'), { nombre: 'R' }));
  await assertSucceeds(deleteDoc(doc(asRoot(env), 'ciclos/c1')));
});
it('equipo por portal no cambia plan si la org está vencida', async () => { /* plan con portalToken válido en orgV → assertFails */ });
```

- [ ] **Step 2:** Run `npm run test:rules`. Expected: FAIL in the new tests.
- [ ] **Step 3:** Rewrite `firestore.rules`. Delete the `validResponse` block, now unused (its validation moves to Task 2).
- [ ] **Step 4:** Run `npm run test:rules`. Expected: PASS (all of `tests/rules/`).
- [ ] **Step 5:** Commit `feat(rules): aislamiento por orgId, estados de suscripción y cierre de lecturas públicas`.

---

### Task 4: Organizaciones y sesión en funciones

**Files:**
- Create: `functions/lib/org.js`
- Modify: `functions/index.js` (`assertSuperAdmin`, `createWorkspaceAdmin`, `deleteWorkspaceAdmin`; nuevas `sincronizarSesion` y `cambiarEstadoSuscripcion`)
- Test: `tests/org.test.js` (unitario, con un `db`/`auth` falsos al estilo de `tests/migrar-publicaciones.test.js`)

**Interfaces:**
- Consumes: Tarea 1.
- Produces (`functions/lib/org.js`):
  - `async claimsPara(db, uid) => { orgId?, rol?, superAdmin? }`
    - Busca `miembros/{uid}` con `collectionGroup('miembros')` filtrando por el campo `uid`. Por eso `miembros` guarda también `uid`.
    - `superAdmin` solo si `usuarios/{uid}.role === 'super_admin'`.
    - Lanza `Error('sin-organizacion')` si no es super_admin y no tiene membresía.
  - `async crearOrganizacion(db, { orgId, nombre, uid, email, por, estado = 'activa', venceEn = null }) => orgId`. Crea la org y el miembro `dueno` en un batch.
  - `async contextoOrg(db, context, { escribir }) => { orgId, uid, superAdmin, estado }`
    - Lanza `HttpsError('unauthenticated')` sin auth.
    - Lanza `HttpsError('permission-denied', 'Tu suscripción no está activa.')` si `escribir && !esEscribible(estado)`, o si `!esLegible(estado)`.
    - El super_admin pasa siempre.
  - `async assertTeamInOrg(db, context, teamId, { escribir = true }) => team`. Reemplaza `assertTeamOwner`, con los mismos mensajes que hoy.
- Callables nuevas:
  - `sincronizarSesion()`:
    - autenticada;
    - `auth.setCustomUserClaims(uid, await claimsPara(db, uid))`;
    - devuelve los claims;
    - `sin-organizacion` → `HttpsError('failed-precondition', 'Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.')`.
  - `cambiarEstadoSuscripcion({ orgId, estado, venceEn: number|null })`:
    - solo super_admin;
    - escribe `suscripcion` con `nuevaSuscripcion` (origen `'manual'`, `por` = uid del llamador);
    - audita `{ orgId, antes, despues }`;
    - si pasa a `suspendida`: para cada miembro, `auth.updateUser(uid, { disabled: true })` y `auth.revokeRefreshTokens(uid)`;
    - si sale de `suspendida`: `disabled: false`;
    - "Reactivar" en el panel = `{ estado: 'activa', venceEn: null }`.
- `createWorkspaceAdmin`:
  - además de lo que hace hoy, `crearOrganizacion` con id aleatorio;
  - pone los claims;
  - devuelve `{ uid, email, orgId }`.
- `deleteWorkspaceAdmin` borra también `miembros/{uid}` y la org si queda sin miembros.
- `assertSuperAdmin` sigue leyendo `usuarios.role`, a propósito, para funcionar sin claims.

- [ ] **Step 1: Write the failing tests**

```js
it('claimsPara: miembro dueño', async () => expect(await claimsPara(fakeDb({ miembro: { orgId: 'o1', uid: 'u1', rol: 'dueno' } }), 'u1')).toEqual({ orgId: 'o1', rol: 'dueno' }));
it('claimsPara: super_admin sin org', async () => expect(await claimsPara(fakeDb({ usuario: { role: 'super_admin' } }), 'r')).toEqual({ superAdmin: true }));
it('claimsPara: sin membresía lanza', async () => await expect(claimsPara(fakeDb({}), 'u')).rejects.toThrow('sin-organizacion'));
it('contextoOrg bloquea escritura en vencida y todo en suspendida', async () => { /* org vencida: escribir true → permission-denied; false → ok; suspendida → permission-denied */ });
it('contextoOrg deja pasar super_admin sin org', async () => { /* context.auth.token.superAdmin */ });
```

- [ ] **Step 2:** Run `npx vitest run tests/org.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `org.js` and the callables. Add a single-field `collectionGroup` index on `miembros.uid` in `firestore.indexes.json`. If that file doesn't exist, create it and reference it from `firebase.json` under `firestore.indexes`.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(functions): organizaciones, claims de sesión y estado de suscripción`.

---

### Task 5: Ficha pública por organización y ampliada

**Files:**
- Modify: `functions/lib/portal-service.js`
  - `loadCycles(db, orgId)` filtra por `orgId`.
  - La ficha guarda `orgId` (además de `ownerId`).
  - `migrateAll` sigue funcionando.
- Modify: `functions/lib/publicacion.js`, `buildEncuesta({ cycles, workspace, config, teamActive, org, nowMs })` añade:
  - `briefingTexto`, `aiEnabled`, `teamHealthEnabled`, `guidanceText`, `questionOverrides`, `customQuestions`;
  - `disponible: boolean`, `motivo: null|'sin-ciclo'|'equipo-inactivo'|'org-no-activa'`;
  - `venceEn: number|null` (ms).
  - `branding.colorAcento`: donde se construye `branding`.
- Modify: `functions/index.js`
  - `WORKSPACE_PORTAL_FIELDS` incluye todos los campos de la lista cerrada que la ficha usa.
  - Nuevos triggers `onConfiguracionWrite` (`configuraciones/{orgId}`) y `onOrganizacionWrite` (`organizaciones/{orgId}`, solo si cambia `suscripcion`). Ambos reconstruyen las fichas de la org con el helper existente `ensureTeams`.
  - `teamIdsOfOwner` → `teamIdsOfOrg(orgId)`.
- Test: `tests/publicacion.test.js` (ampliar), `tests/rules/portal-service.test.js` (ajustar a `orgId`)

**Interfaces:**
- Consumes: `estadoEfectivo`, `esEscribible` (Tarea 1).
- Produces: forma de `ficha.encuesta` usada por la Tarea 11:
  `{ cicloAbierto, anonymityMode, equipoActivo, briefingTexto, aiEnabled, teamHealthEnabled, guidanceText, questionOverrides, customQuestions, disponible, motivo, venceEn }`.
- Prioridad de `motivo`: `org-no-activa` > `equipo-inactivo` > `sin-ciclo`.

- [ ] **Step 1: Write the failing tests**

```js
it('org vencida → no disponible con motivo org-no-activa', () => {
  const e = buildEncuesta({ cycles: [open], workspace: {}, config: {}, teamActive: true, org: org('prueba', NOW - 1), nowMs: NOW });
  expect(e).toMatchObject({ disponible: false, motivo: 'org-no-activa' });
});
it('copia briefing y preguntas, nunca webhookUrl', () => {
  const e = buildEncuesta({ cycles: [open], workspace: { briefingTexto: 'b', webhookUrl: 'https://x' }, config: { customQuestions: { c1: {} } }, teamActive: true, org: activa, nowMs: NOW });
  expect(e.briefingTexto).toBe('b'); expect(e.customQuestions).toEqual({ c1: {} }); expect(JSON.stringify(e)).not.toContain('webhook');
});
it('sin ciclo abierto → sin-ciclo', () => { /* … */ });
it('venceEn se expone en ms', () => { /* org activa con venceEn futuro → e.venceEn === ms */ });
```

- [ ] **Step 2:** Run `npx vitest run tests/publicacion.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. `rebuildRefOnce` reads `workspaces/{orgId}`, `configuraciones/{orgId}` and `organizaciones/{orgId}`.
- [ ] **Step 4:** Run `npx vitest run && npm run test:rules`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(functions): ficha pública por orgId con briefing, preguntas y disponibilidad`.

---

### Task 6: Callable `enviarRespuesta` con límites

**Files:**
- Create: `functions/lib/limites.js`
- Modify: `functions/index.js` (`exports.enviarRespuesta`)
- Test: `tests/limites.test.js`, smoke en la Tarea 12

**Interfaces:**
- Consumes: `validarYConstruir` (Tarea 2), `estadoEfectivo` (Tarea 1), ficha de la Tarea 5.
- Produces:
  - `LIMITE_IP_HORA = 20`, `LIMITE_FICHA_CICLO = 300`.
  - `async consumir(db, clave: string, maximo: number, ventanaMs: number|null) => boolean`:
    - transacción sobre `limites/{clave}` con `{ n, desde }`;
    - `null` = sin ventana;
    - `false` si se excede.
    - Clave IP: `ip_${sha256(ip + ':' + token).slice(0,32)}`. Clave ficha: `ficha_${token}_${cicloId}`.
  - `enviarRespuesta({ token, respuesta }) => { ok: true }`:
    - `functions.runWith({ enforceAppCheck: true }).https.onCall`.
    - Errores:
      - token desconocido o org suspendida → `not-found`, "Enlace no válido.";
      - `!disponible` → `failed-precondition` con `details: { motivo }` (recalculado con `estadoEfectivo` al momento, no confiar en la ficha guardada);
      - `RespuestaInvalida` → `invalid-argument`, "Respuesta inválida.";
      - límite superado → `resource-exhausted`, "Demasiados envíos. Inténtalo más tarde.".
    - Lee el equipo, el ciclo abierto (desde la ficha, verificando en `ciclos/{id}` que sigue `activo` y es de la org), `workspaces` y `configuraciones` de la org.
    - Escribe `respuestas` con `fecha: FieldValue.serverTimestamp()`.
- Regla de reglas para `limites`: `allow read, write: if false` (añadir a `firestore.rules` y a un test en `tests/rules/organizaciones.test.js`).

- [ ] **Step 1: Write the failing tests**

```js
it('consumir permite hasta el máximo y luego false', async () => { const db = fakeTxDb(); for (let i = 0; i < 3; i++) expect(await consumir(db, 'k', 3, 3600e3)).toBe(true); expect(await consumir(db, 'k', 3, 3600e3)).toBe(false); });
it('ventana vencida reinicia el contador', async () => { /* desde = now - ventana - 1 → true y n=1 */ });
```

- [ ] **Step 2:** Run `npx vitest run tests/limites.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `limites.js` and `enviarRespuesta`.
- [ ] **Step 4:** Run `npx vitest run && npm run test:rules`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(functions): enviarRespuesta valida, recalcula y limita en servidor`.

---

### Task 7: Callables existentes autorizan por organización

**Files:**
- Modify: `functions/index.js`:
  - `publicarEquipo`, `despublicarEquipo`, `regenerarEnlaceEquipo` → `assertTeamInOrg(..., { escribir: true })`.
  - `analyzeTeamWithClaude` → `contextoOrg({ escribir: true })` y equipo de la org; lee `workspaces/{orgId}`; el caché `analisis_ia` guarda `orgId`.
  - `dispatchWebhook` → `contextoOrg({ escribir: false })` y `workspaces_privado/{orgId}`.
  - `resolverEnlaceEquipo`: recibe `workspaceId`, que en datos viejos = orgId. Exigir `team.orgId === workspaceId` (o `team.ownerId === workspaceId`, por links viejos) y org no suspendida.
  - `onPlanUpdatedByTeam` y demás triggers: donde usen `ownerId` para buscar el workspace, usar `orgId`.
- Test: ampliar `tests/org.test.js` con `assertTeamInOrg` (equipo de otra org → `permission-denied`, mismo mensaje que inexistente).

- [ ] **Step 1:** Write the failing test for `assertTeamInOrg` (otra org, inexistente, super_admin).
- [ ] **Step 2:** Run `npx vitest run tests/org.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement and run `grep -n "ownerId" functions/index.js`. Expected: only writes of `ownerId` and `runSecurityMigration`; no authorization check uses it.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit `refactor(functions): callables autorizan por orgId y estado de suscripción`.

---

### Task 8: Migración `migrarOrganizaciones`

**Files:**
- Modify: `functions/lib/migration.js`, funciones puras:
  - `orgPatch(doc, ownerToOrg: Record<uid, orgId>) => null | { set: { orgId } }`
  - `orgParaUsuario(uid, usuario) => { orgId: uid, estado: usuario.activo === false ? 'suspendida' : 'activa' }`
- Modify: `functions/index.js`: `exports.migrarOrganizaciones`
  - Solo super_admin, verificado por `usuarios.role` (Global Constraints). `timeoutSeconds: 540`.
  - Pasos 1–5 del spec. Reconstruye las fichas con `portalService.migrateAll` o `ensureTeams`.
  - Audita `migration.organizaciones` con contadores `{ organizaciones, equipos, ciclos, respuestas, planes, analisis_ia, reportes, portales, claims, sinOwner: [ids] }`.
- Modify: `assets/admin-api.js` / `src/pages/admin.js`: `window.migrarOrganizaciones`, igual que `window.migrarPublicaciones`.
- Test: `tests/migration.test.js` (ampliar)

- [ ] **Step 1: Write the failing tests**

```js
it('orgPatch añade orgId desde ownerId', () => expect(orgPatch({ ownerId: 'u1' }, { u1: 'u1' })).toEqual({ set: { orgId: 'u1' } }));
it('orgPatch no toca si ya tiene orgId', () => expect(orgPatch({ ownerId: 'u1', orgId: 'u1' }, { u1: 'u1' })).toBeNull());
it('orgPatch sin owner resoluble → null', () => expect(orgPatch({}, {})).toBeNull());
it('usuario inactivo → org suspendida', () => expect(orgParaUsuario('u2', { activo: false }).estado).toBe('suspendida'));
```

- [ ] **Step 2:** Run `npx vitest run tests/migration.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement the pure functions and the callable.
  - Do not recreate an existing organization or overwrite its `suscripcion`.
  - Respuestas without `ownerId`: use the team's `orgId`. If that fails, add the id to `sinOwner`.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS. Idempotence is checked in the Task 12 smoke.
- [ ] **Step 5:** Commit `feat(functions): migrarOrganizaciones crea orgs, rellena orgId y pone claims`.

---

### Task 9: Panel del coach y del super_admin

**Files:**
- Modify: `assets/admin-auth.js`
  - Tras leer `usuarios/{uid}`, llamar `getIdTokenResult()`.
  - Si no hay `orgId` ni `superAdmin`: llamar `sincronizarSesion` y `getIdToken(true)`. Si devuelve `failed-precondition`, mostrar su mensaje en `state.loginMessage` y cerrar sesión.
  - Guardar `state.orgId`.
  - Leer `organizaciones/{orgId}` y guardar `state.suscripcion` y `state.soloLectura = !esEscribible(estadoEf)`. La lógica de estado se replica en `assets/` importando desde `src/lib/suscripcion-ui.js`, que reimplementa `estadoEfectivo` con un test que compara ambos.
  - Quitar el chequeo `activo === false`: ahora lo hacen Auth deshabilitado y el estado.
- Modify: `assets/admin-api.js`
  - Todas las consultas `where('ownerId', ...)` → `where('orgId', '==', state.orgId)` (solo si `!superAdmin`, como hoy con `currentRole`).
  - `workspaces`/`workspaces_privado`/`configuraciones` usan `state.orgId`.
  - Toda creación (`equipos`, `ciclos`, `planes`, `reportes`) añade `orgId: state.orgId`.
  - `saveWebhook`: si la URL no empieza por `https://`, toast "La URL del webhook debe empezar por https://" y no guardar.
  - `suspendUser`/`reactivateUser` → `cambiarEstadoSuscripcion`.
  - `fetchUsers` añade a cada usuario su org (lee `organizaciones` donde `miembros` coincide; el super_admin puede listar `organizaciones`).
- Modify: `src/components/UsuariosView.vue`
  - Insignia del estado efectivo + origen + vencimiento.
  - Botones: "Activar", "Poner en prueba hasta…" (input `date`), "Marcar vencida", "Suspender", "Reactivar".
- Modify: `src/components/AdminShell.vue`
  - Banner con el aviso de solo lectura si `state.soloLectura`.
  - Deshabilitar, con `:disabled="state.soloLectura"`, los botones de crear equipo, crear/cerrar ciclo, publicar/despublicar/regenerar link, analizar con IA, guardar configuración/briefing/marca, crear/editar plan y generar reporte (ubicarlos en `TeamsView`, `TeamCard`, `ConfigView`, `PlanView`, `AnalysisView`).
- Create: `src/lib/suscripcion-ui.js`
- Test: `tests/suscripcion-ui.test.js` (mismos casos que la Tarea 1, contra ambas implementaciones), `tests/components/UsuariosView.test.js` (render de estados y llamada a `cambiarEstadoSuscripcion` con `{ estado: 'activa', venceEn: null }` al pulsar "Reactivar")

- [ ] **Step 1:** Write the failing tests named above.
- [ ] **Step 2:** Run `npx vitest run tests/suscripcion-ui.test.js tests/components/UsuariosView.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Then run `grep -n "ownerId', '=='" assets src`. Expected: no results.
- [ ] **Step 4:** Run `npx vitest run && npm run build`. Expected: PASS and build OK.
- [ ] **Step 5:** Commit `feat(admin): sesión por organización, solo lectura y gestión de suscripciones`.

---

### Task 10: Facilitar por organización

**Files:**
- Modify: `src/components/FacilitarApp.vue`
  - Obtener `orgId` de `getIdTokenResult()` (con la misma sincronización que la Tarea 9: extraer a `src/lib/sesion.js`, `async asegurarClaims(auth, functions) => claims`, y usarla también desde `admin-auth.js`).
  - Las consultas de `ciclos`/`respuestas` filtran por `orgId`.
  - El plan creado lleva `orgId`.
  - Leer `analisis_ia` sigue igual.
- Test: `tests/sesion.test.js` (`asegurarClaims` con fakes: con claims no llama a la función; sin claims llama y refresca; `failed-precondition` se propaga)

- [ ] **Step 1:** Write the failing test.
- [ ] **Step 2:** Run `npx vitest run tests/sesion.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement and refactor `admin-auth.js` to use `asegurarClaims`.
- [ ] **Step 4:** Run `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(facilitar): datos por orgId`.

---

### Task 11: Encuesta y reporte públicos sin lecturas abiertas

**Files:**
- Modify: `src/components/AssessmentApp.vue`
  - Eliminar `loadWorkspace` y toda lectura de `workspaces`, `configuraciones` y `equipos`. `applyPortal` toma esos datos de `p.encuesta` y `p.branding`.
  - Si `encuesta.disponible === false`, o `encuesta.venceEn && encuesta.venceEn <= Date.now()`, mostrar "La encuesta no está disponible en este momento. Avísale a tu coach." en lugar de la encuesta. Lo ya publicado (resultados/plan) se sigue mostrando como hoy.
  - Envío: `httpsCallable(fns, 'enviarRespuesta')({ token, respuesta })`.
    - `failed-precondition` → estado `denied`, con el mensaje de no disponible (o el actual de "ciclo cerrado" si `details.motivo === 'sin-ciclo'`).
    - `resource-exhausted` → "Demasiados envíos. Inténtalo más tarde.".
    - Resto → `error`.
  - Modo `picker` (link viejo sin equipo): eliminarlo; mostrar el estado `invalid`.
  - Un error `permission-denied` en el `onSnapshot` de `portales/{token}` → estado `invalid`.
- Modify: `src/components/ReporteApp.vue`: `permission-denied` al leer el reporte → mismo mensaje que token inválido.
- Test: `tests/components/AssessmentApp.test.js`, `tests/components/ReporteApp.test.js`

- [ ] **Step 1: Write the failing tests**

```js
it('no lee workspaces ni configuraciones', async () => { /* mock firestore: espiar getDoc; montar con ficha → no se llamó con 'workspaces'/'configuraciones' */ });
it('ficha con disponible:false muestra no disponible', async () => { expect(wrapper.text()).toContain('La encuesta no está disponible en este momento'); });
it('venceEn pasado muestra no disponible', async () => { /* … */ });
it('envía por enviarRespuesta con el token', async () => { expect(callableSpy).toHaveBeenCalledWith(expect.objectContaining({ token: 'tok' })); });
it('link viejo sin equipo muestra link no válido', async () => { expect(wrapper.text()).toContain('Este link ya no es válido'); });
it('ReporteApp: permission-denied → link no válido', async () => { /* … */ });
```

- [ ] **Step 2:** Run `npx vitest run tests/components`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(encuesta): sin lecturas públicas; envío por enviarRespuesta`.

---

### Task 12: Smoke, documentación y revisión de seguridad

**Files:**
- Create: `scripts/smoke-organizaciones.mjs`; script `smoke:organizaciones` en `package.json`, como `smoke:publicar` (firebase-tools@15, emuladores firestore, functions y auth).
- Modify: `DEUDA_TECNICA.md`
  - D11 pasa a "Resuelto".
  - Hallazgos nuevos de la revisión, si los hay.
  - Marcar como resueltos los diferidos "coaches suspendidos aún leen datos", "workspaces aún acepta webhookUrl" y "webhooks http:// fallan en silencio".
- Modify: spec. Añadir al final la sección "Cambios respecto al diseño durante la implementación", con los tres cambios de este plan y lo que surja.

- [ ] **Step 1:** Write the smoke. Steps, each with `assert`:
  1. Crear super_admin y coach en Auth y `usuarios` con datos "viejos" (equipo, ciclo abierto y ficha sin `orgId`).
  2. Correr `migrarOrganizaciones` dos veces; la segunda devuelve todos los contadores en 0.
  3. El coach (`sincronizarSesion`) lee su equipo; un coach de otra org no.
  4. `enviarRespuesta` con el token: OK. Con `answers.eventos_0 = 7` → `invalid-argument`.
  5. `cambiarEstadoSuscripcion(vencida)`: la ficha muestra `disponible:false`; `enviarRespuesta` → `failed-precondition`; el coach lee pero no crea equipo.
  6. `suspendida`: `get` anónimo de la ficha denegado; el usuario de Auth queda `disabled`.
  7. "Reactivar": todo vuelve.
  - App Check en el emulador: si `enforceAppCheck` bloquea la llamada, usar el token de depuración o el modo de emulador documentado. Si no es posible, saltar solo esa aserción y registrarlo.
- [ ] **Step 2:** Run `npm run smoke:organizaciones`. Expected: all steps OK.
- [ ] **Step 3:** Run the full suite: `npm run lint && npx vitest run && npm run test:rules && npm run build`. Expected: everything PASS.
- [ ] **Step 4:** ASVS L2 security review of the whole branch diff (spec, "Revisión de seguridad al cierre"). Fix or record each finding.
- [ ] **Step 5:** Commit `test(smoke): organizaciones y suscripción contra emuladores; docs`.
- [ ] **Step 6:** Do not merge. Tell the user:
  - merging publishes to production;
  - right after the deploy, someone must open the panel as super_admin and run `window.migrarOrganizaciones()` in the console;
  - until then the panel will be empty and surveys will fail.
