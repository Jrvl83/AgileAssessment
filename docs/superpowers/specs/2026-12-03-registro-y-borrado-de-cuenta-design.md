# Proyecto 2b — Registro propio, verificación, borrado de cuenta, consentimiento y límites de IA

Fecha: 2026-12-03 · Estado: borrador para aprobación · Parte del proyecto 2 (Base SaaS) de
`2026-12-02-roadmap-saas-mobile.md`. Sigue a `2026-12-02-organizaciones-y-cierre-publico-design.md`
(2a, en producción desde 2026-12-03).

## Intención

AssessmentAgile se venderá a coaches individuales que pagarán en las apps (proyecto 4). Antes de
las apps, el servidor necesita que un coach pueda **entrar solo** (sin que el super_admin le cree
la cuenta) y **salir solo** (borrar su cuenta y sus datos, requisito Apple 5.1.1(v)), con los
controles que exigen las tiendas y que evitan gasto descontrolado mientras no hay cobro:
consentimiento antes de enviar datos a IA de terceros (Apple 5.1.2(i)), tope de uso de IA,
verificación de email y aceptación de términos/privacidad.

Todo lo importante vive en el **servidor** (funciones y reglas), porque en el proyecto 4 la app
Expo reemplaza a la web y debe reutilizarlo sin cambios. En la web Vue se hacen **pantallas
mínimas y funcionales** con el sistema AgileLabs existente; no se rediseña nada (decisión del
usuario 2026-12-02: no rediseñar la web Vue).

## Decisiones del usuario (2026-12-03)

- **Estado del coach que se registra solo: `prueba` con vencimiento a 14 días.** Al vencer pasa
  solo a `vencida` (solo lectura, ya implementado en 2a vía `venceEn`).
- **Borrado de cuenta con periodo de gracia de 30 días**: al pedirlo la cuenta queda desactivada
  al instante (no entra, links "no disponible"); el borrado real ocurre a los 30 días; antes de eso
  se puede recuperar contactando al soporte.
- **Registro: el cliente crea la cuenta con el SDK de Firebase Auth y una función
  `completarRegistro` la completa** (enfoque A, abajo).
- Aceptados como propuestos (2026-12-03): solo email+contraseña (sin Google/Apple Sign-In hasta
  el proyecto 4, porque Apple 4.8 exige "Iniciar sesión con Apple" si hay login de terceros);
  verificación de email obligatoria antes de crear datos o usar IA; tope de IA por organización
  (10 análisis/mes en prueba, configurable); IA bloqueada hasta aceptar consentimiento; aceptación
  de términos/privacidad al registrarse guardando versión y fecha. Los textos legales los redacta
  el usuario; se publican borradores marcados como tales.

- **Email de soporte**: marcador `soporte@<pendiente>` en un único sitio de configuración
  compartida; rellenarlo es requisito bloqueante antes de publicar (2026-12-03).
- **El email de una cuenta en gracia de borrado queda ocupado los 30 días** (la cuenta Auth
  deshabilitada lo conserva para poder restaurarla); volver antes = pedir restauración por
  soporte. Aceptado 2026-12-03.

## Objetivos

1. Pantalla de registro (nombre, email, contraseña, casilla de términos/privacidad) y enlace
   "¿Olvidaste tu contraseña?" en el login (hoy no existe).
2. `completarRegistro`: crea perfil, organización en `prueba` (14 días), miembro dueño y claims;
   idempotente.
3. Verificación de email exigida en reglas y funciones para escribir datos y usar IA.
4. "Eliminar mi cuenta" en el panel: reautenticación, confirmación, desactivación inmediata,
   borrado real a los 30 días por tarea programada; super_admin puede restaurar antes.
5. Consentimiento de IA explícito y registrado; IA bloqueada sin él.
6. Tope mensual de análisis de IA por organización según estado/plan.
7. Páginas `/terminos` y `/privacidad` (borrador) y registro de la versión aceptada.

## No objetivos

- Cobro, IAP, validación de compras, conversión de `prueba` a `activa` pagando → proyecto 4.
- Login con Google/Apple, MFA → proyecto 4 o después.
- Invitar coaches a una organización, varios miembros, transferir propiedad → futuro.
- Redactar textos legales definitivos → el usuario.
- Recuperación de cuenta self-service durante la gracia (se hace vía soporte/super_admin).
- Rediseño visual.

## Anti-objetivos (sería un fracaso aunque "funcione")

