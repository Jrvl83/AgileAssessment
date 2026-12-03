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
export const asUser = (env, uid, claims = {}) => env.authenticatedContext(uid, claims).firestore();
export const asCoach = (env, uid, orgId) => asUser(env, uid, { orgId, rol: 'dueno', email_verified: true });
export const asCoachSinVerificar = (env, uid, orgId) => asUser(env, uid, { orgId, rol: 'dueno', email_verified: false });
export const asRoot = (env) => asUser(env, 'root', { superAdmin: true });

export const PASADO = Date.now() - 24 * 3600 * 1000;
export const FUTURO = Date.now() + 30 * 24 * 3600 * 1000;

const org = (nombre, estado, venceEn = null) => ({ nombre, suscripcion: { estado, venceEn, origen: 'manual' } });

/**
 * Fixtures base:
 * - organizaciones: orgA y orgB (activas), orgV (prueba con venceEn pasado = vencida), orgS (suspendida).
 * - coachA/coachB/coachV/coachS (admins, orgId = su org), root (super_admin, sin orgId).
 * - teamA y teamOff (orgA), teamB (orgB), teamV (orgV), teamS (orgS).
 */
export async function seedBase(env) {
  await seed(env, 'organizaciones/orgA', org('Org A', 'activa'));
  await seed(env, 'organizaciones/orgB', org('Org B', 'activa'));
  await seed(env, 'organizaciones/orgV', org('Org V', 'prueba', PASADO));
  await seed(env, 'organizaciones/orgS', org('Org S', 'suspendida'));
  await seed(env, 'usuarios/coachA', { nombre: 'A', email: 'a@x.test', role: 'admin', activo: true });
  await seed(env, 'usuarios/coachB', { nombre: 'B', email: 'b@x.test', role: 'admin', activo: true });
  await seed(env, 'usuarios/root', { nombre: 'R', email: 'r@x.test', role: 'super_admin', activo: true });
  await seed(env, 'equipos/teamA', { nombre: 'Team A', activo: true, ownerId: 'coachA', orgId: 'orgA' });
  await seed(env, 'equipos/teamOff', { nombre: 'Team Off', activo: false, ownerId: 'coachA', orgId: 'orgA' });
  await seed(env, 'equipos/teamB', { nombre: 'Team B', activo: true, ownerId: 'coachB', orgId: 'orgB' });
  await seed(env, 'equipos/teamV', { nombre: 'Team V', activo: true, ownerId: 'coachV', orgId: 'orgV' });
  await seed(env, 'equipos/teamS', { nombre: 'Team S', activo: true, ownerId: 'coachS', orgId: 'orgS' });
}
