# Registro propio y borrado de cuenta (proyecto 2b) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un coach puede crear su cuenta solo (prueba de 14 días, email verificado, términos aceptados), usar la IA con consentimiento y tope mensual, y borrar su cuenta con 30 días de gracia antes de la purga total.

**Architecture:**
- **Todo lo que decide va en el servidor.** Hay callables nuevas: `completarRegistro`, `migrarVerificacion`, `activarIA`, `fijarLimiteIA`, `solicitarEliminacion` y `restaurarCuenta`. Hay una función programada nueva, `purgarCuentasEliminadas`. Las reglas añaden `email_verified`.
- **Lógica pura en `functions/lib/*.js`,** probada con el `fakeDb` de `tests/org.test.js`. `functions/index.js` solo cablea.
- **La web Vue solo recibe pantallas mínimas** con el sistema AgileLabs.
- **Constantes legales y de negocio en `legal-config.cjs`** (raíz, CommonJS). Se comparten con functions como `assessment-scoring.cjs`.

**Tech Stack:** Firebase (Auth, Firestore, Functions **v1** `firebase-functions/v1` sobre firebase-functions 7, Node 22, CommonJS, Cloud Scheduler vía `functions.pubsub.schedule`), Vue 3 + Vite, Vitest (+ happy-dom), `@firebase/rules-unit-testing` + emulador.

**Spec:** `docs/superpowers/specs/2026-12-03-registro-y-borrado-de-cuenta-design.md` (léelo antes de cada tarea). El diseño de 2a (`2026-12-02-organizaciones-y-cierre-publico-design.md`) define estados, claims y fichas.

## Global Constraints

- **Rama `feature/registro-y-borrado`, 4 PRs en orden:** PR1 tareas 1–3, PR2 tareas 4–6, PR3 tareas 7–8, PR4 tareas 9–13. Cada PR sale de `main` actualizado tras mergear el anterior.
- **Merge a `main` = despliegue completo a producción.** Avisar al usuario antes de cada merge.
- **Functions:**
  - CommonJS, `require('firebase-functions/v1')`, errores `functions.https.HttpsError`.
  - No importar ESM del front.
  - El código compartido va en la raíz y lo copia `scripts/copy-assessment-config.js`.
- **Constantes (únicas, en `legal-config.cjs`):**
  - Versiones legales:
    - `VERSION_TERMINOS = '2026-12-03'`
    - `VERSION_PRIVACIDAD = '2026-12-03'`
    - `VERSION_CONSENTIMIENTO_IA = '2026-12-03'`
  - `EMAIL_SOPORTE = 'soporte@pendiente.invalid'`. Es un marcador: rellenarlo es bloqueante antes de mergear PR1.
  - Plazos:
    - `DIAS_PRUEBA = 14`
    - `DIAS_GRACIA = 30`
    - `REAUTH_MAX_SEG = 300`
  - Topes de IA:
    - `IA_MENSUAL_DEFECTO = { prueba: 10, activa: 100 }`
- **Claims sin cambios:** `orgId`, `rol: 'dueno'`, `superAdmin`. Solo los ponen las funciones. El super_admin queda exento de verificación, topes y estados.
- **Estado efectivo y "escribible/legible": no cambian** (`functions/lib/suscripcion.js`, `src/lib/suscripcion-ui.js`, espejo en reglas). La gracia de borrado reutiliza `suspendida`.
- **Nunca tomar uid ni email de `data`:** salen de `context.auth`.
- **Mensajes de UI fijos (copiar tal cual):**
  - Cuenta deshabilitada en el login: "Esta cuenta está desactivada. Escríbenos a {EMAIL_SOPORTE} si crees que es un error o quieres recuperarla."
  - Banner de verificación: "Verifica tu email para empezar. Te enviamos un enlace a {email}."
  - Tope de IA: "Alcanzaste el límite de {N} análisis este mes."
  - Términos cambiados: "Los términos se actualizaron. Recarga la página y vuelve a intentarlo."
- **App Check:** `enforceAppCheck: true` en `completarRegistro` (además de `enviarRespuesta`). El resto no lo exige.
- **Tests:** los 581 de Vitest y las 157 reglas existentes deben seguir verdes. Comandos: `npm test`, `npm run test:rules`, `npm run lint`.

## Cambios respecto al spec (decididos al planificar)

- **Las versiones legales y del consentimiento viven en `legal-config.cjs`, no en documentos `legal/{tipo}`.** Evita un paso de carga y una colección más. Cambiar una versión = cambiar el archivo y desplegar.
- **La purga necesita Cloud Scheduler.** Hoy la cuenta de despliegue `github-deploy@agile-assessment-5a117.iam.gserviceaccount.com` no tiene permiso para crear trabajos programados. La Tarea 11 lo habilita **con aprobación del usuario** antes de mergear PR4.
- **Reintento del registro en el panel:**
  - El formulario guarda los datos pendientes en memoria antes de crear la cuenta.
  - `initAuth`, al ver un usuario sin organización, llama a `completarRegistro` con esos datos.
  - Si no hay datos pendientes (recarga, otro dispositivo), muestra la pantalla "Completar registro" con nombre y casilla de términos.
