# Seguridad urgente — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar fugas entre clientes y validar escrituras anónimas en el sistema Firebase actual sin romper la web.

**Architecture:** Endurecer `firestore.rules` con tests en el emulador; añadir `ownerId` a `respuestas` y `analisis_ia`; mover `webhookUrl` a `workspaces_privado`; envío de webhooks vía helper anti-SSRF; migración idempotente por Cloud Function solo super_admin; librerías CDN pasan a npm.

**Tech Stack:** Firestore rules v2, `@firebase/rules-unit-testing`, Firebase Emulator (Java 21 disponible), Vitest 2, Cloud Functions v1 API (firebase-functions 7, Node 22), Vue 3 / Vite 5.

**Spec:** `docs/superpowers/specs/2026-12-02-seguridad-urgente-design.md`

## Global Constraints
- La web actual (admin, assessment, reporte, equipo, facilitar) sigue funcionando tras cada deploy.
- Migraciones idempotentes: correrlas dos veces no cambia nada la segunda vez.
- Límite de texto por comentario propuesto: 2 000 caracteres (no verificable por valor en reglas; aplica a strings de nivel superior: 200).
- `npm test` (96 tests) en verde al final de cada tarea.
- Orden de deploy: functions → migración → hosting → rules (Task 9).
- Commits en la rama `feature/seguridad-saas`, mensajes en español con prefijo convencional.

## Review Focus
- Admin **no super** cargando el panel: debe ver sus respuestas (hoy probablemente falla en silencio) → test de reglas "admin lista respuestas filtrando por ownerId" (Task 3).
- Respuesta enviada con `equipoId` de un equipo inactivo o de otro workspace con `ownerId` falso → rechazada (Task 3).
- Super_admin listando reportes sin filtro → permitido; admin sin filtro → denegado (Task 1).
- Webhook a `https://localhost`, `https://169.254.169.254`, `http://…`, hostname que resuelve a `10.x` → rechazado sin hacer la petición (Task 5).
- Portal del equipo actualizando estado de un plan (flujo existente por token) sigue permitido (Task 1, test de regresión).

---

### Task 1: Arnés de tests de reglas + reportes/portales (S1, S7)

**Files:**
- Modify: `firebase.json` (añadir `"emulators": {"firestore": {"port": 8080}, "ui": {"enabled": false}}`)
- Modify: `package.json` (devDep `@firebase/rules-unit-testing`; script `"test:rules": "firebase emulators:exec --only firestore --project demo-assessment \"vitest run --config vitest.rules.config.mjs\""`)
- Create: `vitest.rules.config.mjs` (environment node, include `tests/rules/**/*.test.js`, `fileParallelism: false`)
- Modify: `vitest.config.mjs` (excluir `tests/rules/**`)
- Create: `tests/rules/helpers.js`
- Create: `tests/rules/reportes-portales.test.js`
- Modify: `firestore.rules` (bloques `reportes`, `portales`)

**Interfaces:**
- Produces: `setupEnv(): Promise<RulesTestEnvironment>` (lee `firestore.rules`, projectId `demo-assessment`); `seed(env, path, data): Promise<void>` (escribe con `withSecurityRulesDisabled`); `asAnon(env)`, `asUser(env, uid)` → Firestore client. Fixtures: usuarios `coachA` (role admin), `coachB` (admin), `root` (super_admin); equipo `teamA` (ownerId coachA, activo true).

- [ ] **Step 1: Tests que fallan** — `tests/rules/reportes-portales.test.js`:
  - anónimo `getDoc(reportes/r1)` → `assertSucceeds`
  - anónimo `getDocs(collection reportes)` → `assertFails`
  - coachA `getDocs(query(reportes, where ownerId == coachA))` → succeeds
  - coachA `getDocs(collection reportes)` sin filtro → fails
  - root `getDocs(collection reportes)` → succeeds
  - coachA crea `reportes/x` con `ownerId: 'coachB'` → fails; con `ownerId: 'coachA'` → succeeds
  - mismos casos get/list para `portales` (sin caso root)
  - regresión: anónimo actualiza `planes/p1` (equipoId teamA, portalToken `tok`, portal `portales/tok` teamId teamA) solo `estado:'en-curso', updatedByTeam:true, updatedByTeamAt: serverTimestamp()` → succeeds
