# Entornos Firebase

| Alias (`.firebaserc`) | Proyecto | Uso |
|---|---|---|
| `prod` (y `default`) | `agile-assessment-5a117` | Producción. Solo se despliega al mergear a `main` (CI). |
| `dev` | `agilelabs-dev` (nº 275952327883) | Desarrollo de las apps Expo y pruebas. Nunca datos reales. |

`default` sigue apuntando a producción para no cambiar el comportamiento previo de los comandos
sin `--project`. **Usar siempre `--project dev` o `--project prod` explícito.**

## agilelabs-dev — qué se creó (2026-12-09, con OK del usuario)

- Proyecto creado con `firebase projects:create`. Facturación: cuenta "Pago de Firebase"
  (`0113AA-519981-97E4EF`, la misma de producción; factura en PEN). Para liberar el cupo de 5
  proyectos de esa cuenta se desvinculó la facturación de `gen-lang-client-0781924329`
  (POE2Build), que el usuario ya no usa.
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

## Notas

- El primer despliegue de `purgarCuentasEliminadas` falló en la compilación (proyecto recién
  creado) y pasó al reintentar solo esa función.
- Firebase avisa de imágenes de compilación sin limpiar en Artifact Registry (costo mínimo).
  Con firebase-tools 15 se puede fijar una política: `firebase functions:artifacts:setpolicy --project dev`.