- **El tope de IA lo fija el super_admin con la callable `fijarLimiteIA`** (`organizaciones` solo la escribe el servidor).

## Review Focus

1. **Registro con doble clic o recarga a mitad.**
   - `completarRegistro` llamado dos veces (o desde `initAuth` y el formulario a la vez) crea **una** organización.
   - Lo prueba la Tarea 2: `registrarCuenta` en transacción, la segunda devuelve la misma `orgId`.
2. **Coach existente con token viejo tras PR2.**
   - Token con `email_verified: false` pero cuenta ya verificada: el panel recarga el usuario y refresca el token antes de cargar datos.
   - No debe quedarse en solo-escritura-bloqueada sin aviso.
   - Lo prueba la Tarea 6 con test de componente/función `asegurarVerificacion`.
3. **Purga cortada a mitad o re-ejecutada.**
   - La siguiente ejecución termina el trabajo.
   - Ninguna ficha `portales`/`portalIndex` reaparece por triggers.
   - Lo prueba la Tarea 10: test con fallo inyectado + test de `ensureTeams` que salta orgs en eliminación.
4. **Análisis de IA que falla tras consumir cupo, o acierto de caché.**
   - El contador no sube.
   - Lo prueba la Tarea 7: `consumirCupoIA`/`devolverCupoIA` y la integración en `analyzeTeamWithClaude`.
5. **Coach `vencido` o sin verificar que pide el borrado.**
   - Permitido.
   - Coach con `auth_time` de hace 10 min: rechazado con `failed-precondition` y el panel vuelve a pedir la contraseña.
   - Lo prueba la Tarea 9.

---

## PR1 — Legales y registro

### Task 1: Constantes compartidas y páginas legales

**Files:**
- Create: `legal-config.cjs`, `terminos.html`, `privacidad.html`, `src/pages/legal.js`, `src/components/LegalPage.vue`
- Modify: `scripts/copy-assessment-config.js` (copiar `legal-config.cjs`), `vite.config.mjs` (entradas `terminos`, `privacidad`), `firebase.json` (rewrites `/terminos` → `/terminos.html` y `/privacidad` → `/privacidad.html`, **antes** de `**`), `.gitignore` de functions si ignora las copias (mismo trato que `assessment-scoring.cjs`)
- Test: `tests/legal-config.test.js`, `tests/components/LegalPage.test.js`

**Interfaces:**
- Produces:
  - `legal-config.cjs`:
    - Las constantes de Global Constraints.
    - `diasEnMs(d: number): number`.
    - `topeIAPorDefecto(estado: string): number | null` (`prueba` → 10, `activa` → 100, otros → 0).
  - En el front: `import legal from '../../legal-config.cjs'`.

- [ ] **Step 1: Write the failing tests**
  - `tests/legal-config.test.js`:
    - Versiones con formato `/^\d{4}-\d{2}-\d{2}$/`.
    - `DIAS_PRUEBA === 14`, `DIAS_GRACIA === 30`.
    - `topeIAPorDefecto('prueba') === 10`, `('activa') === 100`, `('vencida') === 0`.
  - `LegalPage.test.js`:
    - Con `tipo="terminos"` renderiza el aviso "BORRADOR — pendiente de texto legal".
    - Muestra la versión y `EMAIL_SOPORTE`.
    - La privacidad menciona "Anthropic", "Firebase" y "30 días".
- [ ] **Step 2: Run** `npx vitest run tests/legal-config.test.js tests/components/LegalPage.test.js` → FAIL (módulos inexistentes).
- [ ] **Step 3: Implement.**
  - `LegalPage.vue` recibe la prop `tipo: 'terminos' | 'privacidad'`, con la cabecera AgileLabs de `shared/brand.js`.
  - Contenido de borrador según la sección "Términos y privacidad" del spec.
  - `src/pages/legal.js` monta según `document.body.dataset.tipo`.
- [ ] **Step 4: Run** los tests del Step 2, `npm run build` y `npm test` → PASS, y `dist/terminos.html` existe.
- [ ] **Step 5: Commit** `feat(legal): constantes compartidas y páginas de términos/privacidad (borrador)`

### Task 2: `completarRegistro`

**Files:**
- Create: `functions/lib/registro.js`
- Modify: `functions/index.js` (export `completarRegistro`), `functions/lib/org.js` (`crearOrganizacion` acepta `batch` externo opcional: `crearOrganizacion(db, args, { batch } = {})` no hace commit si recibe `batch`)
- Test: `tests/registro.test.js`, `tests/org.test.js` (caso batch externo)

**Interfaces:**
- Consumes: `crearOrganizacion`, `claimsPara` (org.js); `legal-config.cjs`.
- Produces:
  - `registrarCuenta(db, { uid, email, nombre, versionTerminos, versionPrivacidad, ahoraMs }): Promise<{ orgId: string, creada: boolean }>`.
  - Lanza `Error` con `message` en `'nombre-invalido' | 'version-legal' | 'email-requerido'`.
  - Callable `completarRegistro({ nombre, versionTerminos, versionPrivacidad }) → { orgId, rol: 'dueno' }`.
