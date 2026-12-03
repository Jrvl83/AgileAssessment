import { mount, flushPromises } from '@vue/test-utils';
import { vi, describe, it, expect, beforeEach } from 'vitest';

vi.mock('../../src/firebase.js', () => ({ db: {}, auth: {} }));
vi.mock('../../src/composables/useRadarChart.js', () => ({ useRadarChart: vi.fn() }));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(),
}));

import { getDoc } from 'firebase/firestore';
import ReporteApp from '../../src/components/ReporteApp.vue';

const future = { toDate: () => new Date(Date.now() + 86400000) };
const report = (branding) => ({
  equipoNombre: 'Equipo Orión',
  ciclo: 'Q4',
  branding,
  generatedAt: { toDate: () => new Date() },
  expiresAt: future,
  data: { avgTotal: 68, count: 8, dims: [], avgDims: {}, recommendations: [] },
});

function setSearch(search) {
  Object.defineProperty(globalThis, 'location', { value: { search, href: 'http://localhost/' + search }, configurable: true, writable: true });
}

describe('ReporteApp marca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSearch('?t=tok');
  });

  it('con marca del coach la muestra y pone "Hecho con AgileLabs" al pie', async () => {
    vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => report({ marca: 'Acme Coaching' }) });
    const w = mount(ReporteApp);
    await flushPromises();
    expect(w.find('.header').text()).toContain('Acme Coaching');
    expect(w.find('.footer').text()).toContain('Hecho con AgileLabs');
  });

  it('sin marca muestra AgileLabs', async () => {
    vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => report({}) });
    const w = mount(ReporteApp);
    await flushPromises();
    expect(w.find('.header').text()).toContain('AgileLabs');
  });
});

describe('ReporteApp acceso denegado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSearch('?t=tok');
  });

  it('permission-denied al leer el reporte → link no válido', async () => {
    vi.mocked(getDoc).mockRejectedValue(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    const w = mount(ReporteApp);
    await flushPromises();
    expect(w.text()).toContain('Este link ya no es válido. Pide el link actualizado a tu coach.');
    expect(w.text()).not.toContain('Error al cargar');
  });

  it('otro error mantiene el mensaje de error de carga', async () => {
    vi.mocked(getDoc).mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }));
    const w = mount(ReporteApp);
    await flushPromises();
    expect(w.text()).toContain('Error al cargar el reporte');
  });
});
