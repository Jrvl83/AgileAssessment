import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..');
const LEGACY = [
  '#1a4fd6', '#1a56db', '#0f35a0', '#dce6ff', '#0d7a52', '#d4f0e5', '#a05c0a', '#fdefd6', '#c0282a',
  '#fce8e8', '#7c3aed', '#ede9fe', '#0891b2', '#db2777', '#0f1117', '#5a5f72', '#9198aa', '#fafaf8',
  '#f2f1ed', '#e8e7e1', '#dddbd4', 'DM Sans', 'DM Serif', 'fonts.googleapis', 'Assessment Agile', '--accent',
];
// Lecturas de colores por dimensión que ya no existen (DIMS[].color fue eliminado).
const LEGACY_RE = [
  /\b(?:d|dim)\.color\b/,
  // Sufijos de alfa pegados a un color (inválidos si el color es var(--…)).
  /\$\{(?:color|secColor|accent|c)\}[0-9a-fA-F]{2}\b/,
  /\b(?:color|accent)\s*\+\s*'[0-9a-fA-F]{2}'/,
  // Variables CSS mostradas como valor/texto del selector de color.
  /colorAcento\s*\|\|\s*'var\(--/,
];
// Excepciones intencionales: [archivo relativo, texto, motivo].
const ALLOW = [];

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => name.endsWith(x))) out.push(p);
  }
  return out;
}

const files = [
  ...walk(join(ROOT, 'src'), ['.vue', '.js']),
  ...walk(join(ROOT, 'assets'), ['.js', '.css']),
  ...readdirSync(ROOT).filter((n) => n.endsWith('.html')).map((n) => join(ROOT, n)),
  ...walk(join(ROOT, 'packages/domain/src'), ['.ts']),
];

test.each(files.map((f) => [relative(ROOT, f).split('\\').join('/'), f]))('%s sin paleta ni marca anteriores', (rel, f) => {
  const text = readFileSync(f, 'utf8');
  const lower = text.toLowerCase();
  const hits = LEGACY.filter((t) => lower.includes(t.toLowerCase()))
    .filter((t) => !ALLOW.some(([af, at]) => af === rel && at === t));
  LEGACY_RE.forEach((re) => { if (re.test(text)) hits.push(re.source); });
  expect(hits).toEqual([]);
});

// Texto "on-action" solo sobre fondo de acción: applyAccent lo cambia según el color del coach.
const NL = String.fromCharCode(10);
const BS = String.fromCharCode(92);
test.each(files.map((f) => [relative(ROOT, f).split(BS).join('/'), f]))('%s: on-action solo sobre fondo action', (rel, f) => {
  const text = readFileSync(f, 'utf8');
  const bad = [];
  const re = /var\(--al-on-action\)/g;
  const stops = f.endsWith('.css') ? ['{', '}'] : ['{', '}', '"', '`', NL];
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    const start = Math.max(...stops.map((ch) => before.lastIndexOf(ch)));
    const rest = text.slice(m.index);
    const ends = stops.map((ch) => rest.indexOf(ch)).filter((i) => i >= 0);
    const seg = text.slice(start + 1, m.index + Math.min(...ends));
    if (!/var\(--al-action\)/.test(seg)) bad.push(seg.trim().slice(0, 90));
  }
  expect(bad).toEqual([]);
});