- `aceptarLegales(db, { uid, versionTerminos, versionPrivacidad }): Promise<void>` (actualiza `usuarios/{uid}.aceptaciones`; lanza `'version-legal'`) + callable `aceptarLegales(...)` (autenticado).
- `legalesVigentes(usuario): boolean` — ambas versiones aceptadas == vigentes (usuarios sin `aceptaciones`, p. ej. creados por admin antes de 2b, cuentan como **no** vigentes).

- [ ] **Step 1: Write the failing tests** (`tests/registro.test.js`, con `fakeDb` extendido con `runTransaction`):
  - `crea usuario, org en prueba con venceEn = ahora + 14 días y miembro dueno`:
    - `store['usuarios/u1']` tiene `role: 'admin'`, `activo: true`, `registro: 'propio'`, `orgId`, `aceptaciones.terminos.version === '2026-12-03'`.
    - La org tiene `suscripcion.estado === 'prueba'` y `suscripcion.venceEn === ahoraMs + 14*864e5`.
  - `es idempotente`: la segunda llamada devuelve la misma `orgId` con `creada: false` y hay una sola org en `store`.
  - `rechaza nombre vacío, > 80 caracteres o con caracteres de control`: `'nombre-invalido'`.
  - `rechaza versión legal distinta a la vigente`: `'version-legal'`.
  - `no toca un usuario existente con orgId creado por admin`: devuelve su `orgId`, sin escrituras.
  - `aceptarLegales` guarda versión vigente con fecha; versión vieja → `'version-legal'`; `legalesVigentes` false sin `aceptaciones`.
- [ ] **Step 2: Run** `npx vitest run tests/registro.test.js` → FAIL.
- [ ] **Step 3: Implement `registrarCuenta`.**
  - Una transacción: lee `usuarios/{uid}` y, si ya tiene `orgId` válido, devuelve `{ orgId, creada: false }`.
  - Si no, escribe en un solo batch: usuario + org (`crearOrganizacion` con `estado: 'prueba'`, `venceEn`, `por: 'sistema'`) + miembro.
