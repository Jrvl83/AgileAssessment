import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

export const PROJECT_ID = 'demo-assessment';

export async function setupEnv() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
}

export async function seed(env, path, data) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}

export const asAnon = (env) => env.unauthenticatedContext().firestore();
export const asUser = (env, uid) => env.authenticatedContext(uid).firestore();

/** Fixtures base: coachA, coachB (admin), root (super_admin), teamA (de coachA, activo). */
export async function seedBase(env) {
  await seed(env, 'usuarios/coachA', { nombre: 'A', email: 'a@x.test', role: 'admin', activo: true });
  await seed(env, 'usuarios/coachB', { nombre: 'B', email: 'b@x.test', role: 'admin', activo: true });
  await seed(env, 'usuarios/root', { nombre: 'R', email: 'r@x.test', role: 'super_admin', activo: true });
  await seed(env, 'equipos/teamA', { nombre: 'Team A', activo: true, ownerId: 'coachA' });
  await seed(env, 'equipos/teamOff', { nombre: 'Team Off', activo: false, ownerId: 'coachA' });
}