- Que alguien sin email verificado cree equipos, envíe datos a la IA o genere gasto.
- Que un registro falso o automatizado pueda generar gasto de Claude ilimitado.
- Que el borrado deje datos del coach o de sus equipos (respuestas, comentarios, análisis,
  fichas, reportes) tras los 30 días, o que un link `/e/<token>` siga mostrando algo tras pedir
  el borrado.
- Que un clic equivocado borre datos al instante sin vía de recuperación.
- Que el cliente pueda fijarse a sí mismo estado `activa`, otro `venceEn`, otro tope de IA, o
  marcar un consentimiento/aceptación con fecha falsificada.
- Romper el acceso de los coaches existentes (creados por super_admin) al exigir verificación.

## Enfoques considerados (creación de cuenta)

- **A. Cliente crea la cuenta (SDK Auth) + callable `completarRegistro` (elegido).** Flujo
  estándar, idéntico en Expo, sin cambios de infraestructura. Riesgo: cuenta Auth sin organización
  si falla el segundo paso → el panel reintenta `completarRegistro` al iniciar sesión.
- B. Funciones de bloqueo de Auth (`beforeUserCreated`): crea la organización en el mismo paso,
  pero exige migrar a Identity Platform (cambia facturación de Auth) y no permite enviar la
  aceptación de términos con la cuenta; harían falta dos pasos igual. Descartado.
- C. Callable anónimo que crea la cuenta con contraseña: la contraseña pasa por el servidor y
  abre un punto de abuso adicional. Descartado.

## Diseño

### Modelo de datos (cambios sobre 2a)

```
usuarios/{uid}
  + aceptaciones: { terminos: { version, aceptadoEn }, privacidad: { version, aceptadoEn } }
  + registro: 'propio' | 'admin'          // cómo se creó la cuenta

organizaciones/{orgId}
  + limites: { iaMensual: number }         // opcional; si falta, se usa el default por estado
  + eliminacion: {                         // presente solo si se pidió el borrado
      solicitadaEn   timestamp
      borrarEn       timestamp             // solicitadaEn + 30 días
      solicitadaPor  uid
      estadoPrevio   { ...suscripcion }    // para restaurar tal cual
    }

workspaces_privado/{orgId}   (o un doc nuevo solo-servidor; ver "Consentimiento IA")
limites/ia_{orgId}_{YYYYMM}  { n, desde }  // contador mensual, solo Admin SDK

legal/{tipo}   { versionVigente, actualizadoEn }   // tipo = terminos | privacidad; lectura pública
```

`organizaciones` sigue siendo escrita solo por el servidor. `usuarios.aceptaciones` y `registro`
solo los escribe el servidor (las reglas de `usuarios` no deben permitir al cliente tocarlos).

### Registro

1. Pantalla "Crear cuenta" accesible desde el login (`admin.html`, componente nuevo junto a
   `AdminLogin.vue`): nombre, email, contraseña (mín. 8 caracteres), casilla obligatoria "Acepto
   los términos y la política de privacidad" con enlaces.
2. Cliente: `createUserWithEmailAndPassword` → `sendEmailVerification` → callable
   `completarRegistro({ nombre, versionTerminos, versionPrivacidad })`.
3. `completarRegistro` (autenticado, `enforceAppCheck: true` como `enviarRespuesta`):
   - Si `usuarios/{uid}` ya tiene `orgId` válido → no crea nada, devuelve los claims (idempotente).
   - Valida `nombre` (1–80 caracteres, sin control) y que las versiones coincidan con
     `legal/*.versionVigente`; si no, `failed-precondition` ("los términos cambiaron, recarga").
   - Crea `usuarios/{uid}` (`role: 'admin'`, `activo: true`, `registro: 'propio'`,
     `aceptaciones` con `serverTimestamp`), organización con id aleatorio vía `crearOrganizacion`
     con `estado: 'prueba'`, `venceEn = ahora + 14 días`, `por: 'sistema'`, y claims
     `{ orgId, rol: 'dueno' }`. **Perfil, organización y miembro se escriben en un único batch**
     (no puede quedar `usuarios` sin `orgId`). Escribe audit `cuenta.registrada`.
   - No toma email ni uid de los parámetros: salen de `context.auth`.
4. Tras la llamada, el cliente fuerza `getIdToken(true)` y entra al panel.
5. **Reintento**: en `initAuth`, si `usuarios/{uid}` no existe **o no tiene `orgId` y no es
   super_admin** (hoy cierra sesión con "No se encontró tu cuenta" o con el `failed-precondition`
   de `sincronizarSesion`), el panel muestra la casilla de términos y llama a
   `completarRegistro` en lugar de expulsar. Los coaches creados por super_admin siempre tienen
   `usuarios` con `orgId`, así que no les afecta.
