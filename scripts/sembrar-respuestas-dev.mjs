// Siembra respuestas de prueba en un equipo del proyecto DEV (agilelabs-dev). Solo desarrollo.
//   node scripts/sembrar-respuestas-dev.mjs --equipo <id> [--n 5] [--ciclo <nombre>]
// Usa las credenciales por defecto de gcloud (ADC). El proyecto está fijo y no se puede cambiar.
import { createRequire } from 'module';
import { crearRng, generarRespuesta } from './lib/sembrado.mjs';

const PROYECTO = 'agilelabs-dev';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin');

const salir = (msg) => {
  console.error(`Error: ${msg}`);
  process.exit(1);
};

// Cualquier señal de otro proyecto aborta.
for (const v of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT', 'FIREBASE_PROJECT']) {
  if (process.env[v] && process.env[v] !== PROYECTO) salir(`${v}=${process.env[v]}; este script solo opera sobre ${PROYECTO}.`);
}
if (process.env.FIRESTORE_EMULATOR_HOST) salir('FIRESTORE_EMULATOR_HOST definido; el script solo escribe en agilelabs-dev.');

const args = process.argv.slice(2);
const conocidos = new Set(['--equipo', '--n', '--ciclo']);
const opts = {};
for (let k = 0; k < args.length; k += 2) {
  if (!conocidos.has(args[k]) || args[k + 1] === undefined) salir(`argumento no válido: ${args[k]}. Uso: --equipo <id> [--n 5] [--ciclo <nombre>]`);
  opts[args[k].slice(2)] = args[k + 1];
}
if (!opts.equipo) salir('falta --equipo <id>.');
const n = opts.n === undefined ? 5 : Number(opts.n);
if (!Number.isInteger(n) || n < 1 || n > 100) salir('--n debe ser un entero entre 1 y 100.');

admin.initializeApp({ projectId: PROYECTO });
const db = admin.firestore();

const eqSnap = await db.collection('equipos').doc(opts.equipo).get();
if (!eqSnap.exists) salir(`el equipo ${opts.equipo} no existe en ${PROYECTO}.`);
const eq = eqSnap.data();
if (!eq.orgId || !eq.ownerId) salir('el equipo no tiene orgId/ownerId.');
const equipo = { id: eqSnap.id, nombre: eq.nombre, orgId: eq.orgId, ownerId: eq.ownerId };

let cicloSnap;
if (opts.ciclo) {
  const q = await db.collection('ciclos').where('orgId', '==', equipo.orgId).where('nombre', '==', opts.ciclo).get();
  cicloSnap = q.docs.find((d) => d.data().activo === true);
  if (!cicloSnap) salir(`no hay un ciclo abierto llamado "${opts.ciclo}" en la organización del equipo.`);
} else {
  const q = await db.collection('ciclos').where('orgId', '==', equipo.orgId).where('activo', '==', true).get();
  cicloSnap = q.docs[0];
  if (!cicloSnap) salir('la organización no tiene un ciclo abierto.');
}
const ciclo = { id: cicloSnap.id, nombre: cicloSnap.data().nombre };

const rng = crearRng(Date.now());
const batch = db.batch();
for (let i = 0; i < n; i++) {
  const doc = generarRespuesta(rng, { equipo, ciclo, i });
  batch.set(db.collection('respuestas').doc(), { ...doc, fecha: admin.firestore.FieldValue.serverTimestamp() });
}
await batch.commit();
console.log(`Sembradas ${n} respuestas en ${PROYECTO}: equipo "${equipo.nombre}", ciclo "${ciclo.nombre}".`);
