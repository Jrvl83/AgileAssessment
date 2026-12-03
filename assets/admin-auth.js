import { auth, db, fns } from '../src/firebase-compat.js';
import { state, setState } from './admin-state.js';
import { fetchAllData, fetchUsers } from './admin-api.js';
import { asegurarClaims } from '../src/lib/sesion.js';
import { asegurarVerificacion } from '../src/lib/verificacion.js';
import { estadoEfectivo, esEscribible } from '../src/lib/suscripcion-ui.js';
import legal from '../legal-config.cjs';

// Datos del registro en curso: viven solo en memoria hasta que initAuth llama a completarRegistro.
let pendiente = null;
// Usuario de Firebase en espera de completar registro o aceptar legales.
let usuarioEnEspera = null;

// ── Auth ─────────────────────────────────────────────────────────
export async function login(email, password) {
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  if (errEl) errEl.textContent = '';
  state.loginMessage = '';
  if (!email || !password) {
    if (errEl) errEl.textContent = 'Ingresa email y contraseña';
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Ingresando…'; }
  try {
    await auth.signInWithEmailAndPassword(email, password);
    // onAuthStateChanged maneja el resto
  } catch (e) {
    if (e && e.code === 'auth/user-disabled') {
      state.loginMessage = `Esta cuenta está desactivada. Escríbenos a ${legal.EMAIL_SOPORTE} si crees que es un error o quieres recuperarla.`;
      if (errEl) errEl.textContent = '';
    } else if (errEl) {
      errEl.textContent = 'Email o contraseña incorrectos';
    }
    if (btn) { btn.disabled = false; btn.textContent = 'Ingresar →'; }
  }
}

export async function logout() {
  pendiente = null;
  usuarioEnEspera = null;
  await auth.signOut();
}

// Crea la cuenta; initAuth (onAuthStateChanged) completa el registro con `pendiente`.
export async function registrar({ nombre, email, password }) {
  pendiente = { nombre, versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD };
  try {
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    try { await cred.user.sendEmailVerification(); } catch (e) { /* el reenvío se ofrece luego */ }
  } catch (e) {
    pendiente = null;
    throw e;
  }
}

export async function completarRegistroPendiente(user, datos) {
  await fns.httpsCallable('completarRegistro')({
    nombre: datos.nombre,
    versionTerminos: datos.versionTerminos,
    versionPrivacidad: datos.versionPrivacidad,
  });
  // Los claims los pone el servidor: refrescar el token para recibirlos.
  await user.getIdToken(true);
  return (await user.getIdTokenResult()).claims;
}

// Respuesta siempre neutra: no revela si el email existe.
export async function recuperarContrasena(email) {
  const e = (email || '').trim();
  if (!e) return 'Ingresa tu email';
  try {
    await auth.sendPasswordResetEmail(e);
  } catch (err) {
    // user-not-found y similares se ocultan a propósito.
  }
  return 'Si existe una cuenta con ese email, te enviamos un enlace.';
}

// Registro con el formulario "Completar registro" (sin datos pendientes en memoria).
export async function completarRegistroManual({ nombre }) {
  const user = usuarioEnEspera;
  if (!user) throw new Error('sin-usuario');
  await completarRegistroPendiente(user, {
    nombre, versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD,
  });
  state.completarRegistro = false;
  await cargarSesion(user);
}

// Nombre sugerido para "Completar registro": displayName o parte local del email.
export function nombreSugerido() {
  const u = usuarioEnEspera;
  if (!u) return '';
  return u.displayName || (u.email ? u.email.split('@')[0] : '');
}

export async function aceptarLegalesPendientes() {
  const user = usuarioEnEspera;
  if (!user) throw new Error('sin-usuario');
  await fns.httpsCallable('aceptarLegales')({
    versionTerminos: legal.VERSION_TERMINOS, versionPrivacidad: legal.VERSION_PRIVACIDAD,
  });
  state.aceptarLegales = false;
  await cargarSesion(user);
}

export function mensajeError(e, porDefecto) {
  return e && e.code && String(e.code).endsWith('failed-precondition') && e.message ? e.message : porDefecto;
}

export function initAuth() {
  auth.onAuthStateChanged(async (firebaseUser) => {
    if (!firebaseUser) {
      usuarioEnEspera = null;
      setState({
        vistaAuth: 'login',
        completarRegistro: false,
        aceptarLegales: false,
        currentUser: null,
        currentRole: null,
        currentUserName: '',
        orgId: null,
        superAdmin: false,
        suscripcion: null,
        soloLectura: false,
        emailVerificado: true,
        teams: [],
        responses: [],
        teamStats: {},
        cycles: [],
        plans: [],
        users: [],
      });
      return;
    }
    await cargarSesion(firebaseUser);
  });
}

// Carga la sesión de un usuario autenticado (también se llama tras completar registro / aceptar legales).
export async function cargarSesion(firebaseUser) {
  try {
    let doc = await db.collection('usuarios').doc(firebaseUser.uid).get();
    // Sin organización (registro a medias): se evalúa antes de asegurarClaims.
    if (!doc.exists || (!doc.data().orgId && doc.data().role !== 'super_admin')) {
      usuarioEnEspera = firebaseUser;
      if (pendiente) {
        const datos = pendiente;
        pendiente = null;
        try {
          await completarRegistroPendiente(firebaseUser, datos);
        } catch (e) {
          state.loginMessage = mensajeError(e, 'No se pudo completar el registro. Inténtalo de nuevo.');
          state.completarRegistro = true;
          return;
        }
        doc = await db.collection('usuarios').doc(firebaseUser.uid).get();
      } else {
        state.completarRegistro = true;
        return;
      }
    }
    // Claims de organización: si faltan (coach recién migrado), se sincronizan y se refresca el token.
    let claims;
    try {
      claims = await asegurarClaims(firebaseUser, () => fns.httpsCallable('sincronizarSesion')());
    } catch (e) {
      state.loginMessage = mensajeError(e, 'No se pudo iniciar sesión. Inténtalo de nuevo.');
      await auth.signOut();
      return;
    }
    const esSuper = !!claims.superAdmin;
    let suscripcion = null;
    let soloLectura = false;
    if (!esSuper) {
      const orgSnap = await db.collection('organizaciones').doc(claims.orgId).get();
      const org = orgSnap.exists ? orgSnap.data() : null;
      const estado = estadoEfectivo(org, Date.now());
      if (estado === 'suspendida') {
        state.loginMessage = 'Cuenta suspendida. Contacta al administrador.';
        await auth.signOut();
        return;
      }
      suscripcion = org && org.suscripcion ? { ...org.suscripcion, estadoEfectivo: estado } : null;
      soloLectura = !esEscribible(estado);
    }
    if (!esSuper && !legal.legalesVigentes(doc.data())) {
      usuarioEnEspera = firebaseUser;
      state.aceptarLegales = true;
      return;
    }
    // Verificación de email (super_admin exento). Sin verificar, reglas y funciones rechazan escrituras.
    let emailVerificado = true;
    if (!esSuper) {
      try {
        emailVerificado = await asegurarVerificacion(firebaseUser);
      } catch (e) {
        emailVerificado = !!firebaseUser.emailVerified;
      }
    }
    state.completarRegistro = false;
    state.aceptarLegales = false;
    usuarioEnEspera = null;
    state.currentUser = firebaseUser;
    state.orgId = claims.orgId || null;
    state.superAdmin = esSuper;
    state.suscripcion = suscripcion;
    state.emailVerificado = emailVerificado;
    state.soloLectura = soloLectura || !emailVerificado;
    state.currentRole = esSuper ? 'super_admin' : doc.data().role;
    state.currentUserName = doc.data().nombre || firebaseUser.email;
    state.loginMessage = '';
  } catch (e) {
    await auth.signOut();
    return;
  }

  if (state.currentRole === 'super_admin') await fetchUsers();
  await fetchAllData();
}
