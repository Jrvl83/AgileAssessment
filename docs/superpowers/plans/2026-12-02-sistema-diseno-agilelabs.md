# Sistema de diseño AgileLabs — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una fuente única de tokens (claro/oscuro) y el cambio de piel de las 5 páginas Vue actuales a la marca AgileLabs, con modo oscuro, sin cambiar estructura ni flujos.

**Architecture:** `shared/tokens.js` (ESM puro, sin DOM, reutilizable por Expo) es la fuente; un script genera `shared/tokens.css` (variables `--al-*` en `:root` y `[data-theme="dark"]`), verificado por test. `shared/base.css` + `shared/theme.js` se importan en las 5 entradas de página. Los componentes dejan sus `:root` y hex propios y usan variables; los gráficos leen colores de un helper que se repinta al cambiar de tema.

**Tech Stack:** Vue 3, Vite 5 (MPA), Vitest 2 (+ happy-dom para componentes), Chart.js 4, pptxgenjs, `@fontsource/inter`, `@fontsource/space-grotesk`.

**Spec:** `docs/superpowers/specs/2026-12-02-sistema-diseno-agilelabs-design.md` (leerlo antes de empezar; contiene todas las tablas de color).

## Global Constraints

- Valores de color: exactamente los de las tablas del spec (identidad, niveles, paleta categórica). Añadidos de este plan: `data-soft` claro `#E6F3F0` / oscuro `#1D3532`, `data-strong` claro `#0E5E54` / oscuro `#9FE3D6` (chip de nivel; contraste 6.71 y 8.98).
- Prefijo de variables CSS: `--al-` (p. ej. `--al-ink`, `--al-action`, `--al-level-3`, `--al-series-4`).
- Coral (`action`) solo en botón principal y énfasis de acción; nunca en datos ni en la paleta categórica.
- Texto ≥ 4.5:1 sobre su fondo en ambos modos; el nivel siempre lleva etiqueta de texto + medidor de 4 segmentos.
- Nombre de marca solo en `shared/brand.js` (`BRAND_NAME = 'AgileLabs'`).
- Exports e impresión siempre en paleta clara.
- Sin estructura ni flujos nuevos (no tocar "Publicar al equipo", modos de anonimato, etc.).
- Verificación visual con `npm run build` + `npx vite preview` (no `npm run dev`: rompe con `assessment-config.js`).
- Rama: `feature/sistema-diseno` (ya creada, con el spec commiteado).

## Review Focus

1. `colorAcento` con valor basura (`'azul'`, `'#12'`, `null`) → se usa el coral, sin error en consola. *(test en Task 3)*
2. Cambiar de tema con un gráfico visible → el gráfico se repinta con los colores del tema nuevo sin recargar. *(test en Task 5)*
3. `localStorage` no disponible (lanza al leer/escribir) → el tema sigue al sistema sin romper la página. *(test en Task 2)*
4. Color de coach muy claro (`#FFFF00`) en un botón → el texto del botón pasa a `#15171F` y se lee. *(test en Task 3)*
5. Imprimir o exportar estando en modo oscuro → salida en paleta clara. *(test en Task 9)*

---

### Task 1: Fuente de tokens y CSS generado

**Files:**
- Create: `shared/tokens.js`, `shared/color.js`, `scripts/build-tokens.mjs`, `shared/tokens.css` (generado)
- Modify: `package.json` (script `"tokens": "node scripts/build-tokens.mjs"`)
- Test: `tests/tokens.test.js`

