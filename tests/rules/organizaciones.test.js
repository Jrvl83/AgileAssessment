import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Timestamp,
} from 'firebase/firestore';
import { setupEnv, seed, seedBase, asAnon, asUser, asCoach, asRoot, PASADO, FUTURO } from './helpers.js';

let env;
beforeAll(async () => {
  env = await setupEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seedBase(env);
  await seed(env, 'organizaciones/orgA/miembros/coachA', { rol: 'dueno', email: 'a@x.test' });
  await seed(env, 'ciclos/c1', { nombre: 'Q1', activo: true, ownerId: 'coachA', orgId: 'orgA' });
  await seed(env, 'workspaces/orgA', { briefingTexto: 'x', anonymityMode: 'anonimo' });
  await seed(env, 'configuraciones/orgA', { questionOverrides: {} });
  await seed(env, 'portales/tokS', { teamId: 'teamS', ownerId: 'coachS', orgId: 'orgS' });
  await seed(env, 'portales/tokV', { teamId: 'teamV', ownerId: 'coachV', orgId: 'orgV' });
  await seed(env, 'reportes/repS', { ownerId: 'coachS', orgId: 'orgS', equipoId: 'teamS' });
  await seed(env, 'reportes/repV', { ownerId: 'coachV', orgId: 'orgV', equipoId: 'teamV' });
  await seed(env, 'planes/pV', {
    equipoId: 'teamV',
    ownerId: 'coachV',
    orgId: 'orgV',
    iniciativa: 'x',
    estado: 'pendiente',
    portalToken: 'tokV',
  });
});

const estadoPortal = { estado: 'en-curso', updatedByTeam: true, updatedByTeamAt: serverTimestamp() };

describe('cierre de lecturas públicas (D11)', () => {
  it('anónimo no lee equipos/ciclos/workspaces/configuraciones', async () => {
    for (const p of ['equipos/teamA', 'ciclos/c1', 'workspaces/orgA', 'configuraciones/orgA'])
      await assertFails(getDoc(doc(asAnon(env), p)));
  });
  it('anónimo no lista equipos ni ciclos, ni filtrando por orgId', async () => {
    await assertFails(getDocs(collection(asAnon(env), 'equipos')));
    await assertFails(getDocs(query(collection(asAnon(env), 'equipos'), where('orgId', '==', 'orgA'))));
    await assertFails(getDocs(query(collection(asAnon(env), 'ciclos'), where('orgId', '==', 'orgA'))));
  });
  it('el dueño sí lee sus equipos/ciclos/workspaces/configuraciones', async () => {
    const c = asCoach(env, 'coachA', 'orgA');
    for (const p of ['equipos/teamA', 'ciclos/c1', 'workspaces/orgA', 'configuraciones/orgA'])
      await assertSucceeds(getDoc(doc(c, p)));
    await assertSucceeds(getDocs(query(collection(c, 'equipos'), where('orgId', '==', 'orgA'))));
  });
});

describe('aislamiento por orgId', () => {
  it('coach de orgB no lee ni lista datos de orgA', async () => {
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'equipos/teamA')));
    await assertFails(getDocs(query(collection(asCoach(env, 'coachB', 'orgB'), 'equipos'), where('orgId', '==', 'orgA'))));
  });
  it('coach de orgB no lee workspaces/configuraciones de orgA', async () => {
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'workspaces/orgA')));
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'configuraciones/orgA')));
  });
  it('coach no lista equipos sin filtrar por su orgId', async () => {
    await assertFails(getDocs(collection(asCoach(env, 'coachA', 'orgA'), 'equipos')));
  });
  it('usuario autenticado sin claim orgId no lee nada de ninguna org', async () => {
    const u = asUser(env, 'coachA');
    await assertFails(getDoc(doc(u, 'equipos/teamA')));
    await assertFails(getDoc(doc(u, 'workspaces/orgA')));
    await assertFails(getDoc(doc(u, 'organizaciones/orgA')));
  });
  it('usuarios.role super_admin sin claim no da privilegios', async () => {
    const u = asUser(env, 'root');
    await assertFails(getDoc(doc(u, 'equipos/teamA')));
    await assertFails(updateDoc(doc(u, 'equipos/teamA'), { nombre: 'R' }));
    await assertFails(getDocs(collection(u, 'usuarios')));
  });
  it('coach no crea equipo en otra org', async () => {
    await assertFails(
      addDoc(collection(asCoach(env, 'coachB', 'orgB'), 'equipos'), { nombre: 'x', activo: true, orgId: 'orgA', ownerId: 'coachB' }),
    );
  });
  it('coach no crea equipo sin orgId', async () => {
    await assertFails(addDoc(collection(asCoach(env, 'coachA', 'orgA'), 'equipos'), { nombre: 'x', activo: true, ownerId: 'coachA' }));
  });
  it('coach crea equipo en su org activa', async () => {
    await assertSucceeds(
      addDoc(collection(asCoach(env, 'coachA', 'orgA'), 'equipos'), { nombre: 'x', activo: true, orgId: 'orgA', ownerId: 'coachA' }),
    );
  });
  it('coach no edita ni borra equipo de otra org', async () => {
    await assertFails(updateDoc(doc(asCoach(env, 'coachB', 'orgB'), 'equipos/teamA'), { nombre: 'Z' }));
    await assertFails(deleteDoc(doc(asCoach(env, 'coachB', 'orgB'), 'ciclos/c1')));
  });
  it('no se puede cambiar orgId de un equipo', async () => {
    await assertFails(updateDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA'), { orgId: 'orgB' }));
  });
  it('el dueño edita su equipo sin tocar orgId', async () => {
    await assertSucceeds(updateDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA'), { nombre: 'Z' }));
  });
});

