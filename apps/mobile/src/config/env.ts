// Configuración por entorno. `APP_ENV` lo fija app.config.ts (extra.APP_ENV): development | production.
// La configuración web de Firebase es pública por diseño; la protección real son las reglas y App Check.
import Constants from 'expo-constants';

export type AppEnv = 'development' | 'production';

export interface ConfigFirebase {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface ConfigEntorno {
  appEnv: AppEnv;
  firebase: ConfigFirebase;
  // Clave de sitio de reCAPTCHA Enterprise para App Check en web.
  recaptchaSiteKey: string;
  // Tokens de depuración de App Check (solo builds con EXPO_PUBLIC_APP_ENV=development; valores en
  // .env.local, nunca en git).
  appCheckDebugToken: { web?: string; android?: string; ios?: string };
  // Base del link público de la encuesta (hosting web de cada entorno).
  urlEncuesta: string;
  // Las apps nativas de producción aún no están registradas en Firebase (TODO 4.5).
  nativoDisponible: boolean;
}

const DEV: Omit<ConfigEntorno, 'appCheckDebugToken'> = {
  appEnv: 'development',
  firebase: {
    apiKey: 'AIzaSyCpvjrq_N7CPmDOiYlnCMQg9YJhaPwdu-0',
    authDomain: 'agilelabs-dev.firebaseapp.com',
    projectId: 'agilelabs-dev',
    storageBucket: 'agilelabs-dev.firebasestorage.app',
    messagingSenderId: '275952327883',
    appId: '1:275952327883:web:a382aab9bda85688378f4e',
  },
  recaptchaSiteKey: '6LeNh0MuAAAAANRSPx6fT0nlJdpgS14myrvX53gs',
  urlEncuesta: 'https://agilelabs-dev.web.app',
  nativoDisponible: true,
};

const PROD: Omit<ConfigEntorno, 'appCheckDebugToken'> = {
  appEnv: 'production',
  firebase: {
    apiKey: 'AIzaSyDcsMNbGqwmkbgg3k41dPfKCEgWMnX0SaM',
    authDomain: 'agile-assessment-5a117.firebaseapp.com',
    projectId: 'agile-assessment-5a117',
    storageBucket: 'agile-assessment-5a117.firebasestorage.app',
    messagingSenderId: '41571782884',
    appId: '1:41571782884:web:e8b96178aeffc4649edcf1',
  },
  recaptchaSiteKey: '6LfFuD0uAAAAAJRs88Xh2Mf70O6t1xKG9jsm3b9x',
  // TODO(4.5): registrar las apps Android/iOS de producción, añadir sus archivos de configuración
  // en app.config.ts y activar Play Integrity / App Attest. Hasta entonces falla al iniciar.
  urlEncuesta: 'https://agile-assessment-5a117.web.app',
  nativoDisponible: false,
};

export function leerAppEnv(extra: unknown): AppEnv {
  const v = (extra as { APP_ENV?: unknown } | null | undefined)?.APP_ENV;
  return v === 'production' ? 'production' : 'development';
}

// Tokens de depuración de App Check. EXPO_PUBLIC_APP_ENV se inyecta al empaquetar (igual que los
// tokens): solo un build con EXPO_PUBLIC_APP_ENV=development los incluye. En cualquier otro build la
// condición es una constante falsa y el minificador elimina la rama, así los tokens nunca entran al
// bundle. Referencias estáticas: Expo solo inyecta EXPO_PUBLIC_* escritas literalmente.
const TOKENS_DEPURACION: ConfigEntorno['appCheckDebugToken'] =
  process.env.EXPO_PUBLIC_APP_ENV === 'development'
    ? {
        web: process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB || undefined,
        android: process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID || undefined,
        ios: process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_IOS || undefined,
      }
    : {};

export function configEntorno(appEnv: AppEnv = leerAppEnv(Constants.expoConfig?.extra)): ConfigEntorno {
  // Doble candado: aunque el build llevara tokens, en producción nunca se usan.
  if (appEnv === 'production') return { ...PROD, appCheckDebugToken: {} };
  return { ...DEV, appCheckDebugToken: { ...TOKENS_DEPURACION } };
}
