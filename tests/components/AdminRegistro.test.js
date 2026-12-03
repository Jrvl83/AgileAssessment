import { vi, test, expect, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const h = vi.hoisted(() => ({ impl: null }));
vi.mock('../../assets/admin-auth.js', () => ({
  registrar: (...a) => h.impl(...a),
  login: vi.fn(),
  recuperarContrasena: vi.fn(),
  completarRegistroPendiente: vi.fn(),
  logout: vi.fn(),
  initAuth: vi.fn(),
}));

import AdminRegistro from '../../src/components/AdminRegistro.vue';

beforeEach(() => { h.impl = async () => {}; });

async function llenar(w, { password = 'abcdefgh', terminos = true } = {}) {
  await w.find('#regNombre').setValue('Ana');
  await w.find('#regEmail').setValue('ana@x.com');
  await w.find('#regPassword').setValue(password);
  if (terminos) await w.find('#regTerminos').setValue(true);
}

test('el botón Crear cuenta está deshabilitado sin aceptar los términos', async () => {
  const w = mount(AdminRegistro);
  await llenar(w, { terminos: false });
  expect(w.find('#regBtn').attributes('disabled')).toBeDefined();
  await w.find('#regTerminos').setValue(true);
  expect(w.find('#regBtn').attributes('disabled')).toBeUndefined();
});

test('contraseña corta muestra Mínimo 8 caracteres', async () => {
  const w = mount(AdminRegistro);
  await llenar(w, { password: 'abc' });
  expect(w.text()).toContain('Mínimo 8 caracteres');
});

test('los enlaces legales abren /terminos y /privacidad en otra pestaña', () => {
  const w = mount(AdminRegistro);
  const t = w.find('a[href="/terminos"]');
  const p = w.find('a[href="/privacidad"]');
  expect(t.attributes('target')).toBe('_blank');
  expect(p.attributes('target')).toBe('_blank');
});

test('email ya registrado muestra el mensaje fijo', async () => {
  h.impl = async () => { throw Object.assign(new Error('x'), { code: 'auth/email-already-in-use' }); };
  const w = mount(AdminRegistro);
  await llenar(w);
  await w.find('#regBtn').trigger('click');
  await flushPromises();
  expect(w.text()).toContain('Ya existe una cuenta con ese email. Inicia sesión o recupera tu contraseña.');
});

test('muestra state.loginMessage (p. ej. errores tras registrarse)', async () => {
  const { state } = await import('../../assets/admin-state.js');
  state.loginMessage = 'No se pudo iniciar sesión. Inténtalo de nuevo.';
  const w = mount(AdminRegistro);
  expect(w.text()).toContain('No se pudo iniciar sesión. Inténtalo de nuevo.');
  state.loginMessage = '';
});