6. Email ya registrado: mensaje genérico de Firebase ("ya existe una cuenta con ese email; inicia
   sesión o recupera tu contraseña"). Login con cuenta deshabilitada (`auth/user-disabled`, tanto
   suspendida como en gracia de borrado): **un único mensaje genérico** "Esta cuenta está
   desactivada. Escríbenos a <soporte> si crees que es un error o quieres recuperarla"
   *(decisión del autor: no se crea un endpoint público que revele el estado de un email; evita
   enumeración, ASVS V11)*. Hoy `login()` muestra "Email o contraseña incorrectos" para todo
   error: se distingue solo `auth/user-disabled`.
7. Abuso: Firebase Auth limita altas por IP; `completarRegistro` exige App Check; la IA y la
   creación de datos exigen email verificado. *(Decisión del autor)* No se añade CAPTCHA propio.

### Verificación de email

- Reglas: las funciones auxiliares de escritura de 2a (`escribeOrg`, escrituras de
  `workspaces`, `workspaces_privado`, `configuraciones`, `reportes`, `planes` por miembro) añaden
  `request.auth.token.email_verified == true` (super_admin exento). Lectura no lo exige: un coach
  sin verificar entra, ve el panel vacío y un aviso.
- Funciones: `contextoOrg(..., { escribir: true })` exige `email_verified` (super_admin exento);
  cubre IA, publicar, etc.
- Panel: banner "Verifica tu email para empezar" con botón "Reenviar correo" y "Ya lo verifiqué"
  (hace `user.reload()` + `getIdToken(true)`).
- **Coaches existentes**: un callable de migración solo para super_admin fija
  `registro: 'admin'` en las cuentas con `usuarios.registro` ausente y marca `emailVerified:
  true` **solo en las que ya iniciaron sesión alguna vez** (`metadata.lastSignInTime` presente:
  pusieron contraseña desde el correo de restablecimiento, luego demostraron el email). Los
  invitados que nunca entraron quedan sin verificar y verificarán como cualquier registro.
  `createWorkspaceAdmin` sigue creando sin verificar y fija `registro: 'admin'`; el correo de
  restablecimiento que ya se envía **no** verifica por sí solo, así que el invitado verá el banner
  de verificación la primera vez *(decisión del autor; alternativa: marcar verificado al primer
  login de una cuenta `registro: 'admin'`, si el usuario lo prefiere)*.
- Los tokens existentes no reflejan `emailVerified` hasta refrescarse (hasta 1 h): al iniciar
  sesión el panel hace `user.reload()` y, si `user.emailVerified` es true pero el token dice
  false, `getIdToken(true)`. La migración se ejecuta antes o justo después del despliegue de
  reglas; datos dummy, se acepta el breve bloqueo.

### Borrado de cuenta

**Pedirlo (coach):** Configuración → "Eliminar mi cuenta". Pantalla que explica qué se borra
(cuenta, organización, equipos, ciclos, respuestas y comentarios, planes, análisis de IA, fichas
públicas, reportes compartidos, configuración), que los links de equipo dejan de funcionar al
instante y que hay 30 días para recuperarla escribiendo a soporte. Pide la contraseña
(`reauthenticateWithCredential`) y escribir `ELIMINAR`. Llama a `solicitarEliminacion()`.

**`solicitarEliminacion`** (autenticado, dueño de la org; super_admin no puede usarlo sobre sí):
- Exige `auth_time` del token de hace ≤ 5 min (reautenticación reciente).
- Disponible en cualquier estado salvo `suspendida`: un coach `vencido` **o sin email
  verificado** también puede borrar (Apple 5.1.1(v)). Por eso **no** usa
  `contextoOrg({ escribir: true })`: guardia propia (autenticado, claim `orgId`, miembro
  `dueno`, org no suspendida, `auth_time` reciente) con tests propios.
- En transacción: guarda `eliminacion = { solicitadaEn, borrarEn: +30 días, solicitadaPor,
  estadoPrevio: suscripcion actual }` y pone `suscripcion.estado = 'suspendida'`
  (`actualizadoPor: uid`). Así reutiliza todo el bloqueo de 2a: reglas deniegan, funciones
  rechazan, `portales`/`reportes` muestran "no disponible", encuesta no disponible.
- Luego `sincronizarAccesoMiembros(..., true)` (deshabilita y revoca sesiones). Audit
  `cuenta.eliminacion_solicitada`. El cliente cierra sesión y muestra la fecha de borrado.

