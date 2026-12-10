# Ciclo del coach en la app (4.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un coach haga su primera semana completa desde la app Expo: equipos, ciclo y QR, resultados en vivo, IA, plan, publicar y facilitar.

**Architecture:** La agregación de resultados pasa a `packages/domain` (funciones puras sobre documentos de respuesta) y la consumen la app, la web Vue y las Cloud Functions. La app lee y escribe Firestore a través de un puerto de datos inyectable en `apps/mobile/src/data/` (suscripciones en vivo + callables existentes) y pinta pantallas por funcionalidad en `src/features/`. Único cambio de servidor: el callable `analyzeTeamWithClaude`.

**Tech Stack:** TypeScript estricto, Expo SDK 58 + Expo Router, Firebase JS SDK 12 (+ App Check nativo de 4.1), Vitest (dominio y web), Jest + React Native Testing Library (app), `react-native-svg`, `react-native-qrcode-svg`, `expo-clipboard`, `expo-keep-awake`.

**Spec:** `docs/superpowers/specs/2026-12-09-ciclo-del-coach-design.md`

## Global Constraints

- Las pantallas nunca importan `firebase`; solo `src/data/` y `src/config/` (regla de lint existente).
- Solo tokens de `packages/tokens` / `useTema()`; ningún hex suelto en la app.
- Las pruebas existentes (`tests/`, `packages/*/test`, `apps/mobile/test`) no cambian sus asserts.
- Las escrituras de la app replican los campos de la web (`assets/admin-api.js:472-679`): `equipos {nombre, activo:true, ownerId, orgId, category?}`, `ciclos {nombre, activo, ownerId, orgId, creadoEn: serverTimestamp}`, `planes {equipoId, equipoNombre, ownerId, orgId, iniciativa, responsable, fechaObjetivo, estado:'pendiente', ciclo, dimension, fechaCreacion: serverTimestamp, portalToken?}`; cambiar estado de plan escribe `{estado, updatedByTeam:false}`.
- Regla de ciclo única: una respuesta pertenece al ciclo `{id, nombre}` si `r.cicloId === id`, o si no tiene `cicloId` y `r.ciclo === nombre`.
- Clave de análisis IA: `` `${teamId}_${(ciclo || 'Todos').replace(/[^a-zA-Z0-9-]/g, '_')}` ``.
- IA: ≥3 respuestas para generar; abrir una pantalla nunca llama al callable.
- Niveles: `getLevel` del dominio (≤40 Inicial, ≤65 En desarrollo, ≤82 Maduro, resto Avanzado).
- Categorías de equipo: `Software`, `Conocimiento`, `Operaciones`, `Otro`.
- Sin datos de prueba en producción (`agile-assessment-5a117`); toda verificación contra `agilelabs-dev`.
- Copia en español, tuteo, como la app de 4.1.
- Cada tramo termina en un PR a `main`; antes de mergear se avisa al usuario de que publica en producción y se pide su OK.
- Mensajes de commit terminan con:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` y `Claude-Session: https://claude.ai/code/session_01PQgcJ6X1WvmmVYCbpewcYN`.

## Review Focus

1. **Respuesta que llega mientras el coach mira resultados** → números, conteo y aviso "N respuestas nuevas desde este análisis" se actualizan sin recargar (Task 13, prueba `actualiza en vivo`; Task 14 aviso de nuevas).
2. **Ciclo con espacios o tildes en el nombre** ("Q1 2026", "Sprint ñ") → la app y la web Vue encuentran el mismo análisis que guardó el servidor (Task 1 `claveAnalisisIA`, Task 4 prueba de facilitar).
3. **Sin ciclo abierto / sin ciclos** → Tus equipos muestra "No hay ciclo abierto" con "Nuevo ciclo"; el QR avisa que la encuesta está cerrada; publicar usa el último ciclo (Task 8, Task 10, Task 17).
4. **Error de red o permiso al escribir** (org suspendida, email sin verificar → `permission-denied`) → mensaje en español y la pantalla sigue usable, sin estado a medias (Task 6 traducción de errores, pruebas de error en Tasks 8, 16).
5. **Equipo con 1–2 respuestas** → IA deshabilitada con "faltan N respuestas"; publicar pide confirmación; sin brechas entre roles (Task 2, Task 14, Task 17).

---

## Tramo 1 — Lógica compartida y arreglo web (PR 1)

Rama: `feature/4.2-ciclo-coach` (ya tiene el commit del spec). Al terminar el tramo: PR "4.2 tramo 1".

### Task 1: Ciclos, clave IA y respuestas nuevas en el dominio

**Files:**
- Create: `packages/domain/src/ciclos.ts`
- Modify: `packages/domain/src/index.ts` (exportar)
- Test: `packages/domain/test/ciclos.test.ts`

**Interfaces:**
- Produces:
  - `type Marca = number | { toMillis(): number } | Date | string | null | undefined`
  - `msDe(v: Marca): number | null`
  - `interface CicloRef { id: string; nombre: string }`
  - `interface CicloDoc extends CicloRef { activo: boolean; creadoEn?: Marca; ownerId?: string }`
  - `interface RespuestaCiclo { ciclo?: string; cicloId?: string; fecha?: Marca }`
  - `perteneceAlCiclo(r: RespuestaCiclo, c: CicloRef): boolean`
  - `respuestasDelCiclo<T extends RespuestaCiclo>(rs: T[], c: CicloRef): T[]`
  - `ordenarCiclos<T extends { nombre: string; creadoEn?: Marca }>(cs: T[]): T[]` — sin fecha primero por nombre (`localeCompare(…, 'es')`), luego por `msDe(creadoEn)` ascendente.
  - `cicloObjetivo<T extends CicloDoc>(cs: T[]): T | null` — el abierto; si no, el último de `ordenarCiclos`.
  - `claveAnalisisIA(teamId: string, ciclo: string | null): string`
  - `respuestasNuevasDesde(rs: RespuestaCiclo[], generadoEn: Marca): number` — cuenta `msDe(r.fecha) > msDe(generadoEn)`; 0 si `generadoEn` es nulo.

- [ ] **Step 1: Write the failing tests** — `ciclos.test.ts`:
  - `perteneceAlCiclo`: `{cicloId:'c1', ciclo:'otro'}` en `{id:'c1',nombre:'Q1'}` → true; `{ciclo:'Q1'}` → true; `{cicloId:'c2', ciclo:'Q1'}` → false; `{}` → false.
  - `ordenarCiclos`: `[{nombre:'B'},{nombre:'A'},{nombre:'Z',creadoEn:2},{nombre:'Y',creadoEn:1}]` → nombres `['A','B','Y','Z']`; acepta `{toMillis:()=>5}`.
  - `cicloObjetivo`: con uno `activo:true` lo devuelve; sin abiertos devuelve el último ordenado; `[]` → null.
  - `claveAnalisisIA('t1','Q1 2026')` → `'t1_Q1_2026'`; `('t1', null)` → `'t1_Todos'`; `('t1','Sprint ñ-2')` → `'t1_Sprint___-2'`.
  - `respuestasNuevasDesde([{fecha:{toMillis:()=>10}},{fecha:5},{}], 7)` → 1; con `generadoEn` ISO string `'1970-01-01T00:00:00.007Z'` → 1; `generadoEn` null → 0.