- [ ] **Step 4: Implement the `completarRegistro` callable** (`runWith({ enforceAppCheck: true })`).
  - Exige `context.auth`.
  - Mapea errores: `nombre-invalido` → `invalid-argument`; `version-legal` → `failed-precondition` con el mensaje de "términos cambiados".
  - Después: `auth.setCustomUserClaims(uid, await claimsPara(db, uid))` y audit `cuenta.registrada` con `{ uid, orgId }`.
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat(functions): completarRegistro crea organización en prueba de 14 días`

### Task 3: Pantallas de registro, recuperar contraseña y cuenta desactivada

**Files:**
- Create: `src/components/AdminRegistro.vue`, `src/components/AdminCompletarRegistro.vue`
- Modify:
  - `assets/admin-auth.js`:
    - Nuevas `registrar`, `recuperarContrasena`, `completarRegistroPendiente`.
    - `login` distingue `auth/user-disabled`.
    - `initAuth`: rama "sin organización".
  - `src/components/AdminLogin.vue`: enlaces "Crear cuenta" y "¿Olvidaste tu contraseña?".
  - `src/components/AdminApp.vue`: muestra `AdminRegistro`/`AdminCompletarRegistro` según `state.vistaAuth` y `state.completarRegistro`.
  - `assets/admin-state.js`: `vistaAuth: 'login' | 'registro'`, `completarRegistro: false`.
- Test: `tests/components/AdminRegistro.test.js`, `tests/admin-auth.test.js`

**Interfaces:**
- Consumes: callable `completarRegistro` (Task 2); `legal-config.cjs`.
- Produces (`assets/admin-auth.js`):
  - `registrar({ nombre, email, password }): Promise<void>`:
    - Guarda `pendiente = { nombre, versionTerminos, versionPrivacidad }` en el módulo.
    - Luego `createUserWithEmailAndPassword` y `sendEmailVerification`.
  - `completarRegistroPendiente(user, datos): Promise<claims>`: llama a la callable y a `getIdToken(true)`.
  - `recuperarContrasena(email): Promise<void>`.

- [ ] **Step 1: Write the failing tests.**
  - `AdminRegistro.test.js`:
    - El botón "Crear cuenta" está deshabilitado sin la casilla de términos marcada.
    - Una contraseña de < 8 caracteres muestra "Mínimo 8 caracteres".
    - Los enlaces apuntan a `/terminos` y `/privacidad` con `target="_blank"`.
    - `auth/email-already-in-use` muestra "Ya existe una cuenta con ese email. Inicia sesión o recupera tu contraseña."
  - `admin-auth.test.js` (mock de `auth`, `db` y `fns` vía `vi.mock('../src/firebase-compat.js')`):
    - Login con `auth/user-disabled` muestra el mensaje de cuenta desactivada con `EMAIL_SOPORTE`.
    - `initAuth` con `usuarios/{uid}` inexistente y `pendiente` presente: llama a `completarRegistro` con `pendiente` y no cierra sesión.
    - Sin `pendiente`: pone `state.completarRegistro = true` y no cierra sesión.
    - Con `usuarios` existente sin `orgId`: mismo comportamiento que inexistente.
    - Coach con org pero `legalesVigentes` false (no super_admin): `state.aceptarLegales = true` → diálogo bloqueante con casilla que llama a la callable `aceptarLegales` y luego carga datos.
    - `recuperarContrasena('')`: no llama a Firebase y muestra "Ingresa tu email".
    - `recuperarContrasena(email)`: muestra siempre "Si existe una cuenta con ese email, te enviamos un enlace." (no revela existencia), también si Firebase lanza `auth/user-not-found`.
- [ ] **Step 2: Run** los tests → FAIL.
- [ ] **Step 3: Implement.**
  - En `initAuth`, la condición "sin organización" es: `!doc.exists || (!doc.data().orgId && doc.data().role !== 'super_admin')`.
  - Esa rama se evalúa **antes** de `asegurarClaims`.
  - `AdminCompletarRegistro` pide nombre (precargado con `displayName`/email) y la casilla, y llama a `completarRegistroPendiente`.
  - Tras éxito, se re-ejecuta la carga normal: extraer el cuerpo de `onAuthStateChanged` a `cargarSesion(firebaseUser)` para poder llamarlo.
- [ ] **Step 4: Run** `npm test && npm run lint` → PASS.
- [ ] **Step 5: Verificación manual con emuladores.**
  - `npx -y firebase-tools@15 emulators:start --only auth,firestore,functions --project demo-assessment` + `npm run dev`.
  - Registrar una cuenta: entra al panel y la org en el emulador queda en `prueba` con `venceEn` a 14 días.
  - Recargar a mitad del registro (cerrar la pestaña tras crear la cuenta): al volver aparece "Completar registro".
- [ ] **Step 6: Commit** `feat(panel): registro propio, recuperar contraseña y aviso de cuenta desactivada`
- [ ] **Step 7: PR1.**
  - Confirmar con el usuario `EMAIL_SOPORTE` (bloqueante).
  - Abrir el PR, revisar y avisar que el merge despliega.
  - Tras el merge, verificar en producción: registro real con un email de prueba del usuario, y borrar luego esa cuenta desde la consola o con `deleteWorkspaceAdmin`.

## PR2 — Verificación de email

### Task 4: Reglas exigen `email_verified` para escribir

**Files:**
- Modify: `firestore.rules`, `tests/rules/helpers.js`, y todos los tests en `tests/rules/` que usan coach sin verificar
- Test: `tests/rules/verificacion.test.js`

**Interfaces:**
- Produces:
  - Función de reglas `verificado()`: `request.auth != null && request.auth.token.get('email_verified', false) == true`.
  - Helpers de test:
    - `asCoach(env, uid, orgId)` pasa a incluir `email_verified: true`.
    - Nuevo `asCoachSinVerificar(env, uid, orgId)`.

- [ ] **Step 1: Write the failing tests** (`verificacion.test.js`):
  - Un coach sin verificar en una org `prueba` **no puede**:
    - crear `equipos`, `ciclos`, `planes` ni `reportes`;
    - escribir `workspaces`, `workspaces_privado` ni `configuraciones`.
  - **Sí puede** leer `equipos` de su org y su `usuarios/{uid}`.
  - El super_admin con `email_verified: false` sigue pudiendo escribir.
  - Un coach verificado: comportamiento actual.
- [ ] **Step 2: Run** `npm run test:rules` → los nuevos fallan.
- [ ] **Step 3: Implement.**
  - `escribeOrg(d)` pasa a `mismaOrg(d) && escribible(orgClaim()) && verificado()`.
  - Añadir `&& verificado()` a las escrituras de miembro de `workspaces`, `workspaces_privado` y `configuraciones`.
  - Añadir lo mismo al `delete` de miembro en `reportes` y donde las reglas usen `mismaOrg` para escribir sin pasar por `escribeOrg`. Buscar con `grep -n "allow .*write\|allow create\|allow update\|allow delete" firestore.rules`.
  - **No** tocar las escrituras de equipo vía portal (planes por token).
  - Actualizar `asCoach` en helpers.
- [ ] **Step 4: Run** `npm run test:rules` → PASS (157 + nuevas).
- [ ] **Step 5: Commit** `feat(rules): escribir datos exige email verificado (super_admin exento)`

### Task 5: Funciones exigen verificación + migración de coaches existentes

**Files:**
- Create: `functions/lib/migrar-verificacion.js`
- Modify:
  - `functions/lib/org.js`: `contextoOrg`, con `escribir: true` y sin super_admin, exige `token.email_verified === true`; si no, `failed-precondition` "Verifica tu email para continuar."
  - `functions/index.js`: export `migrarVerificacion` (solo super_admin, patrón `migrarOrganizaciones`); `createWorkspaceAdmin` añade `registro: 'admin'`.
- Test: `tests/org.test.js`, `tests/migrar-verificacion.test.js`

**Interfaces:**
- Produces: `migrarVerificacion(db, auth): Promise<{ marcadosRegistro: number, verificados: number, sinLogin: number }>`.

- [ ] **Step 1: Write the failing tests.**
  - `contextoOrg`:
    - `{ orgId, email_verified: false }` + `escribir: true` → `failed-precondition`.
    - Con `escribir: false` → ok.
    - `superAdmin` sin verificar → ok.
  - `migrarVerificacion` (auth falso con `getUser` → `{ emailVerified, metadata: { lastSignInTime } }`):
    - Usuario sin `registro` y con `lastSignInTime`: `updateUser(uid, { emailVerified: true })` y `registro: 'admin'`.
    - Sin `lastSignInTime`: solo `registro: 'admin'` (cuenta en `sinLogin`).
    - Ya verificado: no llama a `updateUser`.
    - Usuarios con `registro: 'propio'`: no se tocan.
    - `super_admin`: se salta.
    - La segunda ejecución devuelve todo en 0.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** según las interfaces.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(functions): verificación de email en funciones y migración de coaches existentes`

