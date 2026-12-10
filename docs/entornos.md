# Entornos Firebase

| Alias (`.firebaserc`) | Proyecto | Uso |
|---|---|---|
| `prod` (y `default`) | `agile-assessment-5a117` | Producción. Solo se despliega al mergear a `main` (CI). |
| `dev` | `agilelabs-dev` (nº 275952327883) | Desarrollo de las apps Expo y pruebas. Nunca datos reales. |

`default` sigue apuntando a producción para no cambiar el comportamiento previo de los comandos
sin `--project`. **Usar siempre `--project dev` o `--project prod` explícito.**

## agilelabs-dev — qué se creó (2026-12-09, con OK del usuario)

- Proyecto creado con `firebase projects:create`. Facturación: cuenta "Pago de Firebase"
  (la misma de producción; factura en PEN). Para liberar el cupo de 5 proyectos de esa cuenta
  se desvinculó la facturación de otro proyecto personal del usuario, que ya no usa.
- Presupuesto "agilelabs-dev ~10 USD": 40 PEN/mes, alertas al 50 %, 90 % y 100 %.
- Firestore `(default)` en `nam5` (igual que prod).
- Auth: email/contraseña habilitado.
- Secreto `ANTHROPIC_API_KEY` = `no-configurada` (la IA no se usa en 4.1; existe para que las
  funciones se desplieguen). Para probar IA en dev: `firebase functions:secrets:set
  ANTHROPIC_API_KEY --project dev` con una clave propia de bajo límite.
- Desplegadas reglas, índices y las 29 funciones (las mismas que prod).
- Apps registradas:
  - Web `1:275952327883:web:a382aab9bda85688378f4e`
  - Android `com.agilelabs.app.dev` → `1:275952327883:android:ee0633921af97c78378f4e`
  - iOS `com.agilelabs.app.dev` → `1:275952327883:ios:6f27db32c16ce3f8378f4e`
- App Check:
  - Web: reCAPTCHA Enterprise, clave `6LeNh0MuAAAAANRSPx6fT0nlJdpgS14myrvX53gs` (dominios
    `localhost`, `127.0.0.1`).
  - Tokens de depuración para web y Android registrados en la consola. **Los valores viven solo
    en `apps/mobile/.env.local` (ignorado por git)**: `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB`,
    `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID`. Si se pierde el archivo, crear tokens nuevos en
    Consola → App Check → Apps → Administrar tokens de depuración.
  - Play Integrity / App Attest reales: pendientes hasta tener cuentas de Google Play y Apple
    Developer (a más tardar proyecto 4.5).

Configuración web pública del proyecto dev (no es secreta):

```
apiKey: AIzaSyCpvjrq_N7CPmDOiYlnCMQg9YJhaPwdu-0
authDomain: agilelabs-dev.firebaseapp.com
projectId: agilelabs-dev
storageBucket: agilelabs-dev.firebasestorage.app
messagingSenderId: 275952327883
appId: 1:275952327883:web:a382aab9bda85688378f4e
```

## Desplegar a dev a mano

```
cd functions && npm ci && cd ..
npx firebase deploy --only firestore,functions --project dev
```

El `predeploy` compila `@agilelabs/domain` y lo copia a `functions/domain/`.

## CI → dev

- El job `deploy-dev` de `.github/workflows/deploy.yml` despliega `firestore,functions` (nunca
  hosting) a `agilelabs-dev` en PRs del mismo repositorio (los forks no reciben token OIDC) y en
  cada push a `main`, después de que pase el job de tests. El despliegue a producción no cambia.
- Autenticación sin clave (Workload Identity Federation): pool `github`, proveedor `github`,
  cuenta de servicio `github-deploy@agilelabs-dev.iam.gserviceaccount.com`.
- APIs habilitadas en dev para esto: `cloudbilling` (el despliegue de funciones comprueba que el
  proyecto tenga facturación) y `sts` (intercambio del token OIDC de GitHub por credenciales de Google).

