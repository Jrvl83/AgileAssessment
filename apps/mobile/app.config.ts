import type { ExpoConfig } from 'expo/config';

const APP_ENV = process.env.APP_ENV === 'production' ? 'production' : 'development';
const esProduccion = APP_ENV === 'production';

// EXPO_PUBLIC_APP_ENV es la copia del entorno que Expo inyecta en el bundle al empaquetar: decide si
// los tokens de depuración de App Check entran (solo con 'development'). Debe coincidir con APP_ENV;
// en producción es obligatoria (la variable del shell/EAS tiene prioridad sobre .env.local).
const appEnvBundle = process.env.EXPO_PUBLIC_APP_ENV;
if (esProduccion ? appEnvBundle !== 'production' : appEnvBundle === 'production') {
  throw new Error(
    `APP_ENV=${APP_ENV} no coincide con EXPO_PUBLIC_APP_ENV=${appEnvBundle ?? '(vacía)'}. Define ambas con el mismo valor.`
  );
}

const identificador = esProduccion ? 'com.agilelabs.app' : 'com.agilelabs.app.dev';

// Archivos de configuración nativa de Firebase (públicos, no secretos).
// TODO(4.5): registrar las apps nativas de producción y añadir sus archivos. Mientras tanto un
// build nativo de producción falla en prebuild (el plugin de @react-native-firebase exige el archivo).
const googleServicesAndroid = esProduccion ? undefined : './firebase/google-services.dev.json';
const googleServicesIos = esProduccion ? undefined : './firebase/GoogleService-Info.dev.plist';

const config: ExpoConfig = {
  name: esProduccion ? 'AgileLabs' : 'AgileLabs (dev)',
  slug: 'agilelabs',
  owner: 'jovalabs',
  version: '0.1.0',
  scheme: 'agilelabs',
  // 'default' permite girar: Facilitar pasa a presentación en horizontal. La app se bloquea en vertical
  // al arrancar (app/_layout.tsx) y solo Facilitar la desbloquea.
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: identificador, supportsTablet: true, googleServicesFile: googleServicesIos },
  android: { package: identificador, googleServicesFile: googleServicesAndroid },
  web: { bundler: 'metro', output: 'static' },
  plugins: [
    'expo-router',
    'expo-font',
    '@react-native-firebase/app',
    '@react-native-firebase/app-check',
    // @react-native-firebase en iOS requiere frameworks estáticos.
    ['expo-build-properties', { ios: { useFrameworks: 'static' } }],
  ],
  experiments: { typedRoutes: true },
  extra: { APP_ENV, eas: { projectId: 'a0f650f5-6d38-43ac-9192-608aec46043f' } },
};

export default config;
