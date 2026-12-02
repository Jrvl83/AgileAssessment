import ExcelJS from 'exceljs';
import { buildWorkbook } from '../assets/excel-export.js';

const columns = [
  { header: 'Equipo', type: 'text' },
  { header: 'Fecha', type: 'date' },
  { header: 'Respuestas', type: 'int' },
  { header: 'Score Total %', type: 'pct' },
];
const rows = [
  ['Equipo Fénix', new Date('2026-11-20T00:00:00Z'), 16, 60],
  ['Equipo Orión', new Date('2026-11-21T00:00:00Z'), 21, 74],
];

async function roundTrip(wb) {
  const buf = await wb.xlsx.writeBuffer();
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(buf);
  return back;
}

describe('buildWorkbook (export a Excel)', () => {
  test('una hoja con el nombre dado, encabezados y filas; las tildes se conservan', async () => {
    const wb = await roundTrip(buildWorkbook({ sheetName: 'Resumen', columns, rows, brand: 'AgileLabs' }));
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getRow(1).values.slice(1)).toEqual(['Equipo', 'Fecha', 'Respuestas', 'Score Total %']);
    expect(ws.getCell('A2').value).toBe('Equipo Fénix');
    expect(ws.rowCount).toBe(3);
  });

  test('números como números, porcentajes con formato % y fechas como fecha', async () => {
    const wb = await roundTrip(buildWorkbook({ sheetName: 'Resumen', columns, rows }));
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getCell('C2').value).toBe(16);
    expect(ws.getCell('D2').value).toBe(60);
    expect(ws.getCell('D2').numFmt).toBe('0"%"');
    expect(ws.getCell('B2').value).toBeInstanceOf(Date);
    expect(ws.getCell('B2').numFmt).toBe('dd/mm/yyyy');
  });

  test('encabezado en negrita, fijo y con filtro; columnas con ancho', async () => {
    const wb = await roundTrip(buildWorkbook({ sheetName: 'Resumen', columns, rows }));
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getCell('A1').font.bold).toBe(true);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.getColumn(1).width).toBeGreaterThanOrEqual(12);
  });

  test('celdas vacías no rompen el libro', async () => {
    const wb = await roundTrip(buildWorkbook({ sheetName: 'Datos', columns, rows: [['', null, undefined, '']] }));
    const ws = wb.getWorksheet('Datos');
    expect(ws.getCell('C2').value).toBeNull();
  });

  test('autor del libro: la marca indicada', () => {
    const wb = buildWorkbook({ sheetName: 'Resumen', columns, rows, brand: 'Acme Coaching' });
    expect(wb.creator).toBe('Acme Coaching');
  });
});