- [ ] **Step 2:** `npm run test:rules` → FAIL en los casos de list anónimo y create con owner ajeno.
- [ ] **Step 3:** En `reportes`: `allow get: if true; allow list: if isSuperAdmin() || (request.auth != null && resource.data.ownerId == request.auth.uid); allow create: if request.auth != null && request.resource.data.ownerId == request.auth.uid;` (delete/update igual). En `portales`: `allow get: if true; allow list: if request.auth != null && resource.data.ownerId == request.auth.uid;`.
- [ ] **Step 4:** `npm run test:rules` → PASS. `npm test` → 96 PASS.
- [ ] **Step 5:** Commit `fix(rules): reportes y portales solo por token; list solo del dueño`.

### Task 2: usuarios y analisis_ia (S6, S2-reglas, S2-CF)

**Files:**
- Modify: `firestore.rules` (`usuarios`, `analisis_ia`)
- Modify: `functions/index.js` (`analyzeTeamWithClaude`: antes de `cacheRef.set(parsed)` añadir `parsed.ownerId = ownerId; parsed.teamId = teamId;`)
- Create: `tests/rules/usuarios-analisis.test.js`

- [ ] **Step 1: Tests que fallan:** coachA get `usuarios/coachA` succeeds; coachA get `usuarios/coachB` fails; coachA list `usuarios` fails; root list `usuarios` succeeds. `analisis_ia/teamA_Q1` sembrado con `ownerId: coachA`: coachA get succeeds, coachB get fails, anónimo fails, root succeeds.
- [ ] **Step 2:** `npm run test:rules` → FAIL (coachB lee).
- [ ] **Step 3:** `usuarios`: `allow read: if request.auth != null && (request.auth.uid == uid || isSuperAdmin());`. `analisis_ia`: `allow read: if isSuperAdmin() || (request.auth != null && resource.data.ownerId == request.auth.uid);`. Editar CF como arriba.
- [ ] **Step 4:** `npm run test:rules` PASS; `npm test` PASS; `node -e "require('./functions/index.js')"` desde `functions/` no lanza error de sintaxis.
- [ ] **Step 5:** Commit `fix(rules): usuarios y analisis_ia solo del dueño`.

### Task 3: respuestas con ownerId, validación y fix de storeKey (S3, S11, B1)

**Files:**
- Modify: `src/components/AssessmentApp.vue:560-584` (añadir `ownerId: wsId`; puntajes por `DIMS.forEach(d => respDoc[d.storeKey] = dims[d.key] ? dims[d.key].score : 0)` en vez de `SECTIONS.forEach(... s.storeKey || s.id ...)`; importar `DIMS` si no está)
- Modify: `assets/admin-api.js:359` y `:942` (si `state.currentRole === 'admin'` → `.where('ownerId','==',state.currentUser.uid)`)
- Modify: `src/components/FacilitarApp.vue:517-522` (añadir siempre `where('ownerId','==',ownerId)`; eliminar la rama sin filtros)
- Modify: `firestore.rules` (`respuestas`)
- Create: `tests/rules/respuestas.test.js`
- Modify: `tests/components/AssessmentApp.test.js` (test del documento enviado)

**Interfaces:**
- Produces: campo `respuestas.ownerId: string` (== `equipos/{equipoId}.ownerId`); claves de puntaje `scoreEventos|scoreBacklog|scoreDevTeam|scoreTransparencia|scoreTecnico|scoreCliente`.

- [ ] **Step 1: Tests de reglas que fallan** (`validResp()` = doc completo como el de AssessmentApp con `equipoId:'teamA', ownerId:'coachA', rol:'Dev Team', fecha: serverTimestamp()`, puntajes en rango):
  - anónimo crea `validResp()` → succeeds
  - con `ownerId:'coachB'` → fails
  - con `equipoId` de equipo `activo:false` → fails; de equipo inexistente → fails
  - con campo extra `hack:1` → fails
  - `rol:'CEO'` → fails
  - `scoreTotalPct: 150` → fails; `scoreEventos: 13` → fails
  - `participante` de 201 chars → fails
  - `fecha` con fecha del cliente (`new Date(0)`) → fails
  - `answers` con 101 claves → fails
  - coachA `getDocs(query(respuestas, where ownerId == coachA))` → succeeds; sin filtro → fails; coachB con filtro coachA → fails; root sin filtro → succeeds
