import { vi, test, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';

const llamada = vi.fn().mockResolvedValue({ data: {} });
const httpsCallable = vi.fn(() => llamada);
const coleccion = { get: vi.fn().mockResolvedValue({ docs: [] }), doc: vi.fn(() => ({ get: vi.fn().mockResolvedValue({ exists: false }) })) };
vi.mock('../../src/firebase-compat.js', () => ({
  db: { collection: () => coleccion },
  auth: {},
  fns: { httpsCallable: (...a) => httpsCallable(...a) },
  firebase: {},
}));

const NOW = Date.now();
const usuarios = [
  { id: 'u1', nombre: 'Ana', email: 'ana@x.com', org: { id: 'o1', suscripcion: { estado: 'activa', origen: 'manual', venceEn: null } } },
  { id: 'u2', nombre: 'Beto', email: 'beto@x.com', org: { id: 'o2', suscripcion: { estado: 'prueba', origen: 'manual', venceEn: NOW - 86400000 } } },
  { id: 'u3', nombre: 'Caro', email: 'caro@x.com', org: { id: 'o3', suscripcion: { estado: 'suspendida', origen: 'manual', venceEn: null } } },
];

beforeEach(() => { llamada.mockReset(); llamada.mockResolvedValue({ data: {} }); httpsCallable.mockClear(); });

async function montar() {
  const { state } = await import('../../assets/admin-state.js');
  state.users = usuarios;
  const { default: UsuariosView } = await import('../../src/components/UsuariosView.vue');
  return mount(UsuariosView);
}

test('muestra la insignia del estado efectivo de cada coach', async () => {
  const w = await montar();
  const badges = w.findAll('[data-testid="estado-badge"]').map((b) => b.text());
  expect(badges).toEqual(['Activa', 'Vencida', 'Suspendida']);
});

test('Reactivar llama a cambiarEstadoSuscripcion con activa y venceEn null', async () => {
  const w = await montar();
  const filas = w.findAll('[data-testid="usuario"]');
  const btn = filas[2].findAll('button').find((b) => b.text() === 'Reactivar');
  await btn.trigger('click');
  await vi.waitFor(() => expect(llamada).toHaveBeenCalled());
  expect(httpsCallable).toHaveBeenCalledWith('cambiarEstadoSuscripcion');
  expect(llamada).toHaveBeenCalledWith({ orgId: 'o3', estado: 'activa', venceEn: null });
});

test('muestra "usados / tope" leyendo fijarLimiteIA sin iaMensual', async () => {
  llamada.mockImplementation(async (a) => ({ data: a.orgId === 'o1' ? { usados: 3, tope: 100 } : a.orgId === 'o2' ? { usados: 1, tope: null } : {} }));
  const w = await montar();
  await vi.waitFor(() => expect(w.findAll('[data-testid="ia-mes"]')[0].text()).toBe('3 / 100'));
  expect(httpsCallable).toHaveBeenCalledWith('fijarLimiteIA');
  expect(llamada).toHaveBeenCalledWith({ orgId: 'o1' });
  const celdas = w.findAll('[data-testid="ia-mes"]').map((c) => c.text());
  expect(celdas[1]).toBe('1 / sin tope');
  expect(celdas[2]).toBe('—');
});

test('cambiar el tope a 25 llama a fijarLimiteIA con iaMensual 25; vacío envía null', async () => {
  llamada.mockResolvedValue({ data: { usados: 0, tope: 25 } });
  const w = await montar();
  const input = w.findAll('[data-testid="tope-ia"]')[0];
  await input.setValue('25');
  await input.trigger('change');
  await vi.waitFor(() => expect(llamada).toHaveBeenCalledWith({ orgId: 'o1', iaMensual: 25 }));
  await input.setValue('');
  await input.trigger('change');
  await vi.waitFor(() => expect(llamada).toHaveBeenCalledWith({ orgId: 'o1', iaMensual: null }));
});

test('un tope fuera de 0-10000 no llama al servidor', async () => {
  const w = await montar();
  await vi.waitFor(() => expect(llamada).toHaveBeenCalled());
  llamada.mockClear();
  const input = w.findAll('[data-testid="tope-ia"]')[0];
  await input.setValue('20000');
  await input.trigger('change');
  expect(llamada).not.toHaveBeenCalledWith(expect.objectContaining({ iaMensual: expect.anything() }));
});
