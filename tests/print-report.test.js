import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = (p) => readFileSync(resolve(__dirname, '..', p), 'utf8');

describe('Exportar PDF del panel (impresión)', () => {
  test('los radares y la tendencia se imprimen', () => {
    expect(read('src/components/TeamCard.vue')).not.toMatch(/class="radar-canvas no-print"/);
    expect(read('src/components/AnalysisView.vue')).not.toMatch(/class="section-card no-print"/);
    expect(read('src/components/AnalysisView.vue')).not.toMatch(/class="no-print" style="flex:0 0 auto;width:240px;"/);
  });

  test('las recomendaciones se imprimen siempre; detalle y comentarios plegados no', () => {
    const tc = read('src/components/TeamCard.vue');
    expect(tc).toMatch(/v-show="state\.teamRecsExpanded\[tid\]" class="collapse-body print-expand"/);
    expect(tc).toMatch(/<!-- Detalle por pregunta -->\s*<div class="collapse-section no-print">/);
    expect(tc).toMatch(/<div v-if="commentCount > 0" class="collapse-section no-print">/);
  });

  test('portada del informe: marca del coach, fecha, ciclo y pie "Hecho con AgileLabs"', () => {
    const shell = read('src/components/AdminShell.vue');
    expect(shell).toMatch(/class="print-only print-cover"/);
    expect(shell).toContain('Informe de madurez ágil');
    expect(shell).toMatch(/class="print-only print-footer"/);
    expect(shell).toContain('{{ MADE_WITH }}');
  });

  test('la tabla comparativa ocupa todo el ancho al imprimir (sin barra de desplazamiento)', () => {
    expect(read('src/components/AnalysisView.vue')).toContain('class="compare-table"');
    const css = read('assets/admin.css');
    expect(css.slice(css.indexOf('@media print'))).toMatch(/\.compare-table\s*\{[^}]*flex-basis:\s*100%[^}]*overflow:\s*visible\s*!important/);
  });

  test('resumen compacto: leyenda junto al radar y tendencia más baja al imprimir', () => {
    const av = read('src/components/AnalysisView.vue');
    expect(av).toContain('class="compare-radar"');
    expect(av).toContain('class="compare-radar-canvas"');
    expect(av).toContain('class="trend-chart"');
    const css = read('assets/admin.css');
    const print = css.slice(css.indexOf('@media print'));
    expect(print).toMatch(/\.compare-radar\s*\{[^}]*display:\s*flex/);
    expect(print).toMatch(/\.compare-radar-canvas\s*\{[^}]*width:\s*190px/);
    expect(print).toMatch(/\.trend-chart\s*\{[^}]*height:\s*130px\s*!important/);
  });

  test('reglas de impresión: una página por equipo, A4, sin cortar filas', () => {
    const css = read('assets/admin.css');
    const print = css.slice(css.indexOf('@media print'));
    expect(print).toMatch(/\.tac\s*\{[^}]*break-before:\s*page/);
    expect(print).toMatch(/\.team-grid\s*\{[^}]*grid-template-columns:\s*1fr\s*;/);
    expect(print).toMatch(/\.print-expand\s*\{[^}]*display:\s*block\s*!important/);
    expect(css).toMatch(/@page\s*\{[^}]*size:\s*A4/);
    expect(css).toMatch(/\.print-only\s*\{[^}]*display:\s*none/);
  });
});
