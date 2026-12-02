// Export a Excel (.xlsx) con formato. Se carga bajo demanda desde admin-export.js.
import ExcelJS from 'exceljs';
import { color } from '../shared/tokens.js';

const argb = (hex) => 'FF' + hex.replace('#', '').toUpperCase();

const FORMATS = {
  pct: '0"%"',
  int: '0',
  date: 'dd/mm/yyyy',
};

function toCell(value, type) {
  if (value === '' || value === null || value === undefined) return null;
  if (type === 'pct' || type === 'int') {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  return value;
}

/**
 * Crea un libro con una hoja: encabezado en negrita fijo y con filtro, columnas con ancho
 * y celdas tipadas (texto, entero, porcentaje 0–100, fecha).
 * columns: [{ header, type: 'text'|'int'|'pct'|'date' }]
 */
export function buildWorkbook({ sheetName, columns, rows, brand = '' }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = brand;
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(columns.map((c) => c.header));
  rows.forEach((r) => ws.addRow(columns.map((c, i) => toCell(r[i], c.type))));

  const header = ws.getRow(1);
  header.height = 22;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: argb(color.light.ink) } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(color.light.track) } };
    cell.alignment = { vertical: 'middle' };
    cell.border = { bottom: { style: 'thin', color: { argb: argb(color.light.ink3) } } };
  });

  columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (FORMATS[c.type]) col.numFmt = FORMATS[c.type];
    const longest = Math.max(
      c.header.length,
      ...rows.map((r) => (r[i] instanceof Date ? 10 : String(r[i] ?? '').length))
    );
    col.width = Math.min(Math.max(longest + 2, 12), 48);
    if (c.type !== 'text') col.alignment = { horizontal: 'right' };
  });
  header.eachCell((cell) => {
    cell.numFmt = 'General';
  });

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return wb;
}

/** Genera el archivo y lo descarga en el navegador. */
export async function downloadWorkbook(filename, options) {
  const wb = buildWorkbook(options);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