## Notas

- El primer despliegue de `purgarCuentasEliminadas` falló en la compilación (proyecto recién
  creado) y pasó al reintentar solo esa función.
- Firebase avisa de imágenes de compilación sin limpiar en Artifact Registry (costo mínimo).
  Con firebase-tools 15 se puede fijar una política: `firebase functions:artifacts:setpolicy --project dev`.

## App Expo: acceso a Firebase (decisión del spike, 2026-12-09)

**Decisión:** SDK JS de Firebase (`firebase` 12) en todas las plataformas para Auth, Firestore y
Functions, y **App Check nativo** en Android/iOS con `@react-native-firebase/app` +
`@react-native-firebase/app-check`, cuyo token se entrega al SDK JS mediante un `CustomProvider`.
En web, App Check del SDK JS con `ReCaptchaEnterpriseProvider`.

- `apps/mobile/src/config/firebase.ts` (web) y `firebase.native.ts` (Android/iOS) cumplen el mismo
  contrato (`src/config/tipos.ts`); Metro elige el archivo por plataforma, así RNFB nunca entra al
  bundle web. Auth en nativo persiste con `getReactNativePersistence(AsyncStorage)`.
- `src/data/` es lo único que usa Firebase: `cuenta.ts` (lógica, sin SDK, probada con dobles),
  `puerto.ts` (adaptador al SDK JS) e `index.ts` (`cuenta` lista para usar).
- `development`: proveedor de depuración. Web en `localhost` usa `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB`;
  Android usa `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID` (iOS: `..._IOS`, opcional). Ver
  `apps/mobile/.env.example`.
- Firestore sin conexión: en web se usa `persistentLocalCache()` (IndexedDB). En Android/iOS el SDK JS no
  ofrece caché persistente en React Native, así que queda la caché en memoria: sin red se ven los datos ya
  cargados mientras la app siga abierta, pero no sobreviven a cerrarla. Firestore se inicializa una sola vez
  con `initializeFirestore` en `obtenerFirebase()`.
- `production`: el código ya elige Play Integrity / App Attest (con DeviceCheck de respaldo), pero
  las apps nativas de producción no están registradas: un build nativo con `APP_ENV=production`
  debería fallar en prebuild (el plugin de `@react-native-firebase/app` lanza si falta
  `googleServicesFile`; visto en su código, no ejecutado) y, si llegara a correr, `obtenerFirebase()`
  lanza `ErrorConfiguracion`, que la capa de datos propaga sin traducir (TODO 4.5).
- Tokens de depuración y builds: `EXPO_PUBLIC_APP_ENV` (se inyecta en el bundle) debe acompañar a
  `APP_ENV` con el mismo valor; `app.config.ts` falla si no coinciden (en producción es obligatoria).
  Solo un bundle con `EXPO_PUBLIC_APP_ENV=development` contiene los tokens; con `production` la rama
  se elimina al minificar (comprobado: `expo export --platform all` con `APP_ENV=production
  EXPO_PUBLIC_APP_ENV=production` y `.env.local` presente → 0 archivos con los tokens). Las variables
  del shell/EAS tienen prioridad sobre `.env.local`; aun así, lo más seguro es exportar producción
  sin `.env.local` en la máquina, y en EAS la variable del token debe tener alcance solo
  `development`/`preview`, nunca `production`.
- EAS: `.env.local` no viaja a EAS. Los builds que incrustan el JS (p. ej. `preview`) necesitan
  `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID` como variable de entorno de EAS; si falta, el proveedor
  de depuración genera un token no registrado y `completarRegistro` se rechaza.
- Archivos nativos de dev (públicos, no secretos): `apps/mobile/firebase/google-services.dev.json`
  y `GoogleService-Info.dev.plist`, obtenidos con `firebase apps:sdkconfig`.