**Interfaces:**
- Produces:
  - `shared/color.js`: `contrast(hexA: string, hexB: string): number` (WCAG 2.x), `isHex(v: unknown): boolean` (acepta solo `#RRGGBB`), `mix(hex: string, towardHex: string, t: number): string`.
  - `shared/tokens.js`: `export const color = { light: {...}, dark: {...} }` con claves `ink, ink2, ink3, paper, card, line, track, action, onAction, actionSoft, onActionSoft, dataLine, dataSoft, dataStrong, prev` (`prev` = `#6B7080` / `#A9AEBB`, serie del ciclo anterior); `export const levels = { light: [4 hex], dark: [4 hex] }` (índice 0 = Inicial); `export const series = { light: [6 hex], dark: [6 hex] }` en el orden del spec; `export const font = { display: "'Space Grotesk', system-ui, sans-serif", body: "Inter, system-ui, sans-serif" }`; `export const type = { display:[40,44], title:[28,32], subtitle:[20,26], body:[17,26], secondary:[15,22], label:[13,18] }`; `export const space = [4,8,12,16,24,32,48]`; `export const radius = { control:10, card:16, pill:999 }`.
  - `scripts/build-tokens.mjs` exporta `renderCss(tokens): string` y, al ejecutarse, escribe `shared/tokens.css`. Nombres: camelCase → kebab (`ink2` → `--al-ink-2`, `onAction` → `--al-on-action`), niveles `--al-level-1..4`, series `--al-series-1..6`, `--al-font-display`, `--al-font-body`, `--al-space-1..7`, `--al-radius-control|card|pill`. `:root` = claro; `[data-theme="dark"]` = solo colores oscuros.

- [ ] **Step 1: Escribir tests** en `tests/tokens.test.js`:
  - `contrast('#FFFFFF','#C2441E')` ≈ 5.07 (±0.01); `isHex('#12')` false; `isHex('#1a4fd6')` true.
  - Para cada modo, pares de texto ≥ 4.5: `ink/paper`, `ink/card`, `ink2/card`, `ink3/card`, `ink3/paper`, `onAction/action`, `onActionSoft/actionSoft`, `dataStrong/dataSoft`; y `dataLine/card` ≥ 3.
  - `series.light.length === 6`, no contiene `color.light.action` ni `color.dark.action`.
  - `levels.light` = `['#D3EDE8','#8CCFC2','#2F9C8B','#0E5E54']` y `levels.dark` = `['#1F4D47','#2E8576','#4FB9A6','#9FE3D6']`.
  - `renderCss(tokens)` === contenido de `shared/tokens.css` (sincronía; si falla: `npm run tokens`).
- [ ] **Step 2:** `npx vitest run tests/tokens.test.js` → FAIL (módulos no existen).
- [ ] **Step 3:** Implementar `shared/color.js`, `shared/tokens.js`, `scripts/build-tokens.mjs`; ejecutar `npm run tokens`.
- [ ] **Step 4:** `npx vitest run tests/tokens.test.js` → PASS.
- [ ] **Step 5:** Commit `feat(diseño): fuente única de tokens y CSS generado`.

### Task 2: Hoja base, fuentes locales y tema claro/oscuro

**Files:**
- Create: `shared/base.css`, `shared/theme.js`
- Modify: `src/pages/{admin,assessment,equipo,reporte,facilitar}.js` (importar `../../shared/base.css` y llamar `initTheme()` antes de `mount`), los 5 `.html` (quitar `<link>` de Google Fonts), `firebase.json` CSP (quitar `https://fonts.googleapis.com` de `style-src` y `https://fonts.gstatic.com` de `font-src`), `package.json` (deps `@fontsource/inter`, `@fontsource/space-grotesk`)
- Test: `tests/components/theme.test.js` (happy-dom)

**Interfaces:**
- Consumes: `shared/tokens.css` (Task 1).
- Produces (`shared/theme.js`):
  - `initTheme(): void` — lee preferencia, fija `document.documentElement.dataset.theme` a `'light'|'dark'`, escucha `prefers-color-scheme` cuando la preferencia es `'system'`.
  - `getThemePreference(): 'light'|'dark'|'system'` (clave `localStorage` `'al-theme'`, por defecto `'system'`).
  - `setThemePreference(p): void`.
  - `currentTheme(): 'light'|'dark'`.
  - `onThemeChange(cb: (t) => void): () => void` (devuelve función para desuscribirse; se dispara también por cambio del sistema).
- `shared/base.css`: importa `./tokens.css` y los pesos `@fontsource/inter` 400/500/600/700 y `@fontsource/space-grotesk` 500/600/700; `body` con `--al-paper`, `--al-ink`, `--al-font-body`; clases `.al-btn` (`--primary` coral, `--secondary` borde tinta, `--ghost`), `.al-input`, `.al-chip`, `.al-segmented`, `.al-card`, `.al-meter`; `@media print` fuerza los valores claros (`:root[data-theme="dark"]` → valores de `:root`). Además, **alias de compatibilidad** para variables viejas neutras: `--ink→--al-ink`, `--ink-muted→--al-ink-2`, `--ink-faint→--al-ink-3`, `--surface→--al-paper`, `--surface-2→--al-track`, `--surface-3→--al-line`, `--border→--al-line`. Las `--accent*`, `--green*`, `--amber*`, `--red*`, `--purple*` **no** se aliasan (se reescriben por uso en Tasks 6–8).

