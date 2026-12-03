import { vi, test, expect, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const h = vi.hoisted(() => ({ solicitar: null }));
vi.mock('../../assets/admin-api.js', () => ({ solicitarEliminacionCuenta: (...a) => h.solicitar(...a) }));

import EliminarCuentaView from '../../src/components/EliminarCuentaView.vue';

beforeEach(() => { h.solicitar = vi.fn().mockResolvedValue({ borrarEn: 1 }); });

const boton = (w) => w.find('[data-test="confirmar"]');
async function llenar(w, pass = 'secreto', texto = 'ELIMINAR') {
  await w.find('[data-test="password"]').setValue(pass);
  await w.find('[data-test="texto"]').setValue(texto);
}

test('lista lo que se borra y avisa de los 30 días', () => {
  const w = mount(EliminarCuentaView);
  const t = w.text();
  for (const x of ['respuestas', 'links de equipo', 'ciclos', 'planes', 'análisis de IA', 'reportes compartidos', 'fichas públicas']) expect(t).toContain(x);
  expect(t).toContain('30 días');
});

test('el botón sigue deshabilitado sin contraseña o sin el texto exacto ELIMINAR', async () => {
  const w = mount(EliminarCuentaView);
  expect(boton(w).attributes('disabled')).toBeDefined();
  await w.find('[data-test="password"]').setValue('secreto');
  expect(boton(w).attributes('disabled')).toBeDefined();
  await w.find('[data-test="texto"]').setValue('eliminar');
  expect(boton(w).attributes('disabled')).toBeDefined();
  await w.find('[data-test="texto"]').setValue('ELIMINAR');
  expect(boton(w).attributes('disabled')).toBeUndefined();
});

test('confirmar llama a solicitarEliminacionCuenta con la contraseña', async () => {
  const w = mount(EliminarCuentaView);
  await llenar(w);
  await boton(w).trigger('click');
  await flushPromises();
  expect(h.solicitar).toHaveBeenCalledWith('secreto');
});

test('un error reauth del servidor pide la contraseña de nuevo', async () => {
  h.solicitar.mockRejectedValue({ code: 'functions/failed-precondition', details: { motivo: 'reauth' }, message: 'x' });
  const w = mount(EliminarCuentaView);
  await llenar(w);
  await boton(w).trigger('click');
  await flushPromises();
  expect(w.text()).toContain('Vuelve a escribir tu contraseña');
  expect(w.find('[data-test="password"]').element.value).toBe('');
});

test('auth/wrong-password muestra "Contraseña incorrecta"', async () => {
  h.solicitar.mockRejectedValue({ code: 'auth/wrong-password' });
  const w = mount(EliminarCuentaView);
  await llenar(w);
  await boton(w).trigger('click');
  await flushPromises();
  expect(w.text()).toContain('Contraseña incorrecta');
});

test('otros errores del servidor muestran su mensaje', async () => {
  h.solicitar.mockRejectedValue({ code: 'functions/failed-precondition', message: 'La cuenta ya está programada para borrado.' });
  const w = mount(EliminarCuentaView);
  await llenar(w);
  await boton(w).trigger('click');
  await flushPromises();
  expect(w.text()).toContain('La cuenta ya está programada para borrado.');
});
