import type { ExpoConfig } from 'expo/config';

const APP_ENV = process.env.APP_ENV === 'production' ? 'production' : 'development';
const esProduccion = APP_ENV === 'production';
const identificador = esProduccion ? 'com.agilelabs.app' : 'com.agilelabs.app.dev';

// Archivos de configuración nativa de Firebase (públicos, no secretos).
// TODO(4.5): registrar las apps nativas de producción y añadir sus archivos. Mientras tanto un
// build nativo de producción falla en prebuild (el plugin de @react-native-firebase exige el archivo).
const googleServicesAndroid = esProduccion ? undefined : './firebase/google-services.dev.json';
const googleServicesIos = esProduccion ? undefined : './firebase/GoogleService-Info.dev.plist';

const config: ExpoConfig = {
  name: esProduccion ? 'AgileLabs' : 'AgileLabs (dev)',
  slug: 'agilelabs',
  version: '0.1.0',
  scheme: 'agilelabs',
  orientation: 'portrait',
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
  extra: { APP_ENV },
};

export default config;
