import { mount, flushPromises } from '@vue/test-utils';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

const { callable } = vi.hoisted(() => ({ callable: vi.fn() }));

vi.mock('../../src/firebase.js', () => ({ db: {}, auth: {}, fns: {} }));
vi.mock('../../src/composables/useRadarChart.js', () => ({ useRadarChart: vi.fn() }));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
  getDoc: vi.fn(() => Promise.resolve({ exists: () => false, data: () => ({}) })),
  doc: vi.fn((_db, ...path) => ({ path: path.join('/') })),
  addDoc: vi.fn(() => Promise.resolve({ id: 'test-id' })),
  updateDoc: vi.fn(() => Promise.resolve()),
  onSnapshot: vi.fn(() => vi.fn()),
  serverTimestamp: vi.fn(() => 'TS'),
}));

vi.mock('firebase/functions', () => ({
  httpsCallable: vi.fn(() => callable),
}));

import { getDocs, getDoc, doc, addDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import AssessmentApp from '../../src/components/AssessmentApp.vue';

function setLocation({ pathname = '/', search = '' } = {}) {
  const replace = vi.fn();
  Object.defineProperty(globalThis, 'location', {
    value: { pathname, search, href: 'http://localhost' + pathname + search, hostname: 'localhost', replace },
    configurable: true,
    writable: true,
  });
  return replace;
}

function ficha(over = {}) {
  const { encuesta = {}, ...rest } = over;
  return {
    teamId: 'teamA',
    ownerId: 'ws',
    teamName: 'Equipo Fénix',
    branding: {},
    encuesta: { cicloAbierto: { id: 'c2', nombre: 'Q2' }, anonymityMode: 'full', equipoActivo: true, ...encuesta },
    publicado: null,
    evolucion: [],
    plans: [],
    ...rest,
  };
}

const publicado = {
  cicloId: 'c1',
  cicloNombre: 'Q1',
  participantes: 4,
  avgTotal: 72,
  level: 'Maduro',
  avgDims: { eventos: { score: 9, pct: 75 } },
  dims: [{ key: 'eventos', label: 'Ceremonias', max: 12 }],
  radarValues: [75],
  radarLabels: ['Ceremonias'],
};

function fireSnapshot(data) {
  const calls = vi.mocked(onSnapshot).mock.calls;
  const [, onNext] = calls[calls.length - 1];
  onNext({ exists: () => data != null, data: () => data });
}

async function mountTeam(data) {
  const w = mount(AssessmentApp);
  await flushPromises();
  fireSnapshot(data);
  await flushPromises();
  return w;
}

const precond = (motivo) => Object.assign(new Error('La encuesta no está disponible en este momento.'), { code: 'functions/failed-precondition', details: { motivo } });
const fnErr = (code) => Object.assign(new Error(code), { code: 'functions/' + code });

const primary = (w) => w.findAll('button.btn.primary').at(-1);

async function goToFirstSection(w, { name } = {}) {
  await w.findAll('button.role-btn').find((b) => b.text() === 'Dev Team').trigger('click');
  if (name) await w.get('input.field-input').setValue(name);
  await primary(w).trigger('click'); // intro → contexto
  await primary(w).trigger('click'); // contexto → secciones
}

async function answerSectionsUntilLast(w) {
  for (let i = 0; i < 20; i++) {
    for (const opts of w.findAll('.options')) await opts.find('button.option').trigger('click');
    if (primary(w).text() === 'Enviar') return;
    await primary(w).trigger('click');
  }
  throw new Error('no se encontró el botón Enviar');
}

describe('AssessmentApp — página del equipo /e/<token>', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.scrollTo = vi.fn();
    localStorage.clear();
    setLocation({ pathname: '/e/tok' });
  });

  afterEach(() => setLocation());

  it('muestra "Cargando" al montar', () => {
    const w = mount(AssessmentApp);
    expect(w.html()).toContain('Cargando');
  });

  it('escucha la ficha portales/tok', async () => {
    mount(AssessmentApp);
    await flushPromises();
    expect(onSnapshot).toHaveBeenCalled();
    expect(vi.mocked(doc).mock.calls.some(([, ...p]) => p.join('/') === 'portales/tok')).toBe(true);
  });

  it('ficha con cicloAbierto → muestra "Comenzar assessment" y el equipo', async () => {
    const w = await mountTeam(ficha());
    expect(w.text()).toContain('Comenzar assessment');
    expect(w.text()).toContain('Equipo Fénix');
  });

  it('la intro ya no promete un resultado inmediato', async () => {
    const w = await mountTeam(ficha());
    expect(w.text()).not.toContain('Resultado inmediato');
    expect(w.text()).toContain('Resultados en la Retro');
    expect(w.text()).toContain('Tu coach los comparte con el equipo después de revisarlos juntos.');
  });

  it('error del listener después de cargar → pantalla de error (sin resultados viejos)', async () => {
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null }, publicado }));
    expect(w.text()).toContain('72%');
    const [, , onError] = vi.mocked(onSnapshot).mock.calls.at(-1);
    onError(new Error('permission-denied'));
    await flushPromises();
    expect(w.text()).not.toContain('72%');
    expect(w.text()).toContain('No se pudo cargar');
  });

  it('permission-denied en el listener de la ficha → "Este link ya no es válido"', async () => {
    const w = mount(AssessmentApp);
    await flushPromises();
    const [, , onError] = vi.mocked(onSnapshot).mock.calls.at(-1);
    onError(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    await flushPromises();
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
  });

  it('error del listener a mitad de la encuesta no la interrumpe', async () => {
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    const [, , onError] = vi.mocked(onSnapshot).mock.calls.at(-1);
    onError(new Error('x'));
    await flushPromises();
    expect(w.findAll('.question').length).toBeGreaterThan(0);
  });

  it('"Volver" tras el ciclo cerrado limpia la encuesta y deja que la ficha decida (nuevo ciclo → intro)', async () => {
    callable.mockRejectedValueOnce(precond('sin-ciclo'));
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    await answerSectionsUntilLast(w);
    await primary(w).trigger('click');
    await flushPromises();
    fireSnapshot(ficha({ encuesta: { cicloAbierto: { id: 'c3', nombre: 'Q3' } } }));
    await flushPromises();
    expect(w.text()).toContain('El ciclo se cerró');
    await w.findAll('button').find((b) => b.text().includes('Volver')).trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Comenzar assessment');
    expect(w.findAll('button.role-btn').some((b) => b.classes().includes('selected'))).toBe(false);
  });

  it('"Volver" también aparece en el error genérico', async () => {
    callable.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/internal' }));
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    await answerSectionsUntilLast(w);
    await primary(w).trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Reintentar');
    expect(w.findAll('button').some((b) => b.text().includes('Volver'))).toBe(true);
  });

  it('ciclo abierto ya respondido y publicado ese ciclo → resultado, no "Gracias"', async () => {
    localStorage.setItem('assessment_c2_teamA', '1');
    const w = await mountTeam(ficha({ publicado: { ...publicado, cicloId: 'c2', cicloNombre: 'Q2' } }));
    expect(w.text()).toContain('72%');
    expect(w.text()).not.toContain('Gracias');
  });

  it('no lee workspaces ni configuraciones: briefing y preguntas salen de la ficha', async () => {
    const w = await mountTeam(ficha({ encuesta: { briefingTexto: 'Hola equipo' } }));
    expect(getDoc).not.toHaveBeenCalled();
    expect(getDocs).not.toHaveBeenCalled();
    const paths = vi.mocked(doc).mock.calls.map(([, ...p]) => p.join('/'));
    expect(paths.some((p) => p.startsWith('workspaces') || p.startsWith('configuraciones') || p.startsWith('equipos'))).toBe(false);
    expect(w.text()).toContain('Hola equipo');
    expect(w.text()).toContain('Entendido, comenzar');
  });

  it('la ficha trae overrides y preguntas personalizadas', async () => {
    const w = await mountTeam(ficha({ encuesta: {
      questionOverrides: { 'eventos_0': { texto: 'Texto propio' } },
      customQuestions: { eventos: [{ id: 'custom_1', texto: 'Pregunta extra', opts: ['a', 'b'] }] },
    } }));
    await goToFirstSection(w);
    expect(w.text()).toContain('Texto propio');
    expect(w.text()).toContain('Pregunta extra');
  });

  it('ficha con disponible:false muestra no disponible', async () => {
    const w = await mountTeam(ficha({ encuesta: { disponible: false, motivo: 'org-no-activa' } }));
    expect(w.text()).toContain('La encuesta no está disponible en este momento. Avísale a tu coach.');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('venceEn pasado muestra no disponible', async () => {
    const w = await mountTeam(ficha({ encuesta: { disponible: true, venceEn: Date.now() - 1000 } }));
    expect(w.text()).toContain('La encuesta no está disponible en este momento');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('venceEn futuro y disponible:true permite la encuesta', async () => {
    const w = await mountTeam(ficha({ encuesta: { disponible: true, venceEn: Date.now() + 86400000 } }));
    expect(w.text()).toContain('Comenzar assessment');
  });

  it('no disponible sigue mostrando lo ya publicado', async () => {
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null, disponible: false, motivo: 'org-no-activa' }, publicado }));
    expect(w.text()).toContain('72%');
  });

  it('con localStorage assessment_c2_teamA → "Gracias" y no "Comenzar"', async () => {
    localStorage.setItem('assessment_c2_teamA', '1');
    const w = await mountTeam(ficha());
    expect(w.text()).toContain('Gracias');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('clave antigua por nombre de ciclo (assessment_Q2_teamA) también cuenta como respondido', async () => {
    localStorage.setItem('assessment_Q2_teamA', '1');
    const w = await mountTeam(ficha());
    expect(w.text()).toContain('Gracias');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('la clave antigua de otro ciclo no cuenta', async () => {
    localStorage.setItem('assessment_Q1_teamA', '1');
    const w = await mountTeam(ficha());
    expect(w.text()).toContain('Comenzar assessment');
  });

  it('localStorage que falla (modo privado) cuenta como no respondido', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const w = await mountTeam(ficha());
    expect(w.text()).toContain('Comenzar assessment');
    spy.mockRestore();
  });

  it('modo nominal: "Comenzar" deshabilitado hasta escribir el nombre', async () => {
    const w = await mountTeam(ficha({ encuesta: { anonymityMode: 'nominal' } }));
    await w.findAll('button.role-btn').find((b) => b.text() === 'Dev Team').trigger('click');
    expect(primary(w).attributes('disabled')).toBeDefined();
    await w.get('input.field-input').setValue('   ');
    expect(primary(w).attributes('disabled')).toBeDefined();
    await w.get('input.field-input').setValue('Ana');
    expect(primary(w).attributes('disabled')).toBeUndefined();
  });

  it('snapshot inexistente → "Este link ya no es válido"', async () => {
    const w = await mountTeam(null);
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
  });

  it('equipo inactivo → mensaje de equipo inactivo, sin encuesta', async () => {
    const w = await mountTeam(ficha({ encuesta: { equipoActivo: false } }));
    expect(w.text()).not.toContain('Comenzar');
    expect(w.text()).toContain('no está activo');
  });

  it('sin ciclo abierto ni publicado → "No hay evaluación abierta"', async () => {
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null } }));
    expect(w.text()).toContain('No hay evaluación abierta');
  });

  it('sin ciclo abierto y con publicado → muestra el resultado publicado', async () => {
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null }, publicado }));
    expect(w.text()).toContain('72%');
    expect(w.text()).toContain('Maduro');
    expect(w.text()).toContain('4 participantes');
    expect(w.text()).toContain('Q1');
    expect(w.text()).toContain('Ceremonias');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('el equipo puede cambiar el estado de un plan publicado', async () => {
    const plans = [{ id: 'plan-1', iniciativa: 'Mejorar daily', estado: 'pendiente' }];
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null }, publicado, plans }));
    expect(w.text()).toContain('Mejorar daily');
    await w.findAll('button').find((b) => b.text() === 'En curso').trigger('click');
    await flushPromises();
    expect(updateDoc).toHaveBeenCalledOnce();
    const [ref, patch] = vi.mocked(updateDoc).mock.calls[0];
    expect(ref.path).toBe('planes/plan-1');
    expect(patch).toMatchObject({ estado: 'en-curso', updatedByTeam: true });
  });

  it('muestra la evolución entre ciclos publicados', async () => {
    const evolucion = [
      { cicloId: 'c0', cicloNombre: 'Q0', avgTotal: 60, count: 3 },
      { cicloId: 'c1', cicloNombre: 'Q1', avgTotal: 72, count: 4 },
    ];
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null }, publicado, evolucion }));
    expect(w.text()).toContain('Evolución histórica');
    expect(w.text()).toContain('+12%');
  });

  it('si el ciclo se cierra a mitad de la encuesta no se interrumpe', async () => {
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    fireSnapshot(ficha({ encuesta: { cicloAbierto: null } }));
    await flushPromises();
    expect(w.findAll('.question').length).toBeGreaterThan(0);
  });

  it('despublicar (publicado → null) vuelve al mensaje neutro', async () => {
    const w = await mountTeam(ficha({ encuesta: { cicloAbierto: null }, publicado }));
    fireSnapshot(ficha({ encuesta: { cicloAbierto: null }, publicado: null }));
    await flushPromises();
    expect(w.text()).not.toContain('72%');
    expect(w.text()).toContain('No hay evaluación abierta');
  });

  it('encuesta con publicado anterior ofrece "Ver último resultado"', async () => {
    const w = await mountTeam(ficha({ publicado }));
    expect(w.text()).not.toContain('72%');
    const link = w.findAll('button').find((b) => b.text().includes('Ver último resultado'));
    expect(link).toBeDefined();
    await link.trigger('click');
    expect(w.text()).toContain('72%');
  });

  it('"Gracias" muestra debajo el último resultado publicado', async () => {
    localStorage.setItem('assessment_c2_teamA', '1');
    const w = await mountTeam(ficha({ publicado }));
    expect(w.text()).toContain('Gracias');
    expect(w.text()).toContain('72%');
  });

  it('el último botón de la encuesta dice "Enviar"', async () => {
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    await answerSectionsUntilLast(w);
    expect(primary(w).text()).toBe('Enviar');
  });

  it('envía por enviarRespuesta con el token y solo los campos permitidos', async () => {
    callable.mockResolvedValueOnce({ data: { id: 'r1' } });
    const w = await mountTeam(ficha({ encuesta: { anonymityMode: 'nominal' } }));
    await goToFirstSection(w, { name: 'Ana' });
    await answerSectionsUntilLast(w);
    await primary(w).trigger('click');
    await flushPromises();
    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), 'enviarRespuesta');
    expect(callable).toHaveBeenCalledWith(expect.objectContaining({ token: 'tok' }));
    expect(addDoc).not.toHaveBeenCalled();
    const { respuesta } = callable.mock.calls.at(-1)[0];
    expect(respuesta).toMatchObject({ participante: 'Ana', rol: 'Dev Team' });
    expect(Object.keys(respuesta).sort()).toEqual([
      'answers', 'comments', 'completionSeconds', 'customAnswers', 'dedicatedPO', 'participante',
      'rol', 'teamAge', 'teamSize', 'teamTypeAnswer', 'workMode',
    ]);
    expect(localStorage.getItem('assessment_c2_teamA')).toBe('1');
    expect(w.text()).toContain('Gracias');
    expect(w.text()).not.toContain('Hacer otro assessment');
    expect(w.text()).not.toContain('Comenzar');
  });

  it('con salud del equipo habilitada envía healthAnswers', async () => {
    callable.mockResolvedValueOnce({ data: { id: 'r1' } });
    const w = await mountTeam(ficha({ encuesta: { teamHealthEnabled: true } }));
    await goToFirstSection(w);
    for (let i = 0; i < 20 && !primary(w).text().includes('Salud'); i++) {
      for (const opts of w.findAll('.options')) await opts.find('button.option').trigger('click');
      await primary(w).trigger('click');
    }
    for (const opts of w.findAll('.options')) await opts.find('button.option').trigger('click');
    await primary(w).trigger('click'); // → salud
    for (const opts of w.findAll('.options')) await opts.find('button.option').trigger('click');
    await primary(w).trigger('click');
    await flushPromises();
    const { respuesta } = callable.mock.calls.at(-1)[0];
    expect(respuesta.healthAnswers).toBeTruthy();
  });

  async function submitFailing(err, endFicha) {
    callable.mockRejectedValueOnce(err);
    const w = await mountTeam(ficha());
    await goToFirstSection(w);
    await answerSectionsUntilLast(w);
    await primary(w).trigger('click');
    await flushPromises();
    if (endFicha) { fireSnapshot(endFicha); await flushPromises(); }
    return w;
  }

  it('failed-precondition sin-ciclo → mensaje de ciclo cerrado', async () => {
    const w = await submitFailing(precond('sin-ciclo'), ficha({ encuesta: { cicloAbierto: null } }));
    expect(w.text()).toContain('El ciclo se cerró antes de que enviaras tu respuesta. Avísale a tu coach.');
    expect(w.text()).not.toContain('Reintentar');
  });

  it('failed-precondition sin-ciclo con el mismo ciclo aún en la ficha → igual ciclo cerrado, sin reintentar', async () => {
    const w = await submitFailing(precond('sin-ciclo'));
    expect(w.text()).toContain('El ciclo se cerró');
    expect(w.text()).not.toContain('Reintentar');
  });

  it('failed-precondition otro motivo → no disponible, sin reintentar', async () => {
    const w = await submitFailing(precond('org-no-activa'));
    expect(w.text()).toContain('La encuesta no está disponible en este momento. Avísale a tu coach.');
    expect(w.text()).not.toContain('Reintentar');
    expect(w.text()).not.toContain('El ciclo se cerró');
  });

  it('resource-exhausted → "Demasiados envíos"', async () => {
    const w = await submitFailing(fnErr('resource-exhausted'));
    expect(w.text()).toContain('Demasiados envíos. Inténtalo más tarde.');
  });

  it('not-found al enviar → link no válido', async () => {
    const w = await submitFailing(fnErr('not-found'));
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
  });

  it('otros errores → error genérico con Reintentar', async () => {
    const w = await submitFailing(fnErr('internal'));
    expect(w.text()).toContain('Error al guardar');
    expect(w.text()).toContain('Reintentar');
  });

  describe('marca del coach', () => {
    beforeEach(() => document.documentElement.removeAttribute('style'));

    it('acento muy claro de la ficha lleva texto oscuro en el botón principal', async () => {
      await mountTeam(ficha({ branding: { colorAcento: '#FFFF00' } }));
      expect(document.documentElement.style.getPropertyValue('--al-on-action')).toBe('#15171F');
      expect(document.documentElement.style.getPropertyValue('--al-action')).toBe('#FFFF00');
    });

    it('acento inválido no sobrescribe el color de acción', async () => {
      await mountTeam(ficha({ branding: { colorAcento: 'azul' } }));
      expect(document.documentElement.style.getPropertyValue('--al-action')).toBe('');
    });

    it('sin marca del coach muestra AgileLabs', async () => {
      const w = await mountTeam(ficha());
      expect(w.text()).toContain('AgileLabs');
    });
  });
});