- [ ] **Step 2: Run** `npm run test -w @agilelabs/domain -- ciclos` → FAIL (módulo no existe).
- [ ] **Step 3: Implement** `packages/domain/src/ciclos.ts` y exportarlo en `index.ts`.
- [ ] **Step 4: Run** `npm run test -w @agilelabs/domain` → PASS (todas).
- [ ] **Step 5: Commit** `feat(domain): ciclos, clave de análisis IA y respuestas nuevas`.

### Task 2: Estadísticas del equipo en el dominio, con golden del código viejo

**Files:**
- Create: `packages/domain/src/resultados.ts`
- Create: `tests/generar-golden-resultados.test.js` (genera el golden desde el código viejo; se salta si no está `GENERAR_GOLDEN=1`)
- Create: `packages/domain/test/fixtures/resultados-golden.json`
- Test: `packages/domain/test/resultados.test.ts`
- Modify: `packages/domain/src/index.ts`

**Interfaces:**
- Consumes: `DIMS`, `SECTIONS`, `getLevel`, `Dimension`, `Nivel` (dominio); `RespuestaCiclo` (Task 1).
- Produces:
  - `interface RespuestaEquipo extends RespuestaCiclo { id?: string; equipoId?: string; rol?: string; scoreTotalPct?: number; answers?: Record<string, number>; comments?: Record<string, string>; [k: string]: unknown }` (los `score*` se leen por `DIMS[].storeKey`).
  - `type Alineacion = 'Alta' | 'Media' | 'Baja'`
  - `calcDispersion(pcts: number[]): { sd: number; min: number; max: number; alineacion: Alineacion } | null` — misma fórmula que `assets/admin-api.js:11-24` (umbral 15/25), sin colores.
  - `interface EstadisticasEquipo { count: number; avgTotal: number; avgDims: Record<string, { score: number; pct: number }>; level: Nivel; dispersion: Record<string, ReturnType<typeof calcDispersion>>; porRol: Record<string, number>; rolMayoritario: string | null }`
  - `estadisticasEquipo(rs: RespuestaEquipo[], dims?: Dimension[]): EstadisticasEquipo | null` — promedios como `getTeamFilteredStats` (`admin-api.js:190-252`) sobre la lista ya filtrada; `dispersion.overall` incluido.
  - `rolMayoritario(rs: RespuestaEquipo[]): string | null` — como `getMajorityRole`.
  - `interface Brecha { dimKey: string; dimLabel: string; roleHigh: string; pctHigh: number; roleLow: string; pctLow: number; diff: number }`
  - `brechasEntreRoles(rs: RespuestaEquipo[], opts?: { umbral?: number; minPorRol?: number }): Brecha[]` — como `detectRoleGaps` (umbral 25, mínimo 3 por rol) sin `dimColor`.
  - `estaPolarizada(counts: [number, number, number, number]): boolean` — como `isPolarized`.
  - `interface PreguntaPolarizada { clave: string; secId: string; indice: number; texto: string }`
  - `preguntasPolarizadas(rs: RespuestaEquipo[]): PreguntaPolarizada[]` — cuenta valores 0–3 por clave `${secId}_${qi}` de `answers`; texto de `SECTIONS[].questions[qi].text`; orden de `SECTIONS`.
  - `interface GrupoComentarios { secId: string; secTitle: string; comentarios: { texto: string; rol: string }[] }`
  - `comentariosPorSeccion(rs: RespuestaEquipo[]): GrupoComentarios[]` — como `groupCommentsBySection` sin color; solo secciones con comentarios.
  - `interface Agregado { participantes: number; avgTotal: number; level: string; avgDims: Record<string,{score:number;pct:number}>; dims: {key:string;label:string;max:number}[]; radarValues: number[]; radarLabels: string[] }`
  - `agregarParaPublicar(rs: RespuestaEquipo[], dims?: Dimension[]): Agregado | null` — idéntico a `aggregateResponses` (`functions/lib/publicacion.js:26-55`), `level` = `getLevel(avgTotal).label`.

- [ ] **Step 1: Write the golden generator** `tests/generar-golden-resultados.test.js`: con `describe.skipIf(!process.env.GENERAR_GOLDEN)`, construye ~40 conjuntos de respuestas deterministas (semilla fija; incluir: 0 respuestas, 1 respuesta, un solo rol, rol `Otro`, 3+ roles con ≥3 cada uno, respuestas sin `answers`, comentarios vacíos/espacios, ciclo con espacios) en formato documento; los adapta a `r.fields` igual que `admin-api.js:372-393` (añadiendo `Ciclo`) para alimentar `getTeamFilteredStats`, `detectRoleGaps`, `groupCommentsBySection`, `getMajorityRole`, `isPolarized` (con el estado mockeado como en `tests/analysis.test.js`), y llama `aggregateResponses` de `functions/lib/publicacion.js`. Escribe entradas y salidas (sin colores) en `packages/domain/test/fixtures/resultados-golden.json`.
- [ ] **Step 2: Generate** `GENERAR_GOLDEN=1 npx vitest run tests/generar-golden-resultados.test.js` → crea el JSON. Revisar que tiene ~40 casos y salidas no vacías.
- [ ] **Step 3: Write the failing tests** `resultados.test.ts`: para cada caso del golden, `estadisticasEquipo`, `brechasEntreRoles`, `comentariosPorSeccion`, `rolMayoritario`, `agregarParaPublicar` dan `toEqual` la salida guardada (comparando `level.label` y `alineacion` con `align.label`). Más unitarias: `estaPolarizada([2,0,0,2])` true, `([1,0,0,0])` false (total<3), `([1,3,3,1])` false; `preguntasPolarizadas` con 4 respuestas que en `eventos_0` responden 0,0,3,3 → `[{clave:'eventos_0', secId:'eventos', indice:0, texto: SECTIONS[0].questions[0].text}]`.
- [ ] **Step 4: Run** `npm run test -w @agilelabs/domain -- resultados` → FAIL.
- [ ] **Step 5: Implement** `resultados.ts` y exportar.
- [ ] **Step 6: Run** `npm run test -w @agilelabs/domain && npm run typecheck` → PASS.
- [ ] **Step 7: Commit** `feat(domain): estadísticas de equipo con golden del cálculo actual`.

### Task 3: El servidor usa el dominio; ajuste del callable de IA