describe('respuestas', () => {
  it('nadie crea respuestas desde el cliente', async () => {
    await assertFails(addDoc(collection(asAnon(env), 'respuestas'), { orgId: 'orgA' }));
    await assertFails(addDoc(collection(asCoach(env, 'coachA', 'orgA'), 'respuestas'), { orgId: 'orgA' }));
    await assertFails(addDoc(collection(asRoot(env), 'respuestas'), { orgId: 'orgA' }));
  });
});

describe('estados de suscripción', () => {
  it('org vencida (prueba pasada) lee pero no crea equipos', async () => {
    const c = asCoach(env, 'coachV', 'orgV');
    await assertSucceeds(getDoc(doc(c, 'equipos/teamV')));
    await assertFails(addDoc(collection(c, 'equipos'), { nombre: 'x', activo: true, orgId: 'orgV', ownerId: 'coachV' }));
  });
  it('org vencida no edita ni borra', async () => {
    const c = asCoach(env, 'coachV', 'orgV');
    await assertFails(updateDoc(doc(c, 'equipos/teamV'), { nombre: 'Z' }));
    await assertFails(deleteDoc(doc(c, 'equipos/teamV')));
  });
  it('org suspendida no lee', async () => await assertFails(getDoc(doc(asCoach(env, 'coachS', 'orgS'), 'equipos/teamS'))));
  it('org suspendida no escribe', async () => {
    await assertFails(
      addDoc(collection(asCoach(env, 'coachS', 'orgS'), 'equipos'), { nombre: 'x', activo: true, orgId: 'orgS', ownerId: 'coachS' }),
    );
  });
  it('activa con venceEn pasado (ms) = vencida: lee, no escribe', async () => {
    await seed(env, 'organizaciones/orgA', { suscripcion: { estado: 'activa', venceEn: PASADO } });
    const c = asCoach(env, 'coachA', 'orgA');
    await assertSucceeds(getDoc(doc(c, 'equipos/teamA')));
    await assertFails(updateDoc(doc(c, 'equipos/teamA'), { nombre: 'Z' }));
  });
  it('venceEn como Timestamp pasado = vencida', async () => {
    await seed(env, 'organizaciones/orgA', { suscripcion: { estado: 'prueba', venceEn: Timestamp.fromMillis(PASADO) } });
    const c = asCoach(env, 'coachA', 'orgA');
    await assertSucceeds(getDoc(doc(c, 'equipos/teamA')));
    await assertFails(updateDoc(doc(c, 'equipos/teamA'), { nombre: 'Z' }));
  });
  it('prueba con venceEn futuro escribe', async () => {
    await seed(env, 'organizaciones/orgA', { suscripcion: { estado: 'prueba', venceEn: FUTURO } });
    await assertSucceeds(updateDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA'), { nombre: 'Z' }));
  });
  it('suspendida con venceEn futuro sigue suspendida', async () => {
    await seed(env, 'organizaciones/orgA', { suscripcion: { estado: 'suspendida', venceEn: FUTURO } });
    await assertFails(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA')));
  });
  it('estado desconocido se trata como suspendida', async () => {
    await seed(env, 'organizaciones/orgA', { suscripcion: { estado: 'raro', venceEn: null } });
    await assertFails(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA')));
  });
  it('org sin suscripcion se trata como suspendida', async () => {
    await seed(env, 'organizaciones/orgA', { nombre: 'Org A' });
    await assertFails(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'equipos/teamA')));
  });
  it('claim que apunta a una org inexistente no lee', async () => {
    await seed(env, 'equipos/teamX', { nombre: 'X', activo: true, orgId: 'orgX' });
    await assertFails(getDoc(doc(asCoach(env, 'coachX', 'orgX'), 'equipos/teamX')));
  });
});

describe('organizaciones', () => {
  it('nadie escribe organizaciones; el dueño la lee', async () => {
    await assertSucceeds(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA')));
    await assertFails(
      setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA'), { suscripcion: { estado: 'activa' } }, { merge: true }),
    );
  });
  it('otro coach no lee la organización ajena', async () => {
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'organizaciones/orgA')));
  });
  it('anónimo no lee organizaciones', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'organizaciones/orgA')));
  });
  it('miembros: lectura del miembro de la org y super_admin; sin escritura', async () => {
    await assertSucceeds(getDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA/miembros/coachA')));
    await assertFails(getDoc(doc(asCoach(env, 'coachB', 'orgB'), 'organizaciones/orgA/miembros/coachA')));
    await assertSucceeds(getDoc(doc(asRoot(env), 'organizaciones/orgA/miembros/coachA')));
    await assertFails(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'organizaciones/orgA/miembros/coachA'), { rol: 'dueno' }));
    await assertFails(setDoc(doc(asCoach(env, 'coachB', 'orgB'), 'organizaciones/orgA/miembros/coachB'), { rol: 'dueno' }));
  });
  it('super_admin lee organizaciones pero no las escribe', async () => {
    await assertSucceeds(getDocs(collection(asRoot(env), 'organizaciones')));
    await assertFails(setDoc(doc(asRoot(env), 'organizaciones/orgA'), { suscripcion: { estado: 'activa' } }, { merge: true }));
  });
});

