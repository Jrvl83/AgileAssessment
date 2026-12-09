import type * as Env from '../../src/config/env';

const VARS = [
  'EXPO_PUBLIC_APP_ENV',
  'EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB',
  'EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID',
  'EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_IOS',
] as const;

// env.ts lee las variables EXPO_PUBLIC_* al cargar el módulo (en un build, Expo las inyecta al empaquetar).
function cargarEnv(vars: Partial<Record<(typeof VARS)[number], string>>): typeof Env {
  const previo = Object.fromEntries(VARS.map((k) => [k, process.env[k]]));
  for (const k of VARS) delete process.env[k];
  Object.assign(process.env, vars);
  let mod!: typeof Env;
  jest.isolateModules(() => {
    mod = jest.requireActual('../../src/config/env');
  });
  for (const k of VARS) {
    if (previo[k] === undefined) delete process.env[k];
    else process.env[k] = previo[k];
  }
  return mod;
}

const TOKENS = {
  EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_WEB: 'tok-web',
  EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN_ANDROID: 'tok-android',
};

describe('leerAppEnv', () => {
  const { leerAppEnv } = cargarEnv({});
  it.each([undefined, null, {}, { APP_ENV: 'staging' }, { APP_ENV: 42 }, 'production', { APP_ENV: 'Production' }])(
    'por defecto development (%p)',
    (extra) => {
      expect(leerAppEnv(extra)).toBe('development');
    }
  );
  it('production solo con APP_ENV exacto', () => {
    expect(leerAppEnv({ APP_ENV: 'production' })).toBe('production');
  });
});

describe('configEntorno', () => {
  it('production: proyecto de producción y sin tokens de depuración aunque existan las variables', () => {
    const { configEntorno } = cargarEnv({ EXPO_PUBLIC_APP_ENV: 'development', ...TOKENS });
    const c = configEntorno('production');
    expect(c.appEnv).toBe('production');
    expect(c.firebase.projectId).toBe('agile-assessment-5a117');
    expect(c.appCheckDebugToken).toEqual({});
    expect(c.nativoDisponible).toBe(false);
  });

  it('development con EXPO_PUBLIC_APP_ENV=development: proyecto dev y tokens por plataforma', () => {
    const { configEntorno } = cargarEnv({ EXPO_PUBLIC_APP_ENV: 'development', ...TOKENS });
    const c = configEntorno('development');
    expect(c.firebase.projectId).toBe('agilelabs-dev');
    expect(c.appCheckDebugToken).toEqual({ web: 'tok-web', android: 'tok-android', ios: undefined });
  });

  it('build sin EXPO_PUBLIC_APP_ENV=development: los tokens no se incluyen', () => {
    for (const appEnvBuild of [undefined, 'production']) {
      const { configEntorno } = cargarEnv({
        ...(appEnvBuild ? { EXPO_PUBLIC_APP_ENV: appEnvBuild } : {}),
        ...TOKENS,
      });
      expect(configEntorno('development').appCheckDebugToken).toEqual({});
    }
  });
});