**Files:**
- Modify: `functions/lib/publicacion.js` (quitar `getLevel`, `orderCycles`, `responsesForCycle`, `aggregateResponses` propios; re-exportar los del dominio con los mismos nombres)
- Modify: `functions/lib/ia.js` (nueva `decidirCache`)
- Modify: `functions/index.js:628-815` (`analyzeTeamWithClaude`)
- Test: `tests/ia.test.js` (añadir casos), `tests/publicacion.test.js` (sin cambios)

**Interfaces:**
- Consumes: `perteneceAlCiclo`, `ordenarCiclos`, `respuestasNuevasDesde`, `claveAnalisisIA`, `agregarParaPublicar` vía `require('../domain')` (artefacto que el predeploy copia, ver `docs/entornos.md`).
- Produces:
  - `publicacion.js` sigue exportando `orderCycles`, `responsesForCycle(responses, cycle)`, `aggregateResponses(responses, dims)` con la misma firma (envoltorios: `responsesForCycle = (rs, c) => respuestasDelCiclo(rs, {id: c.id, nombre: c.nombre})`).
  - `ia.decidirCache(cached: {generadoEn?: string; contextoCoach?: string} | null, respsCiclo: object[], contextoCoach: string | null): { usar: boolean; nuevas: number }` — `usar` es false si no hay caché, si `nuevas > 0`, o si `contextoCoach` no vacío y distinto de `cached.contextoCoach`.
  - Callable: acepta `cicloId` opcional. Si viene, filtra con `perteneceAlCiclo(r, {id: cicloId, nombre: ciclo})`; si no, por nombre como hoy. Clave con `claveAnalisisIA`. Devuelve `newResponsesCount` real (`nuevas` de `decidirCache`; 0 cuando regenera).

- [ ] **Step 1: Write the failing tests** en `tests/ia.test.js` — `decidirCache`: sin caché → `{usar:false, nuevas:0}`; caché `generadoEn` T y respuestas con `fecha.toDate()` anterior → `{usar:true, nuevas:0}`; una posterior → `{usar:false, nuevas:1}`; contexto `'nuevo'` vs guardado `'viejo'` → `usar:false`; contexto `null` con guardado `'viejo'` → `usar:true`. (Las fechas de respuestas del Admin SDK son `Timestamp`: aceptar `toMillis`.)
- [ ] **Step 2: Run** `npx vitest run tests/ia.test.js` → FAIL.
- [ ] **Step 3: Implement** `decidirCache`; reemplazar en el callable el cálculo inline de `desdeCache` y de `cacheKey`; añadir `cicloId`; sustituir las funciones propias de `publicacion.js` por las del dominio.
- [ ] **Step 4: Run** `npm test` (raíz, incluye `predeploy`/vendor del dominio) → PASS, incluidos `tests/publicacion.test.js` sin cambios.
- [ ] **Step 5: Run** `npm run smoke:publicar` → OK.
- [ ] **Step 6: Commit** `refactor(functions): publicación e IA usan el dominio; caché IA respeta contexto`.

### Task 4: La web usa el dominio y facilitar encuentra el análisis

**Files:**
- Modify: `assets/admin-api.js` (adaptadores `fields` añaden `CicloId: r.cicloId || ''` en 372-393 y 1028-1049; `calcDispersion`, `isPolarized`, `getMajorityRole`, `detectRoleGaps`, `groupCommentsBySection`, `getTeamFilteredStats` delegan en el dominio manteniendo firma y forma de salida, incluidos colores CSS que añaden ellas)
- Modify: `src/lib/publicacion-ui.js` (`orderCycles`, `targetCycle` delegan en `ordenarCiclos`/`cicloObjetivo` aceptando `name`/`active` heredados)
- Modify: `src/components/FacilitarApp.vue:502-560` (`loadData`: clave con `claveAnalisisIA`; filtro de respuestas con `perteneceAlCiclo`)
- Test: `tests/facilitar-clave.test.js` (nuevo); `tests/analysis.test.js`, `tests/publicacion-ui.test.js` sin cambios

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: helper interno `cicloRefPorNombre(nombre: string): CicloRef` en `admin-api.js` = `{ id: state.cycles.find(c => c.name === nombre)?.id ?? '', nombre }`; los filtros por ciclo de la web usan `perteneceAlCiclo(aDoc(r), cicloRefPorNombre(cf))` donde `aDoc(r)` toma `{ciclo: r.fields.Ciclo, cicloId: r.fields.CicloId}`.

