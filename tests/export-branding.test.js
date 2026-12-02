import { vi, describe, test, expect, beforeEach } from 'vitest';

vi.mock('../assets/admin-api.js', () => ({
  getMajorityRole: vi.fn(),
  getTeamFilteredStats: vi.fn(() => ({
    avgTotal: 68,
    level: { label: 'Maduro', step: 3, color: '#2F9C8B', bg: '#E6F3F0' },
    avgDims: { eventos: { pct: 75 } },
  })),
}));
vi.mock('../assets/admin-toast.js', () => ({ toast: vi.fn() }));

import { state } from '../assets/admin-state.js';
import { exportBrand, exportAnalisisPDF } from '../assets/admin-export.js';

describe('exportBrand', () => {
  test('sin marca: AgileLabs y coral', () => {
    expect(exportBrand({})).toEqual({ name: 'AgileLabs', accent: '#C2441E', onAccent: '#FFFFFF', footer: 'Hecho con AgileLabs' });
  });
  test('marca del coach con azul viejo → coral', () => {
    const b = exportBrand({ marca: 'Acme', colorAcento: '#1a4fd6' });
    expect(b.name).toBe('Acme');
    expect(b.accent).toBe('#C2441E');
  });
  test('texto sobre el acento: oscuro si el acento es claro', () => {
    expect(exportBrand({ colorAcento: '#FFFF00' }).onAccent).toBe('#15171F');
    expect(exportBrand({}).onAccent).toBe('#FFFFFF');
  });
  test('color válido del coach se respeta', () => {
    expect(exportBrand({ colorAcento: '#0a7cff' }).accent).toBe('#0a7cff');
  });
});

describe('informe de facilitación', () => {
  let written;
  beforeEach(() => {
    written = '';
    globalThis.window = {
      open: vi.fn(() => ({ document: { write: (h) => { written += h; }, close() {} }, focus() {}, print() {} })),
    };
    state.cycleFilter = 'Todos';
    state.teamStats = { t1: { name: 'Orión' } };
    state.aiAnalysis = { 't1__Todos': { data: { narrativa: 'ok', alertas: [], focusSesion: [] } } };
    state.marca = '';
    state.colorAcento = '';
  });

  test('sale en claro, con vars propias y pie "Hecho con AgileLabs"', () => {
    exportAnalisisPDF('t1');
    expect(written).toContain('data-theme="light"');
    expect(written).toContain('--al-ink:#15171F');
    expect(written).toContain('Hecho con AgileLabs');
    expect(written).not.toMatch(/Assessment de Madurez Agile|#1a4fd6/i);
  });
});
