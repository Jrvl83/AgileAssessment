import { mount } from '@vue/test-utils';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import EquipoApp from '../../src/components/EquipoApp.vue';

function setLocation(search) {
  const replace = vi.fn();
  Object.defineProperty(globalThis, 'location', {
    value: { search, pathname: '/equipo.html', href: 'http://localhost/equipo.html' + search, replace },
    configurable: true,
    writable: true,
  });
  return replace;
}

describe('EquipoApp (redirección al link único)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con ?t=tok llama a location.replace("/e/tok")', async () => {
    const replace = setLocation('?t=tok');
    mount(EquipoApp);
    await Promise.resolve();
    expect(replace).toHaveBeenCalledWith('/e/tok');
  });

  it('sin token muestra que el link no es válido y no redirige', async () => {
    const replace = setLocation('');
    const w = mount(EquipoApp);
    await w.vm.$nextTick();
    expect(replace).not.toHaveBeenCalled();
    expect(w.text()).toContain('Este link ya no es válido');
  });
});