- [ ] **Step 1: Write the failing test** `tests/facilitar-clave.test.js`: extraer de `FacilitarApp.vue` la construcción de la clave a `src/lib/facilitar.js` como `claveAnalisisFacilitar(teamId, cicloNombre)` y probar `('t1','Q1 2026')` → `'t1_Q1_2026'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `src/lib/facilitar.js` (re-exporta `claveAnalisisIA`) y los cambios de web listados.
- [ ] **Step 4: Run** `npm test && npm run build` → PASS (todas las pruebas web sin cambios de asserts) y build OK.
- [ ] **Step 5: Run** `npx vite preview` y, con el panel en producción **solo lectura** (no escribir nada), comparar a ojo el % y radar de un equipo con capturas previas al cambio tomadas en `main`: mismos números.
- [ ] **Step 6: Commit** `refactor(web): resultados y ciclos desde el dominio; facilitar encuentra el análisis IA`.

### Task 5 (cierre de tramo 1): PR

- [ ] `npm run lint && npm run typecheck && npm run test:all` → verde.
- [ ] Push y PR "4.2 tramo 1: lógica compartida" (cuerpo: qué cambia, regla de ciclo única, ajuste IA, pruebas). Esperar CI verde (incluye `deploy-dev`).
- [ ] Avisar al usuario: mergear publica web y funciones en producción. Mergear solo con su OK; tras el deploy, abrir `/admin` en producción y confirmar que carga sin errores de consola.

---

## Tramo 2 — Equipos, ciclos y QR (PR 2)

Rama nueva desde `main` actualizado: `feature/4.2-equipos`.

### Task 6: Puerto de datos y hooks en vivo

**Files:**
- Create: `apps/mobile/src/data/datos.ts` (tipos del puerto), `apps/mobile/src/data/puertoDatos.ts` (implementación Firebase)
- Create: `apps/mobile/src/data/vivo.ts` (hook genérico)
- Create: `apps/mobile/src/features/cuenta/useContextoOrg.ts`
- Modify: `apps/mobile/src/data/errores.ts` (códigos de Firestore: `permission-denied`, `unavailable`, `not-found`, `failed-precondition`, `resource-exhausted`)
- Modify: `apps/mobile/src/config/firebase.native.ts` y `firebase.ts` (persistencia local de Firestore: `initializeFirestore` con `persistentLocalCache` en web; en nativo, la que soporte el SDK JS — si no hay, sin persistencia y anotarlo en `docs/entornos.md`)
- Test: `apps/mobile/test/data/vivo.test.tsx`, `apps/mobile/test/data/errores.test.ts` (añadir casos), `apps/mobile/test/data/dobles-datos.ts` (doble compartido)

**Interfaces:**
- Produces:
  - `type Filtro = [campo: string, op: '==', valor: unknown]`
  - `const HORA_SERVIDOR: unique symbol` — el puerto real lo traduce a `serverTimestamp()`.
  - `interface DocLeido { id: string; datos: Record<string, unknown> }` — el puerto real convierte cada `Timestamp` de primer nivel a milisegundos (`number`).
  - `type OpLote = { tipo: 'actualizar'; col: string; id: string; datos: Record<string, unknown> }`
  - `interface PuertoDatos { escuchar(col: string, filtros: Filtro[], cb: (docs: DocLeido[]) => void, error: (e: unknown) => void): () => void; escucharDoc(col: string, id: string, cb: (d: DocLeido | null) => void, error: (e: unknown) => void): () => void; crear(col: string, datos: Record<string, unknown>): Promise<string>; actualizar(col: string, id: string, cambios: Record<string, unknown>): Promise<void>; borrar(col: string, id: string): Promise<void>; lote(ops: OpLote[]): Promise<void>; llamar(nombre: string, datos?: unknown): Promise<unknown>; leerDoc(col: string, id: string): Promise<DocLeido | null> }`
  - `useEnVivo<T>(suscribir: ((cb: (v: T) => void, err: (e: ErrorApp) => void) => () => void) | null, deps: unknown[]): { datos: T | undefined; cargando: boolean; error: ErrorApp | null }` — `null` = sin suscripción (p. ej. sin `orgId`).
  - `useContextoOrg(): { orgId: string; uid: string }` — de la sesión de 4.1 (`claims.orgId` y uid del usuario); lanza si no hay sesión lista (las pantallas de `(app)` siempre la tienen).
  - `dobleDatos(): PuertoDatos & { emitir(col: string, docs: DocLeido[]): void; escrituras: {op: string; col: string; id?: string; datos?: unknown}[] }` en `test/data/dobles-datos.ts`.

- [ ] **Step 1: Write the failing tests**: `useEnVivo` — `cargando` true hasta el primer valor; actualiza `datos` al emitir de nuevo; error traducido a `ErrorApp` con mensaje en español; cancela la suscripción al desmontar y al cambiar `deps`; con `null` no suscribe y `cargando` false. `errores`: `permission-denied` → mensaje "No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa."; `unavailable` → "Sin conexión. Revisa tu internet e inténtalo de nuevo."
- [ ] **Step 2: Run** `npm test -w @agilelabs/mobile -- vivo errores` → FAIL.
- [ ] **Step 3: Implement** los archivos listados.
- [ ] **Step 4: Run** `npm test -w @agilelabs/mobile && npm run typecheck -w @agilelabs/mobile` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): puerto de datos con suscripciones en vivo`.

### Task 7: Datos de equipos y ciclos

**Files:**
- Create: `apps/mobile/src/data/equipos.ts`, `apps/mobile/src/data/ciclos.ts`
- Modify: `apps/mobile/src/data/index.ts` (instancias con `puertoDatos`)
- Test: `apps/mobile/test/data/equipos.test.ts`, `apps/mobile/test/data/ciclos.test.ts`

**Interfaces:**
- Consumes: Task 6; `CicloDoc`, `ordenarCiclos` (Task 1).
- Produces:
  - `type Categoria = 'Software' | 'Conocimiento' | 'Operaciones' | 'Otro'`
  - `interface Equipo { id: string; nombre: string; activo: boolean; ownerId: string; orgId: string; category?: Categoria }`
  - `crearEquipos(p: PuertoDatos) → { escuchar(orgId, cb, err): () => void; crear(ctx: {orgId; uid}, d: { nombre: string; category?: Categoria }): Promise<string>; cambiarActivo(id: string, activo: boolean): Promise<void>; cambiarCategoria(id: string, c: Categoria | null): Promise<void>; borrar(id: string): Promise<void> }` — `escuchar` filtra `orgId ==`, ordena por nombre (`localeCompare 'es'`). `cambiarCategoria(null)` borra el campo.
  - `crearCiclos(p: PuertoDatos) → { escuchar(orgId, cb, err): () => void; crearYAbrir(ctx, nombre: string, ciclos: CicloDoc[]): Promise<string>; cerrar(id: string): Promise<void> }` — `escuchar` devuelve `ordenarCiclos`. `crearYAbrir`: rechaza nombre vacío o repetido (trim + minúsculas) con `ErrorApp('validacion', 'Ya existe un ciclo llamado "<nombre>".')`; crea `{nombre, activo:false, ownerId, orgId, creadoEn: HORA_SERVIDOR}`, luego `lote` cerrando los abiertos y `actualizar(id, {activo:true})` (mismo orden que la web).
  - `sugerirNombreCiclo(ciclos: CicloDoc[]): string` → `"Ciclo N"` con N = cantidad + 1, saltando nombres ya usados.
- [ ] **Step 1: Write the failing tests** con `dobleDatos()`: crear equipo escribe exactamente `{nombre:'Orión', activo:true, ownerId:'u1', orgId:'o1'}` (sin `category` si no se da); `crearYAbrir` con un abierto `c0` produce escrituras en orden `crear ciclos`, `lote [actualizar c0 {activo:false}]`, `actualizar nuevo {activo:true}`; nombre repetido `' ciclo 1 '` vs `'Ciclo 1'` lanza `validacion` sin escribir; `sugerirNombreCiclo([])` → `'Ciclo 1'`; con `['Ciclo 1','Ciclo 2']` → `'Ciclo 3'`; con `['Ciclo 2']` → `'Ciclo 3'` (N = 2 ya usado, salta).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test -w @agilelabs/mobile` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): datos de equipos y ciclos`.

### Task 8: Pantalla "Tus equipos"

**Files:**
- Create: `apps/mobile/src/features/equipos/TusEquipos.tsx`, `.../equipos/HojaEquipo.tsx` (crear / categoría), `.../equipos/TarjetaEquipo.tsx`, `.../equipos/CicloActual.tsx`, `.../ui/Medidor.tsx` (medidor de 4 segmentos), `.../ui/Hoja.tsx` (hoja modal), `.../ui/confirmar.ts` (`Alert.alert` en nativo / `window.confirm` en web)
- Modify: `apps/mobile/app/(app)/index.tsx` (apunta a `TusEquipos`); borrar `src/features/inicio/InicioVacio.tsx` y su uso en `test/cuenta/dobles.tsx` (sustituir por `TusEquipos` con datos vacíos)
- Test: `apps/mobile/test/equipos/tus-equipos.test.tsx`

