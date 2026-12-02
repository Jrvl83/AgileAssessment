import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..');
const LEGACY = [
  '#1a4fd6', '#1a56db', '#0f35a0', '#dce6ff', '#0d7a52', '#d4f0e5', '#a05c0a', '#fdefd6', '#c0282a',
  '#fce8e8', '#7c3aed', '#ede9fe', '#0891b2', '#db2777', '#0f1117', '#5a5f72', '#9198aa', '#fafaf8',
  '#f2f1ed', '#e8e7e1', '#dddbd4', 'DM Sans', 'DM Serif', 'fonts.googleapis', 'Assessment Agile', '--accent',
];
// Lecturas de colores por dimensión que ya no existen (DIMS[].color fue eliminado).
const LEGACY_RE = [/\b(?:d|dim)\.color\b/];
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
  join(ROOT, 'assessment-config.js'),
];

test.each(files.map((f) => [relative(ROOT, f).split('\\').join('/'), f]))('%s sin paleta ni marca anteriores', (rel, f) => {
  const text = readFileSync(f, 'utf8');
  const lower = text.toLowerCase();
  const hits = LEGACY.filter((t) => lower.includes(t.toLowerCase()))
    .filter((t) => !ALLOW.some(([af, at]) => af === rel && at === t));
  LEGACY_RE.forEach((re) => { if (re.test(text)) hits.push(re.source); });
  expect(hits).toEqual([]);
});