- [ ] **Step 1: Tests**: con `matchMedia` simulado oscuro y sin preferencia → `dataset.theme === 'dark'`; `setThemePreference('light')` → `'light'` y `onThemeChange` llamado con `'light'`; con `localStorage.getItem` que lanza → `initTheme()` no lanza y usa el sistema; cambio de `matchMedia` con preferencia `'system'` → dispara `onThemeChange`.
- [ ] **Step 2:** `npx vitest run tests/components/theme.test.js` → FAIL.
- [ ] **Step 3:** Implementar `theme.js`, `base.css`, cambios en entradas, HTML, CSP y dependencias (`npm i @fontsource/inter @fontsource/space-grotesk`).
- [ ] **Step 4:** Tests → PASS; `npm run build` sin errores; en `npx vite preview` cada página carga Inter (DevTools → fuentes) y no pide nada a `fonts.googleapis.com`.
- [ ] **Step 5:** Commit `feat(diseño): hoja base, fuentes locales y modo oscuro`.

### Task 3: Marca y color del coach

**Files:**
- Create: `shared/brand.js`, `public/favicon.svg`
- Modify: los 5 `.html` (`<title>` con "AgileLabs", `<link rel="icon" href="/favicon.svg">`)
- Test: `tests/brand.test.js`

**Interfaces:**
- Consumes: `contrast`, `isHex`, `mix` (Task 1); `color` (Task 1).
- Produces (`shared/brand.js`):
  - `BRAND_NAME = 'AgileLabs'`, `MADE_WITH = 'Hecho con AgileLabs'`.
  - `logoSvg({ size = 32, inverted = false } = {}): string` — geometría exacta del spec (sección *Logo provisional*).
  - `resolveAccent(colorAcento: unknown): string | null` — `null` si no es `#RRGGBB` o es `#1a4fd6`/`#1a56db` (sin distinguir mayúsculas).
  - `accentFor(theme: 'light'|'dark', colorAcento: unknown): { action: string, onAction: string }` — sin acento válido → tokens de marca; con acento: en oscuro aclara con `mix(hex,'#FFFFFF',t)` hasta `contrast(action, color.dark.card) >= 3`; `onAction` = `'#FFFFFF'` si contraste ≥ 4.5, si no `'#15171F'`.
  - `applyAccent(colorAcento: unknown): () => void` — escribe `--al-action`/`--al-on-action` en `document.documentElement` según `currentTheme()`, se reaplica con `onThemeChange`, devuelve desuscripción.
- `public/favicon.svg` = `logoSvg({ size: 48 })`.