**Interfaces:**
- Consumes: Tasks 6–7; `respuestasDelCiclo`, `estadisticasEquipo`, `cicloObjetivo` (dominio); respuestas del ciclo actual vía `respuestas.escucharOrg` (se define aquí: `crearRespuestas(p).escucharOrg(orgId, cb, err)` con filtro `orgId ==`, en `apps/mobile/src/data/respuestas.ts`; Task 11 añade más métodos).
- Produces: componentes `Medidor({ paso: 1|2|3|4 })`, `Hoja`, `confirmar(titulo, mensaje, { destructivo?: boolean }): Promise<boolean>` reutilizados después.
- Contenido (mock `project/coach/Equipos`): cabecera "Tus equipos"; bloque ciclo actual (`CicloActual`: nombre + "Abierto"/"Cerrado", respuestas del ciclo en toda la org, botones "Nuevo ciclo" → `/ciclo/nuevo`, "Cerrar ciclo" → Task 9; sin ciclos: "Todavía no tienes ciclos" + "Nuevo ciclo"); lista de equipos activos con `%`, `Medidor`, nivel o "Sin respuestas", ícono QR → `/equipo/[id]/qr`, toque → `/equipo/[id]`; "Archivados (N)" plegado; botón "Nuevo equipo" → `HojaEquipo`. Menú del equipo (toque largo y botón ⋯): "Categoría", "Archivar"/"Activar", "Eliminar" (confirmación destructiva: "Se elimina el equipo y su página para el equipo. Las respuestas no se borran, pero dejarán de verse.").
- [ ] **Step 1: Write the failing tests** (RNTL, doble de datos): vacío muestra "Crea tu primer equipo"; con 2 equipos y respuestas del ciclo abierto muestra `68 %` y "Maduro" para el que tiene datos y "Sin respuestas" para el otro; crear equipo desde la hoja llama `crear` con el nombre; nombre vacío deshabilita "Crear"; archivar mueve el equipo a "Archivados"; eliminar pide confirmación y, al aceptar, llama `borrar`; error `permission-denied` al crear muestra el mensaje en español y deja la hoja abierta con el texto.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test -w @agilelabs/mobile` → PASS (incluidas las pruebas de cuenta de 4.1).
- [ ] **Step 5: Commit** `feat(mobile): pantalla Tus equipos`.

### Task 9: Nuevo ciclo y cerrar ciclo

**Files:**
- Create: `apps/mobile/app/(app)/ciclo/nuevo.tsx`, `apps/mobile/src/features/ciclos/NuevoCiclo.tsx`, `.../ciclos/CerrarCiclo.tsx`
- Create: `packages/domain/src/cierre.ts` (+ export) y `packages/domain/test/cierre.test.ts`
- Test: `apps/mobile/test/ciclos/nuevo-ciclo.test.tsx`

**Interfaces:**
- Produces: `resumenCierre(equipos: {id: string; nombre: string; activo: boolean}[], respuestas: (RespuestaCiclo & {equipoId?: string})[], ciclo: CicloRef): { respuestas: number; equiposConRespuestas: number; equiposSinRespuestas: string[] }` (nombres de equipos activos sin respuestas, ordenados) — misma información que `CloseCycleModal.vue`.
- Pantalla Nuevo ciclo (mock `NuevoCiclo`): campo nombre con `sugerirNombreCiclo`; si hay ciclo abierto, aviso "Se cerrará «<nombre>»."; "Crear y abrir" → `crearYAbrir` → vuelve a Tus equipos. Cerrar ciclo: `Hoja` con el resumen y "Cerrar ciclo".
- [ ] **Step 1: Failing tests**: `resumenCierre` con 3 equipos activos (2 con respuestas) y 1 inactivo → `{respuestas:5, equiposConRespuestas:2, equiposSinRespuestas:['Delta']}`; pantalla: con ciclo abierto "Q1" muestra "Se cerrará «Q1»."; nombre repetido muestra el error bajo el campo sin navegar; éxito navega atrás.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** dominio + app → PASS.
- [ ] **Step 5: Commit** `feat(mobile): nuevo ciclo y cerrar ciclo`.

### Task 10: QR, copiar y compartir

**Files:**
- Install (en `apps/mobile`): `npx expo install react-native-svg react-native-qrcode-svg expo-clipboard`
- Modify: `apps/mobile/src/config/env.ts` (`urlEncuesta`: prod `https://agile-assessment-5a117.web.app`; dev `https://agilelabs-dev.web.app`)
- Create: `apps/mobile/src/data/enlaces.ts`, `apps/mobile/src/features/equipos/QrEquipo.tsx`, `apps/mobile/app/(app)/equipo/[id]/qr.tsx`
- Modify: `apps/mobile/README.md` (en dev el link aún no abre una encuesta: el hosting de dev no existe hasta 4.3; para responder en dev usar `scripts/sembrar-respuestas-dev.mjs`, Task 11)
- Test: `apps/mobile/test/data/enlaces.test.ts`, `apps/mobile/test/equipos/qr.test.tsx`

**Interfaces:**
- Produces: `crearEnlaces(p: PuertoDatos, urlBase: string) → { enlaceEquipo(orgId: string, equipoId: string): Promise<string> }` — busca en `portales` (`orgId ==`, `teamId ==`) el token; si no hay, `llamar('resolverEnlaceEquipo', {workspaceId: orgId, equipoId})` y usa su `token`; devuelve `${urlBase}/e/${token}`. Revisar en `functions/index.js:971-995` la forma exacta de la respuesta.
- Pantalla: nombre del equipo + ciclo abierto (o aviso "No hay ciclo abierto: la encuesta no recibe respuestas" con "Nuevo ciclo"); QR (`react-native-qrcode-svg`, con `accessibilityLabel` "Código QR de la encuesta de <equipo>"); link visible; "Copiar link" (`expo-clipboard`, confirma "Link copiado"); "Compartir" (`Share.share({ message: 'Responde la encuesta de <equipo>: <url>' })`).
- [ ] **Step 1: Failing tests**: `enlaceEquipo` usa el token de `portales` sin llamar al callable; sin portal llama `resolverEnlaceEquipo` una vez; pantalla muestra el link y "Copiar link" llama `setStringAsync` con él; "Compartir" llama `Share.share` con el mensaje exacto.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(mobile): QR del equipo con copiar y compartir`.

### Task 11 (cierre de tramo 2): sembrado de respuestas en dev, build y PR

**Files:**
- Create: `scripts/sembrar-respuestas-dev.mjs`

**Interfaces:**
- Script Node con `firebase-admin` y credenciales por defecto de gcloud (ADC del usuario): `node scripts/sembrar-respuestas-dev.mjs --equipo <id> --n 5 [--ciclo <nombre>]`. **Aborta si el proyecto no es `agilelabs-dev`** (constante fija, sin opción para cambiarlo). Lee el equipo y el ciclo abierto (o el dado), genera N respuestas aleatorias con `calcResults` + `buildResponseDoc` del dominio, roles variados, comentarios de ejemplo, `fecha` = ahora, y añade `orgId`, `equipoId`, `ciclo`, `cicloId`, `ownerId` como hace `enviarRespuesta`. Escribe en `respuestas`.

- [ ] **Step 1: Implement** el script.
- [ ] **Step 2: Build** APK preview con las librerías nativas nuevas: `cd apps/mobile && npx eas build -p android --profile preview` (ver `reference` en README); instalar en el emulador `chambaya`.
- [ ] **Step 3: Verificar** en el emulador contra dev, con la cuenta de prueba de dev: crear 2 equipos → nuevo ciclo → ver QR, copiar y compartir → sembrar 4 respuestas a un equipo con el script → Tus equipos muestra su % sin recargar → archivar y activar → cerrar ciclo con resumen → eliminar un equipo.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm run test:all` → verde; push, PR "4.2 tramo 2: equipos, ciclos y QR", CI verde. Avisar que mergear publica en producción (aquí solo cambian app y scripts; web y funciones sin cambios) y mergear con OK del usuario.