describe('workspaces y configuraciones', () => {
  it('workspaces rechaza campos fuera de lista', async () => {
    await assertFails(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'workspaces/orgA'), { webhookUrl: 'https://x' }, { merge: true }));
    await assertSucceeds(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'workspaces/orgA'), { briefingTexto: 'hola' }, { merge: true }));
  });
  it('workspaces acepta todos los campos de la lista', async () => {
    await assertSucceeds(
      setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'workspaces/orgA'), {
        briefingTexto: 'a',
        aiEnabled: false,
        teamHealthEnabled: true,
        guidanceText: 'g',
        anonymityMode: 'anonimo',
        assessmentCadenceWeeks: 6,
        marca: 'M',
        logoUrl: 'https://l',
        colorAcento: '#fff',
      }),
    );
  });
  it('coach no escribe workspaces/configuraciones de otra org', async () => {
    await assertFails(setDoc(doc(asCoach(env, 'coachB', 'orgB'), 'workspaces/orgA'), { briefingTexto: 'x' }, { merge: true }));
    await assertFails(setDoc(doc(asCoach(env, 'coachB', 'orgB'), 'configuraciones/orgA'), { questionOverrides: {} }));
  });
  it('org vencida lee pero no escribe workspaces/configuraciones', async () => {
    await seed(env, 'workspaces/orgV', { briefingTexto: 'x' });
    const c = asCoach(env, 'coachV', 'orgV');
    await assertSucceeds(getDoc(doc(c, 'workspaces/orgV')));
    await assertFails(setDoc(doc(c, 'workspaces/orgV'), { briefingTexto: 'y' }, { merge: true }));
    await assertFails(setDoc(doc(c, 'configuraciones/orgV'), { questionOverrides: {} }));
  });
  it('el dueño escribe configuraciones de su org activa', async () => {
    await assertSucceeds(setDoc(doc(asCoach(env, 'coachA', 'orgA'), 'configuraciones/orgA'), { questionOverrides: { a: 1 } }));
  });
  it('super_admin lee workspaces/configuraciones', async () => {
    await assertSucceeds(getDoc(doc(asRoot(env), 'workspaces/orgA')));
    await assertSucceeds(getDoc(doc(asRoot(env), 'configuraciones/orgA')));
  });
});

describe('portales y reportes públicos', () => {
  it('get anónimo de portal/reporte: denegado si suspendida, permitido si vencida', async () => {
    await assertFails(getDoc(doc(asAnon(env), 'portales/tokS')));
    await assertSucceeds(getDoc(doc(asAnon(env), 'portales/tokV')));
    await assertFails(getDoc(doc(asAnon(env), 'reportes/repS')));
    await assertSucceeds(getDoc(doc(asAnon(env), 'reportes/repV')));
  });
  it('portal sin orgId no se sirve', async () => {
    await seed(env, 'portales/tokSinOrg', { teamId: 'teamA', ownerId: 'coachA' });
    await assertFails(getDoc(doc(asAnon(env), 'portales/tokSinOrg')));
  });
});

