# Proyecto 4.1 — Base de las apps Expo

Fecha: 2026-12-09 · Estado: borrador para aprobación

## Contexto: el proyecto 4 completo

El proyecto 4 del roadmap (`2026-12-02-roadmap-saas-mobile.md`) construye las apps iOS, Android y
web con Expo/React Native + TypeScript, que reemplazarán a la web Vue. Se dividió (decisión del
usuario, 2026-12-09) en cinco subproyectos, cada uno con su propio diseño y aprobación:

1. **4.1 Base** (este documento).
2. **4.2 Ciclo del coach**: equipos, ciclo y QR, resultados con radar, análisis IA, facilitar
   sesión, plan de acción, publicar al equipo.
3. **4.3 Formulario público** en Expo web con links que abren la app si está instalada.
4. **4.4 Suscripción in-app (IAP) y notificaciones push.**
5. **4.5 Publicación en tiendas** (cuentas, legales definitivos, email de soporte, fichas, pruebas).

**Primera versión en tiendas** = lo que un coach nuevo necesita en su primera semana: registrarse,
crear equipo, mandar QR, ver resultados e IA, facilitar la sesión, armar el plan y publicarlo.
**Fuera de la primera versión** (confirmado): evolución entre ciclos, varios coaches por
organización y gestión de usuarios, personalizar la configuración del cuestionario, exportes
PDF/PPT/Excel, webhooks, portal del equipo dentro de la app. La web Vue sigue en producción
mientras tanto (el usuario y el coach existente la usan).

## Intención

Dejar el terreno sobre el que se construyen 4.2–4.5: un repositorio organizado en paquetes, la
lógica de dominio escrita una sola vez en TypeScript, una app Expo que corre en iOS, Android y web,
el flujo de cuenta completo y un entorno de desarrollo separado de producción. El usuario pidió
explícitamente **buenas prácticas, mantenibilidad y escalabilidad a largo plazo**; eso manda sobre
la velocidad.

## Objetivos

- Repositorio con *npm workspaces*: `apps/mobile`, `packages/domain`, `packages/tokens`.
- `packages/domain` en TypeScript estricto, fuente única del cuestionario, puntaje y constantes
  legales/plazos. La web Vue, las Cloud Functions y la app lo consumen. Desaparecen las copias.
- `packages/tokens`: los tokens AgileLabs que hoy están en `shared/`, consumibles por web y app.
- App Expo (TypeScript estricto) que arranca en iOS, Android y web con navegación, tema claro/oscuro,
  fuentes AgileLabs y una capa de acceso a datos sobre Firebase.
- Flujo de cuenta completo en la app: login, registro, verificación de email, recuperar
  contraseña, aceptar legales pendientes, cerrar sesión, eliminar cuenta y restaurar durante la
  gracia. Pantalla de inicio "Tus equipos" vacía como punto de llegada.
- Proyecto Firebase de **desarrollo** separado del de producción, con reglas y funciones
  desplegadas, y la app apuntando a él salvo en builds de producción.
- CI en cada PR: chequeo de tipos, lint y pruebas de todos los paquetes, además de lo actual.

## No-objetivos

- Pantallas de equipos, ciclos, resultados, IA, facilitar, plan (4.2).
- Formulario público y deep links / universal links (4.3).
- IAP, push (4.4). Cuentas de tienda, fichas, legales definitivos (4.5).
- Login con Google/Apple (si se añade Google, Apple exige "Entrar con Apple"; se evalúa en 4.5).
- Retirar o rediseñar la web Vue. Solo cambia de dónde importa la lógica y los tokens.
- Cambiar el backend: los callables y reglas existentes se reutilizan tal cual.
- Varios idiomas: la app es solo en español, como hoy.

## Anti-objetivos (fracaso aunque funcione)