describe('AssessmentApp — links viejos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.scrollTo = vi.fn();
    localStorage.clear();
  });

  afterEach(() => setLocation());

  it('sin workspaceId ni token → "Este link ya no es válido"', async () => {
    setLocation();
    const w = mount(AssessmentApp);
    await flushPromises();
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
  });

  it('?workspaceId=ws&equipoId=teamA → resuelve el token y redirige a /e/tok', async () => {
    const replace = setLocation({ search: '?workspaceId=ws&equipoId=teamA' });
    callable.mockResolvedValueOnce({ data: { token: 'tok' } });
    mount(AssessmentApp);
    await flushPromises();
    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), 'resolverEnlaceEquipo');
    expect(callable).toHaveBeenCalledWith({ workspaceId: 'ws', equipoId: 'teamA' });
    expect(replace).toHaveBeenCalledWith('/e/tok');
  });

  it('?workspaceId=ws&teamId=teamA también se resuelve', async () => {
    const replace = setLocation({ search: '?workspaceId=ws&teamId=teamA' });
    callable.mockResolvedValueOnce({ data: { token: 'tok' } });
    mount(AssessmentApp);
    await flushPromises();
    expect(callable).toHaveBeenCalledWith({ workspaceId: 'ws', equipoId: 'teamA' });
    expect(replace).toHaveBeenCalledWith('/e/tok');
  });

  it('si el enlace viejo no se puede resolver → "Este link ya no es válido"', async () => {
    const replace = setLocation({ search: '?workspaceId=ws&equipoId=gone' });
    callable.mockRejectedValueOnce(Object.assign(new Error('Enlace no válido.'), { code: 'functions/not-found' }));
    const w = mount(AssessmentApp);
    await flushPromises();
    expect(replace).not.toHaveBeenCalled();
    expect(w.text()).toContain('Este link ya no es válido');
  });

  it('link viejo sin equipo (?workspaceId=ws) → "Este link ya no es válido" y no lee equipos', async () => {
    setLocation({ search: '?workspaceId=ws' });
    const w = mount(AssessmentApp);
    await flushPromises();
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
    expect(getDocs).not.toHaveBeenCalled();
    expect(getDoc).not.toHaveBeenCalled();
    expect(w.find('select.field-input').exists()).toBe(false);
  });

  it('un fallo de red al resolver no dice que el link es inválido', async () => {
    setLocation({ search: '?workspaceId=ws&equipoId=teamA' });
    callable.mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'functions/unavailable' }));
    const w = mount(AssessmentApp);
    await flushPromises();
    expect(w.text()).not.toContain('Este link ya no es válido');
    expect(w.text()).toContain('No se pudo cargar');
  });
});