- [ ] **Step 2:** `npm run test:rules` → FAIL.
- [ ] **Step 3:** Regla `respuestas`:
  - `allow create: if validResponse(request.resource.data)` con función que comprueba: `keys().hasOnly([...])` con la lista blanca {equipoId, equipoNombre, participante, rol, ciclo, tamanoEquipo, tiempoScrum, teamAge, teamSize, dedicatedPO, workMode, teamType, scoreTotalPct, nivel, answers, comments, customAnswers, fecha, ownerId, scoreEventos, scoreBacklog, scoreDevTeam, scoreTransparencia, scoreTecnico, scoreCliente, completionSeconds, flaggedFast, teamHealthScore, healthAnswers}; `hasAll([equipoId, ownerId, rol, ciclo, answers, fecha, scoreTotalPct])`; strings de nivel superior `is string && size() <= 200`; `rol in ['Product Owner','Dev Team','Scrum Master','Otro']`; `teamType in ['software','knowledge']`; `scoreTotalPct` number 0–100; cada score int 0–12; `teamHealthScore` (si existe) 0–100; `answers`, `comments`, `customAnswers`, `healthAnswers` son `map` con `size() <= 100`; `fecha == request.time`; `get(equipos/$(equipoId)).data.activo == true && ...ownerId == data.ownerId`.
  - `allow read, update, delete: if isSuperAdmin() || (request.auth != null && resource.data.ownerId == request.auth.uid);`
- [ ] **Step 4: Test de componente que falla** en `AssessmentApp.test.js`: al enviar, el doc pasado a `addDoc` tiene `ownerId` == workspaceId de la URL y claves `scoreEventos`…`scoreCliente`, y **no** tiene `eventos`/`backlog`.
- [ ] **Step 5:** Cambios en `AssessmentApp.vue`, `admin-api.js`, `FacilitarApp.vue`.
- [ ] **Step 6:** `npm run test:rules` PASS; `npm test` PASS; `npm run build` OK.
- [ ] **Step 7:** Commit `fix(respuestas): ownerId, validación en reglas y nombres correctos de puntajes`.

### Task 4: webhookUrl privado (S4)

**Files:**
- Modify: `firestore.rules` (nuevo `match /workspaces_privado/{id} { allow read, write: if request.auth != null && request.auth.uid == id && (!('webhookUrl' in request.resource.data) || (request.resource.data.webhookUrl is string && request.resource.data.webhookUrl.size() <= 500 && (request.resource.data.webhookUrl == '' || request.resource.data.webhookUrl.matches('^https://.+')))); }` — separar read/write para que read no use `request.resource`)
- Modify: `assets/admin-api.js:410` (leer `webhookUrl` de `workspaces_privado/{uid}`) y `:880` (escribir ahí)
- Modify: `functions/index.js` (`dispatchWebhook` y `onPlanUpdatedByTeam` leen de `workspaces_privado/{ownerId}`; fallback a `workspaces` solo hasta la migración — eliminar fallback en Task 9 paso final)
- Create: `tests/rules/workspaces-privado.test.js`

- [ ] **Step 1: Tests que fallan:** coachA get/set `workspaces_privado/coachA` con `https://hooks.example.com/x` → succeeds; con `http://…` → fails; coachB get `workspaces_privado/coachA` → fails; anónimo → fails.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm run test:rules`, `npm test`, `npm run build` PASS.
- [ ] **Step 5:** Commit `fix(webhook): URL del webhook en documento privado`.

### Task 5: Envío seguro de webhooks (S5)

**Files:**
- Create: `functions/lib/safe-webhook.js` (CommonJS)
- Create: `tests/safe-webhook.test.js`
- Modify: `functions/index.js` (ambas CFs usan `postWebhook`)

**Interfaces:**
- Produces: `isPrivateAddress(ip: string): boolean`; `assertSafeWebhookUrl(url: string, lookup = dns.promises.lookup): Promise<URL>` lanza `Error('webhook_url_rejected: <motivo>')`; `postWebhook(url: string, payload: object, { lookup, fetchImpl } = {}): Promise<{ status: number }>` — `redirect: 'manual'`, `signal: AbortSignal.timeout(5000)`.

- [ ] **Step 1: Tests que fallan:** `isPrivateAddress` true para `127.0.0.1`, `10.1.2.3`, `172.16.0.1`, `172.31.255.255`, `192.168.1.1`, `169.254.169.254`, `0.0.0.0`, `100.64.0.1`, `::1`, `fc00::1`, `fe80::1`, `::ffff:10.0.0.1`; false para `8.8.8.8`, `172.32.0.1`, `2606:4700::1`. `assertSafeWebhookUrl` rechaza `http://x.com`, `ftp://x`, `https://user:pw@x.com`, `https://x.com:22`, y `https://evil.test` cuando `lookup` simulado devuelve `[{address:'10.0.0.5'}]`; acepta `https://hooks.example.com/a` con lookup `[{address:'93.184.216.34'}]`. `postWebhook` con URL rechazada no llama a `fetchImpl`.
- [ ] **Step 2:** `npx vitest run tests/safe-webhook.test.js` → FAIL.
- [ ] **Step 3:** Implementar (`lookup(host, { all: true })`, rechazar si **alguna** dirección es privada; puertos permitidos: vacío o 443).
- [ ] **Step 4:** PASS + `npm test` PASS.
- [ ] **Step 5:** Commit `fix(functions): webhooks solo https públicos (anti-SSRF)`.