- Romper la web o las funciones en producción, o el despliegue automático a `main`.
- Que el puntaje dé un resultado distinto al actual para las mismas respuestas.
- Lógica de dominio o tokens duplicados entre paquetes, o scripts de copia nuevos de código fuente.
- Pantallas que importan Firebase directamente (todo pasa por la capa de datos).
- Datos, cuentas o pruebas de desarrollo escritos en el proyecto de producción.
- Pruebas existentes cuyos asserts se cambian para que pasen tras la migración.

## Restricciones

- El usuario trabaja en **Windows sin Mac**: builds iOS solo en la nube (EAS).
- Firebase se mantiene (Firestore, Auth, Functions, App Check). Funciones en Node 22, CommonJS,
  `firebase-functions` v7; el despliegue sube la carpeta `functions/` y el servidor instala sus
  dependencias por su cuenta (no ve los workspaces).
- Cada merge a `main` despliega la web y las funciones a producción (`.github/workflows`), con
  Workload Identity Federation (sin claves).
- La seguridad sigue OWASP ASVS L2 en servidor; en móvil, objetivo MASVS L1.
- Requisitos de tiendas del roadmap (4.2 diferenciación, 5.1.1(v) borrado in-app, 5.1.2(i)
  consentimiento IA) — el borrado in-app queda resuelto aquí.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Mismo repo con paquetes (npm workspaces)** — elegido por el usuario | Lógica una sola vez, cambios atómicos (lógica + pruebas + consumidores en un PR), un solo CI | Ajustar la instalación a workspaces y la configuración de Metro (bundler de Expo) para monorepo |
| B. Repo nuevo para la app, lógica como paquete publicado | Empieza limpio | Dos repos que sincronizar; cada cambio de puntaje = publicar versión y actualizar dos lados |
| C. Carpeta Expo sin paquetes, copias por script | Lo más rápido | Más copias de la lógica: la deuda que se quiere evitar |

## Estado actual relevante (para el constructor)

- **Lógica de dominio**: `assessment-config.js` (CommonJS con guardas para navegador: `SECTIONS`,
  `DIMS`, `HEALTH_QUESTIONS`, `getLevel`, …), `assessment-scoring.cjs` (funciones puras:
  `calcResults`, construcción del documento de respuesta) y `legal-config.cjs` (versiones de
  términos/privacidad/consentimiento IA, `EMAIL_SOPORTE` marcador, `DIAS_PRUEBA`, `DIAS_GRACIA`,
  tope IA, `legalesVigentes`). `scripts/copy-assessment-config.js` los copia a `functions/` en el
  *predeploy* y en CI. Vite los consume como CommonJS (`vite.config.mjs`, `commonjsOptions`).
  Consumidores: varios componentes Vue, `src/lib/assessment-scoring.js`, `functions/index.js`,
  `functions/lib/{respuesta,publicacion,migration}.js` y sus pruebas.
- **Tokens**: `shared/tokens.js` (fuente), `scripts/build-tokens.mjs` → `shared/tokens.css`.
  `shared/color.js` (contraste/mezcla, puro), `shared/brand.js` (marca; depende de `theme.js`, que
  usa `localStorage` y DOM), `shared/printCss.js`, `shared/base.css`.
- **Cuenta (web)**: `assets/admin-auth.js` — `login`, `registrar` (crea usuario, envía verificación),
  `completarRegistroPendiente` (callable `completarRegistro`), `recuperarContrasena`,
  `aceptarLegalesPendientes` (callable `aceptarLegales`), `cargarSesion` (asegura claims vía
  `sincronizarSesion`, `src/lib/sesion.js`), `src/lib/verificacion.js` (`asegurarVerificacion`).
  Borrado: callables `solicitarEliminacion` y `restaurarCuenta` (`EliminarCuentaView.vue`). Las
  reglas exigen email verificado para escribir (excepto super_admin). Spec de referencia:
  `2026-12-03-registro-y-borrado-de-cuenta-design.md`.
