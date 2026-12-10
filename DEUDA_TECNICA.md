# Deuda Técnica — Backlog de hallazgos

Backlog vivo de hallazgos de auditorías tácticas. Complementa a `PLAN_ARQUITECTURA.md` (plan estratégico: Vue 3, paginación, auditoría). Acá van los ítems chicos que surgen de revisiones de código, pair-reviews, bugs de producción y auditorías de buenas prácticas.

**Última auditoría:** 2026-04-23 (buenas prácticas previas a refactor Vue 3).  
**Última actualización:** 2026-12-09 — Proyecto 4.1: pendientes de las apps Expo para 4.5 (D15).

---

## Prioridad Media

### D3 — Monitoring en producción (Sentry / Crashlytics)

**Contexto:** Errores en producción pasan silenciosos. No hay forma de detectar un spike de fallos de CF sin mirar manualmente Firebase Console. Un bug que afecte a un cliente pasa desapercibido hasta que él lo reporta.

**Propuesta:** integrar Sentry (free tier hasta 5k errors/mes) o Firebase Crashlytics web. Capturar:

- Uncaught exceptions en frontend (admin.html, assessment-agile.html, equipo.html, reporte.html)
- CF errors con contexto (uid, equipoId, ciclo)

**Esfuerzo:** M (medio día).

---

### D12 — El estado de un plan se actualiza desde el portal solo con el id del plan

**Contexto:** la regla de `planes` permite, sin login, cambiar `estado`/`updatedByTeam`/`updatedByTeamAt` si el plan tiene una ficha (`portalToken`) válida y la org es escribible. La petición no tiene que presentar el token de la ficha: basta conocer el id del plan (que viaja en la ficha pública). Quien tenga un enlace viejo o vea un id de plan puede cambiar su estado. Anterior a la rama de organizaciones.

**Propuesta:** mover la actualización a una callable (como `enviarRespuesta`) que reciba `{ token, planId, estado }`, compruebe que el plan es de la ficha del token y aplique App Check + límites; cerrar la rama anónima de la regla.

**Esfuerzo:** S–M.

---

### D13 — Pendientes de la rama de organizaciones

- **Claim `superAdmin` no se revoca** al cambiar `usuarios.role`: recalcular claims con un trigger en `usuarios` y llamar a `revokeRefreshTokens`.
- **"Regenerar link" no corta a quien tuvo un token:** la ficha expone `teamId`/`orgId` y `resolverEnlaceEquipo` devuelve el token nuevo (pre-existente).
- **`limites/*` crece sin límite:** definir una política TTL sobre un campo `expira`.
- **`answers` vacío se acepta** (puntaje 0): exigir todas las preguntas activas.
- **`dispatchWebhook` se permite con suscripción vencida.**

**Esfuerzo:** S cada uno.

---

### D14 — Proyecto 2b — deuda diferida (2026-12-03)

Registro propio, verificación de email, consentimiento/tope de IA y borrado de cuenta.

**Antes de lanzar (tiendas / primeros clientes):**

- **M-3 Política de contraseñas:** configurar en Firebase Auth (servidor) una política de mínimo 12 caracteres; hoy el formulario de registro pide 8.
- **`EMAIL_SOPORTE` es un marcador** (`soporte@pendiente.invalid` en `packages/domain/src/legal.ts`): poner el email con dominio de la empresa.
- **Textos legales definitivos** (términos y privacidad son borrador).
- **Política de privacidad:** mencionar la retención en Cloud Logging de logs que pueden incluir emails.

**Operación y costos:**

- **M-4 Interruptor global de IA:** no hay forma de apagar `analyzeTeamWithClaude` para todas las orgs sin desplegar.
- **M-5 Limpieza de cuentas abandonadas:** usuarios de Auth sin verificar / pruebas vencidas nunca se borran.
- **M-6 La purga solo encuentra usuarios vía `miembros`:** un usuario sin membresía no se purga.
- **`limites/*` sin TTL:** contadores `ip_*` y `ficha_{tokenViejo}` quedan para siempre (ver D13).
- **Modelo de IA:** `analyzeTeamWithClaude` usa `claude-sonnet-4-6`; revisar modelo y costo.

**Menores (revisiones por tarea):**