- Una sola copia del SDK JS en los bundles: `@react-native-firebase/app` trae su propio `firebase@13.3.0`
  (anidado, para su modo web), pero en Android/iOS `app-check` resuelve `web/RNFBAppCheckModule.android.js`
  / `.ios.js`, que son módulos vacíos. Comprobado con el sourcemap de `expo export --platform android`
  (solo `firebase`/`@firebase/*` 12.12.1 del nivel raíz, nada de la copia anidada) y el bundle web
  (solo 12.12.1, sin RNFB). La copia 13.3.0 solo ocupa disco. No se alinea la app a 13: la web Vue
  de la raíz usa 12 y npm no puede deduplicar sin cambiarla.

**Por qué:** una sola implementación de datos para web y móvil (mismo SDK que la web Vue), App
Check nativo real en móvil (requisito del spec) y la alternativa "RNFB completo en nativo + SDK JS
en web" habría duplicado la capa de datos. RNFB obliga a usar builds de desarrollo (no Expo Go),
lo que ya era necesario.

**Evidencia del spike (proyecto dev, cuenta de prueba creada y luego borrada):**
- Web local: registro → `completarRegistro` (App Check obligatorio) OK; tras recargar, la sesión
  sigue; `sincronizarSesion` OK. Log del servidor: `verifications: {app: VALID, auth: VALID}`.
- Android (emulador, build local `npx expo run:android`): login → `completarRegistro` y
  `sincronizarSesion` OK; tras `am force-stop` y reabrir, el usuario sigue autenticado y
  `completarRegistro` vuelve a pasar.
- Sin red, el SDK JS de Functions lanza `functions/internal` con mensaje `internal` (status 0):
  `aErrorApp` lo trata como `sin-red` (los errores internos del servidor traen "Error interno.").
- Sin token de App Check, el servidor responde `functions/unauthenticated` con mensaje
  `Unauthenticated`. Ojo: `Unauthenticated` = ID token de Auth o App Check rechazado por el
  framework (firebase-functions lanza el mismo error en los tres casos: ID token inválido, App Check
  inválido o ausente); los handlers propios usan `No autenticado.`. `aErrorApp` lo reporta como
  `app-check` con un mensaje que cubre ambas causas (sesión o app).
- iOS no se probó (sin cuenta Apple Developer); la configuración (`useFrameworks: static`,
  plist, proveedor `apple`) está en su lugar.

**Build Android local en Windows:** el CMake 3.22.1 del SDK trae ninja 1.10, que falla con rutas
largas (`react-native-worklets`, error `ninja: error: mkdir(...): No such file or directory`).
Solución: instalar CMake 3.31.6 (`sdkmanager "cmake;3.31.6"`, ninja 1.12) y añadir a
`apps/mobile/android/local.properties` (generado, se pierde con `prebuild --clean`):
`cmake.dir=C\:/Users/<usuario>/AppData/Local/Android/Sdk/cmake/3.31.6`. Windows necesita
`LongPathsEnabled=1`. En EAS (Linux) no aplica.

## EAS (builds de la app Expo)

- Cuenta Expo `jovalabs`; proyecto `@jovalabs/agilelabs`, projectId
  `a0f650f5-6d38-43ac-9192-608aec46043f` (en `apps/mobile/app.config.ts`: `owner` y `extra.eas`).
- Perfiles en `apps/mobile/eas.json` (cada uno fija `APP_ENV` y `EXPO_PUBLIC_APP_ENV` iguales):
  - `development`: dev client, APK interno, entorno EAS `development`, apunta a `agilelabs-dev`.
  - `preview`: APK interno independiente, entorno EAS `preview`, apunta a `agilelabs-dev`
    (el que se instala en el teléfono para verificar).
  - `production`: entorno EAS `production`, tienda (sin distribución interna). Hoy el build nativo
    falla en prebuild a propósito (faltan archivos `google-services` de producción; 4.5).
- Variable de EAS `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID`: visibilidad *sensitive*, existe solo
  en los entornos EAS `development` y `preview`, nunca en `production`. El valor no se guarda en
  ningún archivo del repositorio.
