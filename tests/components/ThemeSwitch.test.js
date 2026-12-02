import { vi, test, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
});

test('marca la preferencia guardada y cambia a oscuro', async () => {
  localStorage.setItem('al-theme', 'light');
  vi.resetModules();
  const theme = await import('../../shared/theme.js');
  theme.initTheme();
  const { default: ThemeSwitch } = await import('../../src/components/ui/ThemeSwitch.vue');
  const w = mount(ThemeSwitch);
  const btn = (label) => w.findAll('button').find((b) => b.text() === label);
  expect(btn('Claro').attributes('aria-pressed')).toBe('true');
  expect(btn('Oscuro').attributes('aria-pressed')).toBe('false');
  await btn('Oscuro').trigger('click');
  expect(theme.getThemePreference()).toBe('dark');
  expect(btn('Oscuro').attributes('aria-pressed')).toBe('true');
});