---

## Tramo 3 — Resultados e IA (PR 3)

Rama: `feature/4.2-resultados`. Requiere para probar IA en dev: el usuario configura `ANTHROPIC_API_KEY` en `agilelabs-dev` con una clave de bajo límite (`firebase functions:secrets:set ANTHROPIC_API_KEY --project dev`) — **punto de control: pedírselo antes de la verificación de Task 14**.

### Task 12: Datos de respuestas e IA

**Files:**
- Modify: `apps/mobile/src/data/respuestas.ts`
- Create: `apps/mobile/src/data/ia.ts`
- Test: `apps/mobile/test/data/respuestas.test.ts`, `apps/mobile/test/data/ia.test.ts`

**Interfaces:**
- Consumes: Task 6; `claveAnalisisIA`, `RespuestaEquipo` (dominio); `VERSION_CONSENTIMIENTO_IA` (dominio).
- Produces:
  - `respuestas.escucharEquipo(orgId: string, equipoId: string, cb: (rs: RespuestaEquipo[]) => void, err): () => void` (filtros `orgId ==`, `equipoId ==`).
  - `interface AnalisisIA { narrativa?: string; focusSesion?: unknown[]; agendaSesion?: unknown; sintesisComentarios?: unknown; resumenEjecutivo?: string; alertas?: unknown[]; generadoEn?: string; contextoCoach?: string }` (copiar los tipos reales de la salida JSON pedida en `functions/index.js` `buildTeamPrompt`).
  - `crearIA(p) → { escucharGuardado(teamId: string, ciclo: string, cb: (a: AnalisisIA | null) => void, err): () => void; generar(d: { teamId: string; ciclo: string; cicloId: string; contextoCoach?: string }): Promise<{ data: AnalisisIA; fromCache: boolean; uso: { usados: number; tope: number | null } }>; aceptarConsentimiento(): Promise<void> }`
  - `generar` traduce el error con `details.motivo === 'consentimiento-ia'` a `ErrorApp('consentimiento-ia', …)` y `resource-exhausted` a `ErrorApp('cupo-ia', 'Usaste todos los análisis de IA de este mes.')`.
  - `aceptarConsentimiento` = `llamar('activarIA', { activar: true, versionConsentimiento: VERSION_CONSENTIMIENTO_IA })`.
- [ ] **Step 1: Failing tests**: `escucharGuardado('t1','Q1 2026')` escucha `analisis_ia/t1_Q1_2026`; `generar` envía exactamente `{teamId, ciclo, cicloId, contextoCoach}`; errores de consentimiento y cupo se traducen a los códigos dichos.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): datos de respuestas y análisis IA`.

### Task 13: Detalle del equipo y Resultados

**Files:**
- Create: `apps/mobile/app/(app)/equipo/[id]/index.tsx`, `apps/mobile/src/features/resultados/DetalleEquipo.tsx` (cabecera + pestañas "Resultados · Plan"; Plan llega en Task 16 — hasta entonces la pestaña muestra "Pronto"), `.../resultados/Resultados.tsx`, `.../resultados/Radar.tsx`, `.../resultados/BarrasDimensiones.tsx`, `.../resultados/Alertas.tsx`, `.../resultados/Comentarios.tsx`, `.../resultados/SelectorCiclo.tsx`
- Test: `apps/mobile/test/resultados/resultados.test.tsx`, `apps/mobile/test/resultados/radar.test.tsx`

**Interfaces:**
- Consumes: Tasks 2, 12; `respuestasDelCiclo`, `estadisticasEquipo`, `brechasEntreRoles`, `preguntasPolarizadas`, `comentariosPorSeccion`, `cicloObjetivo`.
- Produces: `Radar({ valores: number[]; etiquetas: string[]; tamano?: number })` — polígono SVG de 6 ejes sobre 4 anillos (como el mock), `accessibilityLabel` = "Radar de seis dimensiones: <etiqueta> <valor> %, …". `useResultadosEquipo(equipoId, ciclo: CicloRef | null)` → `{ stats, brechas, polarizadas, comentarios, respuestas, cargando, error }` (reutilizado en Task 14 y 19).
- Contenido (mock `project/coach/Analisis` sin línea del ciclo anterior ni pestaña Evolución): selector de ciclo (por defecto `cicloObjetivo`); "Ciclo X · N respuestas"; `%` grande + `Medidor` + nivel; tarjeta "Seis dimensiones" con `Radar`; barras por dimensión con nivel; "Respuestas por rol" (`porRol`); `Alertas` solo si hay brechas o preguntas polarizadas ("Los <roleHigh> ven <dim> en <pctHigh> % y los <roleLow> en <pctLow> %"; "Opiniones divididas: <texto>"); `Comentarios` por sección con rol; tarjeta IA (Task 14). 0 respuestas: "Aún no hay respuestas en este ciclo" + "Ver QR".
- [ ] **Step 1: Failing tests**: con 3 respuestas sembradas muestra `%`, nivel y el `accessibilityLabel` del radar con los 6 valores; **`actualiza en vivo`**: emitir una 4.ª respuesta cambia "3 respuestas" a "4 respuestas" sin re-montar; brechas aparecen solo con ≥2 roles de ≥3 respuestas; cambiar el selector a un ciclo anterior muestra sus números; 0 respuestas muestra el estado vacío; el radar con valores `[0,0,0,0,0,0]` y `[100,…]` no lanza.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): resultados del equipo con radar en vivo`.

### Task 14: Tarjeta de IA y consentimiento

