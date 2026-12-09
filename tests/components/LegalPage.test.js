import { test, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import LegalPage from '../../src/components/LegalPage.vue';
import * as legal from '@agilelabs/domain';

test('terminos muestra el aviso de borrador, versión y soporte', () => {
  const w = mount(LegalPage, { props: { tipo: 'terminos' } });
  expect(w.text()).toContain('BORRADOR — pendiente de texto legal');
  expect(w.text()).toContain(legal.VERSION_TERMINOS);
  expect(w.text()).toContain(legal.EMAIL_SOPORTE);
});

test('privacidad menciona proveedores y plazo de borrado', () => {
  const w = mount(LegalPage, { props: { tipo: 'privacidad' } });
  expect(w.text()).toContain('BORRADOR — pendiente de texto legal');
  expect(w.text()).toContain(legal.VERSION_PRIVACIDAD);
  expect(w.text()).toContain('Anthropic');
  expect(w.text()).toContain('Firebase');
  expect(w.text()).toContain('30 días');
});
