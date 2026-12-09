# Proyecto 4.1 — Base de las apps Expo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repositorio en paquetes con la lógica de dominio y los tokens en TypeScript como fuente única, un proyecto Firebase de desarrollo, y una app Expo (iOS/Android/web) con el flujo de cuenta completo apuntando a desarrollo.

**Architecture:** npm workspaces (`apps/*`, `packages/*`); la web Vue sigue en la raíz y `functions/` fuera de los workspaces recibe el dominio compilado (artefacto ignorado por git). La app usa Expo Router, organización por funcionalidad y una capa `src/data/` que es la única que toca Firebase.

**Tech Stack:** TypeScript strict, Expo SDK estable más reciente + Expo Router, React Native Testing Library + jest-expo, Vitest (paquetes y web), tsup (build del dominio), tsx (scripts TS), ESLint 9 flat config + typescript-eslint, Firebase (Auth, Firestore, Functions, App Check), EAS Build.

**Spec:** `docs/superpowers/specs/2026-12-09-apps-expo-base-design.md`

## Global Constraints

- Rama `feature/4.1-base`. No mergear a `main` sin avisar al usuario: el merge despliega a producción.
- Ningún cambio de comportamiento en la web Vue ni en las Cloud Functions; las pruebas existentes no cambian sus asserts (solo rutas de import).
- El puntaje debe dar resultados idénticos a los actuales (fixture dorado de la Tarea 3).
- Fuente única: el código de dominio y los tokens viven solo en `packages/`; lo que llega a `functions/` es build ignorado por git.
- En la app, solo `apps/mobile/src/data/**` y `apps/mobile/src/config/**` importan `firebase` / `@react-native-firebase/*` (regla de lint).
- Ningún hex suelto en la app: colores solo desde `@agilelabs/tokens`.
- Identificador provisional de la app: `com.agilelabs.app` (definido solo en `apps/mobile/app.config.ts`).
- Contraseña mínima en la app: 12 caracteres.
- Textos de la app en español. Mensaje de cuenta desactivada: `Esta cuenta está desactivada. Escríbenos a ${EMAIL_SOPORTE} si crees que es un error o quieres recuperarla.` (mismo que la web).
- La app nunca apunta a producción salvo con `APP_ENV=production` (perfil EAS `production`, no se distribuye en 4.1).
- Acciones sobre la nube (crear proyecto, cuentas de servicio, secretos, despliegues a dev): pedir OK al usuario antes de cada una. gcloud siempre con `--project`.
- iOS no se verifica en 4.1 (sin cuenta Apple Developer), pero nada debe ser exclusivo de Android.

## Review Focus

1. **Registro interrumpido** (la app se cierra entre crear el usuario y `completarRegistro`): al reabrir, la sesión debe caer en "Completar registro", no en un error ni en el inicio. → prueba en Tarea 9 (`derivarSesion` con `usuarioDoc` sin `orgId`) y Tarea 10 (pantalla).
2. **Email verificado en otro dispositivo** mientras la app espera: "Ya verifiqué" debe refrescar el token y entrar sin cerrar sesión. → prueba en Tarea 10.
3. **Organización suspendida o cuenta deshabilitada** al iniciar sesión: mensaje claro y sin sesión abierta, no pantalla en blanco. → pruebas en Tareas 9 y 10.
4. **Arranque sin red / callable que falla** (`sincronizarSesion`, `completarRegistro` con App Check inválido): mensaje en español y botón de reintento, nunca un spinner infinito. → prueba en Tarea 8 (mapeo de errores) y Tarea 10.
5. **Versión de legales cambiada** para un usuario ya registrado: debe ver "Aceptar términos" antes del inicio. → prueba en Tarea 9.

---

## Estructura de archivos

```
package.json                 + "workspaces": ["apps/*","packages/*"], scripts nuevos
tsconfig.base.json           opciones strict comunes
eslint.config.mjs            reemplaza .eslintrc.* (ESLint 9 flat)
packages/tokens/             src/{tokens,color,marca,index}.ts, test/
packages/domain/             src/{cuestionario,puntaje,legal,suscripcion,sesion,index}.ts, test/, test/fixtures/golden.json
scripts/build-tokens.mts     (renombrado; lee @agilelabs/tokens)
scripts/vendor-domain.mjs    compila y copia el dominio a functions/domain/ (gitignored)
scripts/golden-domain.cjs    genera el fixture dorado desde el código viejo (se borra en Tarea 4)
apps/mobile/                 app Expo
  app.config.ts              entornos, identificadores
  eas.json                   perfiles development / preview / production
  app/                       rutas Expo Router: (auth)/…, (app)/…
  src/config/                env.ts, firebase.ts
  src/data/                  cuenta.ts, sesion.ts, errores.ts
  src/features/cuenta/       pantallas y hooks del flujo de cuenta
  src/ui/                    tema y componentes base
docs/entornos.md             proyectos Firebase, cómo desplegar a dev, quién creó qué
```

