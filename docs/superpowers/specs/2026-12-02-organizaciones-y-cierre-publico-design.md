# Proyecto 2a — Organizaciones, suscripción y cierre de la exposición pública (D11)

Fecha: 2026-12-02 · Estado: borrador para aprobación · Parte del proyecto 2 (Base SaaS) de
`2026-12-02-roadmap-saas-mobile.md`.

## Intención

AssessmentAgile se va a vender primero a **coaches individuales**, que pagarán con el sistema de
pago de iOS/Android (proyecto 4). Para eso el servidor necesita, antes que las apps:

1. Un modelo de cuenta en el que **cada dato pertenece a una organización** (hoy "organización
   de uno" = un coach), con rol y **estado de suscripción** que el cliente no puede falsificar.
2. Que **nada del cliente sea legible sin login** salvo lo que se abre con un token secreto
   (ficha del equipo, reporte compartido). Hoy `equipos`, `ciclos`, `workspaces` y
   `configuraciones` son legibles por cualquiera (D11), y `respuestas` se crean directo en
   Firestore con validación parcial.

Estándar de seguridad objetivo: **OWASP ASVS nivel 2** (web/servidor). El proyecto cierra con
una revisión de seguridad contra esa lista.

## Decisiones del usuario (2026-12-02)

- Primer cliente: coaches individuales, pagando por App Store / Google Play.
- Facturación (cobro real) se mueve al **proyecto 4** (apps). Aquí solo se guarda el estado de la
  suscripción y se gestiona a mano.
- **Organización de uno** por ahora; datos preparados para varios coaches con roles después, sin
  remigrar. No se construyen invitaciones ni pantallas multi-coach.
- Modelo de organización: **`orgId` en todos los datos + organización y rol en la sesión (custom
  claims)** (opción B).
- Cierre de D11: **ampliar la ficha `portales/{token}`** y enviar respuestas por la función
  `enviarRespuesta` (opción A).
- Estados de suscripción y su efecto (tabla abajo), aceptados tal cual.

## Objetivos

- Colección `organizaciones` con plan/estado/vencimiento/origen; subcolección `miembros`.
- `orgId` en `equipos`, `ciclos`, `respuestas`, `planes`, `analisis_ia`, `reportes`,
  `portales`; reglas y consultas filtran por `orgId`.
- Efectos del estado de suscripción aplicados en reglas y funciones.
- Encuesta pública sin lecturas abiertas: todo sale de la ficha; envío validado en servidor.
- Panel de super_admin: ver y cambiar estado de suscripción de cada organización.
- Migración idempotente de los datos existentes (datos de prueba).
- Cerrar de paso: coaches suspendidos que aún leen datos; `workspaces` que acepta cualquier campo
  (incl. `webhookUrl`); webhooks `http://` que fallan en silencio (rechazar al guardar con
  mensaje).

## No objetivos

- Registro propio, verificación de email, borrado de cuenta, consentimiento IA, límites de IA
  por cuenta, términos/privacidad → **proyecto 2b**.
- Cobro real, validación de compras de tiendas, IAP → **proyecto 4**.
- Invitar coaches a una organización, roles distintos de "dueño", pantallas de gestión de
  miembros → futuro (el modelo lo soporta).
- Rediseño visual: se reutiliza el sistema AgileLabs existente.

## Anti-objetivos (sería un fracaso aunque "funcione")

- Que un usuario pueda cambiar su propio estado de suscripción, plan, `orgId` o rol.
- Que un coach vea o modifique cualquier dato de otra organización.
- Que quede alguna colección del cliente listable o legible sin login (excepto `get` por token
  de `portales` y `reportes`).
- Que un coach suspendido conserve acceso más allá de lo que tarde en caducar su sesión actual
  (ver "Suspensión").
- Que los links ya repartidos (`/e/<token>`, QR) dejen de funcionar por la migración.

## Enfoques considerados

**Representación de la organización**
- A. Usar el uid del coach como organización + un documento de cuenta. Barato, pero pasar a
  varios coaches obliga a remigrar todos los datos. Descartado.
- **B. `orgId` en todos los datos + claims `orgId`/`rol` (elegido).** Reglas sin lecturas extra
  para el aislamiento; varios coaches = añadir miembros. Coste: migración y tocar todas las
  consultas (aceptable: datos de prueba).
- C. Como B pero las reglas leen `miembros` en cada operación. Cambios instantáneos, pero más
  lecturas y latencia; no compensa con organizaciones de uno.

**Cierre de D11**
- **A. Ampliar `portales/{token}` + `enviarRespuesta` (elegido).** Reutiliza la ficha y los
  triggers que ya la mantienen.
- B. Todo por funciones (`cargarEncuesta` + `enviarRespuesta`). Igual de seguro, duplica lo que
  la ficha ya resuelve y añade latencia.

## Diseño

### Modelo de datos

```
organizaciones/{orgId}
  nombre            string
  plan              'basico'                     // único plan por ahora; límites futuros aquí
  suscripcion: {
    estado          'activa' | 'prueba' | 'vencida' | 'suspendida'
    origen          'manual' | 'apple' | 'google' // 'manual' = gestionada por super_admin
    venceEn         timestamp | null              // null = sin vencimiento
    actualizadoEn   timestamp
    actualizadoPor  uid | 'sistema'
  }
  creadoEn          timestamp

organizaciones/{orgId}/miembros/{uid}
  rol               'dueno'                       // único rol por ahora
  email, nombre
  creadoEn
```

- Solo el servidor (Admin SDK) escribe `organizaciones` y `miembros`. El dueño puede leer su
  organización y su membresía; super_admin lee todas.
- **orgId de los coaches existentes = su uid** (así `workspaces/{uid}`,
  `workspaces_privado/{uid}` y `configuraciones/{uid}` siguen válidos: pasan a entenderse como
  "por organización", con id = orgId). Organizaciones nuevas (2b) tendrán id aleatorio.
- `ownerId` se conserva en los documentos como "creado por" (auditoría y compatibilidad); deja
  de usarse para autorizar.
- `usuarios/{uid}` se mantiene como perfil (nombre, email, `role` para super_admin).

### Sesión (custom claims)

Claims puestos solo por funciones: `orgId`, `rol`, y `superAdmin: true` para el super_admin.

- Se fijan al crear el coach (`createWorkspaceAdmin`), en la migración y con una función
  `sincronizarSesion` (callable, autenticada) que recalcula los claims del llamador desde
  `miembros`/`usuarios`. El panel la llama al iniciar sesión si el token no trae `orgId`, y
  después fuerza `getIdToken(true)`.
- `isSuperAdmin()` en reglas pasa a leer el claim (deja de hacer `get` a `usuarios`).
- *(Decisión del autor)* El claim `superAdmin` se deriva **solo** de `usuarios/{uid}.role ==
  'super_admin'`, documento que solo escribe un super_admin o el servidor. `sincronizarSesion`
  puede ponerlo porque lo copia de ahí; nadie lo pide como parámetro. `migrarOrganizaciones`
  autoriza al llamador por `usuarios.role` (no por el claim), para poder ejecutarse tras el
  deploy aunque nadie tenga aún claims.
- *(Decisión del autor)* El super_admin **conserva** sus permisos actuales (leer, editar y borrar
  `equipos`, `ciclos`, `planes`, `respuestas` y demás de cualquier org) y **no** está sujeto a
  estados de suscripción. Si tiene datos propios, recibe una organización `activa`/`manual` como
  cualquier coach, pero sus permisos vienen del claim `superAdmin`.

### Estado de suscripción y su efecto

| Estado | Efecto |
|---|---|
| `activa` / `prueba` | Todo permitido. |
| `vencida` | Solo lectura: entra y ve datos, informes y planes; puede exportar. **No** crea ni edita equipos, ciclos, planes, configuración ni reportes compartidos; **no** usa IA; publicar/despublicar/regenerar bloqueado; la encuesta del equipo muestra "encuesta no disponible" y `enviarRespuesta` la rechaza. La ficha pública ya publicada (resultados/plan) sigue visible. El equipo no puede cambiar estado de planes por el portal. |
| `suspendida` | Sin acceso: no entra al panel, reglas deniegan todo, funciones rechazan; encuesta no disponible; la ficha pública (`portales`) **y los reportes compartidos (`reportes`)** muestran "no disponible". No se borra nada: al reactivar vuelven tal cual (decisión del usuario 2026-12-02). |

- **Fuente de verdad del estado:** el documento de la organización (no el claim), para que el
  cambio sea inmediato. Las reglas hacen `get(organizaciones/$(token.orgId))` — una lectura por
  petición (en consultas se evalúa una vez). Es la parte "C" del enfoque, solo para el estado:
  decisión del autor del diseño, porque un claim tardaría hasta 1 h en reflejar una suspensión.
- `prueba` con `venceEn` pasado se trata como `vencida` (reglas comparan con `request.time`;
  funciones igual). `activa` con `venceEn` pasado también (para el futuro de tiendas). Un job
  diario (scheduled function) normaliza el campo `estado` y reconstruye fichas afectadas, para
  que la encuesta muestre "no disponible" sin esperar a una escritura.
- **Suspensión:** además del estado, la función que suspende deshabilita al usuario en Auth y
  revoca sus refresh tokens; así no puede volver a iniciar sesión, y las reglas ya le niegan
  todo por el estado.
- Coaches existentes migran como `activa`, origen `manual`, `venceEn: null`.

### Reglas de Firestore (resumen)

Helpers: `orgId()` = claim; `orgOk()` = org existe y estado ∈ {activa, prueba} y no vencida;
`orgReadable()` = estado ≠ suspendida; `mismaOrg(d)` = `d.orgId == orgId()`.

| Colección | Lectura | Escritura |
|---|---|---|
| `organizaciones/{id}` (+`miembros`) | miembro de esa org, o super_admin | nadie (solo servidor) |
| `equipos`, `ciclos` | `mismaOrg && orgReadable`, o super_admin. **Sin lectura pública.** | create/update/delete: `mismaOrg && orgOk`; `orgId` inmutable y = claim |
| `respuestas` | `mismaOrg && orgReadable`, o super_admin | create: **nadie** (solo `enviarRespuesta`); update: nadie; delete: `mismaOrg && orgOk` o super_admin |
| `planes` | `mismaOrg && orgReadable`, o super_admin | dueño: `mismaOrg && orgOk`, `orgId` inmutable; equipo por portal: como hoy (solo `estado`/`updatedByTeam*`, token válido) **y** la org del plan en `orgOk` |
| `workspaces/{orgId}`, `configuraciones/{orgId}` | miembro de la org (ya **no** públicas) | `orgId() == id && orgOk`, con **lista cerrada de campos** (sin `webhookUrl`) |
| `workspaces_privado/{orgId}` | miembro | `orgId() == id && orgOk`, solo `webhookUrl` https (como hoy) |
| `reportes/{token}` | `get` público (token) **si la org del documento no está `suspendida`** (`get(organizaciones/$(resource.data.orgId))`, una lectura extra por visita); `list` `mismaOrg` | create `mismaOrg && orgOk`; delete `mismaOrg` o super_admin |
| `portales/{token}` | `get` público (token) **si la org no está `suspendida`** (misma comprobación); `list` `mismaOrg` | nadie |

Las páginas públicas (`AssessmentApp`/`EquipoApp`, `ReporteApp`) tratan el `permission-denied`
de ese `get` como "no disponible" (mismo mensaje que un token inválido, para no revelar el
motivo).
| `analisis_ia` | `mismaOrg && orgReadable`, o super_admin | nadie |
| `usuarios/{uid}` | el propio o super_admin | super_admin |
| `auditLog`, `portalIndex`, contadores de límite | super_admin / nadie | nadie |

### Encuesta pública (cierre de D11)

- La ficha `portales/{token}` incorpora en `encuesta` todo lo que el formulario lee hoy de
  `workspaces` y `configuraciones`: `briefingTexto`, `aiEnabled`, `teamHealthEnabled`,
  `guidanceText`, `questionOverrides`, `customQuestions`, y un indicador
  `disponible: boolean` con `motivo` (`sin-ciclo` | `equipo-inactivo` | `org-no-activa`).
  `colorAcento` se añade a `branding`. No se copian datos privados (webhook, email del coach).
- `onWorkspaceWrite` amplía su lista de campos vigilados; nuevo trigger `onConfiguracionWrite`
  y `onOrganizacionWrite` (cambio de estado) reconstruyen las fichas de la org.
- `AssessmentApp.vue` deja de leer `workspaces`, `configuraciones` y `equipos`.
- **Modo "link viejo sin equipo" (picker) se elimina:** muestra "Este enlace ya no es válido.
  Pide el link nuevo a tu coach." El link viejo **con** equipo sigue redirigiendo vía
  `resolverEnlaceEquipo` (no enumera: requiere conocer ambos ids). `resolverEnlaceEquipo` pasa a
  exigir que la org no esté suspendida.

### `enviarRespuesta` (callable, anónima, App Check)

Entrada: `token` de la ficha + respuesta (participante, rol, perfil del equipo, `answers`,
`comments`, `customAnswers`, `healthAnswers`, `completionSeconds`).

1. Resuelve la ficha por token → `teamId`, `orgId`, ciclo abierto. Rechaza si no disponible.
2. Valida forma igual que las reglas actuales **más**: cada valor de `answers` es entero 0–3 y
   su clave es una pregunta conocida (base + personalizadas de la org); límites de tamaño.
3. **Recalcula en servidor** `scoreTotalPct`, `nivel`, puntajes por dimensión y
   `teamHealthScore` con la lógica compartida (`assessment-config` + `assessment-scoring`); lo
   que mande el cliente para esos campos se ignora. `flaggedFast` también en servidor.
4. Límites: por IP y token (p. ej. 20 envíos/hora) y por ficha y ciclo (p. ej. 300 respuestas)
   con contadores en una colección solo-servidor. Superar el límite → error genérico
   `resource-exhausted`. Los números exactos los fija el constructor; deben quedar en constantes.
5. Escribe `respuestas` con Admin SDK, incluyendo `orgId`, `ownerId` (creador de la org),
   `equipoId`, `equipoNombre`, `cicloId`, `ciclo`, `fecha` del servidor.
6. Dispara el webhook si está configurado (como hoy lo hace el cliente vía `dispatchWebhook`,
   que deja de llamarse desde la encuesta anónima).
7. Errores con mensajes genéricos (no revelar existencia de equipos/orgs).

`enforceAppCheck: true` en `enviarRespuesta` desde el inicio (la encuesta ya envía token desde
el proyecto 1).

### Funciones existentes

- Todas las callables del coach (`publicarEquipo`, `despublicarEquipo`, `regenerarEnlaceEquipo`,
  `analyzeTeamWithClaude`, `dispatchWebhook`, …) autorizan por `orgId` del claim y exigen
  `orgOk` (las de solo lectura, `orgReadable`). `assertTeamOwner` → `assertTeamInOrg`.
- `createWorkspaceAdmin` crea también la organización (`activa`, `manual`), el miembro `dueno` y
  los claims. `deleteWorkspaceAdmin` borra también organización y miembros (no los datos del
  cliente; el borrado completo llega en 2b).
- Nueva `cambiarEstadoSuscripcion` (solo super_admin): recibe `estado` ∈ {activa, prueba,
  vencida, suspendida} y `venceEn` opcional (obligatorio para `prueba`). Audita en `auditLog`
  estado anterior y nuevo. Si suspende, deshabilita en Auth y revoca tokens; al pasar de
  `suspendida` a otro estado, rehabilita. *(Decisión del autor)* "Reactivar" = `activa` con el
  `venceEn` que indique el super_admin (por defecto `null`); no restaura el estado previo, para
  que nunca caiga directo en `vencida` por un vencimiento viejo.
- `portal-service` filtra por `orgId` en vez de `ownerId`.
- Webhooks: `workspaces_privado` ya exige https; el panel valida y muestra error al guardar una
  URL no https (hoy se descarta en silencio).

### Panel (super_admin)

`UsuariosView` muestra por coach: estado de suscripción, origen y vencimiento, con acciones
"Activar", "Marcar vencida", "Suspender", "Reactivar" y fecha de vencimiento opcional. El coach
ve su estado en el panel (las acciones son: "Activar", "Poner en prueba hasta…", "Marcar
vencida", "Suspender", "Reactivar"); en `vencida` las acciones de escritura aparecen deshabilitadas con un
aviso "Tu suscripción no está activa: modo solo lectura".

### Migración

Función `migrarOrganizaciones` (solo super_admin, idempotente, auditada), en el estilo de
`runSecurityMigration`/`migrarPublicaciones` y lanzable desde la consola del panel
(`window.migrarOrganizaciones`):

1. Por cada `usuarios` con `role: 'admin'` (y el super_admin si tiene datos propios): crea
   `organizaciones/{uid}` (`activa`, `manual`, `venceEn: null`) y `miembros/{uid}` (`dueno`).
2. Rellena `orgId = ownerId` en `equipos`, `ciclos`, `respuestas`, `planes`, `analisis_ia`,
   `reportes`, `portales` donde falte. Documentos sin `ownerId` resoluble → se listan en el
   resultado y no se tocan.
3. Pone los claims de cada usuario.
4. Reconstruye todas las fichas (para incorporar los campos nuevos de `encuesta`).
5. Devuelve contadores; segunda ejecución = todo en 0.

**Despliegue:** merge a `main` publica funciones y reglas a la vez; hasta que corra la
migración, el panel no verá datos (reglas exigen `orgId`) y las encuestas fallarán. Con datos de
prueba se acepta esa ventana: se corre la migración inmediatamente tras el deploy y se avisa al
usuario antes de mergear. (Decisión del autor del diseño.)

### App Check

`enviarRespuesta` lo exige desde el inicio. Para Firestore y el resto de funciones se pulsa
"Aplicar" **al final del proyecto**, solo si las métricas de la consola muestran ~100 %
verificadas (ver memoria de App Check). Si no, queda como tarea con fecha.

### Pruebas

- **Reglas (emulador, `tests/rules/`)**, por colección: coach de org A no lee/escribe datos de
  org B; sin login no lee `equipos`/`ciclos`/`workspaces`/`configuraciones`; nadie crea
  `respuestas` desde cliente; `vencida` lee pero no escribe; `suspendida` no lee;
  `prueba` vencida por fecha se comporta como `vencida`; nadie escribe `organizaciones` ni
  claims; `workspaces` rechaza campos fuera de lista; `get` anónimo de `portales`/`reportes`
  denegado con org `suspendida` y permitido con `vencida`; super_admin conserva edición/borrado
  en cualquier org.
- **Unitarias**: validación y recálculo de `enviarRespuesta` (valores fuera de 0–3, claves
  desconocidas, puntaje manipulado ignorado), límites, migración (pura, como
  `tests/migration.test.js`), cálculo de estado efectivo con vencimiento.
- **Componentes**: AssessmentApp sin lecturas directas; estados "no disponible" y link viejo
  sin equipo.
- **Smoke** contra emuladores (como `npm run smoke:publicar`): crear coach → migrar → encuesta
  por token → `enviarRespuesta` → ver respuesta en el panel; marcar vencida → encuesta no
  disponible; suspender → sin acceso.

### Revisión de seguridad al cierre

Checklist ASVS L2 aplicable a lo tocado: control de acceso (V4/V8), validación de entrada (V5),
límites anti-abuso (V11), registro/auditoría (V7), secretos y configuración (V14). Hallazgos
nuevos van a `DEUDA_TECNICA.md`; D11 se mueve a "Resuelto".

## Lo que queda al constructor

- Nombres exactos de helpers, archivos de `functions/lib/` y orden de tareas.
- Números de los límites de `enviarRespuesta` (dentro de lo razonable, en constantes).
- Cómo se comparte la lógica de puntaje entre cliente y función (copia en predeploy como
  `assessment-config`, o módulo común), siempre que haya una sola fuente.
- Índices compuestos que hagan falta (`orgId` + campos de orden actuales).
- Textos de los mensajes "no disponible" y del aviso de solo lectura (en español, tono AgileLabs).

## Cambios respecto al diseño durante la implementación

- **Sin job diario programado.** La ficha guarda `encuesta.venceEn` (ms o `null`) y la página trata
  un vencimiento pasado como "no disponible". Reglas, funciones y `enviarRespuesta` calculan el
  estado efectivo con la fecha en el momento de cada acceso; el `estado` guardado no se normaliza.
  Evita Cloud Scheduler y un permiso nuevo para la cuenta de despliegue.
- **`enviarRespuesta` no dispara webhooks.** Se mantiene el comportamiento previo: el webhook sale
  por cierre de ciclo y por reporte, desde el panel.
- **Suspensión antigua.** `usuarios.activo === false` se migra a una organización `suspendida`;
  los botones Suspender/Reactivar del panel usan `cambiarEstadoSuscripcion`.
- **Membresía por puntero.** `usuarios/{uid}.orgId` apunta a la org y
  `organizaciones/{orgId}/miembros/{uid}` lo confirma (rol `dueno`); los claims se derivan de
  ambos. No se usa consulta `collectionGroup` ni su índice.
- **El super_admin no crea contenido en otras organizaciones.** Puede leer, editar y borrar en
  cualquier org (sin sujeción a estados), pero crear requiere ser miembro de la org, según la
  decisión del diseño.
- **Solo lectura también desactiva los borrados en el panel**, no solo las altas y ediciones.
- **`workspaces/{orgId}` se limpia en la migración.** `migrarOrganizaciones` quita los campos fuera
  de la lista cerrada; un `webhookUrl` https pasa a `workspaces_privado/{orgId}` y se descarta si
  no es https o si ya existía uno allí.
- **Smoke** (`npm run smoke:organizaciones`): en el emulador de Functions el token App Check se
  decodifica sin verificar firma, así que el smoke manda un JWT sin firmar; sin cabecera la
  llamada se rechaza. En el emulador `admin.firestore.FieldValue/Timestamp` son `undefined`;
  `functions/index.js` los importa de `firebase-admin/firestore`.

### Runbook de despliegue

- **Antes del merge:** revisar las métricas de App Check (% verificado cercano al 100 % en Firestore y Functions para el dominio publicado, porque `enviarRespuesta` exige App Check) y comprobar que ningún doc de `portales` carezca a la vez de `migradoEn` y de `publicaciones`.
- **No crear coaches** entre el despliegue y la migración.
- **Tras el despliegue por CI:** iniciar sesión como super_admin, ejecutar en la consola `await migrarOrganizaciones()` y comprobar que `claimsFallidos` y `sinOwner` estén vacíos; cerrar sesión y volver a entrar para que el super_admin tome sus claims; probar un enlace `/e/<token>` y un enlace antiguo `?workspaceId=&equipoId=`.
- **Al degradar a un super_admin:** fijar sus claims a mano y revocar sus refresh tokens.
