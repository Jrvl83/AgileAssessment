import { EMAIL_SOPORTE } from '@agilelabs/domain';
import { aErrorApp, ErrorApp } from '../../src/data/errores';

const fb = (code: string, message = 'x', details?: unknown) => Object.assign(new Error(message), { code, details });

describe('aErrorApp', () => {
  it('auth/user-disabled → cuenta-desactivada con el mensaje global', () => {
    const e = aErrorApp(fb('auth/user-disabled'));
    expect(e).toBeInstanceOf(ErrorApp);
    expect(e.codigo).toBe('cuenta-desactivada');
    expect(e.mensaje).toBe(
      `Esta cuenta está desactivada. Escríbenos a ${EMAIL_SOPORTE} si crees que es un error o quieres recuperarla.`
    );
  });

  it.each(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'])(
    '%s → credenciales',
    (code) => {
      expect(aErrorApp(fb(code))).toMatchObject({ codigo: 'credenciales', mensaje: 'Email o contraseña incorrectos' });
    }
  );

  it('auth/email-already-in-use → email-en-uso', () => {
    expect(aErrorApp(fb('auth/email-already-in-use')).codigo).toBe('email-en-uso');
  });

  it('auth/weak-password → password-debil', () => {
    expect(aErrorApp(fb('auth/weak-password')).codigo).toBe('password-debil');
  });

  it.each(['auth/network-request-failed', 'functions/unavailable', 'functions/deadline-exceeded', 'unavailable'])(
    '%s → sin-red',
    (code) => {
      expect(aErrorApp(fb(code)).codigo).toBe('sin-red');
    }
  );

  it('callable sin red (fetch fallido: forma real del SDK, internal/"internal") → sin-red', () => {
    // Observado con firebase 12.12.1: status 0 → FunctionsError('internal', 'internal').
    expect(aErrorApp(fb('functions/internal', 'internal')).codigo).toBe('sin-red');
  });

  it('functions/failed-precondition con mensaje → precondicion con el mensaje del servidor', () => {
    const e = aErrorApp(
      fb('functions/failed-precondition', 'Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.')
    );
    expect(e).toMatchObject({
      codigo: 'precondicion',
      mensaje: 'Tu cuenta se está actualizando, vuelve a intentarlo en unos minutos.',
    });
  });

  it('functions/unauthenticated por App Check (forma real del servidor) → app-check', () => {
    // Forma observada en agilelabs-dev al llamar completarRegistro sin token de App Check.
    expect(aErrorApp(fb('functions/unauthenticated', 'Unauthenticated')).codigo).toBe('app-check');
  });

  it('Unauthenticated del framework es ambiguo (ID token o App Check rechazado): el mensaje cubre ambas causas', () => {
    // firebase-functions lanza el mismo HttpsError('unauthenticated', 'Unauthenticated') con ID token inválido,
    // App Check inválido o App Check ausente: no se puede distinguir en el cliente.
    const e = aErrorApp(fb('functions/unauthenticated', 'Unauthenticated'));
    expect(e).toMatchObject({
      codigo: 'app-check',
      mensaje:
        'No pudimos verificar tu sesión o la app. Cierra sesión y vuelve a intentarlo; si sigue, actualiza la app.',
    });
  });

  it('functions/unauthenticated del propio handler (sin sesión) no es app-check', () => {
    expect(aErrorApp(fb('functions/unauthenticated', 'No autenticado.')).codigo).toBe('desconocido');
  });

  it.each([fb('functions/internal', 'Error interno.'), new Error('boom'), 'texto', null, undefined, 42])(
    'cualquier otro → desconocido (%p)',
    (e) => {
      const r = aErrorApp(e);
      expect(r.codigo).toBe('desconocido');
      expect(r.mensaje).toBeTruthy();
    }
  );

  it('permission-denied de Firestore → mensaje de permisos', () => {
    expect(aErrorApp(fb('permission-denied'))).toMatchObject({
      codigo: 'permiso',
      mensaje: 'No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa.',
    });
  });

  it('unavailable de Firestore → sin conexión', () => {
    expect(aErrorApp(fb('unavailable'))).toMatchObject({
      codigo: 'sin-red',
      mensaje: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
    });
  });

  it.each([
    ['not-found', 'no-encontrado', 'No encontramos lo que buscas. Puede que ya no exista.'],
    ['failed-precondition', 'precondicion', 'No se pudo completar la operación. Actualiza e inténtalo de nuevo.'],
    ['resource-exhausted', 'desconocido', 'Hay demasiadas peticiones. Espera un momento e inténtalo de nuevo.'],
  ])('%s de Firestore → %s', (code, codigo, mensaje) => {
    expect(aErrorApp(fb(code, ''))).toMatchObject({ codigo, mensaje });
  });

  it('failed-precondition de Firestore con mensaje real en inglés → texto en español', () => {
    const e = aErrorApp(fb('failed-precondition', 'The query requires an index. You can create it here: https://x'));
    expect(e).toMatchObject({
      codigo: 'precondicion',
      mensaje: 'No se pudo completar la operación. Actualiza e inténtalo de nuevo.',
    });
  });

  it('un ErrorApp pasa sin cambios', () => {
    const original = new ErrorApp('sin-red', 'm');
    expect(aErrorApp(original)).toBe(original);
  });
});