- `completarRegistro` devuelve `rol: 'dueno'` aunque `creada: false`; auditoría antes de `setCustomUserClaims`; `uid-invalido` sin mapear.
- Panel de registro: faltan tests de la ruta de fallo de pendientes, `completarRegistroManual` y de `AdminCompletarRegistro`/`AdminAceptarLegales`; el catch externo de `cargarSesion` cierra sesión en silencio.
- Smoke de registro cuenta miembros, no orgs por uid; el éxito de la UI con App Check real solo se verifica en producción.
- Reglas: faltan positivos verificados para crear ciclos/planes/reportes y `workspaces_privado`; sin test de token sin claim `email_verified`.
- `migrarVerificacion` salta sin contar usuarios inexistentes en Auth; `getUser` secuencial.
- Banner de verificación: el cooldown de reenvío corre aunque falle; si `asegurarVerificacion` lanza se confía en `user.emailVerified`.
- IA: sin tests de `fijarLimiteIA`; `activarIA` audita versión al desactivar; regex en línea en vez de `validId`; modal de consentimiento se cierra si `activarIA` falla; `state.usoIA` no se limpia al salir ni se refresca tras `resource-exhausted`; N lecturas de `fijarLimiteIA` en UsuariosView; insignia "Próximamente" obsoleta.
- Borrado: sin reintento si falla deshabilitar accesos al solicitar (queda en auditoría como `errorSincronizacion`/`fallidos`); guardas de `index.js` sin tests; guarda de `deleteWorkspaceAdmin` depende de `usuarios.orgId`.
- Purga: fichas conservan `encuesta.disponible` durante la gracia (las reglas la bloquean); lectura doble de la org en triggers; borrado teórico cruzado de `portalIndex`.
- Restaurar: la rama idempotente audita `cuenta.restaurada` aunque no restaure nada y lee la org fuera de la transacción; `EliminarCuentaView` muestra `e.message` en inglés como respaldo; si `signOut` falla tras el éxito se muestra error.
- `LegalPage` de privacidad escribe "30 días" a mano (no usa `DIAS_GRACIA`).

**Esfuerzo:** S cada uno, salvo M-4/M-5 (M).

---

### D15 — Apps Expo (4.1) — pendientes para 4.5 (2026-12-09)

- **App Check real en móvil:** sustituir los tokens de depuración por Play Integrity (Android) y App Attest (iOS); requiere cuentas de Google Play y Apple Developer.
- **Identificador definitivo de la app:** hoy provisional (`com.agilelabs.app` / `com.agilelabs.app.dev`).
- **Builds iOS:** sin cuenta de Apple Developer no se ha compilado ni probado iOS.
- **Apps nativas de producción:** registrarlas en Firebase (`agile-assessment-5a117`) y añadir sus `google-services.json` / `GoogleService-Info.plist`; hasta entonces el build nativo `production` falla en prebuild.
- **Propietario de EAS:** hoy la cuenta personal `jovalabs`; valorar moverlo a una organización/equipo.
- **Deuda menor de la revisión final de 4.1 (todo solo móvil o cosmético, sin prisa):**
  - `packages/tokens/tsconfig` incluye `scripts/build-tokens.mts` de la raíz (acopla el paquete a un script externo).
  - `DocumentoRespuesta` tiene firma de índice (tipado laxo; el runtime lo fijan los tests golden).
  - Ignore `'dist/**'` redundante en ESLint; la guarda de `dist.test.ts` falla si se corre vitest a mano sin `dist` (el script `test` siempre ejecuta `tsup` antes).
  - `functions/lib/migration.js:6-7`: comentario confuso sobre duplicar la lógica del dominio; `functions/lib/respuesta.js:4-5`: dos `require('../domain')` por unir.
  - `scripts/build-tokens.mts:33` y `shared/tokens.css:1`: la cabecera generada cita rutas que ya no existen (regenerar con el próximo cambio de tokens).
  - `PROYECTO.md:34,571` aún describe `assessment-config.js` como fuente de verdad.
  - El job `deploy` de producción no tiene grupo de `concurrency` (`deploy-prod`, `cancel-in-progress: false`).
  - `env.ts`/`firebase.ts`: `APP_ENV=production` + `npm run web` apunta a producción desde localhost; valorar rechazarlo hasta que 4.3 publique Expo web.
  - Móvil, UI: valores fijos 44/16/17 y fallbacks `?? 12` sin uso (llevar a tokens antes de 4.2); agrupación accesible de `Aviso`; la capa de carga de `NavegacionProtegida` no oculta el Stack a lectores de pantalla (`importantForAccessibility`, antes de 4.5); `Casilla` no reacciona al toque en la etiqueta; el campo ELIMINAR sin `autoCapitalize`/`autoCorrect` desactivados.
  - Móvil, sesión/datos: `ErrorConfiguracion` tragado en `recuperarContrasena` y en el envío de verificación de `registrar` (solo alcanzable con producción nativa); re-inicialización de App Check con Fast Refresh; `apiKey` web usada en nativo (ya es TODO de 4.5); `solicitarEliminacion` devuelve void (la web devuelve `borrarEn`); sin aviso en tiempo de ejecución si falta el token de depuración en dev; `generacion` no se incrementa al desmontar `SesionProvider`; segundo `signOut` redundante tras eliminar y `enviando` sin reset en `finally` (inofensivos).
  - Móvil, `Verificacion.tsx`: "Reenviar" sin guarda mientras se envía (marcar `enfriando` antes del await).
  - Móvil, tests: faltan casos de usuario deshabilitado a mitad de sesión y de fallo en `aceptarLegales`/`completarRegistro`; las pruebas de llegada no comprueban que la capa de carga desaparezca; no hay prueba de doble envío; la regex de `eliminar.test` no hace nada.
  - Móvil, dev: `@react-native/jest-preset` duplicado como devDependency de la raíz (artefacto de hoisting); el color de error de `Campo` usa `onActionSoft` sobre la tarjeta (contraste ya >4.5).