- **App Check**: web con reCAPTCHA Enterprise, en modo monitoreo (sin "Aplicar") en producción.
- **Pruebas**: Vitest (36 archivos en `tests/`), reglas con emulador (`npm run test:rules`), smokes
  con `firebase-tools@15` (`npm run smoke:*`). ESLint 8 con config de script, Prettier,
  `simple-git-hooks` + `lint-staged`.
- **Diseño**: marca AgileLabs (Space Grotesk + Inter, paleta y medidor de 4 segmentos) — spec
  `2026-12-02-sistema-diseno-agilelabs-design.md`, mocks
  https://claude.ai/artifact/WfTrCFGfMFjfdPk1LL3RRR

## Diseño

### 1. Estructura del repositorio
```
/                       raíz: web Vue (sin mover), firebase.json, reglas, CI
  apps/mobile/          app Expo (iOS, Android, web)
  packages/domain/      cuestionario, puntaje, constantes legales — TypeScript
  packages/tokens/      tokens AgileLabs + utilidades puras de color
  functions/            Cloud Functions (fuera de los workspaces; ver 2)
```
La raíz declara `"workspaces": ["apps/*", "packages/*"]`. La web Vue se queda en la raíz hasta su
retiro (mover-la no aporta y arriesga el despliegue).

### 2. `packages/domain`
- Port a TypeScript estricto de `assessment-config.js`, `assessment-scoring.cjs` y
  `legal-config.cjs`, con tipos exportados (respuestas, secciones, dimensiones, niveles,
  resultado de puntaje, documento de respuesta).
- **Comportamiento idéntico**: las pruebas actuales de puntaje/config/legales se mueven al paquete
  sin cambiar sus asserts; además, una prueba de equivalencia que compara la salida del puntaje
  nuevo con la del código viejo en un conjunto amplio de respuestas antes de borrar el viejo.
- Se compila a JavaScript (ESM para web/app y CommonJS para funciones).
- **Funciones**: el *predeploy* y el CI compilan el paquete y lo incluyen en `functions/` como
  dependencia local empaquetada (p. ej. `npm pack` → `file:` en `functions/package.json`, o salida
  compilada dentro de `functions/`). Lo que importa: el código fuente vive solo en
  `packages/domain`; lo que llega a `functions/` es artefacto de build, ignorado por git.
  `scripts/copy-assessment-config.js` desaparece.
- **Web Vue**: importa `@agilelabs/domain` (nombre a elección del constructor) en lugar de los
  archivos de la raíz. Los archivos viejos se borran al final.

### 3. `packages/tokens`
- Se mueve `shared/tokens.js` (pasado a TS) y `shared/color.js` (puro). La generación de
  `tokens.css` para la web sigue existiendo, leyendo del paquete.
- Lo que depende del DOM (`theme.js`, `printCss.js`, `base.css`, la parte de `brand.js` que usa el
  tema) se queda en la web; lo puro de `brand.js` (nombre de marca, etc.) puede ir al paquete.
- La app construye su tema (claro/oscuro) desde el mismo paquete.

### 4. App Expo (`apps/mobile`)
- Expo SDK estable más reciente, TypeScript estricto, **Expo Router** (rutas por archivos; sirve
  igual en web y facilita los deep links de 4.3).
- **Organización por funcionalidad**: `src/features/cuenta/…` (pantallas, hooks, lógica de la
  función), `src/data/` (capa de datos), `src/ui/` (componentes base con tokens), `src/config/`
  (entornos). En 4.2 se suman `features/equipos`, etc.
- **Capa de datos** (`src/data/`): única parte que importa Firebase. Expone funciones tipadas
  (`cuenta.login`, `cuenta.registrar`, `cuenta.solicitarEliminacion`, …) que traducen errores de
  Firebase a mensajes en español. Regla de lint que prohíbe importar `firebase` fuera de
  `src/data/` y `src/config/`.