Riesgo residual documentado en el código: DNS rebinding entre la resolución y el `fetch`.

### Task 6: Migración `runSecurityMigration`

**Files:**
- Create: `functions/lib/migration.js` (funciones puras)
- Create: `tests/migration.test.js`
- Modify: `functions/index.js` (callable `runSecurityMigration`, solo `role == 'super_admin'`, `timeoutSeconds: 540`, escribe `auditLog` con conteos)

**Interfaces:**
- Produces: `responsePatch(resp: object, teamOwner: string|undefined): object|null` → añade `ownerId` si falta y el equipo existe; por cada `[id, storeKey]` de `{eventos:'scoreEventos', backlog:'scoreBacklog', devteam:'scoreDevTeam', transparencia:'scoreTransparencia', tecnico:'scoreTecnico', cliente:'scoreCliente'}` copia `resp[id]` a `storeKey` si `storeKey` falta y borra `id` (`FieldValue.delete()` se aplica en index.js; la función pura devuelve `{set:{…}, remove:[…]}`), o `null` si no hay cambios. `analysisPatch(docId: string, data: object, teamOwners: Map): object|null` → `teamId = docId.split('_')[0]`, añade `ownerId`/`teamId` si faltan. `webhookPatch(ws: object): {privateSet, removeFromPublic}|null`.
- Callable devuelve `{ respuestas: n, analisis: n, webhooks: n, huerfanos: n }`.

- [ ] **Step 1: Tests que fallan** para las tres funciones: casos con cambios, sin cambios (→ `null`, idempotencia), equipo inexistente (→ cuenta como huérfano, no inventa owner), resp con `scoreEventos` y `eventos` a la vez (no pisa `scoreEventos`, sí elimina `eventos`).
- [ ] **Step 2:** FAIL. **Step 3:** implementar + callable (lotes de 400 escrituras). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(functions): migración de seguridad idempotente (super_admin)`.

### Task 7: Librerías CDN a npm y CSP (S8)

**Files:**
- Modify: `package.json` (deps `qrcode`, `pptxgenjs@3.12.0`)
- Modify: `admin.html` (quitar los dos `<script>` CDN)
- Modify: `src/components/QRModal.vue:77-78` (`import QRCode from 'qrcode'`; renderizar con `QRCode.toCanvas(canvasEl, url, { width: 180, color: { dark: '#0f1117', light: '#ffffff' } })`)
- Modify: `assets/admin-export.js:91,131` (`import PptxGenJS from 'pptxgenjs'`; quitar la comprobación `typeof PptxGenJS`)
- Modify: `firebase.json` CSP: quitar `https://cdn.jsdelivr.net https://cdnjs.cloudflare.com` de `script-src` y `connect-src`

- [ ] **Step 1:** `grep -rn "cdn.jsdelivr\|cdnjs" admin.html src assets *.html` tras el cambio → sin resultados (salvo fuentes de Google).
- [ ] **Step 2:** `npm run build` OK; `npx vite preview` → en admin, abrir QR de un equipo y exportar PPT funcionan; consola sin errores CSP (verificar con Playwright o manual).
- [ ] **Step 3:** Commit `chore(admin): QR y PPT desde npm, CSP sin CDNs de scripts`.

