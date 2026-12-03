import { auth, db, fns } from '../src/firebase-compat.js';
import { state, setState } from './admin-state.js';
import { fetchAllData, fetchUsers } from './admin-api.js';
import { asegurarClaims } from '../src/lib/sesion.js';
import { estadoEfectivo, esEscribible } from '../src/lib/suscripcion-ui.js';

// ── Auth ─────────────────────────────────────────────────────────
export async function login(email, password) {
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  if (errEl) errEl.textContent = '';
  if (!email || !password) {
    if (errEl) errEl.textContent = 'Ingresa email y contraseña';
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Ingresando…'; }
  try {
    await auth.signInWithEmailAndPassword(email, password);
    // onAuthStateChanged maneja el resto
  } catch (e) {
    if (errEl) errEl.textContent = 'Email o contraseña incorrectos';
    if (btn) { btn.disabled = false; btn.textContent = 'Ingresar →'; }
  }
}

export async function logout() {
  await auth.signOut();
}

export function initAuth() {
  auth.onAuthStateChanged(async (firebaseUser) => {
    if (!firebaseUser) {
      setState({
        currentUser: null,
        currentRole: null,
        currentUserName: '',
        orgId: null,
        superAdmin: false,
        suscripcion: null,
        soloLectura: false,
        teams: [],
        responses: [],
        teamStats: {},
        cycles: [],
        plans: [],
        users: [],
      });
      return;
    }

    try {
      const doc = await db.collection('usuarios').doc(firebaseUser.uid).get();
      if (!doc.exists) {
        state.loginMessage = 'No se encontró tu cuenta. Contacta al administrador.';
        await auth.signOut();
        return;
      }
      // Claims de organización: si faltan (coach recién migrado), se sincronizan y se refresca el token.
      let claims;
      try {
        claims = await asegurarClaims(firebaseUser, () => fns.httpsCallable('sincronizarSesion')());
      } catch (e) {
        state.loginMessage =
          e && e.code && String(e.code).endsWith('failed-precondition') && e.message
            ? e.message
            : 'No se pudo iniciar sesión. Inténtalo de nuevo.';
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
      state.currentUser = firebaseUser;
      state.orgId = claims.orgId || null;
      state.superAdmin = esSuper;
      state.suscripcion = suscripcion;
      state.soloLectura = soloLectura;
      state.currentRole = esSuper ? 'super_admin' : doc.data().role;
      state.currentUserName = doc.data().nombre || firebaseUser.email;
      state.loginMessage = '';
    } catch (e) {
      await auth.signOut();
      return;
    }

    if (state.currentRole === 'super_admin') await fetchUsers();
    await fetchAllData();
  });
}