- [ ] **Step 1: Tests**: `resolveAccent('azul')`, `('#12')`, `(null)`, `('#1A4FD6')`, `('#1a56db')` → `null`; `resolveAccent('#0a7cff')` → `'#0a7cff'`; `accentFor('light','#FFFF00').onAction === '#15171F'`; `accentFor('light', null)` → `{ action:'#C2441E', onAction:'#FFFFFF' }`; `accentFor('dark','#1a1a6e')` devuelve `action` con `contrast(action,'#1E2029') >= 3`; `logoSvg()` contiene 5 `<rect` y `#E8693F`.
- [ ] **Step 2:** `npx vitest run tests/brand.test.js` → FAIL.
- [ ] **Step 3:** Implementar `brand.js`, favicon y `<title>`s.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat(marca): AgileLabs, logo provisional y color del coach`.

### Task 4: Niveles y medidor

**Files:**
- Create: `src/components/ui/LevelMeter.vue`, `src/components/ui/LevelChip.vue`
- Modify: `assessment-config.js` (`LEVELS`, `DIMS`, `DIM_COLORS`)
- Test: `tests/scoring.test.js` (ampliar), `tests/components/LevelMeter.test.js`

**Interfaces:**
- Produces:
  - `LEVELS[i]` = `{ max, label, step: 1..4, color: levels.light[i], bg: '#E6F3F0', desc }` (rangos y `desc` sin cambios; `color`/`bg` quedan solo para exports en claro, con comentario apuntando a `shared/tokens.js`; no se importa ESM en este archivo CommonJS).
  - `DIMS[].color` se elimina; `DIM_COLORS` pasa a mapear cada `key` a `series.light[index]` (orden de `DIMS`) para exports.
  - `<LevelMeter :step="1-4" size="sm|md" />` — 4 segmentos, llenos `var(--al-level-k)` para k ≤ step, resto `var(--al-track)`; `role="img"` con `aria-label="Nivel {label}"`.
  - `<LevelChip :level="LEVELS item" :pct="number?" />` — fondo `--al-data-soft`, texto `--al-data-strong`, texto `"{label}"` o `"{label} · {pct} %"`.
- [ ] **Step 1: Tests**: `getLevel(40).step === 1`, `getLevel(41).step === 2`, `getLevel(82).step === 3`, `getLevel(83).step === 4`; `LEVELS.map(l=>l.color)` igual a `levels.light`; ningún `DIMS` tiene `color`; `LevelMeter` con `step=3` renderiza 3 segmentos con `var(--al-level-` y 1 con `var(--al-track)`; `LevelChip` con `pct=68` muestra `Maduro · 68 %`.
- [ ] **Step 2:** `npx vitest run tests/scoring.test.js tests/components/LevelMeter.test.js` → FAIL.
- [ ] **Step 3:** Implementar. Ajustar usos de `DIMS[].color`/`DIM_COLORS` que rompan el build (los repintados reales van en Tasks 5–8; aquí basta con que compile).
- [ ] **Step 4:** `npm test` → todo PASS (incluye tests previos).
- [ ] **Step 5:** Commit `feat(diseño): niveles en escala única y medidor de 4 segmentos`.

### Task 5: Gráficos con colores del tema

**Files:**
- Create: `src/composables/chartTheme.js`
- Modify: `src/composables/useRadarChart.js`, `src/components/AnalysisView.vue` (radar comparativo y tendencia org), `src/components/EvolutionView.vue`, `src/components/TeamCard.vue` (radar), `assets/admin-render.js` (gráficos)
- Test: `tests/components/chartTheme.test.js`

**Interfaces:**
- Consumes: `tokens` (Task 1), `currentTheme`, `onThemeChange` (Task 2).
- Produces (`chartTheme.js`):
  - `chartColors(theme = currentTheme()): { ink2, ink3, grid, dataLine, dataFill, prev, series: string[6] }` — `grid` = `line`, `dataFill` = `dataLine` con alfa 0.16.
  - `SERIES_POINT_STYLES = ['circle','rect','triangle','rectRot','star','crossRot']`.
  - `seriesStyle(i, theme?): { borderColor, backgroundColor, pointStyle, pointBackgroundColor }`.
  - `MAX_SERIES = 6`.
  - `useThemedChart(build: () => void): void` — llama `build` al cambiar de tema y se desuscribe en `onUnmounted`.
- Reglas: fuente de ejes `font.body`; radar de un equipo: actual `dataLine` + relleno, anterior (si existe) `prev` punteado `[4,4]`; `EvolutionView` asigna serie por índice de la dimensión en `DIMS`; `AnalysisView` asigna por índice en `compSorted` y el radar dibuja solo los primeros `MAX_SERIES`, mostrando bajo la leyenda "El radar muestra 6 equipos; la tabla, todos" cuando hay más. Leyenda visible siempre con ≥ 2 series.
- [ ] **Step 1: Tests**: `chartColors('dark').series` === `series.dark`; `chartColors('light').dataLine === '#1F7A6C'`; `seriesStyle(1,'light').pointStyle === 'rect'`; con `useThemedChart(build)` montado, `setThemePreference('dark')` llama `build` otra vez.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar `chartTheme.js` y migrar las 6 instancias de `new Chart` (`TEAM_PALETTE` y `'DM Sans'` desaparecen).
- [ ] **Step 4:** Tests → PASS; `npm run build` OK.
- [ ] **Step 5:** Commit `feat(gráficos): colores del tema y paleta categórica`.

### Task 6: Panel del coach (admin)

**Files:**
- Modify: `assets/admin.css` (eliminar su `:root` y reescribir con `--al-*`), `src/components/{AdminShell,AdminLogin,TeamsView,TeamCard,ConfigView,UsuariosView,QRModal,CloseCycleModal,PlanView,AnalysisView,EvolutionView}.vue`, `assets/admin-render.js` (HTML generado)
- Test: `tests/components/ThemeSwitch.test.js`
- Create: `src/components/ui/ThemeSwitch.vue`

**Interfaces:**
- Consumes: Tasks 2–5 (`.al-*`, `LevelMeter`, `LevelChip`, `setThemePreference`, `BRAND_NAME`, `logoSvg`).
- Produces: `<ThemeSwitch />` — segmentado Claro / Oscuro / Sistema ligado a `get/setThemePreference`, colocado en las acciones de `AdminShell`.
- Reglas de reescritura de `--accent*`: botón principal → `--al-action`/`--al-on-action`; pestaña activa, opción/rol/modo seleccionado → borde o fondo `--al-ink` con texto `--al-card`; fondos de resalte `--accent-light` → `--al-track`; enlaces → `--al-action`. `--green/--amber/--red` de estados (OK/aviso/error) → `--al-data-strong`/`--al-action-soft`+`--al-on-action-soft`/`--al-action` con icono o texto. Nivel mostrado → `LevelChip` + `LevelMeter`. Encabezado: logo + `BRAND_NAME`. `TeamsView` selector de color: valor por defecto `#C2441E`.
- [ ] **Step 1: Test**: `ThemeSwitch` marca `aria-pressed="true"` en la opción guardada y al pulsar "Oscuro" `getThemePreference() === 'dark'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar `ThemeSwitch` y migrar los archivos listados.
- [ ] **Step 4:** `npm test` PASS; `npm run build`; en `vite preview` revisar `admin.html` en claro y oscuro (login, Equipos, Análisis, Evolución, Plan, Configuración): sin azul viejo, texto legible, gráficos en colores nuevos. Capturas antes/después para el usuario.
- [ ] **Step 5:** Commit `feat(diseño): panel del coach con la marca AgileLabs`.

### Task 7: Formulario y portal del equipo

**Files:**
- Modify: `src/components/AssessmentApp.vue`, `src/components/EquipoApp.vue`
- Test: `tests/components/AssessmentApp.test.js`, `tests/components/EquipoApp.test.js` (ampliar)

**Interfaces:**
- Consumes: `applyAccent`, `BRAND_NAME`, `logoSvg` (Task 3); `LevelChip`, `LevelMeter` (Task 4); `useRadarChart` (Task 5).
- Reglas: borrar sus bloques `:root` y hex; `watch(branding.colorAcento)` / `watch(branding)` usan `applyAccent(...)` en vez de escribir `--accent`; sin `marca`/`logoUrl` se muestra logo + `BRAND_NAME`; barras de dimensión `--al-data-line` (sin color por dimensión); estados del plan con `.al-chip`.
- [ ] **Step 1: Tests**: con `colorAcento: '#FFFF00'` el `documentElement` termina con `--al-on-action: #15171F`; con `colorAcento: 'azul'` → `--al-action` no se sobrescribe (queda el del token); sin `marca` el encabezado contiene `AgileLabs`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Migrar ambos componentes.
- [ ] **Step 4:** `npm test` PASS; `vite preview` de `assessment-agile.html` y `equipo.html` en ancho 390 y escritorio, claro y oscuro, con y sin `colorAcento`.
- [ ] **Step 5:** Commit `feat(diseño): formulario y portal del equipo`.

### Task 8: Reporte compartido y facilitación

**Files:**
- Modify: `src/components/ReporteApp.vue`, `src/components/FacilitarApp.vue`
- Test: `tests/components/ReporteApp.test.js` (crear)

**Interfaces:**
- Consumes: `applyAccent`, `BRAND_NAME`, `MADE_WITH` (Task 3); Tasks 4–5.
- Reglas: igual que Task 7; `ReporteApp` muestra la marca del coach si existe (si no, AgileLabs) y su pie pasa de "Este reporte es de solo lectura · Assessment Agile" a "Este reporte es de solo lectura · Hecho con AgileLabs"; la vista de impresión de `FacilitarApp` usa valores claros.
- [ ] **Step 1: Test**: `ReporteApp` con `branding.marca = 'Acme Coaching'` muestra `Acme Coaching` en el encabezado y `Hecho con AgileLabs` en el pie; sin `marca` muestra `AgileLabs`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Migrar ambos.
- [ ] **Step 4:** `npm test` PASS; `vite preview` de `reporte.html` y `facilitar.html` en claro y oscuro.
- [ ] **Step 5:** Commit `feat(diseño): reporte compartido y facilitación`.

### Task 9: Exports (PDF, PPT, informe de facilitación)

**Files:**
- Modify: `assets/admin-export.js`
- Test: `tests/export-branding.test.js` (crear)

**Interfaces:**
- Consumes: `resolveAccent`, `BRAND_NAME`, `MADE_WITH`, `logoSvg` (Task 3); `color.light`, `levels.light`, `series.light` (Task 1).
- Produces: `exportBrand(state): { name: string, accent: string, footer: string }` exportada desde `admin-export.js` — `name = state.marca || BRAND_NAME`, `accent = resolveAccent(state.colorAcento) ?? color.light.action`, `footer = MADE_WITH`.
- Reglas: PPT (línea ~115) y informe de facilitación (~540) usan `exportBrand`; desaparecen los respaldos `'Assessment Agile'`, `'Assessment de Madurez Agile'`, `#1a56db`, `#1a4fd6`; el `DIM_COLORS` local (~551) se reemplaza por el de `assessment-config.js`; colores de nivel/datos desde tokens claros; pie "Hecho con AgileLabs" en cada export; fuentes `Inter`/`Space Grotesk` (en PPT, `Inter` con respaldo `Arial`). Los HTML de impresión fijan `data-theme="light"`.
- [ ] **Step 1: Tests**: `exportBrand({})` → `{ name:'AgileLabs', accent:'#C2441E', footer:'Hecho con AgileLabs' }`; `exportBrand({ marca:'Acme', colorAcento:'#1a4fd6' })` → `name 'Acme'`, `accent '#C2441E'`; el HTML del informe de facilitación generado contiene `data-theme="light"` y `Hecho con AgileLabs`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` PASS; generar en `vite preview` un PDF, un PPT y un informe con el panel en modo oscuro y comprobar que salen en claro con la marca correcta.
- [ ] **Step 5:** Commit `feat(exports): marca del coach con pie Hecho con AgileLabs`.

### Task 10: Barrido final y guardia contra la paleta vieja

**Files:**
- Create: `tests/no-legacy-palette.test.js`
- Modify: lo que el test encuentre

**Interfaces:**
- Consumes: todo lo anterior.
- Test: recorre `src/**/*.{vue,js}`, `assets/**/*.{js,css}`, `*.html` y `assessment-config.js` (excluye `shared/`, `dist/`, `node_modules/`) y falla si aparece (sin distinguir mayúsculas) alguno de: `#1a4fd6 #1a56db #0f35a0 #dce6ff #0d7a52 #d4f0e5 #a05c0a #fdefd6 #c0282a #fce8e8 #7c3aed #ede9fe #0891b2 #db2777 #0f1117 #5a5f72 #9198aa #fafaf8 #f2f1ed #e8e7e1 #dddbd4`, `DM Sans`, `DM Serif`, `fonts.googleapis`, `Assessment Agile`, `--accent`. Si alguno debe quedar a propósito, se añade a una lista de excepciones en el test con su motivo.

- [ ] **Step 1:** Escribir el test.
- [ ] **Step 2:** `npx vitest run tests/no-legacy-palette.test.js` → anotar fallos.
- [ ] **Step 3:** Corregir cada hallazgo con las reglas de Tasks 6–9.
- [ ] **Step 4:** `npm test` y `npm run lint` PASS; `npm run build` OK; recorrido completo en `vite preview` en claro y oscuro de las 5 páginas.
- [ ] **Step 5:** Commit `test(diseño): guardia contra la paleta y marca anteriores`.
