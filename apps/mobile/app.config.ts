import type { ExpoConfig } from 'expo/config';

const APP_ENV = process.env.APP_ENV === 'production' ? 'production' : 'development';
const identificador = APP_ENV === 'production' ? 'com.agilelabs.app' : 'com.agilelabs.app.dev';

const config: ExpoConfig = {
  name: APP_ENV === 'production' ? 'AgileLabs' : 'AgileLabs (dev)',
  slug: 'agilelabs',
  version: '0.1.0',
  scheme: 'agilelabs',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: identificador, supportsTablet: true },
  android: { package: identificador },
  web: { bundler: 'metro', output: 'static' },
  plugins: ['expo-router', 'expo-font'],
  experiments: { typedRoutes: true },
  extra: { APP_ENV },
};

export default config;
