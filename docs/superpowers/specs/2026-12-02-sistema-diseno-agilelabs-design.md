# Diseño — Sistema de diseño AgileLabs y retoque visual de la web (proyecto 3 de la hoja de ruta)

Fecha: 2026-12-02 · Estado: borrador para aprobación

Referencia visual (mocks navegables e identidad): lienzo "AgileLabs — Identidad visual y mocks",
https://claude.ai/artifact/WfTrCFGfMFjfdPk1LL3RRR

## Intención
El producto se va a vender a coaches y empresas como **AgileLabs**. La primera impresión buscada:
*"esto es serio, se entiende en segundos y me dice qué hacer después"* (lema: **Claridad que se
convierte en acción**). El coach debe sentir que lo hace ver profesional ante su cliente; la empresa,
que son datos comparables en el tiempo; el equipo, que fue rápido y sirvió para algo.

Este proyecto crea el **sistema de diseño** (una sola fuente de tokens para web y la futura app
Expo) y aplica a la **web Vue actual un cambio de piel**: marca, colores, tipografía, niveles y
modo oscuro, sin cambiar su estructura. El rediseño completo de pantallas (el de los mocks) se
construye en el proyecto 4 (Expo), que reemplazará la web.

## Objetivos
- Un archivo fuente de tokens (color claro/oscuro, tipografía, espacio, radios) del que salen las
  variables CSS de la web y, más adelante, el tema de Expo.
- Las 5 páginas actuales (`admin`, `assessment-agile`, `equipo`, `reporte`, `facilitar`) usan los
  tokens: marca AgileLabs, paleta nueva, Space Grotesk + Inter, medidor de nivel de 4 segmentos.
- Modo oscuro en todas las páginas desde el inicio.
- Accesibilidad: texto ≥ 4.5:1 en ambos modos; el nivel nunca se comunica solo por color.

## No-objetivos
- Reorganizar pantallas, navegación o flujos de la web (eso se hace en Expo).
- Cambios de comportamiento: "Publicar al equipo", link permanente del portal, modo "con nombre"
  por defecto. Están decididos (ver *Decisiones de flujo*) pero van en un **proyecto aparte, justo
  después de este**, sobre la web actual.
- Logo definitivo y verificación del nombre AgileLabs (marca, dominio, tiendas): lo revisa el
  usuario después. El logo de los mocks se usa como provisional.
- Construir la app Expo.

## Anti-objetivos (sería un fracaso aunque funcione)
- Que la marca (coral) vuelva a significar datos, o un color de datos se use como marca.
- Niveles distinguibles solo por tono (rojo/verde).
- Dos fuentes de verdad de colores (tokens + hex sueltos que divergen).
- Romper exports (PDF, PPT, impresión) o el branding propio de cada coach.

## Identidad (decidida en los mocks)
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| ink (texto) | #15171F | #F3F2EE | texto principal |
| ink-2 | #4A4F5E | #C3C7D1 | texto secundario |
| ink-3 | #6B7080 | #A9AEBB | etiquetas, ejes |
| paper (fondo) | #F7F6F2 | #14161D | fondo de página |
| card | #FFFFFF | #1E2029 | superficies |
| line | #E4E2DB | #2E313C | bordes |
| track | #ECEAE4 | #2A2D38 | fondos de barras, segmentados |
| action (coral) | #C2441E (texto blanco) | #F08A63 (texto #15171F) | **solo** botón principal y énfasis de acción |
| action-soft | #FBE7DF / texto #9A3417 | #3A2620 / texto #F4A787 | chips "ciclo abierto", avisos |
| data-line | #1F7A6C | #4FB9A6 | barras de dimensión, línea y radar |

**Niveles** (escala ordinal de un solo tono, claro→oscuro en modo claro; invertida en oscuro):
| Nivel | Rango | Claro | Oscuro |
|---|---|---|---|
| Inicial | 0–40 | #D3EDE8 | #1F4D47 |
| En desarrollo | 41–65 | #8CCFC2 | #2E8576 |
| Maduro | 66–82 | #2F9C8B | #4FB9A6 |
| Avanzado | 83–100 | #0E5E54 | #9FE3D6 |

El nivel se muestra siempre con **etiqueta de texto + medidor de 4 segmentos** (segmentos llenos =
nivel). Los colores de nivel son relleno, nunca color de texto; el texto usa `ink`. Las 6
dimensiones dejan de tener color propio: se distinguen por nombre (las barras usan `data-line`).