**Esfuerzo:** M en conjunto.

---

### D16 — Ciclo del coach en la app (4.2) — diferido (2026-12-10)

**Fuera de la v1 (funcionalidad):**

- Comparación con el promedio de la organización/categoría.
- Evolución entre ciclos (pestaña y línea del ciclo anterior en el radar).
- Adjuntos `.docx`/imágenes al análisis de IA.
- Notas del coach.
- Renombrar equipos (los planes guardan una copia de `equipoNombre`).
- Borrar ciclos desde la app.
- Los webhooks de ciclo no se disparan desde la app.
- `super_admin` no usa la app de coach.

**Técnicos:**

- Persistencia offline solo en web (React Native no tiene caché persistente en el SDK JS de Firestore).
- La detección de `sin-respuestas` y de "IA no activada" se hace por el texto del mensaje del servidor; endurecer con `details.motivo`.
- "Paso k de n" no se anuncia en iOS.
- El swipe de Facilitar usa `PanResponder` y no se ha probado en dispositivo.
- `getEvolutionData` de la web agrupa por nombre de ciclo.
- Facilitar en web lee todas las respuestas del equipo.
- Pequeños literales de espaciado sin tokens.

**Esfuerzo:** M en conjunto.

---

## Resuelto

| Fecha      | Ítem                                                                                                                                                                                                                                                                                                           | Commit    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 2026-04-23 | Endurecer ESLint (no-var, prefer-const, eqeqeq); cubrir `tests/`                                                                                                                                                                                                                                               | `04caac9` |
| 2026-04-23 | Agregar Prettier + scripts `format`/`format:check`                                                                                                                                                                                                                                                             | `04caac9` |
| 2026-04-23 | Pre-commit hook (`simple-git-hooks` + `lint-staged`) con lint + prettier-check                                                                                                                                                                                                                                 | `04caac9` |
| 2026-04-23 | Escape HTML en 7 interpolaciones user-controlled de `admin-render.js`                                                                                                                                                                                                                                          | `abfee42` |
| 2026-04-23 | **D1** — Helper `e()` unificado en `assets/escape.js` (5 entidades) cargado por las 5 páginas; eliminados escapes ad-hoc incompletos                                                                                                                                                                           | `b2e770f` |
| 2026-04-24 | **D2** — `functions.logger` estructurado en todas las CFs; colección `auditLog` (read: super_admin, write: false) con helper `writeAudit`; integrado en `createWorkspaceAdmin`, `deleteWorkspaceAdmin`, `analyzeTeamWithClaude`; eliminados los 2 `catch { /* silent */ }` y 3 `.catch(() => {})` del frontend | `fa01fae` |
| 2026-04-24 | **D8** — `.gitattributes` con `* text=auto eol=lf` + binarios comunes; `.prettierrc.json` revertido a `endOfLine: lf`; renormalización de 26 archivos (formato puro, sin lógica)                                                                                                                                | `bcbc853` |
| 2026-05-01 | **D4** — `README.md` con setup local, tests, lint, secrets (Secret Manager), deploy y datos de prueba | `f6c6f85` |
| 2026-05-01 | **D5** — Listener global `Escape` cierra modales; `aria-label="Cerrar"` en botones ✕; foco al primer botón al abrir; foco devuelto al disparador al cerrar. Migrado a `onMounted`/`onUnmounted` en QRModal y CloseCycleModal (Fase 5D). | `b0a7ce7` |
| 2026-05-01 | **D7** — CSP en `firebase.json`: allowlist gstatic/jsdelivr/cdnjs/fonts; connect-src Firebase; `object-src 'none'`; `frame-ancestors 'none'`; `X-Content-Type-Options: nosniff`. | `3771ef8` |
| 2026-05-02 | **D7.2** — `'unsafe-inline'` eliminado de `script-src` (Fase 6.2). `style-src` conserva `'unsafe-inline'` — necesario por inline `style=` en templates Vue (no es vector de ejecución de código). | — |
| 2026-05-02 | **D10** — Funciones gigantes en `admin-render.js`: todas las `renderXxx()` convertidas a SFCs Vue (Fases 4-5). `admin-render.js` queda solo con funciones de negocio puras (sin DOM). Bundle admin: −92 kB. | `1baea8b`…`2180a3a` |
| 2026-05-02 | **D9** — `DIMS_CFG`/`SECTIONS_CFG` duplicados en `functions/index.js` eliminados. CF ahora usa `require('./assessment-config')` (copiado via predeploy hook en `firebase.json`). Bug colateral: `transparencia.max` corregido de 9 → 12 en functions. | — |
| 2026-05-03 | **D6** — `@vue/test-utils` + `happy-dom`; `vitest.config.mjs`; suite de componentes: `AssessmentApp.test.js` (8 tests — screens, rol, navegación) + `EquipoApp.test.js` (5 tests — estados, plan status). Total: 96 → **109 tests**. | — |
| 2026-12-02 | **D11** — Formulario anónimo sin lecturas públicas: contexto vía la ficha `portales/{token}` (por `orgId`, con `encuesta.disponible/motivo/venceEn`) y envío por la callable `enviarRespuesta` (App Check, validación 0–3, puntaje recalculado en servidor, límites). `equipos`/`ciclos`/`workspaces`/`configuraciones` ya no se leen sin login. Datos aislados por `orgId` con custom claims. | rama `feature/organizaciones` |
| 2026-12-02 | Coaches suspendidos aún leían datos: la suspensión es por organización (`suspendida`), las reglas leen el estado de la org en cada acceso y `cambiarEstadoSuscripcion` deshabilita y revoca las cuentas de Auth de los miembros. | rama `feature/organizaciones` |
| 2026-12-02 | `workspaces` aún aceptaba `webhookUrl`: las reglas admiten solo una lista cerrada de campos; `migrarOrganizaciones` quita los campos legados (la URL https pasa a `workspaces_privado`, se descarta si no es https o si ya había una). | rama `feature/organizaciones` |
| 2026-12-02 | Webhooks `http://` fallaban en silencio: solo se guardan/aceptan URLs `https://` (la migración descarta las demás) y el envío pasa por `postWebhook` con error explícito. | rama `feature/organizaciones` |

---

## Cómo usar este documento

- **Al auditar:** agregar hallazgos nuevos con código `D#` secuencial y prioridad.
- **Al cerrar un ítem:** mover a la tabla "Resuelto" con fecha + commit.
- **Al tocar un archivo:** revisar si hay un ítem D# relacionado y considerar arreglarlo de paso.
- **Superposición con `PLAN_ARQUITECTURA.md`:** marcar explícitamente cuando un ítem D# sea un sub-tema táctico de un ítem estratégico (ej. D2 ⊂ Ítem 9).
