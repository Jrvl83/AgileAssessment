import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import 'firebase/compat/auth';
import 'firebase/compat/functions';
import 'firebase/compat/app-check';
import { RECAPTCHA_SITE_KEY, isDebugHost } from './lib/app-check-config.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDcsMNbGqwmkbgg3k41dPfKCEgWMnX0SaM',
  authDomain: 'agile-assessment-5a117.firebaseapp.com',
  projectId: 'agile-assessment-5a117',
  storageBucket: 'agile-assessment-5a117.firebasestorage.app',
  messagingSenderId: '41571782884',
  appId: '1:41571782884:web:e8b96178aeffc4649edcf1',
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
  // App Check antes de cualquier uso de Firestore/Functions.
  // Solo en navegador (las pruebas importan este módulo en Node).
  if (typeof window !== 'undefined') {
    if (isDebugHost(window.location.hostname)) window.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), true);
  }
}

export const db = firebase.firestore();
export const auth = firebase.auth();
export const fns = firebase.functions();
export { firebase };