- **Estado del servidor** con una librería de caché de consultas (p. ej. TanStack Query); estado de
  sesión en un proveedor de contexto. Sin store global salvo necesidad demostrada.
- **Sesión persistente** en el dispositivo (Auth con almacenamiento nativo); tokens/secretos solo
  en almacenamiento seguro si alguna vez se guardan fuera de Auth.
- **Tema**: claro/oscuro/sistema, fuentes Space Grotesk + Inter cargadas en la app, componentes
  base (botón, campo, tarjeta, aviso, pantalla) construidos solo con tokens — ningún hex suelto.
- **Accesibilidad**: etiquetas en controles, tamaños táctiles mínimos, contraste de tokens ya
  validado.

### 5. Flujo de cuenta (pantallas)
Replica el comportamiento de la web y reutiliza los callables existentes:
- **Login** y **recuperar contraseña**.
- **Registro** (nombre, email, contraseña, aceptación de términos y privacidad con links) →
  crea el usuario, envía verificación, llama a `completarRegistro`. Contraseña mínima 12
  caracteres en la app (alinea con la política de servidor pendiente D14 M-3).
- **Verificación de email**: pantalla de espera con reenviar y "ya verifiqué" (usa la lógica de
  `asegurarVerificacion`). Sin verificar no se entra al inicio.
- **Aceptar legales pendientes** cuando cambian las versiones (usa `legalesVigentes` del dominio
  y el callable `aceptarLegales`).
- **Sincronización de claims** al iniciar sesión (equivalente a `asegurarClaims` /
  `sincronizarSesion`).
- **Ajustes**: tema, cerrar sesión, **eliminar cuenta** (reautenticación, explicación de los 30
  días de gracia, `solicitarEliminacion`). Tras pedirla, la cuenta queda deshabilitada (no puede
  entrar) y la app muestra: "tu cuenta se borra en 30 días; para recuperarla escribe a soporte"
  (con `EMAIL_SOPORTE`). **No hay restaurar en la app**: `restaurarCuenta` es solo de super_admin
  y se sigue usando desde la web, como decidió el 2b. Si el login falla porque la cuenta está
  deshabilitada, el mensaje dice lo mismo.
- **Inicio "Tus equipos"** vacío con mensaje de que llega pronto.
- La lógica que hoy está en `src/lib/sesion.js` y `verificacion.js` es pura y testeada; si no
  depende de Vue/DOM, puede moverse a un paquete compartido en vez de reescribirse.

### 6. Entornos
- **Nuevo proyecto Firebase de desarrollo** (plan Blaze; el usuario aprobó crearlo 2026-12-09).
  Se despliegan reglas, índices y funciones. Sin datos de producción. Para la IA, que no se usa en
  4.1, no hace falta clave de Anthropic aún.
- La app elige configuración por variable de entorno en `app.config.ts`
  (`development` | `production`); perfiles EAS `development`, `preview` (ambos → dev) y
  `production` (→ prod, no se distribuye hasta 4.5).
- **App Check**: `completarRegistro` y `enviarRespuesta` usan `enforceAppCheck: true`, así que
  la app necesita tokens válidos aunque la consola esté en monitoreo. En 4.1 basta con **tokens
  de depuración** registrados en el proyecto de desarrollo (decisión del usuario, 2026-12-09: aún
  no tiene cuentas de Apple Developer ni Play Console). La integración debe quedar lista para
  activar Play Integrity / App Attest sin rehacerla; la verificación real en dispositivo se hace
  cuando existan las cuentas (a más tardar en 4.5). El mecanismo lo elige el constructor.
- **Identificadores**: provisional `com.agilelabs.app` (iOS bundle ID y Android package), con
  sufijo `.dev` para builds que apuntan al proyecto de desarrollo si el constructor lo ve útil.
  El nombre AgileLabs no está verificado como marca/dominio; el identificador definitivo se fija
  antes de publicar en 4.5 (aprobado por el usuario, 2026-12-09). Centralizarlo en
  `app.config.ts` para que cambiarlo sea un solo lugar.
