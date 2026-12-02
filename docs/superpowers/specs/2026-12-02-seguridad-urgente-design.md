# Diseño — Seguridad urgente (proyecto 1 de la hoja de ruta)

Fecha: 2026-12-02 · Estado: borrador para aprobación

## Intención
Cerrar los huecos que exponen datos entre clientes o permiten manipularlos, **antes** de
vender la herramienta, sin romper la web actual. La reestructuración completa (organizaciones,
API por Cloud Functions) llega en el proyecto 2; esto es el parche sólido sobre el modelo actual.

## Objetivos
- Ningún dato de un workspace legible por otro workspace ni por anónimos, salvo lo que
  el formulario público necesita.
- Respuestas anónimas validadas (forma, rangos, tamaños) y ligadas a un equipo activo real.
- Sin SSRF en webhooks. Sin scripts remotos sin control de integridad.

## No-objetivos
- Modelo de organizaciones / multi-coach (proyecto 2).
- Recalcular el puntaje en servidor (proyecto 2, vía `submitResponse` en Cloud Function).
- Rediseño visual.

## Hallazgos y cambio propuesto
| # | Hallazgo | Severidad | Cambio |
|---|---|---|---|
| S1 | `reportes` y `portales`: `read: if true` permite **listar** todos | Crítica | `allow get: if true; allow list: if false` (el token es el ID del documento). Admin lista los suyos con `list` filtrado por `ownerId == auth.uid` |
| S2 | `analisis_ia` legible por cualquier autenticado | Crítica | CF guarda `ownerId` en el documento; regla `read: if resource.data.ownerId == auth.uid \|\| isSuperAdmin()`. Script de backfill de `ownerId` para docs existentes (derivado de `equipos/{teamId}`) |
| S3 | `respuestas` create sin validación | Alta | Regla con lista blanca de campos, tipos, `answers` mapa con valores 0–3, límites de tamaño en textos, `rol` en lista, `fecha == request.time`, `equipos/{equipoId}` existe y está activo |
| S4 | `workspaces` público incluye `webhookUrl` | Alta | Mover `webhookUrl` a `workspaces_privado/{uid}` (solo dueño); CFs leen desde ahí; migración y limpieza del campo |
| S5 | Webhook acepta cualquier URL (SSRF) | Alta | En CF: solo `https`, resolver DNS y bloquear IPs privadas/loopback/link-local/metadata, timeout 5 s, sin redirects |
| S6 | `usuarios` legible por todo autenticado | Media | `read: if auth.uid == uid \|\| isSuperAdmin()` |
| S7 | `reportes` create sin chequear dueño | Media | `create: if request.resource.data.ownerId == auth.uid` |
| S8 | Scripts CDN sin SRI (qrcodejs, pptxgenjs) en admin | Media | Pasar a dependencias npm (`qrcode`, `pptxgenjs`) empaquetadas por Vite |
| S9 | `equipos`, `ciclos`, `configuraciones` con list público | Baja (residual) | `get` público se mantiene; `list` se mantiene solo con filtro por `ownerId` (no se puede exigir el valor en reglas). Riesgo residual documentado: nombres de equipos enumerables conociendo el ID de workspace. Se elimina en proyecto 2 al pasar el formulario a Cloud Functions |
| S10 | Sin App Check | Media | Activar Firebase App Check (reCAPTCHA Enterprise en web) en modo monitor primero, luego enforcement. **Requiere que el usuario cree la clave en la consola** |

### Añadidos tras revisar el código (2026-12-02)
| # | Hallazgo | Cambio |
|---|---|---|
| S11 | `respuestas` no tiene `ownerId`; el admin hace `respuestas.get()` sin filtro y filtra en cliente (con las reglas actuales un admin no-super no puede listar; un super_admin descarga todo) | Añadir `ownerId` a cada respuesta (validado en regla contra `equipos/{equipoId}.ownerId`), queries de admin/facilitar filtradas por `ownerId`, backfill |
| B1 | Bug de la migración a Vue (`99b227e`): `AssessmentApp.vue` guarda los puntajes por dimensión como `eventos`, `backlog`… en vez de `scoreEventos`, `scoreBacklog`… → el admin lee 0 | Usar `DIMS[].storeKey` al guardar; la migración copia los campos mal nombrados a los correctos |

**Ajuste a S3:** las reglas de Firestore no pueden recorrer un mapa, así que no pueden verificar que *cada* valor de `answers` esté entre 0 y 3. Se valida tipo, tamaño de mapas, campos permitidos y rangos de los puntajes; la validación valor a valor llega con `submitResponse` en el proyecto 2.

**Migración:** se ejecuta con una Cloud Function invocable solo por super_admin (`runSecurityMigration`), idempotente, para no requerir credenciales de servicio en el PC.

## Restricciones
- La web actual (admin, assessment, reporte, portal, facilitar) debe seguir funcionando.
- Datos históricos no se pierden: migraciones idempotentes, ejecutadas con Admin SDK.
- Tests de reglas con el emulador de Firestore (`@firebase/rules-unit-testing`) para cada regla cambiada.

## Enfoque
Se consideró (a) solo endurecer reglas, (b) mover todo lo público a Cloud Functions ya.
Se elige **(a) + validación de webhook + App Check**: cierra lo crítico en días; (b) se hace
en el proyecto 2 junto con el modelo de organizaciones para no rehacerlo dos veces.

## Verificación
- Suite de tests de reglas en emulador: anónimo no puede listar reportes/portales/analisis_ia;
  coach A no lee datos de coach B; respuesta malformada rechazada; respuesta válida aceptada.
- Prueba manual de los 5 flujos web tras deploy.
- `npm test` (96 tests) sigue en verde.

## Queda a criterio del constructor
Nombres de scripts de migración, estructura de los tests de reglas, límites exactos de tamaño de textos (propuesta: 2 000 caracteres por comentario).
