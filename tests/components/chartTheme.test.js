import { vi, describe, test, expect, beforeEach } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { series } from '../../shared/tokens.js';

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
});

async function load() {
  vi.resetModules();
  const theme = await import('../../shared/theme.js');
  const ct = await import('../../src/composables/chartTheme.js');
  theme.initTheme();
  return { theme, ct };
}

describe('chartTheme', () => {
  test('colores por tema', async () => {
    const { ct } = await load();
    expect(ct.chartColors('dark').series).toEqual(series.dark);
    expect(ct.chartColors('light').dataLine).toBe('#1F7A6C');
    expect(ct.chartColors('light').prev).toBe('#6B7080');
    expect(ct.MAX_SERIES).toBe(6);
  });

  test('estilo de serie: color y forma de punto por índice', async () => {
    const { ct } = await load();
    const s = ct.seriesStyle(1, 'light');
    expect(s.pointStyle).toBe('rect');
    expect(s.borderColor).toBe(series.light[1]);
    expect(s.pointBackgroundColor).toBe(series.light[1]);
  });

  test('useThemedChart reconstruye al cambiar de tema y se desuscribe al desmontar', async () => {
    const { theme, ct } = await load();
    const build = vi.fn();
    const C = defineComponent({ setup() { ct.useThemedChart(build); return () => h('div'); } });
    const w = mount(C);
    theme.setThemePreference('dark');
    expect(build).toHaveBeenCalledTimes(1);
    w.unmount();
    theme.setThemePreference('light');
    expect(build).toHaveBeenCalledTimes(1);
  });

  test('al imprimir en modo oscuro reconstruye con colores claros y luego vuelve', async () => {
    const { theme, ct } = await load();
    theme.setThemePreference('dark');
    const seen = [];
    const build = vi.fn(() => seen.push(ct.chartColors().dataLine));
    const C = defineComponent({ setup() { ct.useThemedChart(build); return () => h('div'); } });
    const w = mount(C);
    window.dispatchEvent(new Event('beforeprint'));
    window.dispatchEvent(new Event('afterprint'));
    expect(seen).toEqual(['#1F7A6C', '#4FB9A6']);
    w.unmount();
  });

  test('todas las formas de punto llevan borde del color de la serie (estrella y cruz no tienen relleno)', async () => {
    const { ct } = await load();
    for (let i = 0; i < 6; i++) {
      expect(ct.seriesStyle(i, 'light').pointBorderColor).toBe(series.light[i]);
    }
  });

  test('radar compacto: etiquetas de 10 px', async () => {
    const { ct } = await load();
    expect(ct.radarScale(ct.chartColors('light'), 10).pointLabels.font.size).toBe(10);
  });

  test('etiquetas cortas para radares compactos', async () => {
    const { ct } = await load();
    expect(['Ceremonias', 'Product Backlog', 'Dev Team', 'Transparencia', 'Exc. Técnica', 'Orient. Cliente'].map(ct.shortDimLabel))
      .toEqual(['Ceremonias', 'Backlog', 'Dev Team', 'Transparencia', 'Técnica', 'Cliente']);
  });

  test('al imprimir los gráficos se dibujan sin animación (si no, salen en blanco)', async () => {
    const { ct } = await load();
    const anims = [];
    const build = vi.fn(() => anims.push(ct.chartAnimation()));
    const C = defineComponent({ setup() { ct.useThemedChart(build); return () => h('div'); } });
    const w = mount(C);
    window.dispatchEvent(new Event('beforeprint'));
    window.dispatchEvent(new Event('afterprint'));
    expect(anims).toEqual([false, { duration: 350 }]);
    w.unmount();
  });
});