**Files:**
- Create: `apps/mobile/src/features/ia/TarjetaIA.tsx`, `.../ia/HojaConsentimiento.tsx`, `.../ia/ResultadoIA.tsx`
- Test: `apps/mobile/test/ia/tarjeta-ia.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 (`respuestasNuevasDesde`), 12, 13.
- Produces: `useAnalisisIA(teamId, ciclo: CicloRef | null, respuestasCiclo)` → `{ guardado: AnalisisIA | null; nuevas: number; generar(contexto?: string): Promise<void>; generando: boolean; uso: {usados; tope} | null; error: ErrorApp | null; pedirConsentimiento: boolean; aceptarYReintentar(): Promise<void> }` (Facilitar lo reutiliza).
- Comportamiento (spec §3 IA): al montar solo escucha `analisis_ia` (nunca llama `generar`); con guardado muestra `ResultadoIA` (secciones plegables: resumen, narrativa, foco de sesión, agenda, síntesis de comentarios, alertas) y "Generado el <fecha>"; `nuevas > 0` → "Hay N respuestas nuevas desde este análisis"; botón "Generar análisis" (sin guardado) o "Actualizar análisis"; con <3 respuestas, deshabilitado y "Falta 1 respuesta" / "Faltan N respuestas"; campo "Contexto para la IA (opcional)"; error `consentimiento-ia` abre `HojaConsentimiento` (texto: "Para generar el análisis enviamos los comentarios del equipo, sin nombres, a Claude (Anthropic). Solo se envían cuando tú lo pides." + versión del dominio) → "Aceptar y continuar" → `aceptarConsentimiento` → reintenta; `cupo-ia` muestra el mensaje; tras generar muestra "Usaste U de T análisis este mes" (o nada si `tope` es null).
- [ ] **Step 1: Failing tests**: montar con guardado no llama `generar` (spy del puerto: 0 llamadas a `analyzeTeamWithClaude`); guardado con `generadoEn` anterior a 2 respuestas → "Hay 2 respuestas nuevas"; 2 respuestas → botón deshabilitado y "Falta 1 respuesta"; 1 respuesta → "Faltan 2 respuestas"; flujo consentimiento: primer `generar` falla con `consentimiento-ia`, aceptar llama `activarIA` y reintenta una vez; `cupo-ia` muestra "Usaste todos los análisis de IA de este mes."
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): análisis IA sin gastar cupo al abrir`.

### Task 15 (cierre de tramo 3): verificación y PR

- [ ] Punto de control: confirmar con el usuario la clave de Anthropic en dev.
- [ ] Build preview si cambió lo nativo (no debería) e instalar. En dev: sembrar 2 respuestas → resultados muestran IA deshabilitada → sembrar 2 más mientras la pantalla está abierta → se actualiza en vivo → generar IA (consentimiento la primera vez) → salir y volver: el análisis aparece sin llamar al servidor (ver en `firebase functions:log --project dev` que no hay nueva invocación) → sembrar 1 → aviso "1 respuesta nueva" → "Actualizar análisis".
- [ ] `npm run lint && npm run typecheck && npm run test:all`; PR "4.2 tramo 3: resultados e IA"; CI; aviso y merge con OK.

---

## Tramo 4 — Plan y publicar (PR 4)

Rama: `feature/4.2-plan-publicar`.

### Task 16: Datos y pantalla del plan

**Files:**
- Create: `apps/mobile/src/data/planes.ts`, `apps/mobile/src/features/plan/Plan.tsx`, `.../plan/HojaAccion.tsx`
- Modify: `apps/mobile/src/features/resultados/DetalleEquipo.tsx` (pestaña Plan)
- Test: `apps/mobile/test/data/planes.test.ts`, `apps/mobile/test/plan/plan.test.tsx`

**Interfaces:**
- Produces:
  - `type EstadoPlan = 'pendiente' | 'en-curso' | 'completado'`
  - `interface Accion { id: string; equipoId: string; iniciativa: string; responsable: string; fechaObjetivo: string; estado: EstadoPlan; ciclo: string; dimension: string; updatedByTeam?: boolean; updatedByTeamAt?: number; fechaCreacion?: number }`
  - `crearPlanes(p) → { escucharEquipo(orgId, equipoId, cb, err): () => void; crear(ctx, equipo: Equipo, d: { iniciativa: string; responsable?: string; fechaObjetivo?: string; dimension?: string; ciclo: string }, portalToken: string | null): Promise<string>; cambiarEstado(id: string, e: EstadoPlan): Promise<void>; borrar(id: string): Promise<void> }` — `escucharEquipo` ordena por `fechaCreacion` descendente; `crear` escribe los campos de Global Constraints (`ownerId`/`orgId` del equipo, `equipoNombre` = nombre del equipo, `fechaCreacion: HORA_SERVIDOR`, `portalToken` solo si no es null).
  - `HojaAccion({ equipo, cicloPorDefecto: string, dimensionPorDefecto?: string, onCreada })` — reutilizada por Facilitar.
- Contenido (mock `project/coach/Plan`): grupos "Pendiente · En curso · Completado"; tarjeta con iniciativa, responsable, fecha, dimensión, ciclo y marca "Actualizado por el equipo" si `updatedByTeam`; tocar el estado lo avanza (pendiente → en-curso → completado → pendiente); borrar con `confirmar` ("¿Eliminar esta acción?"); "+ Acción" abre `HojaAccion` (ciclo = abierto por defecto; dimensión de `DIMS`).
- [ ] **Step 1: Failing tests**: `crear` escribe exactamente los campos esperados con y sin token; `cambiarEstado` escribe `{estado, updatedByTeam:false}`; pantalla agrupa por estado; marca "Actualizado por el equipo"; iniciativa vacía deshabilita "Agregar"; error de red al cambiar estado muestra mensaje y deja el estado anterior.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): plan de acción del equipo`.

### Task 17: Publicar, despublicar, regenerar link

**Files:**
- Create: `apps/mobile/src/data/publicacion.ts`, `apps/mobile/src/features/publicar/BotonPublicar.tsx`, `.../publicar/Publicado.tsx`, `apps/mobile/app/(app)/equipo/[id]/publicado.tsx`
- Modify: `DetalleEquipo.tsx` (acción "Publicar al equipo" y menú ⋯ con "Despublicar", "Regenerar link")
- Test: `apps/mobile/test/data/publicacion.test.ts`, `apps/mobile/test/publicar/publicar.test.tsx`

**Interfaces:**
- Consumes: `cicloObjetivo`; `crearEnlaces` (Task 10); portal del equipo (`portales`, `orgId ==`, `teamId ==`) para saber `publicaciones[cicloId]`.
- Produces: `crearPublicacion(p) → { escucharPortal(orgId, equipoId, cb, err): () => void; publicar(teamId: string, cicloId: string): Promise<void>; despublicar(teamId: string, cicloId: string): Promise<void>; regenerarEnlace(teamId: string): Promise<void> }` — argumentos exactos según `functions/index.js:997-1041`. Error `sin-respuestas` → `ErrorApp('sin-respuestas', 'Este ciclo aún no tiene respuestas para publicar.')`.
- Comportamiento: ciclo objetivo = `cicloObjetivo(ciclos)`; botón "Publicar al equipo" o "Republicar" si `publicaciones[cicloId]` existe; con <3 respuestas `confirmar` "Solo hay N respuestas. Con pocas respuestas el resultado puede identificar a alguien. ¿Publicar igual?"; éxito navega a `Publicado` (mock: "Publicado" + link + "Compartir"); "Despublicar" con confirmación; "Regenerar link" con confirmación destructiva "El QR y el link actuales dejarán de funcionar. Tendrás que compartir el nuevo."
- [ ] **Step 1: Failing tests**: botón dice "Republicar" con publicación existente; 2 respuestas pide confirmación y cancelar no llama al callable; `sin-respuestas` muestra el mensaje; éxito navega a `/equipo/t1/publicado`; regenerar pide confirmación.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): publicar al equipo`.