- **Expo web**: en 4.1 solo corre en local (con `localhost` como host de depuración de App
  Check); no se publica ni toca `firebase.json`/Hosting. Publicarla es parte de 4.3.
- **Quién crea qué** (acordado 2026-12-09): el implementador crea con la sesión gcloud/firebase
  del usuario el proyecto de desarrollo, sus apps Firebase, el pool/cuenta de servicio de
  Workload Identity para CI y los tokens de depuración, **pidiendo OK en cada paso**. El usuario
  vincula su cuenta de facturación existente al proyecto (con alerta de presupuesto sugerida de
  10 USD/mes) y crea su cuenta gratuita de Expo para EAS. El plan debe poner estos pasos del
  usuario como puntos de control explícitos antes de las tareas que dependen de ellos.
- **CI**: los PR despliegan reglas y funciones al proyecto de desarrollo; el merge a `main` sigue
  desplegando a producción como hoy (y también a desarrollo para mantenerlos iguales). Acceso sin
  claves (Workload Identity Federation) también para dev.

### 7. Calidad
- TypeScript `strict` en paquetes y app; `tsc --noEmit` en CI.
- ESLint con configuración TypeScript para `apps/` y `packages/`; la del código JS existente no
  se toca. Prettier común. `lint-staged` amplía sus patrones.
- **Pruebas**: dominio (Vitest, incluida la de equivalencia), capa de datos con dobles de
  Firebase, pantallas del flujo de cuenta con React Native Testing Library, reglas como hoy.
- CI: chequeo de tipos, lint y pruebas de todos los workspaces; las pruebas web actuales siguen
  pasando.
- README de `apps/mobile` con cómo correr la app en web, Android e iOS y cómo cambiar de entorno.

### 8. Cómo se verifica que 4.1 está terminado
- La web Vue y las funciones desplegadas siguen funcionando igual (smokes y pruebas actuales).
- En un teléfono Android (build de desarrollo EAS, instalada directo sin Play Store) y en web
  local: registrarse en el proyecto de desarrollo, verificar el email, entrar, cambiar el tema,
  recuperar contraseña, cerrar sesión, pedir eliminar la cuenta y ver el aviso de gracia (la
  restauración, si se prueba, la hace super_admin desde la web apuntando a dev o con la consola).
- **iOS queda fuera de la verificación de 4.1** (no hay cuenta de Apple Developer aún); el código
  no debe tener nada específico de Android que lo impida.
- Ningún documento nuevo aparece en el proyecto de producción durante esas pruebas.

## Lo que queda al constructor

- Versión de Expo SDK, librerías concretas (caché de consultas, formularios, validación,
  pruebas), siempre las estables y mantenidas.
- Cómo acceder a Firebase desde la app: SDK JS de Firebase, `@react-native-firebase` o una
  combinación, con estas condiciones: funciona en iOS, Android y web; App Check nativo real en
  móvil; sesión persistente; todo encapsulado en `src/data/`. Hacer una prueba rápida (spike)
  antes de decidir y anotar la decisión en el plan.
- Formato exacto con que `packages/domain` llega a `functions/`, siempre que la fuente sea única y
  el artefacto no se versione.
- Nombre del proyecto Firebase de desarrollo y de los paquetes.

## Llamadas del diseñador (para revisar)

- Sin restaurar en la app (el backend solo lo permite a super_admin y deshabilita al usuario).
- Expo web solo local en 4.1.
- Contraseña mínima de 12 en la app (la web pide 8; la política de servidor queda en D14).
- Expo Router, organización por funcionalidad, regla de lint que aísla Firebase en `src/data/`.
- PRs despliegan reglas y funciones a desarrollo; `main` despliega a producción y desarrollo.
- La web Vue no se mueve de la raíz.
