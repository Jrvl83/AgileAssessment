import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { RECAPTCHA_SITE_KEY, isDebugHost } from './lib/app-check-config.js';

// Solo desarrollo: `VITE_USE_EMULATORS=1 npx vite` conecta con los emuladores locales
// (proyecto demo-assessment, sin App Check). En builds de producción la variable no existe
// y esta rama se elimina.
const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === '1';

const firebaseConfig = {
  apiKey: 'AIzaSyDcsMNbGqwmkbgg3k41dPfKCEgWMnX0SaM',
  authDomain: 'agile-assessment-5a117.firebaseapp.com',
  projectId: USE_EMULATORS ? 'demo-assessment' : 'agile-assessment-5a117',
  storageBucket: 'agile-assessment-5a117.firebasestorage.app',
  messagingSenderId: '41571782884',
  appId: '1:41571782884:web:e8b96178aeffc4649edcf1',
};

const app = initializeApp(firebaseConfig);

// App Check antes de cualquier uso de Firestore/Functions.
// Solo en navegador (las pruebas importan este módulo en Node).
if (typeof window !== 'undefined' && !USE_EMULATORS) {
  if (isDebugHost(window.location.hostname)) window.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

export const db = getFirestore(app);
export const auth = getAuth(app);
export const fns = getFunctions(app);

if (USE_EMULATORS) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
}