describe('super_admin', () => {
  it('super_admin sin orgId edita y borra en cualquier org', async () => {
    await assertSucceeds(updateDoc(doc(asRoot(env), 'equipos/teamA'), { nombre: 'R' }));
    await assertSucceeds(deleteDoc(doc(asRoot(env), 'ciclos/c1')));
  });
  it('super_admin lee datos de una org suspendida', async () => {
    await assertSucceeds(getDoc(doc(asRoot(env), 'equipos/teamS')));
    await assertSucceeds(getDocs(collection(asRoot(env), 'equipos')));
  });
  it('super_admin no cambia el orgId de un equipo', async () => {
    await assertFails(updateDoc(doc(asRoot(env), 'equipos/teamA'), { orgId: 'orgB' }));
  });
});

describe('planes por portal', () => {
  it('equipo por portal no cambia plan si la org está vencida', async () => {
    await assertFails(updateDoc(doc(asAnon(env), 'planes/pV'), estadoPortal));
  });
  it('equipo por portal sí cambia plan si la org está activa', async () => {
    await seed(env, 'organizaciones/orgV', { suscripcion: { estado: 'activa', venceEn: null } });
    await assertSucceeds(updateDoc(doc(asAnon(env), 'planes/pV'), estadoPortal));
  });
});

describe('decisiones fijadas', () => {
  beforeEach(async () => {
    await seed(env, 'workspaces/orgS', { briefingTexto: 'x' });
    await seed(env, 'configuraciones/orgS', { questionOverrides: {} });
    await seed(env, 'workspaces_privado/orgS', { webhookUrl: '' });
    await seed(env, 'respuestas/rA', { equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', rol: 'Dev Team' });
    await seed(env, 'planes/pA', { equipoId: 'teamA', ownerId: 'coachA', orgId: 'orgA', iniciativa: 'x', estado: 'pendiente' });
  });
  it('org suspendida no lee workspaces/configuraciones/workspaces_privado propios', async () => {
    const c = asCoach(env, 'coachS', 'orgS');
    for (const p of ['workspaces/orgS', 'configuraciones/orgS', 'workspaces_privado/orgS']) await assertFails(getDoc(doc(c, p)));
  });
  it('org suspendida no lista reportes/portales ni revoca reportes', async () => {
    const c = asCoach(env, 'coachS', 'orgS');
    await assertFails(getDocs(query(collection(c, 'reportes'), where('orgId', '==', 'orgS'))));
    await assertFails(getDocs(query(collection(c, 'portales'), where('orgId', '==', 'orgS'))));
    await assertFails(deleteDoc(doc(c, 'reportes/repS')));
  });
  it('org suspendida sí lee su organización (para mostrar el estado)', async () => {
    await assertSucceeds(getDoc(doc(asCoach(env, 'coachS', 'orgS'), 'organizaciones/orgS')));
  });
  it('super_admin actualiza una respuesta pero no cambia su orgId', async () => {
    await assertSucceeds(updateDoc(doc(asRoot(env), 'respuestas/rA'), { rol: 'Otro' }));
    await assertFails(updateDoc(doc(asRoot(env), 'respuestas/rA'), { orgId: 'orgB' }));
  });
  it('super_admin abre portal/reporte de org suspendida', async () => {
    await assertSucceeds(getDoc(doc(asRoot(env), 'portales/tokS')));
    await assertSucceeds(getDoc(doc(asRoot(env), 'reportes/repS')));
  });
  it('super_admin edita y borra un plan de otra org', async () => {
    await assertSucceeds(updateDoc(doc(asRoot(env), 'planes/pA'), { estado: 'completado' }));
    await assertSucceeds(deleteDoc(doc(asRoot(env), 'planes/pA')));
  });
  it('super_admin no escribe workspaces ni configuraciones', async () => {
    await assertFails(setDoc(doc(asRoot(env), 'workspaces/orgA'), { briefingTexto: 'r' }, { merge: true }));
    await assertFails(setDoc(doc(asRoot(env), 'configuraciones/orgA'), { questionOverrides: {} }));
  });
  it('el dueño borra equipo y crea/edita/borra ciclo de su org', async () => {
    const c = asCoach(env, 'coachA', 'orgA');
    await assertSucceeds(deleteDoc(doc(c, 'equipos/teamOff')));
    await assertSucceeds(setDoc(doc(c, 'ciclos/c9'), { nombre: 'Q9', activo: true, orgId: 'orgA', ownerId: 'coachA' }));
    await assertSucceeds(updateDoc(doc(c, 'ciclos/c9'), { activo: false }));
    await assertSucceeds(deleteDoc(doc(c, 'ciclos/c9')));
  });
  it('limites: ni coach ni anónimo leen ni escriben', async () => {
    for (const c of [asCoach(env, 'coachA', 'orgA'), asAnon(env)]) {
      await assertFails(getDoc(doc(c, 'limites/k')));
      await assertFails(setDoc(doc(c, 'limites/k'), { n: 0, desde: 1 }));
    }
  });
});