### Task 8: Riesgo residual S9 documentado
- [ ] Añadir comentario en `firestore.rules` sobre `equipos`/`ciclos`/`configuraciones` (list por ownerId, enumeración residual, se elimina en proyecto 2) y fila en `DEUDA_TECNICA.md`. Commit `docs: riesgo residual de enumeración`.

### Task 9: Deploy en orden y verificación (con el usuario)
Orden revisado tras la revisión final (minimiza ventanas en que bundles viejos y reglas nuevas conviven):
- [ ] [1m[31mError:[39m[22m Cannot understand what targets to deploy/serve. No targets in firebase.json match '--only functions'. If you are using PowerShell make sure you place quotes around any comma-separated lists (ex: --only "functions,firestore"). →  disponible; el fallback de webhook cubre la ventana.
- [ ] > assessment-agile@1.0.0 build
> vite build

[36mvite v5.4.21 [32mbuilding for production...[36m[39m
transforming...
[32m✓[39m 587 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32madmin.html                            [39m[1m[2m  0.82 kB[22m[1m[22m[2m │ gzip:   0.45 kB[22m
[2mdist/[22m[32massessment-agile.html                 [39m[1m[2m  0.84 kB[22m[1m[22m[2m │ gzip:   0.44 kB[22m
[2mdist/[22m[32mfacilitar.html                        [39m[1m[2m  0.84 kB[22m[1m[22m[2m │ gzip:   0.46 kB[22m
[2mdist/[22m[32mequipo.html                           [39m[1m[2m  0.89 kB[22m[1m[22m[2m │ gzip:   0.45 kB[22m
[2mdist/[22m[32mreporte.html                          [39m[1m[2m  0.91 kB[22m[1m[22m[2m │ gzip:   0.47 kB[22m
[2mdist/[22m[35massets/equipo-h7qnwEs5.css            [39m[1m[2m  2.35 kB[22m[1m[22m[2m │ gzip:   0.89 kB[22m
[2mdist/[22m[35massets/reporte-BAfsHQ3N.css           [39m[1m[2m  2.57 kB[22m[1m[22m[2m │ gzip:   0.95 kB[22m
[2mdist/[22m[35massets/assessment-DxklaAgw.css        [39m[1m[2m  6.19 kB[22m[1m[22m[2m │ gzip:   1.85 kB[22m
[2mdist/[22m[35massets/facilitar-DaKp-ZIs.css         [39m[1m[2m  7.88 kB[22m[1m[22m[2m │ gzip:   2.17 kB[22m
[2mdist/[22m[35massets/admin-BlfZ-ZUx.css             [39m[1m[2m 13.39 kB[22m[1m[22m[2m │ gzip:   3.08 kB[22m
[2mdist/[22m[36massets/useRadarChart-BVUg-4Ig.js      [39m[1m[2m  1.05 kB[22m[1m[22m[2m │ gzip:   0.64 kB[22m
[2mdist/[22m[36massets/firebase-Df3ok7V9.js           [39m[1m[2m  1.05 kB[22m[1m[22m[2m │ gzip:   0.67 kB[22m
[2mdist/[22m[36massets/reporte-BIvmqLwc.js            [39m[1m[2m  7.00 kB[22m[1m[22m[2m │ gzip:   2.66 kB[22m
[2mdist/[22m[36massets/equipo-B_3CUBuf.js             [39m[1m[2m  9.11 kB[22m[1m[22m[2m │ gzip:   3.45 kB[22m
[2mdist/[22m[36massets/facilitar-DRh-WWWT.js          [39m[1m[2m 19.77 kB[22m[1m[22m[2m │ gzip:   7.30 kB[22m
[2mdist/[22m[36massets/assessment-CXn9-wrR.js         [39m[1m[2m 23.57 kB[22m[1m[22m[2m │ gzip:   8.09 kB[22m
[2mdist/[22m[36massets/assessment-config-C18CVZ-d.js  [39m[1m[2m 42.59 kB[22m[1m[22m[2m │ gzip:  13.32 kB[22m
[2mdist/[22m[36massets/jszip.min-6DryEzK3.js          [39m[1m[2m 97.68 kB[22m[1m[22m[2m │ gzip:  30.31 kB[22m
[2mdist/[22m[36massets/chart-Ch-VjQzt.js              [39m[1m[2m207.48 kB[22m[1m[22m[2m │ gzip:  71.23 kB[22m
[2mdist/[22m[36massets/admin-17uJAz7C.js              [39m[1m[2m254.79 kB[22m[1m[22m[2m │ gzip:  68.83 kB[22m
[2mdist/[22m[36massets/pptxgen.es-BODjlHWS.js         [39m[1m[2m287.42 kB[22m[1m[22m[2m │ gzip:  97.73 kB[22m
[2mdist/[22m[36massets/index-CKTKWCnw.js              [39m[1m[2m398.00 kB[22m[1m[22m[2m │ gzip: 100.84 kB[22m
[2mdist/[22m[36massets/index.esm-DoyPfl2u.js          [39m[1m[33m734.13 kB[39m[22m[2m │ gzip: 182.07 kB[22m
[32m✓ built in 3.93s[39m

[1m[37m===[39m Deploying to 'agile-assessment-5a117'...[22m

[36m[1mi [22m[39m deploying [1mfirestore, hosting[22m
[36m[1mi  firestore:[22m[39m ensuring required API [1mfirestore.googleapis.com[22m is enabled...
[36m[1mi  firestore:[22m[39m ensuring required API [1mfirestore.googleapis.com[22m is enabled...
[36m[1mi  cloud.firestore:[22m[39m checking [1mfirestore.rules[22m for compilation errors...
[32m[1m+  cloud.firestore:[22m[39m rules file [1mfirestore.rules[22m compiled successfully
[36m[1mi  firestore:[22m[39m uploading rules [1mfirestore.rules[22m...
[36m[1mi [22m[39m [1m[36mfirestore: [39m[22mdeploying indexes...
[36m[1mi  hosting[agile-assessment-5a117]:[22m[39m beginning deploy...
[36m[1mi  hosting[agile-assessment-5a117]:[22m[39m found 23 files in [1mdist[22m
[36m[1mi  hosting:[22m[39m uploading new files [6/9] ([1m[32m66%[39m[22m)
[36m[1mi  hosting:[22m[39m upload complete
[32m[1m+  hosting[agile-assessment-5a117]:[22m[39m file upload complete
[32m[1m+  firestore:[22m[39m released rules [1mfirestore.rules[22m to [1mcloud.firestore[22m
[36m[1mi  hosting[agile-assessment-5a117]:[22m[39m finalizing version...
[32m[1m+  hosting[agile-assessment-5a117]:[22m[39m version finalized
[36m[1mi  hosting[agile-assessment-5a117]:[22m[39m releasing new version...
[32m[1m+  hosting[agile-assessment-5a117]:[22m[39m release complete

[32m[1m+ [22m[39m [1m[4mDeploy complete![24m[22m

[1mProject Console:[22m https://console.firebase.google.com/project/agile-assessment-5a117/overview
[1mHosting URL:[22m https://agile-assessment-5a117.web.app (juntos, fuera de horario de uso). Un participante con una pestaña del bundle viejo abierta será rechazado al enviar: aceptado, ventana corta.
- [ ] Usuario (super_admin) en la consola del admin:  → anotar conteos. Hasta este paso, los datos antiguos sin ownerId no se ven en el panel de un admin no-super.
- [ ] Ejecutar de nuevo → todos los contadores en 0 salvo  (informativo: respuestas de equipos borrados).
- [ ] Verificación manual: enviar un assessment por link; en admin ver la respuesta con puntajes por dimensión ≠ 0; abrir reporte y portal por token; actualizar estado de plan desde portal; plan de acción visible; guardar webhook https; facilitar carga respuestas; análisis IA abre; QR y PPT funcionan.
- [ ] Tras confirmar, quitar fallback de  en CFs y el helper , redeploy. Commit .

### Task 10: App Check (S10) — bloqueada hasta que el usuario cree la clave reCAPTCHA Enterprise
- [ ] Inicializar App Check en `src/firebase.js` y `src/firebase-compat.js` con `ReCaptchaEnterpriseProvider(<site key>)`, `isTokenAutoRefreshEnabled: true`; añadir dominios de reCAPTCHA al CSP. Deploy en modo monitor; tras 7 días con >95 % de solicitudes verificadas, activar enforcement en Firestore y Functions desde la consola.