---

### Task 1: Workspaces, TypeScript base y ESLint 9

**Files:**
- Modify: `package.json`, `.github/workflows/*.yml` (sin cambios de lógica, solo si `npm run lint` cambia de forma)
- Create: `tsconfig.base.json`, `eslint.config.mjs`
- Delete: `.eslintrc*`

**Interfaces:**
- Produces: `tsconfig.base.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `moduleResolution: "bundler"`, `target: "ES2022"`) que extienden todos los paquetes; `npm run lint` cubre JS existente + `apps/**` + `packages/**`; `npm run typecheck` = `npm run typecheck --workspaces --if-present`.

- [ ] **Step 1:** Añadir `"workspaces": ["apps/*", "packages/*"]` y los scripts `typecheck`, `test:all` (`npm test && npm run test --workspaces --if-present`). Subir `eslint` a 9 y añadir `typescript-eslint`, `globals`, `tsx`, `typescript`.
- [ ] **Step 2:** Migrar la config a `eslint.config.mjs` reproduciendo exactamente las reglas actuales (`no-var` error, `prefer-const` warn, `eqeqeq ["error","smart"]`, `no-undef`/`no-unused-vars` off, `no-console` off; `sourceType: module` para `assets/`, `src/`, `tests/`; globals de Vitest en `tests/`) y un bloque `typescript-eslint` recomendado para `apps/**/*.{ts,tsx}` y `packages/**/*.ts`.
- [ ] **Step 3:** Ajustar el script `lint` para que cubra lo mismo que antes más `apps/` y `packages/`; ajustar `lint-staged` con `"{apps,packages}/**/*.{ts,tsx}": "eslint"`.
- [ ] **Step 4: Verificar** — `npm install && npm run lint && npm test` → mismos resultados que en `main` (0 errores, todas las pruebas pasan).
- [ ] **Step 5: Commit** — `chore: npm workspaces, tsconfig base y ESLint 9`

---

### Task 2: `packages/tokens`

**Files:**
- Create: `packages/tokens/{package.json,tsconfig.json}`, `packages/tokens/src/{tokens.ts,color.ts,marca.ts,index.ts}`, `packages/tokens/test/{tokens.test.ts,color.test.ts}`
- Move tests: `tests/tokens.test.js` → `packages/tokens/test/tokens.test.ts` (asserts iguales)
- Modify: `shared/brand.js`, `src/composables/chartTheme.js`, `src/components/TeamsView.vue`, `assets/admin-export.js`, `assets/excel-export.js`, `tests/scoring.test.js`, `tests/brand.test.js`, `tests/components/chartTheme.test.js` (solo imports), `scripts/build-tokens.mjs` → `scripts/build-tokens.mts`, `package.json` (`"tokens": "tsx scripts/build-tokens.mts"`)
- Delete: `shared/tokens.js`, `shared/color.js`

**Interfaces:**
- Produces: paquete `@agilelabs/tokens` con `package.json` `"exports": { ".": "./src/index.ts" }` (fuente TS consumida por Vite, Vitest y Metro) y exports: `color` (`{ light, dark }` con las mismas claves de hoy), `levels`, `series`, `font`, `type`, `space`, `radius`, `isHex(v: unknown): v is string`, `contrast(a: string, b: string): number`, `mix(a: string, b: string, t: number): string`, `BRAND_NAME = 'AgileLabs'`, `MADE_WITH`. Tipos `Tema = 'light' | 'dark'`, `PaletaColor = typeof color.light`.

- [ ] **Step 1:** Crear el paquete moviendo `tokens.js`/`color.js` a TS con valores idénticos; `marca.ts` con `BRAND_NAME` y `MADE_WITH` (lo que depende del DOM en `brand.js` se queda en la web e importa estos valores).
- [ ] **Step 2:** Mover `tests/tokens.test.js` al paquete (mismos asserts); añadir `vitest` como script `test` del paquete. Ejecutar: `npm test -w @agilelabs/tokens` → PASS.
- [ ] **Step 3:** Cambiar los imports de la web a `@agilelabs/tokens`; `shared/brand.js` reexporta `BRAND_NAME`/`MADE_WITH` desde el paquete.
- [ ] **Step 4: Verificar** — `npm run tokens && git diff --exit-code shared/tokens.css` (sin diferencias), `npm test`, `npm run build` → OK.
- [ ] **Step 5: Commit** — `refactor: tokens AgileLabs como paquete @agilelabs/tokens`

---

### Task 3: `packages/domain` con fixture dorado

**Files:**
- Create: `scripts/golden-domain.cjs`, `packages/domain/test/fixtures/golden.json`, `packages/domain/{package.json,tsconfig.json,tsup.config.ts}`, `packages/domain/src/{cuestionario.ts,puntaje.ts,legal.ts,suscripcion.ts,index.ts}`, `packages/domain/test/{golden.test.ts,legal.test.ts,suscripcion.test.ts}`

**Interfaces:**
- Produces: paquete `@agilelabs/domain`, `"exports": { ".": "./src/index.ts" }`, `build` con tsup → `dist/index.cjs` (CommonJS, sin dependencias externas). Exporta con los mismos nombres y firmas que hoy:
  - de `assessment-config.js`: `SECTIONS, LEVELS, DIMS, RECS, RECS_ROLE, CROSS_PATTERNS, DIM_COLORS, COACHING_QUESTIONS, HEALTH_QUESTIONS, detectPatterns, getContextNote, getLevel, getRec`
  - de `assessment-scoring.cjs`: `calcResults(answers: Record<string, number>, opts?: { overrides?: object; nonSoftware?: boolean })`, `buildResponseDoc(...)` (misma firma), `FAST_COMPLETION_SECONDS`
  - de `legal-config.cjs`: todos sus exports (`VERSION_TERMINOS`, `VERSION_PRIVACIDAD`, `VERSION_CONSENTIMIENTO_IA`, `EMAIL_SOPORTE`, `DIAS_PRUEBA`, `DIAS_GRACIA`, `REAUTH_MAX_SEG`, `IA_MENSUAL_DEFECTO`, `diasEnMs`, `topeIAPorDefecto`, `legalesVigentes`, …)
  - de `src/lib/suscripcion-ui.js`: `estadoEfectivo(org, nowMs): EstadoSuscripcion`, `esEscribible`, `esLegible`, tipo `EstadoSuscripcion = 'activa' | 'prueba' | 'vencida' | 'suspendida'`
  - tipos: `Seccion`, `Pregunta`, `Dimension`, `Nivel`, `Respuestas`, `ResultadoPuntaje`, `DocumentoRespuesta`, `UsuarioDoc`.

- [ ] **Step 1:** Escribir `scripts/golden-domain.cjs`, que con el código viejo genera `golden.json`: las constantes de datos tal cual (`JSON` de `SECTIONS`, `LEVELS`, `DIMS`, `RECS`, `RECS_ROLE`, `CROSS_PATTERNS`, `DIM_COLORS`, `COACHING_QUESTIONS`, `HEALTH_QUESTIONS`, constantes de legal) y salidas para entradas deterministas: 300 juegos de respuestas con PRNG de semilla fija (mulberry32, semilla `20261209`) cubriendo valores 0..3, respuestas faltantes, `nonSoftware` true/false y `overrides` vacíos y con una pregunta desactivada → `calcResults`, `buildResponseDoc`; `getLevel` para pct 0..100; `getRec` para cada dim × pct {0,25,50,75,100} × cada rol de `RECS_ROLE`; `detectPatterns` sobre los dimScores de las 300 entradas; `getContextNote` para cada dim × pct {10,50,90} × tamaño y tiempoScrum de los valores que usa la función; `legalesVigentes` para usuario sin aceptaciones / versiones viejas / vigentes. Ejecutar y commitear el JSON.
- [ ] **Step 2: Test que falla** — `golden.test.ts`: para cada caso del fixture, `expect(nuevo(...entrada)).toStrictEqual(salida)` y las constantes `toStrictEqual`. Run: `npm test -w @agilelabs/domain` → FAIL (módulos no existen).
- [ ] **Step 3:** Portar a TS con tipos (sin cambiar lógica; los campos que hoy dependen del navegador no aplican). `suscripcion.ts` copia `estadoEfectivo` y `legal.test.ts`/`suscripcion.test.ts` mueven los asserts de `tests/legal-config.test.js` y `tests/suscripcion-ui.test.js` (la tabla compartida con `functions/lib/suscripcion.js` sigue probándose contra ambos en la Tarea 4).
- [ ] **Step 4:** Run: `npm test -w @agilelabs/domain && npm run typecheck` → PASS. `npm run build -w @agilelabs/domain` produce `dist/index.cjs`; `node -e "console.log(Object.keys(require('./packages/domain/dist/index.cjs')).length)"` lista todos los exports.
- [ ] **Step 5: Commit** — `feat(domain): paquete @agilelabs/domain en TypeScript con fixture dorado`

---

### Task 4: La web y las funciones consumen `@agilelabs/domain`; se borran las copias

**Files:**
- Create: `scripts/vendor-domain.mjs` (compila el dominio y copia `dist/index.cjs` a `functions/domain/index.js`)
- Modify: todos los importadores listados en "Estado actual" del spec (`src/components/*.vue`, `assets/admin-*.js`, `assets/excel-export.js`, `src/lib/assessment-scoring.js` (se borra; sus importadores van al paquete), `src/lib/suscripcion-ui.js` (reexporta del paquete o se borra), `functions/index.js`, `functions/lib/{respuesta,publicacion,registro,eliminacion,ia}.js` → `require('./domain')` / `require('../domain')`, `tests/**` (solo rutas), `scripts/smoke-registro.mjs`), `vite.config.mjs` (quitar `commonjsOptions` de los tres archivos), `firebase.json` (`predeploy: ["node scripts/vendor-domain.mjs"]`), `functions/.gitignore` (`domain/`, quitar las tres copias viejas), `.github/workflows/*.yml` (paso "Prepare functions" usa `node scripts/vendor-domain.mjs`), `package.json` (`"pretest": "node scripts/vendor-domain.mjs"`)
- Delete: `assessment-config.js`, `assessment-scoring.cjs`, `legal-config.cjs`, `scripts/copy-assessment-config.js`, `scripts/golden-domain.cjs`, `tests/legal-config.test.js`, `tests/suscripcion-ui.test.js` (movidos en Tarea 3; si `suscripcion-ui.test.js` compara con `functions/lib/suscripcion.js`, se conserva cambiando solo el import)

**Interfaces:**
- Consumes: `@agilelabs/domain` (Tarea 3).
- Produces: `functions/domain/index.js` generado en predeploy/CI/pretest.

- [ ] **Step 1:** Escribir `vendor-domain.mjs` y cambiar los `require` de `functions/`. Run: `node scripts/vendor-domain.mjs && node -e "require('./functions/lib/respuesta.js')"` → sin error.
- [ ] **Step 2:** Cambiar los imports de la web y de las pruebas; borrar los archivos viejos y el script de copia.
- [ ] **Step 3: Verificar** — `npm run lint && npm test && npm run build && npm run test:rules` → todo PASS. `grep -rn "assessment-config\|assessment-scoring\|legal-config" --include=*.{js,vue,mjs,cjs,json,yml} . | grep -v node_modules | grep -v docs/` → vacío salvo `.gitignore`.
- [ ] **Step 4: Verificar funciones en emulador** — `npm run smoke:registro && npm run smoke:publicar` → OK.
- [ ] **Step 5: Commit** — `refactor: web y funciones usan @agilelabs/domain; fuera las copias`

---

### Task 5: Proyecto Firebase de desarrollo  ⛔ puntos de control del usuario

**Files:**
- Create: `docs/entornos.md`
- Modify: `.firebaserc` (alias `dev` y `prod`; `default` sigue siendo prod para no cambiar el comportamiento actual)

**Interfaces:**
- Produces: ID del proyecto dev (propuesto `agilelabs-dev`, o con sufijo si está tomado) y configuración Firebase de sus apps web/Android (`com.agilelabs.app.dev`)/iOS (`com.agilelabs.app.dev`), registrada en `docs/entornos.md` y usada por la Tarea 8.

- [ ] **Step 1 (con OK del usuario):** `firebase projects:create <id>`; Firestore en la misma región que prod (consultar `gcloud firestore databases describe --project agile-assessment-5a117`).
- [ ] **Step 2 ⛔ USUARIO:** vincula su cuenta de facturación existente al proyecto dev y crea alerta de presupuesto de 10 USD/mes. Esperar confirmación.
- [ ] **Step 3 (con OK):** habilitar Auth email/contraseña; crear secreto `ANTHROPIC_API_KEY` con valor `no-configurada` (la IA no se usa en 4.1; permite desplegar); `firebase deploy --only firestore,functions --project dev` (habilita las APIs que pida, incluida Cloud Scheduler).
- [ ] **Step 4 (con OK):** registrar apps web, Android e iOS en el proyecto dev; App Check: registrar las apps con proveedor de depuración y crear un token de depuración para el emulador/teléfono y otro para web local; reCAPTCHA Enterprise para la app web con dominio `localhost`.
- [ ] **Step 5: Verificar** — `firebase functions:list --project dev` lista las mismas funciones que prod; `firebase firestore:indexes --project dev` sin error. Documentar todo en `docs/entornos.md` (IDs, qué se creó, quién, cómo desplegar a dev, dónde viven los tokens de depuración — **los tokens no se commitean**, van en `.env.local` ignorado).
- [ ] **Step 6: Commit** — `docs: entorno Firebase de desarrollo`

---

### Task 6: CI — tipos, lint y pruebas de workspaces; despliegue a dev

**Files:**
- Modify: `.github/workflows/<ci>.yml`

**Interfaces:**
- Consumes: proyecto dev (Tarea 5).

- [ ] **Step 1:** En el job `test`: `npm ci`, `node scripts/vendor-domain.mjs && cd functions && npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:all`.
- [ ] **Step 2 (con OK del usuario):** crear en el proyecto dev un pool/proveedor de Workload Identity limitado a `Jrvl83/AgileAssessment` y una cuenta `github-deploy` con los mismos roles que la de prod.
- [ ] **Step 3:** Job `deploy-dev` (en `pull_request` y en `push` a `main`, tras `test`): auth WIF dev → `npx firebase deploy --only firestore,functions --non-interactive --project <id-dev>`. El job de prod no cambia salvo el paso de preparación del dominio.
- [ ] **Step 4: Verificar** — push de la rama y PR en borrador: jobs `test` y `deploy-dev` en verde; `deploy` (prod) no corre en el PR.
- [ ] **Step 5: Commit** — `ci: chequeo de tipos, pruebas de workspaces y despliegue a dev`

---

### Task 7: App Expo — esqueleto, tema y componentes base

**Files:**
- Create: `apps/mobile/` (con `create-expo-app`, plantilla TS + Expo Router, luego limpieza), `app.config.ts`, `tsconfig.json` (extiende base, `strict`), `jest.config.js` (jest-expo), `src/ui/tema.tsx`, `src/ui/{Pantalla,Boton,Campo,Tarjeta,Aviso,Texto}.tsx`, `src/ui/index.ts`, `app/_layout.tsx`, `app/index.tsx` (temporal), `test/ui/*.test.tsx`
- Modify: `eslint.config.mjs` (bloque `apps/mobile` con `no-restricted-imports` de `firebase`, `firebase/*`, `@react-native-firebase/*` salvo en `src/data/**` y `src/config/**`)

**Interfaces:**
- Consumes: `@agilelabs/tokens`.
- Produces:
  - `TemaProvider` y `useTema(): { modo: 'light'|'dark'|'system'; esquema: 'light'|'dark'; c: PaletaColor; setModo(m): void }` — preferencia persistida con AsyncStorage (clave `al-theme`, mismos valores que la web).
  - Componentes: `Pantalla({ titulo?, children, scroll? })`, `Boton({ titulo, onPress, variante?: 'primario'|'secundario'|'peligro', cargando?, deshabilitado? })` (muestra indicador y queda deshabilitado mientras `cargando`), `Campo({ etiqueta, valor, onCambio, tipo?: 'texto'|'email'|'password', error?, autoComplete? })`, `Tarjeta`, `Aviso({ tipo: 'info'|'error'|'exito', children })` (con `accessibilityRole="alert"` si es error), `Texto({ variante })`.
  - Fuentes Space Grotesk (títulos) e Inter (texto) cargadas con `expo-font` desde `@expo-google-fonts/*`.
  - `app.config.ts`: `APP_ENV` (`development` por defecto | `production`) en `extra`; `ios.bundleIdentifier`/`android.package` = `com.agilelabs.app` en production y `com.agilelabs.app.dev` en development.

- [ ] **Step 1: Tests que fallan** — `Boton` con `cargando` muestra indicador y no llama `onPress`; `Aviso` de error tiene rol `alert`; `useTema` con modo `system` sigue el esquema del dispositivo y `setModo('dark')` persiste `'dark'`.
- [ ] **Step 2:** Run `npm test -w apps/mobile` → FAIL.
- [ ] **Step 3:** Implementar tema y componentes solo con tokens (tamaño táctil mínimo 44, etiquetas de accesibilidad en `Campo` y `Boton`).
- [ ] **Step 4: Verificar** — `npm test -w apps/mobile && npm run typecheck && npm run lint` PASS; `npx expo start --web` (en `apps/mobile`) muestra la pantalla temporal con fuentes y colores AgileLabs en claro y oscuro. Un import de `firebase` en `src/ui/` hace fallar el lint (probar y revertir).
- [ ] **Step 5: Commit** — `feat(mobile): esqueleto Expo con tema y componentes base AgileLabs`

---

### Task 8: Configuración Firebase y capa de datos (con spike)

**Files:**
- Create: `apps/mobile/src/config/{env.ts,firebase.ts}`, `apps/mobile/src/data/{errores.ts,cuenta.ts,index.ts}`, `apps/mobile/test/data/{errores.test.ts,cuenta.test.ts}`, `apps/mobile/.env.example`
- Modify: `apps/mobile/app.config.ts` (plugins nativos si el spike los requiere), `docs/entornos.md` (decisión del spike)

**Interfaces:**
- Consumes: configuración dev/prod (Tarea 5), `@agilelabs/domain` (`VERSION_TERMINOS`, `VERSION_PRIVACIDAD`, `EMAIL_SOPORTE`).
- Produces (`src/data/cuenta.ts`; todas las funciones lanzan `ErrorApp`):
  - `login(email: string, password: string): Promise<void>`
  - `registrar(d: { nombre: string; email: string; password: string }): Promise<void>` (crea usuario, envía verificación sin fallar si el envío falla, llama `completarRegistro` con `nombre` y versiones vigentes, refresca token)
  - `completarRegistro(nombre: string): Promise<void>`
  - `recuperarContrasena(email: string): Promise<string>` (siempre el mensaje neutro `Si existe una cuenta con ese email, te enviamos un enlace.`)
  - `reenviarVerificacion(): Promise<void>`, `aceptarLegales(): Promise<void>`, `cerrarSesion(): Promise<void>`
  - `solicitarEliminacion(password: string): Promise<void>` (reautentica, llama `solicitarEliminacion`, cierra sesión)
  - `observarUsuario(cb: (u: UsuarioAuth | null) => void): () => void`
  - `leerSesion(u: UsuarioAuth): Promise<DatosSesion>` (lee `usuarios/{uid}`, asegura claims con `sincronizarSesion` si faltan, lee la organización, refresca verificación) — `DatosSesion` = entrada de `derivarSesion` (Tarea 9)
  - `ErrorApp { codigo: 'credenciales'|'cuenta-desactivada'|'email-en-uso'|'password-debil'|'sin-red'|'app-check'|'precondicion'|'desconocido'; mensaje: string }` y `aErrorApp(e: unknown): ErrorApp` en `errores.ts`.

- [ ] **Step 1: Spike (máx. medio día, código desechable en una rama aparte)** — comprobar en web local y en emulador Android (build de desarrollo local `npx expo run:android`, o EAS si ya está la cuenta) la combinación SDK JS de Firebase (Auth con persistencia nativa, Firestore, Functions) + App Check nativo vía `@react-native-firebase/app-check` alimentando un `CustomProvider` del SDK JS; en web, `ReCaptchaEnterpriseProvider` con token de depuración en `localhost`. Criterio: login persistente tras reiniciar la app y una llamada a `sincronizarSesion` aceptada con App Check en ambos. Si falla, alternativa: `@react-native-firebase/*` completo en nativo y SDK JS en web, detrás de la misma interfaz `src/data/`. Anotar la decisión y el porqué en `docs/entornos.md`.
- [ ] **Step 2: Tests que fallan** — `aErrorApp`: `auth/user-disabled` → `cuenta-desactivada` con el mensaje global; `auth/invalid-credential` y `auth/wrong-password` → `credenciales` (`Email o contraseña incorrectos`); `auth/email-already-in-use` → `email-en-uso`; `auth/network-request-failed` y `functions/unavailable` → `sin-red`; `functions/failed-precondition` con mensaje → `precondicion` con el mensaje del servidor; `functions/unauthenticated` por App Check → `app-check`; cualquier otro → `desconocido`. `cuenta.registrar` con dobles: si `sendEmailVerification` falla igual llama a `completarRegistro`; `recuperarContrasena` devuelve el mensaje neutro también cuando Firebase lanza `auth/user-not-found`.
- [ ] **Step 3:** Run `npm test -w apps/mobile` → FAIL.
- [ ] **Step 4:** Implementar `env.ts` (elige config por `APP_ENV`; tokens de depuración desde `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` en `.env.local`), `firebase.ts` (inicializa App Check antes de Firestore/Functions) y `cuenta.ts` según la decisión del spike. Firebase se inyecta para poder probar con dobles.
- [ ] **Step 5: Verificar** — tests PASS; desde la app en web local un `login` con cuenta creada a mano en dev funciona y no aparece nada en el proyecto de producción.
- [ ] **Step 6: Commit** — `feat(mobile): configuración por entorno, App Check y capa de datos de cuenta`

---

### Task 9: Lógica de sesión compartida (`derivarSesion`)

**Files:**
- Create: `packages/domain/src/sesion.ts`, `packages/domain/test/sesion.test.ts`
- Modify: `packages/domain/src/index.ts`; `src/lib/sesion.js` y `src/lib/verificacion.js` pasan a reexportar del paquete (sus pruebas existentes siguen pasando)

**Interfaces:**
- Produces (en `@agilelabs/domain`):
  - `asegurarClaims(user, callSincronizar)` y `asegurarVerificacion(user)` movidas sin cambios de comportamiento, tipadas con interfaces mínimas (`{ getIdTokenResult(force?): Promise<{claims}>; reload(); emailVerified; getIdToken(force?) }`).
  - `derivarSesion(d: DatosSesion, ahoraMs: number): EstadoSesion` donde `DatosSesion = { usuarioDoc: UsuarioDoc | null; claims: { orgId?: string; superAdmin?: boolean }; org: { suscripcion?: … } | null; emailVerificado: boolean }` y
    `EstadoSesion = { tipo: 'registroIncompleto' } | { tipo: 'suspendida'; mensaje: 'Cuenta suspendida. Contacta al administrador.' } | { tipo: 'legalesPendientes' } | { tipo: 'sinVerificar' } | { tipo: 'lista'; nombre: string; esSuperAdmin: boolean; suscripcion: EstadoSuscripcion | null; soloLectura: boolean }`
  - Orden (igual que `cargarSesion` de la web): sin doc o sin `orgId` y no super_admin → `registroIncompleto`; org con `estadoEfectivo` `suspendida` → `suspendida`; `!legalesVigentes(usuarioDoc)` (no super_admin) → `legalesPendientes`; no verificado (no super_admin) → `sinVerificar`; si no → `lista`.

- [ ] **Step 1: Tests que fallan** — un caso por rama del orden anterior, más: super_admin sin `orgId` → `lista` con `esSuperAdmin: true`; org `vencida` → `lista` con `soloLectura: true`; legales con versión anterior → `legalesPendientes` aunque el email esté verificado; `nombre` cae al email si falta `nombre`.
- [ ] **Step 2:** Run `npm test -w @agilelabs/domain` → FAIL.
- [ ] **Step 3:** Implementar y mover `asegurarClaims`/`asegurarVerificacion`.
- [ ] **Step 4:** Run `npm test -w @agilelabs/domain && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(domain): derivarSesion y helpers de sesión compartidos`

---

### Task 10: Pantallas del flujo de cuenta y navegación protegida

**Files:**
- Create: `apps/mobile/src/features/cuenta/SesionProvider.tsx` (`useSesion()`), pantallas en `apps/mobile/src/features/cuenta/pantallas/{Login,Registro,Recuperar,Verificacion,CompletarRegistro,AceptarLegales}.tsx`, rutas `apps/mobile/app/(auth)/{login,registro,recuperar}.tsx`, `app/(cuenta)/{verificacion,completar-registro,legales}.tsx`, `app/(app)/_layout.tsx`, `test/cuenta/*.test.tsx`
- Modify: `apps/mobile/app/_layout.tsx` (redirección según estado), borrar `app/index.tsx` temporal

**Interfaces:**
- Consumes: `src/data/cuenta.ts` (Tarea 8), `derivarSesion`/`EstadoSesion` (Tarea 9), componentes de `src/ui` (Tarea 7).
- Produces: `useSesion(): { estado: 'cargando' | 'anonimo' | 'error' | EstadoSesion['tipo']; datos?: Extract<EstadoSesion,{tipo:'lista'}>; error?: ErrorApp; reintentar(): void; refrescar(): Promise<void> }`. Rutas: `anonimo`→`(auth)/login`; `registroIncompleto`→`completar-registro`; `legalesPendientes`→`legales`; `sinVerificar`→`verificacion`; `lista`→`(app)`; `suspendida` → cierra sesión y muestra el mensaje en login; `error` → pantalla con mensaje y "Reintentar".

- [ ] **Step 1: Tests que fallan** (RNTL, con `src/data` doble):
  - Login: credenciales malas → `Email o contraseña incorrectos`; `cuenta-desactivada` → mensaje global con `EMAIL_SOPORTE`; botón con `cargando` mientras espera.
  - Registro: contraseña de 11 caracteres → error de validación sin llamar a `registrar`; sin marcar términos y privacidad no se puede enviar; links a términos y privacidad presentes.
  - Recuperar: muestra el mensaje neutro.
  - Verificación: "Ya verifiqué" llama `refrescar()` y, si el doble devuelve verificado, navega a `(app)`; "Reenviar" llama `reenviarVerificacion` y muestra confirmación.
  - Registro interrumpido: `observarUsuario` emite usuario y `leerSesion` sin `orgId` → pantalla Completar registro con nombre sugerido (displayName o parte local del email).
  - Legales: versión vieja → pantalla Aceptar; aceptar llama `aceptarLegales` y luego `refrescar`.
  - Error de red en `leerSesion` → pantalla de error con "Reintentar" que vuelve a llamar.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar `SesionProvider` (escucha `observarUsuario`, llama `leerSesion` + `derivarSesion`) y las pantallas con los componentes base; la redirección vive solo en `app/_layout.tsx`.
- [ ] **Step 4: Verificar** — tests PASS; en web local contra dev: registrarse con un email real, recibir el correo, verificar, "Ya verifiqué" → entra; cerrar y reabrir la pestaña mantiene la sesión.
- [ ] **Step 5: Commit** — `feat(mobile): flujo de cuenta (login, registro, verificación, legales)`

---

### Task 11: Inicio, Ajustes y eliminar cuenta

**Files:**
- Create: `apps/mobile/app/(app)/{index,ajustes}.tsx`, `apps/mobile/src/features/inicio/InicioVacio.tsx`, `apps/mobile/src/features/cuenta/pantallas/{Ajustes,EliminarCuenta}.tsx`, `test/cuenta/{ajustes,eliminar}.test.tsx`

**Interfaces:**
- Consumes: `useSesion`, `useTema`, `cuenta.solicitarEliminacion`, `cuenta.cerrarSesion`, `EMAIL_SOPORTE`, `DIAS_GRACIA`.

- [ ] **Step 1: Tests que fallan:**
  - Inicio muestra `Tus equipos` y un texto de que pronto podrá crear equipos desde la app; enlace a Ajustes.
  - Ajustes: selector de tema (claro/oscuro/sistema) cambia `useTema().modo`; "Cerrar sesión" llama `cerrarSesion`.
  - Eliminar cuenta: lista lo que se borra (mismos ítems que `EliminarCuentaView.vue`), texto con `DIAS_GRACIA` días y `EMAIL_SOPORTE`; el botón está deshabilitado hasta escribir la contraseña y `ELIMINAR`; contraseña mala → `Contraseña incorrecta` (sin llamar a `solicitarEliminacion`); éxito → sesión cerrada y en login el aviso `Tu cuenta se borrará en 30 días. Para recuperarla escribe a ${EMAIL_SOPORTE}.`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4: Verificar** — tests PASS; en web local contra dev: eliminar la cuenta de prueba, ver el aviso, intentar entrar → mensaje de cuenta desactivada; en Firestore dev la organización queda con `eliminacion` y nada aparece en prod.
- [ ] **Step 5: Commit** — `feat(mobile): inicio vacío, ajustes y eliminación de cuenta`

---

### Task 12: EAS, build Android de desarrollo y verificación final  ⛔ punto de control del usuario

**Files:**
- Create: `apps/mobile/eas.json`, `apps/mobile/README.md`
- Modify: `docs/entornos.md`, `DEUDA_TECNICA.md` (pendientes que quedan para 4.5: App Check real, identificador definitivo, iOS)

- [ ] **Step 1 ⛔ USUARIO:** crea su cuenta gratuita de Expo y ejecuta `! npx eas login` en esta sesión.
- [ ] **Step 2:** `eas.json` con perfiles `development` (dev client, `APP_ENV=development`, APK interno), `preview` (APK interno, development) y `production` (`APP_ENV=production`, sin distribuir). `npx eas init` vincula el proyecto (con OK).
- [ ] **Step 3:** `npx eas build -p android --profile development`; registrar el token de depuración del dispositivo en App Check dev.
- [ ] **Step 4: Verificar en el teléfono Android del usuario y en web local** (spec §8): registrarse en dev, verificar email, entrar, cambiar tema, recuperar contraseña, cerrar sesión, eliminar cuenta y ver el aviso. Comprobar en la consola de producción que no se creó ningún usuario ni documento nuevo. `npm run lint && npm run typecheck && npm run test:all && npm run build` en verde.
- [ ] **Step 5:** README de `apps/mobile`: correr en web, Android (dev build) e iOS (cuando haya cuenta), cambiar de entorno, dónde poner `.env.local`.
- [ ] **Step 6: Commit** — `chore(mobile): perfiles EAS, README y verificación de 4.1`
- [ ] **Step 7:** Abrir PR a `main` y **avisar al usuario de que mergear despliega a producción** (web y funciones cambian de origen del dominio, no de comportamiento).
