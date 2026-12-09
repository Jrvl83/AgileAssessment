// Puerto real de Firebase (SDK JS) para la capa de cuenta. Inicializa Firebase de forma perezosa:
// importar este módulo no toca la red ni el SDK hasta la primera operación.
import type { ClaimsSesion } from '@agilelabs/domain';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { obtenerFirebase } from '../config/firebase';
import type { PuertoFirebase, UsuarioAuth } from './cuenta';

const usuarios = new WeakMap<User, UsuarioAuth>();

function envolver(u: User): UsuarioAuth {
  const previo = usuarios.get(u);
  if (previo) return previo;
  const w: UsuarioAuth = {
    uid: u.uid,
    get email() {
      return u.email;
    },
    get displayName() {
      return u.displayName;
    },
    get emailVerified() {
      return u.emailVerified;
    },
    getIdTokenResult: async (forzar) => ({ claims: (await u.getIdTokenResult(forzar)).claims as ClaimsSesion }),
    getIdToken: (forzar) => u.getIdToken(forzar),
    reload: () => u.reload(),
  };
  usuarios.set(u, w);
  return w;
}

function actual(): User {
  const u = obtenerFirebase().auth.currentUser;
  if (!u) throw Object.assign(new Error('Sin sesión'), { code: 'functions/unauthenticated' });
  return u;
}

export const puertoFirebase: PuertoFirebase = {
  iniciarSesion: async (email, password) => {
    await signInWithEmailAndPassword(obtenerFirebase().auth, email, password);
  },
  crearUsuario: async (email, password) => {
    await createUserWithEmailAndPassword(obtenerFirebase().auth, email, password);
  },
  enviarVerificacion: () => sendEmailVerification(actual()),
  enviarRecuperacion: (email) => sendPasswordResetEmail(obtenerFirebase().auth, email),
  reautenticar: async (password) => {
    const u = actual();
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? '', password));
  },
  cerrarSesion: () => signOut(obtenerFirebase().auth),
  usuarioActual: () => {
    const u = obtenerFirebase().auth.currentUser;
    return u ? envolver(u) : null;
  },
  observarUsuario: (cb) => onAuthStateChanged(obtenerFirebase().auth, (u) => cb(u ? envolver(u) : null)),
  llamar: async (nombre, datos) => (await httpsCallable(obtenerFirebase().fns, nombre)(datos)).data,
  leerDoc: async (coleccion, id) => {
    const s = await getDoc(doc(obtenerFirebase().db, coleccion, id));
    return s.exists() ? (s.data() as Record<string, unknown>) : null;
  },
};
