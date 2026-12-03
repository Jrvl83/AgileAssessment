import { vi, test, expect, beforeEach, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const h = vi.hoisted(() => ({ asegurar: null, cargar: null }));
vi.mock('../../src/lib/verificacion.js', () => ({ asegurarVerificacion: (...a) => h.asegurar(...a) }));
vi.mock('../../assets/admin-auth.js', () => ({ cargarSesion: (...a) => h.cargar(...a) }));

import BannerVerificacion from '../../src/components/BannerVerificacion.vue';
import { state } from '../../assets/admin-state.js';

let user;
beforeEach(() => {
  vi.useFakeTimers();
  user = { email: 'ana@x.com', sendEmailVerification: vi.fn().mockResolvedValue() };
  state.currentUser = user;
  state.emailVerificado = false;
  h.asegurar = vi.fn().mockResolvedValue(false);
  h.cargar = vi.fn().mockResolvedValue();
});
afterEach(() => { vi.useRealTimers(); state.emailVerificado = true; });

test('muestra el texto fijo con el email', () => {
  const w = mount(BannerVerificacion);
  expect(w.text()).toContain('Verifica tu email para empezar. Te enviamos un enlace a ana@x.com.');
});

test('Reenviar correo llama sendEmailVerification y se deshabilita 60 s', async () => {
  const w = mount(BannerVerificacion);
  const btn = () => w.find('[data-test="reenviar"]');
  await btn().trigger('click');
  await flushPromises();
  expect(user.sendEmailVerification).toHaveBeenCalledTimes(1);
  expect(btn().attributes('disabled')).toBeDefined();
  vi.advanceTimersByTime(59000);
  await flushPromises();
  expect(btn().attributes('disabled')).toBeDefined();
  vi.advanceTimersByTime(1500);
  await flushPromises();
  expect(btn().attributes('disabled')).toBeUndefined();
});

test('Ya lo verifiqué: si devuelve true recarga la sesión y oculta el banner', async () => {
  h.asegurar = vi.fn().mockResolvedValue(true);
  const w = mount(BannerVerificacion);
  await w.find('[data-test="verificado"]').trigger('click');
  await flushPromises();
  expect(h.asegurar).toHaveBeenCalledWith(user);
  expect(h.cargar).toHaveBeenCalledWith(user);
  expect(state.emailVerificado).toBe(true);
  expect(w.find('[data-test="banner-verificacion"]').exists()).toBe(false);
});

test('Ya lo verifiqué: si sigue sin verificar mantiene el banner y avisa', async () => {
  const w = mount(BannerVerificacion);
  await w.find('[data-test="verificado"]').trigger('click');
  await flushPromises();
  expect(h.cargar).not.toHaveBeenCalled();
  expect(w.find('[data-test="banner-verificacion"]').exists()).toBe(true);
});