**Restaurar (super_admin):** en el panel de organizaciones de 2a, las orgs con `eliminacion`
muestran "Eliminación programada para <fecha>" y botón "Restaurar". Callable `restaurarCuenta
({ orgId })`: repone `suscripcion = estadoPrevio` (si era `prueba` y `venceEn` ya pasó, queda
`vencida` por cálculo, sin tocar), borra `eliminacion`, rehabilita miembros, audit.
`cambiarEstadoSuscripcion` **y `deleteWorkspaceAdmin`** rechazan orgs con `eliminacion`
pendiente ("usa Restaurar" / "ya está programada para borrado") para que no queden estados
inconsistentes ni datos que la purga ya no encuentre.

**Borrado real:** función programada diaria `purgarCuentasEliminadas` (`pubsub.schedule`, zona
America/Lima *(decisión del autor; ajustar si el usuario está en otra)*). Para cada org con
`eliminacion.borrarEn <= ahora`:
- Borra por `orgId`: `equipos`, `ciclos`, `respuestas`, `planes`, `analisis_ia`, `reportes`,
  `portales`, y las entradas de `portalIndex` de esas fichas; por id = orgId: `workspaces`,
  `workspaces_privado`, `configuraciones`; contadores `limites/ia_{orgId}_*` y `limites/ficha_*`
  de sus fichas; subcolección `miembros`; la organización; `usuarios/{uid}` de cada miembro; las
  cuentas Auth (`deleteUser`, ignorando `user-not-found`). Archivos en Storage del logo si los
  hubiera (el builder confirma si el proyecto usa Storage; `firebase.json` no lo declara).
- **Orden y triggers**: borrar `ciclos`, `planes`, `workspaces` o `configuraciones` dispara
  `onCicloWrite`/`onPlanWrite`/`onWorkspaceWrite`/`onConfiguracionWrite`, que llaman a
  `ensurePortal` y recrearían `portales`/`portalIndex`. Por eso: (1) **todos los triggers que
  mantienen fichas salen sin hacer nada si la org tiene `eliminacion`** (o no existe), y (2) la
  purga borra primero `equipos` (su trigger quita las fichas), después el resto, y al final
  barre `portales`/`portalIndex` por `orgId` por si quedó algo.
- Borrado en lotes (BulkWriter / lotes de 400), **idempotente y reanudable**: si se corta, la
  siguiente ejecución continúa porque la org solo se borra al final.
- Audit `cuenta.eliminada` con orgId y número de documentos borrados, **sin** email ni nombre.
  Los audit anteriores de esa org se conservan (registro de seguridad); *(decisión del autor)* se
  sustituye su email por `"[eliminado]"` en los audit que lo contengan.
- Documentos sin `orgId` (huérfanos antiguos) no se tocan.

### Consentimiento de IA

- Al activar "Análisis con IA" en Configuración (hoy escribe `workspaces.aiEnabled` directo), se
  abre un diálogo: qué se envía (respuestas agregadas y comentarios de los equipos, contexto del
  coach), a quién (Anthropic, proveedor del modelo Claude), para qué, y que no se usa para
  entrenar *(el usuario confirma este punto en la política de privacidad)*. Botones "Acepto y
  activar" / "Cancelar".
- Callable `activarIA({ activar, versionConsentimiento })`: al activar guarda
  `iaConsentimiento = { version, aceptadoEn: serverTimestamp, uid }` en un documento que solo
  escribe el servidor *(decisión del autor: `organizaciones/{orgId}.iaConsentimiento`)* y pone
  `workspaces.aiEnabled = true`; al desactivar pone `aiEnabled = false` (el consentimiento queda
  registrado). La regla de `workspaces` mantiene `aiEnabled` en la lista `hasOnly` (el documento
  ya lo contiene) pero exige que **no cambie** desde el cliente
  (`request.resource.data.get('aiEnabled', null) == resource.data.get('aiEnabled', null)`, con
  el caso `resource == null`); `saveAiEnabled` (`assets/admin-api.js`) pasa a llamar a
  `activarIA`.
- `analyzeTeamWithClaude` exige `aiEnabled` **y** `iaConsentimiento` con la versión vigente
  (`legal/consentimientoIA.versionVigente`). Si cambia la versión, el panel pide aceptar de nuevo.
- Coaches existentes con `aiEnabled: true`: verán el diálogo la próxima vez que pidan un análisis
  (falta consentimiento → `failed-precondition` con mensaje que lleva al diálogo).

### Límite de IA

- Default por estado *(decisión del autor, configurable)*: `prueba` 10 análisis/mes;
  `activa` 100/mes; `organizaciones.limites.iaMensual` (lo fija el super_admin) lo sobrescribe.
  Super_admin sin tope.
