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

beforeEach(() => { llamada.mockClear(); httpsCallable.mockClear(); });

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