**Gráficos con varias series** *(decisión de Claude tras la revisión)*: la tendencia por dimensión
(`EvolutionView`, 6 series) y la comparación de equipos (`AnalysisView`, N equipos) usan una paleta
categórica propia, en este orden fijo, validada con el validador de dataviz (daltonismo y visión
normal pasan en ambos modos):
| Orden | Claro | Oscuro |
|---|---|---|
| 1 | #00B894 | #00A888 |
| 2 | #6A4CE2 | #9887EF |
| 3 | #F2A600 | #D28E05 |
| 4 | #257DE0 | #338CED |
| 5 | #EE7FAC | #E24D8B |
| 6 | #008A17 | #0AAC23 |
Se asignan por entidad (la dimensión o el equipo conservan su color aunque cambie el filtro), nunca
por posición. En claro, tres tonos quedan bajo 3:1 contra la tarjeta: por eso estos gráficos llevan
siempre leyenda, y las líneas también se distinguen por marcador o trazo (no solo por color). Más de
6 equipos: los siguientes se agrupan o se muestran por separado; no se inventan colores. Coral nunca
entra en esta paleta. Fuera de estos gráficos, las dimensiones no tienen color.

**Estado seleccionado/activo** *(decisión de Claude)*: lo que hoy hace el azul `--accent` (pestaña
activa, opción elegida, chip seleccionado, fondos de resalte) pasa a `ink` (borde o relleno tinta
con texto `card`) y `track` para fondos suaves, como en los mocks. Las líneas de tendencia de una
sola serie usan `data-line`. El coral queda solo para la acción principal.

**Logo provisional** (SVG, viewBox 0 0 48 48): `rect` 48×48 rx 12 en `ink`; cuatro barras de ancho 5,
rx 1.5, en x = 9.5 / 17.5 / 25.5 / 33.5, con base en y = 35 y altos 8 / 13 / 18 / 24; las tres
primeras en `paper`, la última en #E8693F (coral aclarado para fondo oscuro). Versión invertida:
fondo `paper`, barras `ink`, última #C2441E.

**Tipografía**: Space Grotesk (títulos y cifras grandes) e Inter (texto). Escala: display 40/44,
título 28/32, subtítulo 20/26, cuerpo 17/26, secundario 15/22, etiqueta 13 en mayúsculas. Cifras con
`font-variant-numeric: tabular-nums`.
**Espacio** 4·8·12·16·24·32·48. **Radios** controles 10, tarjetas 16, chips en píldora. Sin sombras
pesadas ni desenfoques (portables a React Native). Objetivos táctiles ≥ 44 px.
**Voz**: tuteo, frases cortas, cada número acompañado de una lectura en palabras.

## Enfoques considerados
| Enfoque | A favor | En contra |
|---|---|---|
| **A. Tokens compartidos + cambio de piel de la web** (elegido) | Nada se hace dos veces; los clientes actuales ya ven la marca nueva; los tokens se reutilizan en Expo | Durante un tiempo la web tiene piel nueva con estructura vieja |
| B. Rediseñar ya toda la web Vue como los mocks | El producto nuevo se ve completo antes | Mucho trabajo que se descarta cuando Expo reemplace la web |
| C. Solo documentar e ir a Expo | Lo más rápido hacia tiendas | La web actual sigue con la marca vieja hasta entonces |

El usuario eligió **A**.

## Estado actual relevante (para el constructor)
- Variables CSS duplicadas: `assets/admin.css` (`--ink`, `--accent: #1a4fd6`, …) y bloques `:root`
  propios en `AssessmentApp.vue`, `EquipoApp.vue`, `ReporteApp.vue`, `FacilitarApp.vue`.
- Muchos hex sueltos: `TeamCard.vue` (~90), `AnalysisView.vue`, `EvolutionView.vue`,
  `FacilitarApp.vue`, y en JS legado `assets/admin-render.js` (~125) y `assets/admin-export.js` (~47).
- `assessment-config.js` define `LEVELS[].color/bg` (rojo→verde) y `DIMS[].color`; se usan para
  texto, fondos y barras en varias vistas (p. ej. `EquipoApp.vue`, `EvolutionView.vue`).
- Gráficos con Chart.js (`useRadarChart.js`, `AnalysisView.vue`, `EvolutionView.vue`,
  `admin-render.js`) con colores y fuente `'DM Sans'` escritos a mano.
- Fuentes desde Google Fonts (DM Sans / DM Serif Display) en los 5 HTML; la CSP de `firebase.json`
  permite `fonts.googleapis.com` / `fonts.gstatic.com`.
