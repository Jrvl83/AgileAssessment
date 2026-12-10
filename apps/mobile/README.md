# AgileLabs — app móvil/web (Expo)

App Expo (Expo Router) del monorepo. Comparte `@agilelabs/domain` con la web Vue y las funciones.
Entornos Firebase y decisiones de acceso a datos: [`docs/entornos.md`](../../docs/entornos.md).

## Configuración local

Copiar `.env.example` a `.env.local` (ignorado por git) en `apps/mobile/`. Claves (solo nombres):

- `EXPO_PUBLIC_APP_ENV` (`development` para trabajo local)
- `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB`
- `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID`
- `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_IOS` (opcional)

Los tokens de depuración se crean en Consola de Firebase (proyecto `agilelabs-dev`) → App Check →
Apps → Administrar tokens de depuración. Nunca se escriben en el repositorio.

## Web (local)

```
cd apps/mobile
npm run web
```

Usa el proyecto `agilelabs-dev`; el dominio `localhost` está autorizado en App Check.

## Android — build de desarrollo (dev client)

```
cd apps/mobile
npx eas build -p android --profile development   # genera un APK interno
npx expo start --dev-client                      # con el APK instalado en el teléfono
```

## Android — APK de prueba independiente

```
cd apps/mobile
npx eas build -p android --profile preview
```

APK con el JS incrustado, contra `agilelabs-dev`. Es el que se instala en el teléfono para verificar.
Los builds en la nube no leen `.env.local`: necesitan la variable de EAS
`EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID` (visibilidad *sensitive*, solo en los entornos EAS
`development` y `preview`, nunca `production`). Si falta, el registro se rechaza por App Check.

## iOS

Pendiente: requiere cuenta de Apple Developer (proyecto 4.5, ver `DEUDA_TECNICA.md`).

## Cambiar de entorno

`APP_ENV` y `EXPO_PUBLIC_APP_ENV` deben tener el mismo valor (`development` o `production`);
`app.config.ts` lanza un error si no coinciden. Las variables del shell o del perfil EAS tienen
prioridad sobre `.env.local`. Los perfiles de `eas.json` ya las fijan: `development` y `preview`
usan `development`; `production` usa `production`.

Si falta `APP_ENV`, se asume `development`. Si falta `EXPO_PUBLIC_APP_ENV`, se descartan en silencio los tokens de depuración de App Check y el registro se rechaza con el mensaje de App Check.

Un build nativo de producción falla a propósito en prebuild hasta que existan las apps nativas y
los `google-services` de producción (4.5).

## Link y QR de la encuesta

La pantalla de QR de un equipo arma el link con `urlEncuesta` (`src/config/env.ts`). En desarrollo el
link aún no abre una encuesta: el hosting de dev no existe hasta 4.3. Para tener respuestas en dev usa
`scripts/sembrar-respuestas-dev.mjs`.

## Ciclo del coach (4.2)

Pantallas de la app para el coach:

- **Tus equipos:** lista de equipos del coach, punto de entrada al ciclo.
- **Nuevo ciclo / Cerrar ciclo:** abre y cierra un ciclo de evaluación. Los ciclos son de la organización,
  no de un equipo.
- **QR del equipo:** muestra el QR y el link de la encuesta, con copiar y compartir.
- **Resultados:** radar en vivo con las respuestas que van llegando.
- **Análisis IA:** muestra el último análisis guardado sin gastar cupo; "Actualizar" genera uno nuevo.
  Si la IA no está activada, un consentimiento permite activarla.
- **Plan de acción:** acciones derivadas de los resultados.
- **Publicar al equipo:** publica en el link del equipo la foto de los resultados del ciclo junto con el plan
  de acción; el menú ⋯ permite despublicar o regenerar el link.
- **Facilitar:** guía de la sesión paso a paso. En teléfono es una guía; con ancho ≥768 px pasa a modo presentación.

### Probar en desarrollo

- El link de la encuesta en dev no abre una encuesta hasta 4.3. Para tener respuestas, siembra datos:

  ```
  node scripts/sembrar-respuestas-dev.mjs --equipo <id> --n 5 [--ciclo <nombre>]
  ```

  El script apunta fijo a `agilelabs-dev`, necesita credenciales de gcloud (ADC) y haber compilado el
  dominio antes: `npm run build -w @agilelabs/domain`.
- La IA en dev necesita el secreto de Anthropic y redesplegar las funciones:

  ```
  npx firebase functions:secrets:set ANTHROPIC_API_KEY --project dev
  ```

  Usa una clave con límite de gasto bajo.
