import { vi, test, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';

const h = vi.hoisted(() => ({ llamada: null }));
vi.mock('../../src/firebase-compat.js', () => ({
  db: { collection: () => ({ doc: () => ({ set: vi.fn() }) }) },
  auth: {},
  fns: { httpsCallable: () => (...a) => h.llamada(...a) },
  firebase: {},
}));

import legal from '../../legal-config.cjs';
import ConsentimientoIAModal from '../../src/components/ConsentimientoIAModal.vue';
import { state } from '../../assets/admin-state.js';
import { saveAiEnabled, aceptarConsentimientoIA } from '../../assets/admin-api.js';

beforeEach(() => {
  h.llamada = vi.fn().mockResolvedValue({ data: { ok: true } });
  state.aiEnabled = false;
  state.consentimientoIAModal = false;
  state.orgId = 'o1';
});

test('menciona a Anthropic, los comentarios y la versión', () => {
  const t = mount(ConsentimientoIAModal).text();
  expect(t).toContain('Anthropic');
  expect(t).toContain('comentarios');
  expect(t).toContain(legal.VERSION_CONSENTIMIENTO_IA);
});

test('Acepto y activar emite aceptar con la versión', async () => {
  const w = mount(ConsentimientoIAModal);
  const btn = w.findAll('button').find((b) => b.text() === 'Acepto y activar');
  await btn.trigger('click');
  expect(w.emitted('aceptar')[0]).toEqual([legal.VERSION_CONSENTIMIENTO_IA]);
});

test('Cancelar emite cancelar y no activa la IA', async () => {
  const w = mount(ConsentimientoIAModal);
  await w.findAll('button').find((b) => b.text() === 'Cancelar').trigger('click');
  expect(w.emitted('cancelar')).toBeTruthy();
  expect(state.aiEnabled).toBe(false);
});

test('saveAiEnabled(true) abre el modal sin activar ni llamar al servidor', async () => {
  await saveAiEnabled(true);
  expect(state.consentimientoIAModal).toBe(true);
  expect(state.aiEnabled).toBe(false);
  expect(h.llamada).not.toHaveBeenCalled();
});

test('aceptarConsentimientoIA llama activarIA con la versión y activa', async () => {
  state.consentimientoIAModal = true;
  await aceptarConsentimientoIA(legal.VERSION_CONSENTIMIENTO_IA);
  expect(h.llamada).toHaveBeenCalledWith({ activar: true, versionConsentimiento: legal.VERSION_CONSENTIMIENTO_IA });
  expect(state.aiEnabled).toBe(true);
  expect(state.consentimientoIAModal).toBe(false);
});

test('saveAiEnabled(false) llama activarIA y revierte si falla', async () => {
  state.aiEnabled = true;
  h.llamada = vi.fn().mockRejectedValue(new Error('x'));
  await saveAiEnabled(false);
  expect(h.llamada).toHaveBeenCalledWith({ activar: false });
  expect(state.aiEnabled).toBe(true);
});