- Branding por workspace (`marca`, `logoUrl`, `colorAcento`): `colorAcento` sobrescribe `--accent`
  en el formulario y el portal del equipo.

## Diseño
1. **Fuente única de tokens** en un módulo compartido del repo (p. ej. `shared/tokens`), en formato
   que pueda leer tanto la web como Expo (JSON o JS/TS sin dependencias de DOM). De ahí se generan
   las variables CSS `--al-*` para claro y oscuro. Los valores son los de las tablas de arriba.
2. **Una hoja base** importada por las 5 páginas con las variables, tipografía y componentes base
   (botón principal/secundario/terciario, input, chip, segmentado, tarjeta, medidor de nivel, barra
   de dimensión). Los `:root` duplicados de los componentes se eliminan.
3. **Hex sueltos → tokens** en componentes Vue y JS legado. Al terminar no debe quedar un hex de
   la paleta vieja fuera de la fuente de tokens (excepto en exports, ver 7).
4. **Niveles**: `LEVELS` deja de llevar colores rojo→verde; el color de nivel sale de los tokens
   (relleno claro/oscuro). Donde hoy se pinta texto con `level.color`, pasa a `ink` + medidor/chip.
   `DIMS[].color` deja de usarse para pintar.
5. **Gráficos**: Chart.js lee colores y fuente de los tokens según el modo activo y se repinta al
   cambiar de modo. Radar: ciclo actual `data-line` con relleno suave; ciclo anterior gris
   punteado. Leyenda siempre que haya ≥ 2 series.
6. **Modo oscuro**: sigue la preferencia del sistema; el coach puede fijar claro/oscuro/sistema en
   el panel (se recuerda en el dispositivo). Formulario, portal y reporte siguen al sistema.
7. **Exports e impresión** (PDF, PPT, `@media print`, vista de impresión de facilitar): siempre en
   paleta clara con los colores nuevos.
8. **Marca**: nombre "AgileLabs" y logo provisional (4 barras, la última coral) en encabezados,
   `<title>` y favicon. El nombre vive en un solo lugar para poder cambiarlo.
9. **Branding del coach**: se mantiene. `colorAcento` solo reemplaza el color de **acción** en el
   formulario y el portal; si no alcanza 4.5:1 con el texto del botón, se usa texto oscuro o blanco
   según convenga. Su logo/`marca` reemplaza el de AgileLabs en esas páginas.
   *(Decisión de Claude)* Un `colorAcento` guardado igual al azul viejo por defecto (`#1a4fd6` o
   `#1a56db`) cuenta como "no configurado" y se usa el coral; se resuelve al leer, sin migrar datos.
   El selector de `TeamsView` deja de proponer el azul. En modo oscuro el color del coach se usa
   tal cual si llega a 3:1 contra `card` oscuro; si no, se aclara hasta llegar.
10. **Reporte compartido y exports** (decidido por el usuario): `ReporteApp`, PDF, PPT e informe de
   facilitación llevan la **marca del coach** (`marca`, `logoUrl`, `colorAcento` como color de
   acción/énfasis) y una línea discreta al pie **"Hecho con AgileLabs"**. Si el coach no configuró
   marca, sale AgileLabs (desaparece el respaldo "Assessment Agile"). Los colores de datos (niveles,
   `data-line`, paleta categórica) no cambian con la marca del coach.

## Decisiones de flujo (fuera de este proyecto, ya acordadas)
- El miembro entra por link/QR (WhatsApp, Teams) y se identifica con su nombre.
- Al enviar **no ve resultados ni portal**; el coach lleva el resultado a la Retro.
- El coach pulsa **"Publicar al equipo"** cuando quiera; entonces el portal muestra resultado y plan.
- El portal usa **un link/QR permanente por equipo**; publicar solo cambia lo que muestra.
- Se mantienen los 3 modos de anonimato (anónimo, solo rol, con nombre); **"con nombre" por defecto**.

## Lo que queda al constructor
- Formato exacto y ubicación del archivo de tokens y cómo se generan las variables (script,
  plugin de Vite o CSS escrito a mano verificado por test).
- Cómo se cargan las fuentes (alojarlas en el propio sitio es preferible; ajustar CSP en consecuencia).
- Orden de migración por página y cómo verificar visualmente (capturas antes/después con
  `npx vite preview`).
- Tests: contraste de los pares de tokens, que no queden hex viejos, y que los tests existentes
  (scoring, análisis) sigan pasando.
