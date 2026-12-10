# Proyecto 4.2 — Ciclo del coach en la app

Fecha: 2026-12-09 · Estado: borrador para aprobación (revisado por constructor)

## Contexto

Segundo subproyecto del proyecto 4 (apps Expo que reemplazarán la web Vue). Ver el roadmap
`2026-12-02-roadmap-saas-mobile.md` y la base `2026-12-09-apps-expo-base-design.md` (4.1, en
producción desde el PR #11). 4.1 dejó: monorepo con `apps/mobile`, `packages/domain`,
`packages/tokens`; flujo de cuenta completo; capa de datos (`apps/mobile/src/data/`, único lugar
que importa Firebase, con un "puerto" inyectable para pruebas); entorno de desarrollo
`agilelabs-dev`; inicio "Tus equipos" vacío (`src/features/inicio/InicioVacio.tsx`).

## Intención

Que un coach nuevo haga **su primera semana completa desde el teléfono**: crear un equipo, abrir
un ciclo y mandar el QR, ver los resultados y el análisis con IA, facilitar la sesión, armar el
plan de acción y publicarlo al equipo. Es el corazón de la primera versión en tiendas. El usuario
pidió (desde 4.1) buenas prácticas, mantenibilidad y escalabilidad a largo plazo.

## Objetivos

1. **Cálculos en un solo lugar**: la agregación de resultados (promedios por dimensión, % global,
   nivel, radar, dispersión, polarización, brechas entre roles, selección de respuestas por ciclo,
   orden de ciclos, clave de caché de la IA) pasa a `packages/domain`, con pruebas, y la usan la
   app, la web Vue y las Cloud Functions.
2. **Equipos**: lista "Tus equipos" con el puntaje del ciclo actual; crear (nombre y categoría),
   archivar/activar, borrar.
3. **Ciclos**: crear ciclo nuevo (abre y cierra el anterior), cerrar ciclo con resumen de
   participación. Uno abierto a la vez por organización, como hoy.
4. **QR y link** por equipo: ver el QR, copiar el link y compartirlo con la hoja nativa del
   sistema (WhatsApp, Slack…).
5. **Resultados** del equipo en el ciclo: puntaje global y nivel, radar de 6 dimensiones, barras
   por dimensión, cuántas respuestas y de qué roles, alertas (brechas entre roles y equipo
   polarizado), comentarios del equipo. En vivo mientras el equipo responde.
6. **Análisis con IA**: aceptar el consentimiento, generar con un texto opcional de contexto del
   coach, ver el resultado (narrativa, foco de sesión, agenda, síntesis de comentarios, alertas) y
   el cupo usado.
7. **Plan de acción** por equipo: crear, cambiar estado, borrar; marca visible cuando el equipo lo
   actualizó desde su portal.
8. **Publicar al equipo**: publicar / republicar / despublicar el ciclo, aviso con menos de 3
   respuestas, pantalla "Publicado"; regenerar link en un menú secundario.
9. **Facilitar**: una pantalla adaptable — guía del coach en el teléfono, presentación en pantalla
   ancha — con el recorrido de hoy y alta de acciones al plan durante la sesión.
10. **Arreglo en la web**: la facilitación de la web Vue encuentra el análisis de IA aunque el
    nombre del ciclo tenga espacios (usa la misma clave que el servidor).

## No-objetivos (fuera de la primera versión)

- Comparación con el promedio de la organización o de la categoría (hoy cada coach es una
  organización de uno; vuelve con multi-coach).
- Comparación con el ciclo anterior y la pestaña "Evolución" (el mock de Análisis la muestra; se
  omite).
- Adjuntar .docx o imágenes al análisis de IA.
- Notas del coach por equipo.
- Configuración del cuestionario y modo de anonimato (se respeta el valor guardado, no se edita).
- Exportes PDF/PPT/Excel, webhooks, portal del equipo dentro de la app, varios coaches.
- Usar el teléfono como control remoto de otra pantalla durante la facilitación.
- Publicar la versión web de la app (Expo web) — llega en 4.3. Hasta entonces, quien facilite
  desde la laptop usa la facilitación de la web Vue.
- IAP y notificaciones push (4.4). Cuentas y fichas de tienda (4.5).

## Anti-objetivos (fracaso aunque funcione)

- Que la app, la web o el servidor muestren números distintos para el mismo equipo y ciclo.
- Romper la web Vue, las funciones o el despliegue automático a producción.
- Cambiar los asserts de pruebas existentes para que pasen tras mover lógica.
- Pantallas que importan Firebase directamente (todo pasa por `src/data/`).
- Funciones nuevas en el servidor que dupliquen lo que ya hacen los callables existentes.
- Gastar cupo de IA solo por abrir una pantalla.
- Datos o cuentas de prueba escritos en producción.
- Una facilitación en el teléfono que sea una copia achicada de las diapositivas de escritorio.

## Restricciones

- Las del 4.1: Windows sin Mac (iOS solo por EAS en la nube, sin cuenta Apple aún → verificación
  en Android y web local), Firebase se mantiene, merge a `main` publica en producción, ASVS L2 en
  servidor / MASVS L1 en móvil, TypeScript estricto.
- Reglas de Firestore vigentes: todo filtrado por `orgId`; para escribir hace falta org `activa`
  o `prueba` y email verificado (`firestore.rules:70-76`). Las respuestas solo se crean con el
  callable `enviarRespuesta`. Los `portales` solo los escribe el servidor.
- Apple 5.1.2(i): consentimiento explícito antes de mandar comentarios a la IA (ya existe el
  flujo `activarIA` + `ConsentimientoIAModal`; la app debe replicarlo).
- Apple 4.2 (diferenciarse de la web): ayudan la hoja nativa de compartir y la guía de
  facilitación en el teléfono.

## Cómo funciona hoy (para el constructor)

- **Carga de datos** (web): `fetchAllData` (`assets/admin-api.js:344-470`), todo con
  `where('orgId','==',orgId)`. Respuestas en vivo con `onSnapshot` (`admin-api.js:364, 1013`).
- **Equipos** (`equipos`: `nombre`, `activo`, `ownerId`, `orgId`, `category?`, `notas{}`):
  `addTeam`, `toggleActive`, `saveTeamCategory` (Software/Conocimiento/Operaciones/Otro),
  `deleteTeam` (`admin-api.js:472-545`). `orgId` inmutable por regla. Trigger `onEquipoWrite`
  crea/reconstruye el portal y lo borra al borrar el equipo.
- **Ciclos** (`ciclos`: `nombre`, `activo`, `ownerId`, `orgId`, `creadoEn`): `addCycle` (rechaza
  nombres repetidos), `toggleCycle` (al abrir cierra los demás en batch), `deleteCycle`
  (`admin-api.js:547-620`). Orden: `orderCycles` (`src/lib/publicacion-ui.js:5`, duplicado a
  propósito en `functions/lib/publicacion.js`). Cerrar: `CloseCycleModal.vue`. Trigger
  `onCicloWrite` reconstruye los portales de la org.
- **QR/link**: `origin + '/e/' + token`; token de `portales` del equipo o del callable
  `resolverEnlaceEquipo({workspaceId, equipoId})` (`functions/index.js:971`). `QRModal.vue`.
- **Respuestas** (`respuestas`): `equipoId`, `ciclo` (nombre), `cicloId`, `score*` por dimensión
  (`DIMS[].storeKey`), `scoreTotalPct`, `nivel`, `rol`, `answers`, `comments`, `teamHealthScore`,
  `orgId`. La web filtra el ciclo **por nombre** (`r.ciclo`). Agregación en el cliente:
  `getTeamFilteredStats` (190), `computeStats` (254), `isPolarized` (30), `detectRoleGaps` (39),
  `calcDispersion`, `getMajorityRole` en `assets/admin-api.js`; usan el estado global y el
  formato heredado `r.fields`. En el servidor, `aggregateResponses` y `responsesForCycle`
  (`functions/lib/publicacion.js`) para el snapshot publicado. `getLevel` está duplicado.
- **IA**: callable `analyzeTeamWithClaude` (`functions/index.js:628-815`) con `teamId`, `ciclo`
  (nombre o null), `contextoCoach`, `documentoContexto`, `images`. Exige ≥3 respuestas, email
  verificado, `workspaces.aiEnabled` y consentimiento vigente (si falta: error con
  `details.motivo='consentimiento-ia'`). Caché `analisis_ia/{teamId}_{ciclo sanitizado
  [^a-zA-Z0-9-]→_}`; cupo mensual (`resource-exhausted` si se agota). Devuelve
  `{data, fromCache, newResponsesCount, uso{usados,tope}}`. Consentimiento: callable `activarIA`.
- **Facilitar**: `FacilitarApp.vue` (`/facilitar?workspaceId&equipoId&ciclo`). Recorrido: portada
  → narrativa IA (si hay) → 6 dimensiones con `COACHING_QUESTIONS` por nivel (≤33/≤66/>66) y
  alertas IA → foco IA (si hay) → cierre con alta de acciones (`addDoc('planes')`). **Error**: lee
  `analisis_ia/${teamId}_${cicloNombre}` sin sanitizar.
- **Plan** (`planes`: `equipoId`, `equipoNombre`, `ownerId`, `orgId`, `iniciativa`,
  `responsable`, `fechaObjetivo`, `estado` pendiente/en-curso/completado, `ciclo`, `dimension`,
  `fechaCreacion`, `portalToken?`, `updatedByTeam`, `updatedByTeamAt`): `addPlan`,
  `updatePlanStatus` (pone `updatedByTeam:false`), `deletePlan` (`admin-api.js:626-679`).
  Triggers `onPlanWrite` (añade token) y `onPlanUpdatedByTeam`.
- **Publicar**: callables `publicarEquipo({teamId, cicloId})`, `despublicarEquipo`,
  `regenerarEnlaceEquipo` (`functions/index.js:997-1041`); el snapshot se congela al publicar
  (`portal-service.js:251`); sin respuestas → error `sin-respuestas`. La web elige el ciclo
  objetivo (abierto o último) y muestra "Republicar" si ya existe `publicaciones[cicloId]`.
- **Mocks** AgileLabs (https://claude.ai/artifact/WfTrCFGfMFjfdPk1LL3RRR, carpeta
  `project/coach/`): Equipos, NuevoCiclo, Analisis, Plan, Publicado (claro y oscuro para algunos).
  No hay mock de Facilitar ni de QR.

## Enfoques considerados

### Dónde se calculan los resultados
| Enfoque | A favor | En contra |
|---|---|---|
| **A. En la app con `packages/domain`** — elegido por el usuario | Sin cambios de servidor; en vivo; funciona con lo ya cargado sin conexión; un solo cálculo para app, web y servidor | La app descarga las respuestas del equipo (pocas decenas por ciclo: aceptable) |
| B. Callable nuevo que devuelve resultados calculados | App más liviana | Sin vivo ni modo sin conexión; una función más que mantener; cálculo en dos lugares |

### Cómo se entrega
| Enfoque | A favor | En contra |
|---|---|---|
| **A. Por tramos del recorrido** — elegido por el usuario | Avance verificable cada tramo; errores acotados; cada merge publica poco | Más merges |
| B. Un solo PR al final | Menos merges | Mucho que revisar junto; nada visible hasta el final |

## Diseño

### Tramos (cada uno: rama propia o commits en `feature/4.2-ciclo-coach`, PR, CI verde, prueba en APK preview contra `agilelabs-dev`, merge con aviso de que publica en producción)
1. **Dominio + arreglo web**: agregación al paquete; web Vue y funciones pasan a usarla; arreglo
   de la clave de IA en facilitar.
2. **Equipos, ciclos y QR.**
3. **Resultados e IA** (incluye el ajuste al callable de IA descrito en Diseño §3).
4. **Plan y publicar.**
5. **Facilitar.**

### 1. Lógica en `packages/domain`
- Nuevo módulo (p. ej. `resultados.ts`) con funciones **puras que reciben las respuestas como
  parámetro** (sin estado global): selección por equipo/ciclo, estadísticas del equipo (promedio
  por dimensión, % global, nivel, dispersión, polarización, rol mayoritario, conteo por rol),
  brechas entre roles, datos del radar, agregado para publicar (`aggregateResponses`),
  `orderCycles`, ciclo objetivo para publicar y `claveAnalisisIA(teamId, ciclo)`.
- Tipos de entrada sobre el documento de respuesta actual (`score*`, `rol`, `ciclo`, `cicloId`,
  `comments`); el adaptador del formato heredado `r.fields` queda en la web.
- **Comportamiento idéntico**: pruebas de equivalencia contra las funciones viejas de
  `admin-api.js` y `functions/lib/publicacion.js` con un conjunto amplio de respuestas (incluidos
  casos borde: 0 respuestas, un solo rol, rol "Otro", ciclos con nombres con espacios) antes de
  reemplazar los usos. Las pruebas existentes no cambian sus asserts.
- La web Vue y `functions/` consumen el paquete (como ya hacen con el cuestionario desde 4.1) y se
  borran las copias. `getLevel` queda solo en el dominio.
- **Identificar el ciclo**: hoy hay tres reglas. El servidor al publicar usa `cicloId` y, solo
  si la respuesta no lo tiene, el nombre (`responsesForCycle`, fijado por
  `tests/publicacion.test.js:37-41`); la web y el callable de IA filtran solo por nombre
  (`admin-api.js:44,197`, `functions/index.js:474,675`). **La función compartida adopta la regla
  del servidor** (`cicloId` primero, nombre como respaldo) y la usan también la web y el callable
  de IA. Las pruebas de equivalencia se hacen contra `responsesForCycle`; contra las funciones de
  la web solo en datos donde las dos reglas coinciden (respuestas cuyo `cicloId` y nombre
  concuerdan). *(Llamada del diseñador: es la regla más correcta y ya está probada; los números
  solo cambiarían para respuestas con `cicloId` y nombre que no concuerdan, caso que no se
  produce con el flujo actual y cuyos datos en producción son de prueba.)*

### 2. Capa de datos de la app (`src/data/`)
- Módulos por funcionalidad (`equipos`, `ciclos`, `respuestas`, `ia`, `planes`, `publicacion`),
  sobre el mismo patrón de puerto inyectable de `cuenta.ts`, con errores traducidos al español.
- Lecturas con suscripción en vivo donde la pantalla lo necesita (equipos, ciclos, respuestas
  del equipo, planes); escrituras directas a Firestore donde las reglas ya lo permiten (equipos,
  ciclos, planes), y callables existentes para lo demás (IA, consentimiento, publicar, enlaces).
  **Sin callables nuevos.** El último análisis guardado se lee directamente de
  `analisis_ia/{claveAnalisisIA(teamId, ciclo)}` (las reglas lo permiten con `leeOrg`; el
  documento guarda `orgId`).
- Las escrituras replican exactamente los campos que escribe la web (incluidos `ownerId`,
  `orgId`, `creadoEn` y `fechaCreacion` con hora del servidor, `updatedByTeam:false` al cambiar
  estado) para que los triggers y la web se comporten igual.
- Persistencia local de Firestore activada donde el SDK lo permita, para ver lo ya cargado sin
  conexión (sin prometer escrituras sin conexión).

### 3. Navegación y pantallas
```
(app)/index            Tus equipos (lista + ciclo actual + "Nuevo ciclo")
(app)/ciclo/nuevo      Nuevo ciclo (mock NuevoCiclo)
(app)/equipo/[id]      Detalle del equipo con pestañas: Resultados · Plan
(app)/equipo/[id]/qr   QR, copiar, compartir
(app)/equipo/[id]/facilitar
(app)/equipo/[id]/publicado
(app)/ajustes          (existente)
```
Las rutas exactas las decide el constructor; lo de arriba fija qué pantallas existen.

- **Tus equipos** (mock Equipos): ciclo actual arriba (nombre, abierto/cerrado, respuestas
  totales, botones "Nuevo ciclo" / "Cerrar ciclo"); tarjeta por equipo activo con nombre, % y
  medidor de nivel del ciclo actual (o "sin respuestas"), acceso al QR; los archivados en una
  sección plegada. Estado vacío: invita a crear el primer equipo. Crear/renombrar/categoría en
  una hoja modal; archivar y borrar desde el menú del equipo, con confirmación nativa (borrar
  explica que se pierden sus respuestas y su portal).
- **Nuevo ciclo**: nombre (sugerido, p. ej. "Ciclo N"); rechaza repetidos; al crearlo queda
  abierto y el anterior se cierra (como `addCycle` + `toggleCycle`). Si hay un ciclo abierto,
  avisa que se cerrará.
- **Cerrar ciclo**: confirmación con el resumen de `CloseCycleModal` (respuestas, equipos con
  respuestas, equipos activos sin ninguna).
- Borrar ciclos: fuera (la web lo mantiene). *(Llamada del diseñador: borrar un ciclo con
  respuestas es destructivo y raro en la primera semana.)*
- **QR**: QR grande del link `/e/<token>` del equipo, nombre del equipo y ciclo, "Copiar link" y
  "Compartir" (hoja nativa con texto corto + link). El host del link sale de la configuración del
  entorno (dev apunta al hosting de `agilelabs-dev` si existe; si no, a producción solo en
  builds de producción — el constructor documenta qué pasa en dev).
- **Resultados** (mock Analisis sin la línea del ciclo anterior ni la pestaña Evolución):
  selector de ciclo (por defecto el actual; puede ver ciclos anteriores); % global + medidor +
  nivel; radar SVG de 6 dimensiones; barras por dimensión con nivel; "N respuestas · roles";
  tarjeta de alertas (brechas entre roles, polarización) solo si hay; comentarios del equipo
  agrupados, respetando el modo de anonimato guardado (como la web); tarjeta IA. Con 0
  respuestas: estado vacío con acceso al QR.
- **IA** (decisión del usuario, 2026-12-09: mostrar lo guardado sin gastar cupo):
  - Al abrir Resultados (o Facilitar) la app **muestra el último análisis guardado** del equipo y
    ciclo, leído de `analisis_ia` con la clave del dominio, **sin llamar al callable ni gastar
    cupo**. Si hay respuestas posteriores a su `generadoEn`, la app las cuenta (con las respuestas
    que ya tiene cargadas) y muestra "hay N respuestas nuevas desde este análisis".
  - Sin análisis guardado: botón "Generar análisis", habilitado con ≥3 respuestas (si no,
    explica cuántas faltan). Con análisis guardado: "Actualizar análisis". Ambos llaman al
    callable, que gasta cupo solo si genera uno nuevo.
  - Campo opcional "contexto para la IA". Si el coach escribe un contexto distinto al del
    análisis guardado, se genera uno nuevo.
  - **Ajuste al callable `analyzeTeamWithClaude`** (único cambio de servidor de 4.2): (1) el
    caché deja de servirse si el `contextoCoach` recibido no vacío difiere del guardado en el
    análisis (`parsed.contextoCoach`); (2) `newResponsesCount` devuelve el conteo real en vez de
    0. El resto del comportamiento (≥3 respuestas, consentimiento, cupo, devolución de cupo si
    falla) no cambia; la web Vue sigue funcionando igual. Con pruebas del cambio.
  - Si el servidor responde `consentimiento-ia`: hoja de consentimiento con el texto y la versión
    del dominio → `activarIA` → reintenta. Resultado en secciones plegables; muestra el cupo
    usado/tope tras cada llamada; `resource-exhausted` con mensaje claro.
- **Plan** (mock Plan): lista agrupada por estado; crear (iniciativa, responsable, fecha
  objetivo, dimensión, ciclo = actual por defecto); cambiar estado con un toque; borrar con
  confirmación; marca "actualizado por el equipo".
- **Publicar**: en el detalle del equipo, acción "Publicar al equipo" para el ciclo objetivo
  (misma regla que la web); "Republicar" si ya está publicado; con <3 respuestas pide
  confirmación; tras publicar, pantalla "Publicado" (mock) con el link y compartir.
  "Despublicar" y "Regenerar link" en el menú del equipo, con confirmación (regenerar explica que
  el QR anterior deja de servir).
- **Radar**: componente propio sobre `react-native-svg` (funciona en iOS, Android y web, se
  ajusta al mock y lleva descripción accesible con los valores). *(Llamada del diseñador: evita
  una librería de gráficos pesada para un solo gráfico.)*

### 4. Facilitar
- Una pantalla, mismo contenido, dos disposiciones según el ancho:
  - **Teléfono (guía del coach)**: una tarjeta por paso con el dato, las preguntas de coaching y
    lo que diga la IA de esa dimensión; botón fijo "+ Acción al plan" (hoja rápida: iniciativa,
    responsable opcional; dimensión = la del paso); avance con deslizar y botones ‹ ›; contador
    de paso. Pantalla encendida mientras está abierta.
  - **Pantalla ancha** (tablet, web, teléfono en horizontal): composición de presentación, texto
    grande, sin controles de edición visibles salvo el avance.
- Recorrido: portada → lectura de la IA (si hay) → 6 dimensiones (preguntas por nivel según
  `COACHING_QUESTIONS`) → foco IA (si hay) → cierre (acciones creadas en la sesión + crear más).
- Usa el último análisis guardado (misma lectura que Resultados, clave del dominio); si no hay,
  los pasos de IA no aparecen y la portada ofrece generarlo.
- La lógica de pasos (qué pasos existen, preguntas según nivel) vive en el dominio o en un
  módulo puro de la funcionalidad, con pruebas.

### 5. Calidad
- Pruebas: dominio (Vitest, equivalencia + unitarias); capa de datos con dobles del puerto;
  pantallas principales con React Native Testing Library (estados vacío / con datos / error);
  reglas sin cambios (si alguna escritura nueva las toca, prueba de reglas).
- Accesibilidad: etiquetas en controles, objetivos táctiles ≥44 pt, radar con texto
  alternativo, contraste de tokens; tema claro/oscuro en todas las pantallas nuevas.
- Solo tokens de `packages/tokens` (sin hex sueltos).

### 6. Cómo se verifica que 4.2 está terminado
- La web Vue y las funciones siguen igual (pruebas, smokes) y muestran los mismos números que
  antes para los mismos datos.
- En el APK preview contra `agilelabs-dev`, con la cuenta de prueba de desarrollo: crear equipo
  → nuevo ciclo → compartir QR → responder 3+ veces (con el formulario web de dev o el de
  producción apuntando a dev, lo que exista; el constructor documenta cómo) → ver resultados en
  vivo → aceptar consentimiento y generar IA → facilitar (teléfono vertical y horizontal) →
  crear acciones → publicar → ver el portal publicado → despublicar → cerrar ciclo.
- Facilitación de la web Vue encuentra el análisis con un ciclo llamado con espacios.
- Ningún documento de prueba en producción.

## Lo que queda al constructor
- Librería de caché de consultas/suscripciones (o hooks propios), formularios y hoja modal.
- Generación del QR en la app (librería que funcione en iOS, Android y web).
- Nombres de módulos, rutas exactas, componentes.
- Cómo responder la encuesta en dev para las pruebas (4.3 aún no existe).

## Llamadas del diseñador (para revisar)
- Sin renombrar equipos: los planes guardan una copia del nombre (`equipoNombre`) y la web
  agrupa por ella (`PlanView.vue:145-149`), así que renombrar exigiría tocar planes y web.
- La app cuenta las respuestas nuevas desde el análisis en el teléfono, no en el servidor.
- Regla de ciclo única: `cicloId` primero y nombre como respaldo, también en web y callable IA.
- Sin borrar ciclos en la app.
- Selección de respuestas por nombre de ciclo, con `cicloId` como verificación adicional.
- Radar propio con SVG.
- Resultados permiten ver ciclos anteriores con el selector (no es "evolución": un ciclo a la vez).
- Alertas de brechas y polarización dentro; benchmark, notas y adjuntos de IA fuera.
