// Puerto real de datos (Firestore + callables) sobre el SDK JS. Perezoso: no toca el SDK hasta usarse.
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { obtenerFirebase } from '../config/firebase';
import { BORRAR_CAMPO, HORA_SERVIDOR, type DocLeido, type PuertoDatos } from './datos';

/** Convierte los Timestamp de primer nivel a milisegundos. */
function leerDatos(datos: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(datos)) r[k] = v instanceof Timestamp ? v.toMillis() : v;
  return r;
}

function aDoc(s: DocumentSnapshot): DocLeido | null {
  return s.exists() ? { id: s.id, datos: leerDatos(s.data() as Record<string, unknown>) } : null;
}

/** Traduce los centinelas HORA_SERVIDOR y BORRAR_CAMPO (primer nivel). */
function paraEscribir(datos: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(datos)) r[k] = v === HORA_SERVIDOR ? serverTimestamp() : v === BORRAR_CAMPO ? deleteField() : v;
  return r;
}

/**
 * Opciones por callable. El análisis con IA puede tardar más que los 70 s por defecto del SDK
 * (la Cloud Function tiene 300 s); sin esto el cliente cortaría y el coach vería un error.
 */
export const OPCIONES_CALLABLE: Record<string, { timeout: number }> = {
  analyzeTeamWithClaude: { timeout: 300000 },
};

export const puertoDatos: PuertoDatos = {
  escuchar: (col, filtros, cb, error) => {
    const q = query(collection(obtenerFirebase().db, col), ...filtros.map(([c, op, v]) => where(c, op, v)));
    return onSnapshot(
      q,
      (s) => cb(s.docs.map((d) => aDoc(d) as DocLeido)),
      error,
    );
  },
  escucharDoc: (col, id, cb, error) =>
    onSnapshot(doc(obtenerFirebase().db, col, id), (s) => cb(aDoc(s)), error),
  crear: async (col, datos) => (await addDoc(collection(obtenerFirebase().db, col), paraEscribir(datos))).id,
  actualizar: (col, id, cambios) => updateDoc(doc(obtenerFirebase().db, col, id), paraEscribir(cambios)),
  borrar: (col, id) => deleteDoc(doc(obtenerFirebase().db, col, id)),
  lote: async (ops) => {
    const { db } = obtenerFirebase();
    const b = writeBatch(db);
    for (const o of ops) b.update(doc(db, o.col, o.id), paraEscribir(o.datos));
    await b.commit();
  },
  llamar: async (nombre, datos) =>
    (await httpsCallable(obtenerFirebase().fns, nombre, OPCIONES_CALLABLE[nombre])(datos)).data,
  leerDoc: async (col, id) => aDoc(await getDoc(doc(obtenerFirebase().db, col, id))),
};