### Task 6: Banner de verificación y refresco del token en el panel

**Files:**
- Create: `src/components/BannerVerificacion.vue`, `src/lib/verificacion.js`
- Modify:
  - `assets/admin-auth.js`: en `cargarSesion`, llamar `asegurarVerificacion` antes de cargar datos; `state.emailVerificado`.
  - `src/components/AdminShell.vue`: banner.
  - `assets/admin-api.js`: botón temporal "Migrar verificación" para super_admin, junto al de 2a en la línea ~1295.
- Test: `tests/verificacion.test.js`, `tests/components/BannerVerificacion.test.js`

**Interfaces:**
- Produces: `asegurarVerificacion(user): Promise<boolean>` en `src/lib/verificacion.js`.
  - Hace `user.reload()`.
  - Si `user.emailVerified` y el token dice `email_verified !== true`, hace `getIdToken(true)`.
  - Devuelve `user.emailVerified`.

- [ ] **Step 1: Write the failing tests.**
  - `asegurarVerificacion`:
    - Usuario verificado con token viejo → llama `getIdToken(true)` una vez y devuelve `true`.
    - Sin verificar → no refresca y devuelve `false`.
  - Banner:
    - Muestra el texto fijo con el email.
    - "Reenviar correo" llama `sendEmailVerification` y se deshabilita 60 s.
    - "Ya lo verifiqué" llama `asegurarVerificacion` y, si devuelve `true`, oculta el banner.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
  - Sin verificar, el panel carga en modo lectura.
  - Reutilizar `state.soloLectura = soloLectura || !emailVerificado` para desactivar los botones de alta, como ya hace 2a.
- [ ] **Step 4: Run** `npm test && npm run lint` → PASS.
- [ ] **Step 5: Smoke con emuladores.**
  - Un coach registrado sin verificar no puede crear equipos (botón deshabilitado y la regla lo rechaza).
  - Marcar verificado en la UI del emulador de Auth + "Ya lo verifiqué" → puede crear.
- [ ] **Step 6: Commit** `feat(panel): banner de verificación de email y refresco de token`
- [ ] **Step 7: PR2.**
  - Avisar al usuario: tras el merge hay que pulsar "Migrar verificación" **en cuanto termine el despliegue**. Hasta entonces los coaches existentes no pueden escribir (datos dummy, aceptado en el spec).
  - Verificar en producción: contadores de la migración y una segunda ejecución en 0.

## PR3 — Consentimiento y límite de IA

### Task 7: Consentimiento, cupo y `activarIA`/`fijarLimiteIA` en servidor

**Files:**
- Create: `functions/lib/ia.js`
- Modify:
  - `functions/lib/limites.js`: `claveIA(orgId, fecha)`.
  - `functions/index.js`: `activarIA`, `fijarLimiteIA`; en `analyzeTeamWithClaude`, después de la comprobación de `aiEnabled`:
    - exigir el consentimiento vigente;
    - consumir cupo justo antes de `anthropic.messages.create` (después del acierto de caché);
    - devolver el cupo en el `catch` de la llamada;
    - devolver `uso: { usados, tope }` en la respuesta.
  - `firestore.rules`: `workspaces` exige que `aiEnabled` no cambie desde el cliente.
- Test: `tests/ia.test.js`, `tests/limites.test.js`, `tests/rules/workspaces-ia.test.js`

**Interfaces:**
- Produces (`functions/lib/ia.js`):
  - `topeIA(org, estado): number | null`:
    - `org.limites.iaMensual` si es número ≥ 0;
    - si no, `topeIAPorDefecto(estado)`;
    - `null` = sin tope (solo super_admin: el llamador pasa `estado = null`).
  - `consentimientoVigente(org): boolean`: `org.iaConsentimiento?.version === VERSION_CONSENTIMIENTO_IA`.
  - `consumirCupoIA(db, orgId, tope, ahoraMs): Promise<{ ok: boolean, usados: number }>`, transacción sobre `limites/ia_{orgId}_{YYYYMM}` (mes UTC).
  - `devolverCupoIA(db, orgId, ahoraMs): Promise<void>` (nunca baja de 0).
  - `usoIA(db, orgId, ahoraMs): Promise<number>`.
  - `activarIA(db, { orgId, uid, activar, version }): Promise<void>`:
    - Al activar, valida la versión y escribe `organizaciones/{orgId}.iaConsentimiento = { version, aceptadoEn: serverTimestamp, uid }` y `workspaces/{orgId}.aiEnabled = true`.
    - Al desactivar, solo `aiEnabled = false`.
    - Lanza `'version-consentimiento'`.