- Contador `limites/ia_{orgId}_{YYYYMM}` (mes en UTC), incrementado en transacción **solo cuando
  se llama de verdad a Claude** (los aciertos de caché no cuentan), antes de la llamada; si la
  llamada falla, se devuelve el cupo.
- Al superar: `resource-exhausted` "Alcanzaste el límite de N análisis este mes". El panel
  muestra "Análisis usados: x de N este mes" junto al botón (lectura vía callable o campo
  devuelto por `analyzeTeamWithClaude`; *el builder elige*).

### Términos y privacidad

- Páginas estáticas `/terminos` y `/privacidad` (nuevas entradas en Vite o HTML simple en
  `public/`), con cabecera AgileLabs y aviso visible "BORRADOR — pendiente de texto legal".
  Incluyen: responsable, datos tratados, proveedores (Firebase/Google, Anthropic), plazo de
  borrado (30 días), contacto de soporte *(el usuario da el email de soporte)*.
- `legal/terminos`, `legal/privacidad`, `legal/consentimientoIA` con `versionVigente`
  (p. ej. `2026-12-03`); los crea un seed/migración. Cambiar la versión fuerza re-aceptación en
  el siguiente login *(decisión del autor: solo para términos/privacidad se muestra un diálogo
  bloqueante al entrar; no se implementa ahora el flujo de re-aceptación más allá de ese diálogo
  y una callable `aceptarLegales`)*.

### Panel super_admin

- Lista de organizaciones (2a) muestra: origen del registro, fin de prueba, eliminación
  programada, uso de IA del mes. Botón "Restaurar" y campo para `limites.iaMensual`.

## Restricciones

- Firebase (Auth, Firestore, Functions v1 API de `firebase-functions` v7, Hosting), Vue 3 + Vite;
  firebase-tools 15 para emuladores (ver deuda técnica).
- Merge a `main` = despliegue automático a producción (avisar antes de mergear).
- Tests: Vitest para funciones y reglas (`vitest.rules.config.mjs`); mantener los 581 tests y
  157 reglas verdes; nuevos tests para cada callable, reglas de `email_verified`, purga
  (incluye reanudación) y límite de IA.
- Revisión de seguridad final contra OWASP ASVS L2 (V2 autenticación, V3 sesión, V8 protección
  de datos/borrado, V11 lógica anti-abuso).
- App Check sigue en monitoreo salvo en `enviarRespuesta` y `completarRegistro`.

## Lo que queda al builder

- Estructura exacta de componentes Vue y rutas de las pantallas nuevas.
- Forma de exponer el uso de IA al panel.
- Orden de tareas y división en PRs (se sugiere: legales+registro → verificación+migración →
  consentimiento+límite IA → borrado+purga+restaurar).
- Textos de la interfaz (en español, tono del panel actual).

## Cambios durante la implementación (2026-12-03)

- **Versiones legales en `legal-config.cjs`**, no en una colección `legal/`: cambiar una versión
  es cambiar el archivo y desplegar.
- **Aceptaciones:** se guardan como `usuarios.aceptaciones.{terminos,privacidad}.{version, en}`
  (campo `en`, no `aceptadoEn`); esta forma ya está en producción y no se renombra.
  `aceptarLegales` solo actualiza un usuario existente con organización (o super_admin); nunca
  crea el documento.
- **`eliminacion.borrarEn` y `eliminacion.solicitadaEn` van en milisegundos** (número), no
  Timestamp.
- **`eliminacion.purga`:** al empezar la purga se guarda una foto (`teamIds`, `tokens` de fichas,
  `cicloIds`) para que una ejecución reanudada no pierda nada.
- **Restaurar se bloquea si la purga empezó** (`borrarEn` vencido o `eliminacion.purga`
  presente); si la org ya está restaurada, reintentar solo re-sincroniza los accesos.
- **La auditoría anonimiza email y nombre** de las cuentas purgadas.
- **Tope de IA:** el análisis solo se devuelve si la llamada a Claude lanza (no hubo respuesta).
  Si Claude respondió, el cupo queda consumido aunque la respuesta no se pueda leer.
- **Migración de verificación vía consola:** `window.migrarVerificacion()` en el panel del
  super_admin. Solo verifica coaches previos a 2b (role `admin`, `orgId` válido, sin
  `aceptaciones` ni `registro`). Un coach previo que ya aceptó los términos (el diálogo está en
  producción desde el PR de registro) se salta y verifica su email con el banner.
- **Super_admin exento de verificación en reglas:** `verificado()` incluye `isSuperAdmin()`.
