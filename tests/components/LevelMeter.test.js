import { mount } from '@vue/test-utils';
import LevelMeter from '../../src/components/ui/LevelMeter.vue';
import LevelChip from '../../src/components/ui/LevelChip.vue';
import { getLevel } from '../../assessment-config.js';

describe('LevelMeter', () => {
  test('step 3 → 3 segmentos de nivel y 1 vacío', () => {
    const w = mount(LevelMeter, { props: { step: 3 } });
    const segs = w.findAll(':scope > span');
    expect(segs).toHaveLength(4);
    expect(segs.filter((s) => s.attributes('style').includes('var(--al-level-'))).toHaveLength(3);
    expect(segs[3].attributes('style')).toContain('var(--al-track)');
    expect(w.attributes('role')).toBe('img');
    expect(w.attributes('aria-label')).toBe('Nivel Maduro');
  });
});

describe('LevelChip', () => {
  test('muestra etiqueta y porcentaje', () => {
    const w = mount(LevelChip, { props: { level: getLevel(68), pct: 68 } });
    expect(w.text()).toContain('Maduro · 68 %');
  });
  test('sin pct muestra solo la etiqueta', () => {
    const w = mount(LevelChip, { props: { level: getLevel(30) } });
    expect(w.text().trim()).toContain('Inicial');
    expect(w.text()).not.toContain('%');
  });
});