- Callables:
  - `activarIA({ activar: boolean, versionConsentimiento?: string })` usa `contextoOrg(escribir: true)`.
  - `fijarLimiteIA({ orgId, iaMensual?: number | null })` solo super_admin; `null` borra el campo; entero 0–10000; sin `iaMensual` solo lee. Siempre devuelve `{ usados, tope }`.
- Errores de `analyzeTeamWithClaude`:
  - Sin consentimiento: `failed-precondition` con `details: { motivo: 'consentimiento-ia' }`.
  - Tope alcanzado: `resource-exhausted` con el mensaje fijo y `details: { tope }`.

- [ ] **Step 1: Write the failing tests.**
  - `ia.test.js`:
    - `topeIA({}, 'prueba') === 10`.
    - `topeIA({ limites: { iaMensual: 3 } }, 'activa') === 3`.
    - Consumir 10 veces con tope 10 → todas ok; la 11.ª → `ok: false`, `usados: 10`.
    - Al cambiar de mes UTC, el contador empieza en 0.
    - `devolverCupoIA` tras un consumo deja `usados` en 0 y, con 0, sigue en 0.
    - `activarIA` con una versión vieja lanza `'version-consentimiento'`.
    - `consentimientoVigente` es `false` sin campo o con otra versión.
  - Reglas (`workspaces-ia.test.js`):
    - Un coach verificado cambia `marca` en un doc con `aiEnabled: true` → permitido.
    - Pone `aiEnabled: true` sobre `false` → denegado.
    - Crea el doc sin `aiEnabled` → permitido; con `aiEnabled: true` → denegado.
- [ ] **Step 2: Run** `npm test` y `npm run test:rules` → FAIL.
- [ ] **Step 3: Implement** según las interfaces.
  - Regla: `request.resource.data.get('aiEnabled', false) == (resource == null ? false : resource.data.get('aiEnabled', false))`, con `aiEnabled` aún en `hasOnly`.
- [ ] **Step 4: Run** los dos comandos → PASS.
- [ ] **Step 5: Commit** `feat(ia): consentimiento registrado y tope mensual de análisis por organización`

### Task 8: Diálogo de consentimiento, uso visible y tope en el panel de super_admin

**Files:**
- Create: `src/components/ConsentimientoIAModal.vue`
- Modify:
  - `assets/admin-api.js`: `saveAiEnabled(val)` llama a `activarIA`; si `val` es `true`, primero abre el modal.
  - `assets/admin-render.js` ~l.197: manejar `details.motivo === 'consentimiento-ia'` abriendo el modal y `resource-exhausted` con `toast(e.message)`; mostrar "Análisis usados: x de N este mes" con `uso`.
  - `src/components/ConfigView.vue`
  - `src/components/UsuariosView.vue`: columna "IA mes" con "usados / tope" (`fijarLimiteIA({ orgId })` sin `iaMensual` solo lee y devuelve `{ usados, tope }`) y un input "Tope IA" que llama a `fijarLimiteIA({ orgId, iaMensual })`.
- Test: `tests/components/ConsentimientoIAModal.test.js`, `tests/components/UsuariosView.test.js`

