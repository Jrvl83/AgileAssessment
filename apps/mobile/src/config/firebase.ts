// Firebase en web (Expo web): SDK JS + App Check con reCAPTCHA Enterprise.
// En localhost (solo development) se usa el token de depuración de .env.local.
import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { configEntorno } from './env';
import { REGION_FUNCIONES, type ObtenerFirebase, type ServiciosFirebase } from './tipos';

const HOSTS_DEPURACION = new Set(['localhost', '127.0.0.1', '[::1]']);

let servicios: ServiciosFirebase | undefined;

export const obtenerFirebase: ObtenerFirebase = () => {
  if (servicios) return servicios;
  const cfg = configEntorno();
  const app = getApps().length ? getApp() : initializeApp(cfg.firebase);
  // App Check antes de Firestore/Functions. Solo en navegador (el render estático corre en Node).
  if (typeof window !== 'undefined') {
    const token = cfg.appCheckDebugToken.web;
    if (cfg.appEnv === 'development' && token && HOSTS_DEPURACION.has(window.location.hostname)) {
      (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = token;
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(cfg.recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }
  let db;
  try {
    // Caché persistente (IndexedDB): lecturas y escrituras sin conexión. Se inicializa una sola vez.
    db = initializeFirestore(app, { localCache: persistentLocalCache() });
  } catch {
    db = getFirestore(app); // ya inicializado (recarga en caliente)
  }
  servicios = {
    auth: getAuth(app), // persistencia del navegador (IndexedDB) por defecto
    db,
    fns: getFunctions(app, REGION_FUNCIONES),
  };
  return servicios;
};
