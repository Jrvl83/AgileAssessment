// Firebase en Android/iOS: SDK JS (Auth con persistencia en AsyncStorage, Firestore, Functions) y
// App Check NATIVO vía @react-native-firebase/app-check, cuyo token se entrega al SDK JS con un
// CustomProvider. development → proveedor de depuración (token en .env.local);
// production → Play Integrity / App Attest (pendiente de registrar las apps, TODO 4.5).
import { getApp as getAppNativa } from '@react-native-firebase/app';
import {
  getToken as getTokenNativo,
  initializeAppCheck as initializeAppCheckNativo,
  ReactNativeFirebaseAppCheckProvider,
} from '@react-native-firebase/app-check';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck } from 'firebase/app-check';
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { configEntorno } from './env';
import { expiracionJwtMs } from './jwt';
import { ErrorConfiguracion, REGION_FUNCIONES, type ObtenerFirebase, type ServiciosFirebase } from './tipos';

let servicios: ServiciosFirebase | undefined;

export const obtenerFirebase: ObtenerFirebase = () => {
  if (servicios) return servicios;
  const cfg = configEntorno();
  if (!cfg.nativoDisponible) {
    throw new ErrorConfiguracion(
      'APP_ENV=production en nativo aún no está soportado: faltan las apps Android/iOS de producción en Firebase (TODO 4.5).'
    );
  }
  const depuracion = cfg.appEnv === 'development';
  const proveedorNativo = new ReactNativeFirebaseAppCheckProvider();
  proveedorNativo.configure({
    android: depuracion
      ? { provider: 'debug', debugToken: cfg.appCheckDebugToken.android }
      : { provider: 'playIntegrity' },
    apple: depuracion
      ? { provider: 'debug', debugToken: cfg.appCheckDebugToken.ios }
      : { provider: 'appAttestWithDeviceCheckFallback' },
  });
  const appCheckNativo = initializeAppCheckNativo(getAppNativa(), {
    provider: proveedorNativo,
    isTokenAutoRefreshEnabled: true,
  });

  const app = getApps().length ? getApp() : initializeApp(cfg.firebase);
  // App Check antes de Firestore/Functions.
  initializeAppCheck(app, {
    provider: new CustomProvider({
      getToken: async () => {
        const { token } = await getTokenNativo(appCheckNativo);
        return { token, expireTimeMillis: expiracionJwtMs(token, Date.now()) };
      },
    }),
    isTokenAutoRefreshEnabled: true,
  });

  let auth;
  try {
    auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    auth = getAuth(app); // ya inicializado (recarga en caliente)
  }
  let db;
  try {
    // El SDK JS no ofrece caché persistente en React Native: se queda la de memoria (ver docs/entornos.md).
    db = initializeFirestore(app, {});
  } catch {
    db = getFirestore(app); // ya inicializado (recarga en caliente)
  }
  servicios = { auth, db, fns: getFunctions(app, REGION_FUNCIONES) };
  return servicios;
};