- [ ] **Step 1: Write the failing tests.**
  - El modal menciona "Anthropic", "comentarios" y la versión.
  - "Acepto y activar" emite `aceptar` con la versión; "Cancelar" deja `state.aiEnabled` en `false`.
  - `UsuariosView`: cambiar el tope a 25 llama a `fijarLimiteIA({ orgId, iaMensual: 25 })`; vacío → `null`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(panel): consentimiento de IA, uso mensual y tope por organización`
- [ ] **Step 6: PR3.**
  - Avisar al usuario: los coaches con IA ya activa verán el consentimiento en su próximo análisis.
  - Tras el merge, verificar en producción: aceptar el consentimiento y lanzar un análisis. El contador sube 1 y una repetición desde caché no sube.

## PR4 — Borrado de cuenta

### Task 9: `solicitarEliminacion`, `restaurarCuenta` y guardias

**Files:**
- Create: `functions/lib/eliminacion.js`
- Modify: `functions/index.js`:
  - Nuevas callables.
  - `cambiarEstadoSuscripcion` y `deleteWorkspaceAdmin` rechazan orgs con `eliminacion`: `failed-precondition` "La cuenta tiene una eliminación programada: usa Restaurar." / "La cuenta ya está programada para borrado."
- Test: `tests/eliminacion.test.js`

**Interfaces:**
- Consumes: `sincronizarAccesoMiembros` (org.js).
- Produces:
  - `solicitarEliminacion(db, { uid, token, ahoraMs }): Promise<{ orgId, borrarEn: number }>`.
    - Errores (`Error.message`): `'sin-permiso'` (sin `orgId` o no miembro `dueno`), `'super-admin'`, `'reauth'` (`ahoraMs/1000 - token.auth_time > REAUTH_MAX_SEG`), `'suspendida'`, `'ya-solicitada'`.
    - Transacción:
      - `eliminacion = { solicitadaEn: ahoraMs, borrarEn: ahoraMs + 30*864e5, solicitadaPor: uid, estadoPrevio: { ...suscripcion } }`;
      - `suscripcion.estado = 'suspendida'`;
      - `suscripcion.actualizadoPor = uid`.
  - `restaurarCuenta(db, { orgId, por }): Promise<void>`:
    - Repone `suscripcion = { ...estadoPrevio, actualizadoEn: serverTimestamp, actualizadoPor: por }` y borra `eliminacion`.
    - `'sin-eliminacion'` si no hay `eliminacion`.
  - Callables:
    - `solicitarEliminacion()`: llama a la lib, luego `sincronizarAccesoMiembros(db, auth, orgId, true)` y audit `cuenta.eliminacion_solicitada`. Devuelve `{ borrarEn }`.
    - `restaurarCuenta({ orgId })`: solo super_admin; luego `sincronizarAccesoMiembros(..., false)` y audit.
  - Mapeo de errores: `reauth` → `failed-precondition` con `details: { motivo: 'reauth' }`.

- [ ] **Step 1: Write the failing tests:**
  - Org en `prueba`, `vencida` (venceEn pasado) y con token `email_verified: false`: todas OK; queda `estado: 'suspendida'` y `borrarEn` a 30 días.
  - `auth_time` de hace 301 s → `'reauth'`.
  - Org ya `suspendida` → `'suspendida'`.
  - Segunda solicitud → `'ya-solicitada'` (la org suspendida por la primera también lo dispara: comprobar `eliminacion` antes que el estado).
  - Token `superAdmin` → `'super-admin'`.
  - `restaurarCuenta` repone exactamente el `estado`/`venceEn` previo; sin `eliminacion` → `'sin-eliminacion'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Añadir las guardias en `cambiarEstadoSuscripcion` y `deleteWorkspaceAdmin`, leyendo la org antes de actuar.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(functions): solicitar eliminación con gracia de 30 días y restaurar cuenta`

### Task 10: Purga programada y triggers que respetan la eliminación

**Files:**
- Create: `functions/lib/purga.js`
- Modify:
  - `functions/index.js`:
    - `ensureTeams(teamIds, origen, opts)` recibe `opts.orgId`; los triggers de ciclo/workspace/configuración/organización/plan se lo pasan y salen si `await orgEnEliminacion(db, orgId)`.
    - `onPlanWrite` obtiene el `orgId` del plan.
    - Export `purgarCuentasEliminadas = functions.runWith({ timeoutSeconds: 540, memory: '512MB' }).pubsub.schedule('every day 03:00').timeZone('America/Lima').onRun(...)`.
- Test: `tests/purga.test.js`

**Interfaces:**
- Produces:
  - `orgEnEliminacion(db, orgId): Promise<boolean>`: `true` si la org no existe o tiene `eliminacion`.
  - `orgsAPurgar(db, ahoraMs): Promise<string[]>`: consulta `organizaciones` con `eliminacion.borrarEn <= ahoraMs`.
  - `purgarOrg(db, auth, orgId, { log }): Promise<{ docs: number }>`. Orden fijo:
    1. `equipos` por `orgId`.
    2. `ciclos`, `respuestas`, `planes`, `analisis_ia`, `reportes` por `orgId`.
    3. `portales` por `orgId` y `portalIndex/{teamId}` de esos equipos (barrido final).
    4. `workspaces/{orgId}`, `workspaces_privado/{orgId}`, `configuraciones/{orgId}`.
    5. `limites` con id que empieza por `ia_{orgId}_` y `ficha_{token}_` de las fichas borradas.
    6. Por cada miembro: `auth.deleteUser` (ignora `auth/user-not-found`) y `usuarios/{uid}`.
    7. `auditLog` de la org: sustituir el email por `'[eliminado]'` en `detalles.email`.
    8. Subcolección `miembros`.
    9. La org.
  - Lotes de ≤ 400 con `db.batch()` (o `BulkWriter`). La org se borra **al final**.
  - Audit `cuenta.eliminada` con `{ orgId, docs }`, sin email ni nombre.

- [ ] **Step 1: Write the failing tests** (`fakeDb` con `where`/consultas por prefijo):
  - Purga completa:
    - Tras `purgarOrg`, no queda ningún doc con ese `orgId` en las colecciones listadas, ni `workspaces/{orgId}`, `usuarios/{uid}`, `organizaciones/{orgId}`.
    - Se llamó `deleteUser(uid)`.
    - Los docs de otra org quedan intactos.
  - Reanudable: con `deleteUser` lanzando la primera vez, `purgarOrg` falla, la org sigue existiendo y una segunda llamada completa la purga.
  - `orgsAPurgar` devuelve solo las orgs con `borrarEn` vencido.
  - `orgEnEliminacion`: `true` con `eliminacion` o con la org inexistente; `false` sin ella.
  - Huérfanos sin `orgId`: no se tocan.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** según las interfaces.
  - En `onRun`, cada org va en su propio `try/catch`: si una falla, la registra y sigue con las demás.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Smoke `npm run smoke:eliminacion`** (nuevo `scripts/smoke-eliminacion.mjs`, patrón `smoke-organizaciones.mjs`).
  - Escenario en emuladores: coach con equipo, ciclo publicado, respuesta y plan.
  - Pasos: `solicitarEliminacion` → la ficha `/e/<token>` resuelve "no disponible" → `borrarEn` forzado al pasado → se llama la lógica de purga directamente → no queda nada de la org y no hay `portales` recreados tras 5 s.
- [ ] **Step 6: Commit** `feat(functions): purga diaria de cuentas eliminadas y triggers que no recrean fichas`

### Task 11: Habilitar Cloud Scheduler para el despliegue (acción con aprobación del usuario)

**Files:** ninguno (infraestructura). Documentar en `docs/` del runbook de despliegue que se creó en `a291a27`.

- [ ] **Step 1: Pedir aprobación al usuario** y mostrarle los dos comandos:
  ```
  gcloud services enable cloudscheduler.googleapis.com --project agile-assessment-5a117
  gcloud projects add-iam-policy-binding agile-assessment-5a117 --member serviceAccount:github-deploy@agile-assessment-5a117.iam.gserviceaccount.com --role roles/cloudscheduler.admin
  ```
- [ ] **Step 2: Ejecutarlos con su OK** y comprobar que `gcloud projects get-iam-policy agile-assessment-5a117 --flatten bindings --filter "bindings.role:roles/cloudscheduler.admin"` lista la cuenta.
- [ ] **Step 3: Commit** del runbook actualizado: `docs: Cloud Scheduler requerido por purgarCuentasEliminadas`

### Task 12: Pantalla "Eliminar mi cuenta" y "Restaurar" para super_admin

**Files:**
- Create: `src/components/EliminarCuentaView.vue`
- Modify:
  - `src/components/ConfigView.vue`: enlace "Eliminar mi cuenta" al final; visible también en solo lectura y sin verificar.
  - `assets/admin-api.js`: `solicitarEliminacionCuenta(password)` hace `reauthenticateWithCredential`, luego la callable y luego `signOut`, y deja `state.loginMessage` = "Tu cuenta se eliminará el {fecha}. Si cambias de opinión, escríbenos a {EMAIL_SOPORTE} antes de esa fecha."; `restaurarCuenta(orgId)`.
  - `src/components/UsuariosView.vue`:
    - Fila con `org.eliminacion` → texto "Eliminación programada para {fecha}" + botón "Restaurar".
    - Oculta Suspender/Activar/Eliminar en esa fila.
    - Muestra "Registro: propio/admin" y "Fin de prueba".
- Test: `tests/components/EliminarCuentaView.test.js`, `tests/components/UsuariosView.test.js`

- [ ] **Step 1: Write the failing tests.**
  - `EliminarCuentaView`:
    - Lista lo que se borra, incluidos "respuestas" y "links de equipo".
    - Botón deshabilitado hasta tener la contraseña y el texto exacto `ELIMINAR`.
    - Un error `details.motivo === 'reauth'` pide la contraseña de nuevo.
    - `auth/wrong-password` muestra "Contraseña incorrecta".
  - `UsuariosView`: una org con `eliminacion` muestra "Restaurar" y no "Suspender"; al pulsar llama a `restaurarCuenta(orgId)`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(panel): eliminar mi cuenta con confirmación y restaurar para super_admin`