### Task 18 (cierre de tramo 4): verificación y PR

- [ ] En dev: crear 2 acciones → cambiar estados → publicar con 2 respuestas (confirmación) → leer `portales` del equipo en la consola de dev y ver `publicaciones[cicloId].snapshot` → republicar → regenerar link (el QR cambia) → despublicar.
- [ ] Lint, typecheck, tests; PR "4.2 tramo 4: plan y publicar"; CI; aviso y merge con OK.

---

## Tramo 5 — Facilitar (PR 5)

Rama: `feature/4.2-facilitar`.

### Task 19: Pasos de facilitación en el dominio

**Files:**
- Create: `packages/domain/src/facilitacion.ts` (+ export), `packages/domain/test/facilitacion.test.ts`

**Interfaces:**
- Produces:
  - `preguntasCoaching(dimKey: string, pct: number): string[]` — `COACHING_QUESTIONS[dimKey][pct <= 33 ? 0 : pct <= 66 ? 1 : 2]`, `[]` si no existe.
  - `type PasoFacilitacion = { tipo: 'portada' } | { tipo: 'ia-narrativa' } | { tipo: 'dimension'; dimKey: string } | { tipo: 'ia-foco' } | { tipo: 'cierre' }`
  - `pasosFacilitacion(ia: { narrativa?: unknown; focusSesion?: unknown } | null): PasoFacilitacion[]` — portada, `ia-narrativa` si hay narrativa, las 6 dimensiones en orden de `DIMS`, `ia-foco` si hay foco, cierre (igual que `FacilitarApp.vue:293-300`).
- [ ] **Step 1: Failing tests**: sin IA → 8 pasos (portada, 6 dimensiones, cierre); con narrativa y foco → 10 en el orden dicho; `preguntasCoaching('eventos', 33)` = primer grupo, `(…, 34)` segundo, `(…, 67)` tercero; clave desconocida → `[]`.
- [ ] **Step 2–4:** Run FAIL → implement → PASS. **Step 5: Commit** `feat(domain): pasos de facilitación`.

### Task 20: Pantalla Facilitar adaptable

**Files:**
- Install: `npx expo install expo-keep-awake` (en `apps/mobile`)
- Create: `apps/mobile/app/(app)/equipo/[id]/facilitar.tsx`, `apps/mobile/src/features/facilitar/Facilitar.tsx`, `.../facilitar/PasoGuia.tsx` (teléfono), `.../facilitar/PasoPresentacion.tsx` (ancho), `.../facilitar/contenidoPaso.ts` (qué mostrar en cada paso, puro)
- Modify: `DetalleEquipo.tsx` (acción "Facilitar sesión")
- Test: `apps/mobile/test/facilitar/facilitar.test.tsx`

**Interfaces:**
- Consumes: `useResultadosEquipo` (Task 13), `useAnalisisIA` (Task 14), `HojaAccion` (Task 16), Task 19.
- Produces: disposición por ancho con `useWindowDimensions`: `width >= 768` → `PasoPresentacion`, si no → `PasoGuia`.
- Contenido: portada (equipo, ciclo, fecha, `%`, nivel, N respuestas; si no hay análisis guardado, "Generar análisis" usando `useAnalisisIA`); dimensión (título de sección, `%`, `Medidor`, nivel, `preguntasCoaching`, y lo que diga la IA de esa dimensión — tomar de `FacilitarApp.vue` cómo cruza alertas/foco por dimensión); foco IA; cierre (acciones creadas en esta sesión + "Agregar acción"). Guía: botón fijo "+ Acción al plan" que abre `HojaAccion` con `dimensionPorDefecto` = la del paso; avance con deslizar (gesture handler) y botones ‹ ›; "Paso k de n". Presentación: tipografía grande, sin botón de acción visible, avance con ‹ › y teclas ←/→ en web. `useKeepAwake()` mientras está abierta.
- [ ] **Step 1: Failing tests**: con ancho 390 se ve "+ Acción al plan" y "Paso 1 de 8"; con ancho 1024 no se ve "+ Acción al plan"; avanzar a la dimensión `eventos` con 75 % muestra las preguntas del tercer grupo; crear acción desde el paso `eventos` llama `planes.crear` con `dimension: 'eventos'` y aparece en el cierre; con análisis guardado hay 10 pasos y la portada no ofrece generarlo; al montar no se llama `analyzeTeamWithClaude`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(mobile): facilitar sesión adaptable`.

### Task 21 (cierre de 4.2): verificación completa, docs y PR

- [ ] Build preview (por `expo-keep-awake`) e instalar en `chambaya`.
- [ ] Recorrido completo del spec §6 en dev: crear equipo → nuevo ciclo → compartir QR → sembrar 3+ respuestas → resultados en vivo → consentimiento + IA → facilitar en vertical y horizontal (crear 2 acciones) → plan las muestra → publicar → ver el portal publicado (`portales` en consola de dev) → despublicar → cerrar ciclo. Ningún documento nuevo en producción (revisar `respuestas` y `equipos` recientes en prod: ninguno de estas pruebas).
- [ ] Web local: `npm run web -w @agilelabs/mobile`, abrir Facilitar a ≥768 px → presentación.
- [ ] Actualizar `apps/mobile/README.md` (pantallas, script de sembrado, clave IA en dev) y `DEUDA_TECNICA.md` (lo diferido: benchmark org, evolución, adjuntos IA, notas, renombrar equipo, borrar ciclos, webhooks de ciclo no se disparan desde la app).
- [ ] Lint, typecheck, tests; PR "4.2 tramo 5: facilitar"; CI; aviso y merge con OK. Actualizar la memoria del roadmap: 4.2 cerrado, siguiente 4.3.
