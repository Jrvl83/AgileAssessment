import { vi, test, expect, beforeEach } from 'vitest';

const downloadWorkbook = vi.fn(() => Promise.resolve());
vi.mock('../assets/excel-export.js', () => ({ downloadWorkbook }));
vi.mock('../assets/admin-api.js', () => ({
  getMajorityRole: vi.fn(),
  getTeamFilteredStats: vi.fn(() => ({
    count: 16,
    avgTotal: 60,
    level: { label: 'En desarrollo' },
    avgDims: { eventos: { pct: 76 }, backlog: { pct: 59 }, devteam: { pct: 66 }, transparencia: { pct: 56 }, tecnico: { pct: 58 }, cliente: { pct: 35 } },
  })),
}));
vi.mock('../assets/admin-toast.js', () => ({ toast: vi.fn() }));

import { state } from '../assets/admin-state.js';
import { exportSummary, exportRaw } from '../assets/admin-export.js';

beforeEach(() => {
  downloadWorkbook.mockClear();
  state.cycleFilter = 'Todos';
  state.orgRoleFilter = 'Todos';
  state.marca = '';
  state.teamStats = { t1: { id: 't1', name: 'Equipo Fénix', count: 16 } };
  state.teams = [{ id: 't1', name: 'Equipo Fénix' }];
  state.responses = [{ fields: { Fecha: '2026-11-20T10:00:00Z', Equipo: ['t1'], Participante: 'Ana', Rol: 'Dev Team', Ciclo: 'Q4', 'Score Total %': 60, Nivel: 'En desarrollo', 'Team Size': '6-9', 'Team Age': '>18m', 'Dedicated PO': 'compartido', 'Work Mode': 'remoto', 'Tamaño Equipo': '', 'Tiempo Scrum': '', 'Score Eventos': 9, 'Score Backlog': 9, 'Score Dev Team': 0 } }];
});

test('Resumen: descarga .xlsx con porcentajes como números', async () => {
  await exportSummary();
  const [filename, opts] = downloadWorkbook.mock.calls[0];
  expect(filename).toMatch(/^resumen-assessment-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect(opts.sheetName).toBe('Resumen');
  expect(opts.brand).toBe('AgileLabs');
  expect(opts.columns.find((c) => c.header === 'Score Total %').type).toBe('pct');
  expect(opts.rows[0]).toEqual(['Equipo Fénix', 'Todos', 'Todos', 16, 60, 'En desarrollo', 76, 59, 66, 56, 58, 35]);
});

test('Datos completos: descarga .xlsx con la fecha como fecha real', async () => {
  await exportRaw();
  const [filename, opts] = downloadWorkbook.mock.calls[0];
  expect(filename).toMatch(/^respuestas-assessment-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect(opts.sheetName).toBe('Respuestas');
  expect(opts.rows[0][0]).toBeInstanceOf(Date);
  expect(opts.columns[0]).toEqual({ header: 'Fecha', type: 'date' });
});

test('Datos completos: incluye el contexto actual del equipo (no los campos antiguos vacíos)', async () => {
  await exportRaw();
  const [, opts] = downloadWorkbook.mock.calls[0];
  const headers = opts.columns.map((c) => c.header);
  expect(headers).toEqual(expect.arrayContaining(['Tamaño del equipo', 'Tiempo con Scrum', 'PO dedicado', 'Modalidad']));
  expect(headers).not.toContain('Tamaño Equipo');
  const row = opts.rows[0];
  expect(row[headers.indexOf('Tamaño del equipo')]).toBe('6-9');
  expect(row[headers.indexOf('Tiempo con Scrum')]).toBe('>18m');
  expect(row[headers.indexOf('PO dedicado')]).toBe('compartido');
  expect(row[headers.indexOf('Modalidad')]).toBe('remoto');
});

test('Datos completos: dimensiones en porcentaje (puntos / máximo de la dimensión)', async () => {
  await exportRaw();
  const [, opts] = downloadWorkbook.mock.calls[0];
  const headers = opts.columns.map((c) => c.header);
  const col = (h) => headers.indexOf(h);
  expect(opts.columns[col('Ceremonias %')].type).toBe('pct');
  expect(opts.rows[0][col('Ceremonias %')]).toBe(75); // 9 de 12
  expect(opts.rows[0][col('Product Backlog %')]).toBe(100); // 9 de 9
  expect(opts.rows[0][col('Dev Team %')]).toBe(0);
});