### Task 13: Revisión de seguridad, documentación y PR4

**Files:**
- Modify: `DEUDA_TECNICA.md`, el spec (sección final "Cambios durante la implementación" si hubo).

- [ ] **Step 1: Revisión contra OWASP ASVS L2.**
  - Revisar V2 (registro, recuperación sin revelar existencia, reautenticación), V3 (revocación al eliminar), V8 (purga completa, audit sin datos personales) y V11 (topes de IA, App Check en el registro).
  - Corregir los hallazgos o anotarlos en `DEUDA_TECNICA.md`.
- [ ] **Step 2: Verificar todo.**
  - Ejecutar `npm test`, `npm run test:rules`, `npm run lint`, `npm run build`, `npm run smoke:organizaciones`, `npm run smoke:publicar` y `npm run smoke:eliminacion`.
  - Esperado: todo verde.
- [ ] **Step 3: PR4.**
  - Confirmar que la Tarea 11 está hecha y avisar que el merge despliega.
  - Tras el merge, comprobar en producción:
    - Que `purgarCuentasEliminadas` existe en la consola y en Cloud Scheduler.
    - Con una cuenta de prueba nueva: solicitar la eliminación; el login muestra "cuenta desactivada"; "Restaurar" desde super_admin devuelve el acceso.
- [ ] **Step 4: Actualizar la memoria del roadmap:** 2b cerrado; siguiente, proyecto 4.
