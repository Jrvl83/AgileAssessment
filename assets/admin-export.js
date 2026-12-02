import { state } from './admin-state.js';
import { toast } from './admin-toast.js';
import { DIMS, LEVELS, getLevel, DIM_COLORS } from '../assessment-config.js';
import { BRAND_NAME, MADE_WITH, accentFor } from '../shared/brand.js';
import { color } from '../shared/tokens.js';
import { printRootCss } from '../shared/printCss.js';
import { e } from './escape.js';

/** Marca de los exports: la del coach si existe, si no AgileLabs; siempre con pie "Hecho con AgileLabs". */
export function exportBrand(st) {
  return {
    name: st.marca || BRAND_NAME,
    accent: accentFor('light', st.colorAcento).action,
    onAccent: accentFor('light', st.colorAcento).onAction,
    footer: MADE_WITH,
  };
}
import { getTeamFilteredStats, getMajorityRole } from './admin-api.js';

// ── Export ───────────────────────────────────────────────────────
export async function exportSummary() {
  const columns = [
    { header: 'Equipo', type: 'text' },
    { header: 'Ciclo', type: 'text' },
    { header: 'Rol', type: 'text' },
    { header: 'Respuestas', type: 'int' },
    { header: 'Score Total %', type: 'pct' },
    { header: 'Nivel', type: 'text' },
    ...DIMS.map((d) => ({ header: d.label + ' %', type: 'pct' })),
  ];
  const rows = [];
  Object.values(state.teamStats)
    .filter((s) => s.count > 0)
    .forEach((s) => {
      const ds = getTeamFilteredStats(s.id, state.orgRoleFilter, state.cycleFilter);
      if (!ds) return;
      rows.push([
        s.name,
        state.cycleFilter === 'Todos' ? 'Todos' : state.cycleFilter,
        state.orgRoleFilter,
        ds.count,
        ds.avgTotal,
        ds.level.label,
        ...DIMS.map((d) => ds.avgDims[d.key].pct),
      ]);
    });
  const { downloadWorkbook } = await import('./excel-export.js');
  await downloadWorkbook(`resumen-assessment-${new Date().toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Resumen',
    columns,
    rows,
    brand: exportBrand(state).name,
  });
}

export async function exportRaw() {
  const columns = [
    { header: 'Fecha', type: 'date' },
    { header: 'Equipo', type: 'text' },
    { header: 'Participante', type: 'text' },
    { header: 'Rol', type: 'text' },
    { header: 'Ciclo', type: 'text' },
    { header: 'Tamaño del equipo', type: 'text' },
    { header: 'Tiempo con Scrum', type: 'text' },
    { header: 'PO dedicado', type: 'text' },
    { header: 'Modalidad', type: 'text' },
    { header: 'Score Total %', type: 'pct' },
    { header: 'Nivel', type: 'text' },
    ...DIMS.map((d) => ({ header: d.label + ' %', type: 'pct' })),
  ];
  const rows = [...state.responses]
    .sort((a, b) => (a.fields.Fecha || '').localeCompare(b.fields.Fecha || ''))
    .map((r) => {
      const team = state.teams.find((t) => (r.fields.Equipo || []).includes(t.id));
      return [
        r.fields.Fecha ? new Date(r.fields.Fecha) : null,
        team ? team.name : '',
        r.fields.Participante || '',
        r.fields.Rol || '',
        r.fields.Ciclo || '',
        // Campos de contexto actuales; los antiguos ('Tamaño Equipo', 'Tiempo Scrum') solo como respaldo.
        r.fields['Team Size'] || r.fields['Tamaño Equipo'] || '',
        r.fields['Team Age'] || r.fields['Tiempo Scrum'] || '',
        r.fields['Dedicated PO'] || '',
        r.fields['Work Mode'] || '',
        r.fields['Score Total %'] || 0,
        r.fields.Nivel || '',
        // Puntos de la dimensión expresados como % de su máximo (como en el Resumen).
        ...DIMS.map((d) => Math.round(((r.fields[d.field] || 0) / d.max) * 100)),
      ];
    });
  const { downloadWorkbook } = await import('./excel-export.js');
  await downloadWorkbook(`respuestas-assessment-${new Date().toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Respuestas',
    columns,
    rows,
    brand: exportBrand(state).name,
  });
}

export function exportPDF() {
  window.print();
}

export async function exportPPT(teamId) {
  let PptxGenJS;
  try {
    ({ default: PptxGenJS } = await import('pptxgenjs'));
  } catch (e) {
    console.warn('No se pudo cargar pptxgenjs', e);
    toast('Librería PPT no disponible');
    return;
  }

  const s = state.teamStats[teamId];
  if (!s) return;

  const cf = state.cycleFilter;
  const selectedRole = state.teamRoleFilter[teamId] || 'Todos';
  const exOtro = state.excludeOtro && selectedRole === 'Todos';
  const ds = getTeamFilteredStats(teamId, selectedRole, cf, exOtro);
  if (!ds) {
    toast('Sin datos para exportar');
    return;
  }

  const teamName = s.name;
  const cycleLabel = cf === 'Todos' ? 'Todos los ciclos' : cf;
  const dateStr = new Date().toLocaleDateString('es', { day: '2-digit', month: 'long', year: 'numeric' });
  const brand = exportBrand(state);
  const accentHex = brand.accent.replace('#', '');
  const onAccentHex = brand.onAccent.replace('#', '');
  const marca = brand.name;

  // Recomendaciones
  const sortedByPct = DIMS.slice().sort((a, b) => ds.avgDims[a.key].pct - ds.avgDims[b.key].pct);
  const criticalDim = sortedByPct[0] && ds.avgDims[sortedByPct[0].key].pct < 33 ? sortedByPct[0] : null;
  const below80 = DIMS.filter((d) => ds.avgDims[d.key].pct < 80).sort(
    (a, b) => ds.avgDims[a.key].pct - ds.avgDims[b.key].pct
  );
  const recDims = below80.length > 0 ? below80 : sortedByPct.slice(0, 4);
  const teamResps = state.responses.filter((r) => (r.fields.Equipo || []).includes(teamId));
  const majorityRole = getMajorityRole(teamResps);

  // Radar como imagen
  const radarCanvas = document.getElementById('radar-' + teamId);
  const radarImg = radarCanvas ? radarCanvas.toDataURL('image/png') : null;

  // Planes del equipo
  const teamPlans = state.plans.filter((p) => p.equipoId === teamId && (cf === 'Todos' || p.ciclo === cf));

  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.author = marca;
  pres.subject = `Assessment de madurez ágil · ${MADE_WITH}`;

  const levelColor = color.light.dataStrong.replace('#', '');
  const levelBg = ds.level.bg.replace('#', '');

  // ── Slide 1: Cover ───────────────────────────────────────────
  const s1 = pres.addSlide();
  s1.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.7, fill: { color: accentHex } });
  s1.addText(marca, { x: 0.4, y: 0.12, w: 10, h: 0.46, fontSize: 13, color: onAccentHex, bold: true });
  s1.addText(teamName, {
    x: 0.7,
    y: 1.4,
    w: 11.93,
    h: 1.4,
    fontSize: 44,
    bold: true,
    color: '15171F',
    align: 'center',
  });
  s1.addText('Assessment de madurez ágil', {
    x: 0.7,
    y: 2.8,
    w: 11.93,
    h: 0.5,
    fontSize: 18,
    color: '4A4F5E',
    align: 'center',
  });
  s1.addShape(pres.ShapeType.roundRect, {
    x: 4.67,
    y: 3.5,
    w: 4,
    h: 1.8,
    fill: { color: levelBg },
    line: { color: levelColor, width: 1.5 },
    rectRadius: 0.15,
  });
  s1.addText(ds.avgTotal + '%', {
    x: 4.67,
    y: 3.6,
    w: 4,
    h: 0.9,
    fontSize: 42,
    bold: true,
    color: levelColor,
    align: 'center',
  });
  s1.addText(ds.level.label, { x: 4.67, y: 4.5, w: 4, h: 0.5, fontSize: 16, color: levelColor, align: 'center' });
  s1.addText(`${cycleLabel}  ·  ${ds.count} respuestas  ·  ${dateStr}`, {
    x: 0.7,
    y: 6.4,
    w: 11.93,
    h: 0.4,
    fontSize: 11,
    color: '6B7080',
    align: 'center',
  });
  s1.addShape(pres.ShapeType.rect, { x: 0, y: 7.1, w: 13.33, h: 0.4, fill: { color: accentHex } });

  // ── Slide 2: Radar + Dimensiones ────────────────────────────
  const s2 = pres.addSlide();
  s2.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.55, fill: { color: accentHex } });
  s2.addText('Análisis por dimensión', { x: 0.3, y: 0.1, w: 8, h: 0.38, fontSize: 14, bold: true, color: onAccentHex });
  s2.addText(teamName + '  ·  ' + cycleLabel, {
    x: 8,
    y: 0.1,
    w: 5,
    h: 0.38,
    fontSize: 11,
    color: onAccentHex,
    align: 'right',
  });

  if (radarImg) {
    s2.addImage({ data: radarImg, x: 0.3, y: 0.75, w: 5.2, h: 5.2 });
  }

  const rightX = 5.9;
  DIMS.forEach((d, i) => {
    const pct = ds.avgDims[d.key].pct;
    const barW = Math.max((pct / 100) * 6.8, 0.01);
    const dimColor = DIM_COLORS[d.key].replace('#', '');
    const yBase = 0.85 + i * 0.98;
    s2.addText(d.label, { x: rightX, y: yBase, w: 5, h: 0.3, fontSize: 10, bold: true, color: '15171F' });
    s2.addText(pct + '%', {
      x: rightX + 5,
      y: yBase,
      w: 1.4,
      h: 0.3,
      fontSize: 10,
      bold: true,
      color: '15171F',
      align: 'right',
    });
    s2.addShape(pres.ShapeType.rect, {
      x: rightX,
      y: yBase + 0.33,
      w: 6.8,
      h: 0.28,
      fill: { color: 'ECEAE4' },
      line: { color: 'ECEAE4' },
    });
    s2.addShape(pres.ShapeType.rect, {
      x: rightX,
      y: yBase + 0.33,
      w: barW,
      h: 0.28,
      fill: { color: dimColor },
      line: { color: dimColor },
    });
  });

  // ── Slide 3: Recomendaciones ─────────────────────────────────
  const s3 = pres.addSlide();
  s3.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.55, fill: { color: accentHex } });
  s3.addText('Recomendaciones', { x: 0.3, y: 0.1, w: 8, h: 0.38, fontSize: 14, bold: true, color: onAccentHex });
  s3.addText(teamName + '  ·  ' + cycleLabel, {
    x: 8,
    y: 0.1,
    w: 5,
    h: 0.38,
    fontSize: 11,
    color: onAccentHex,
    align: 'right',
  });

  recDims.forEach((d, i) => {
    const pct = ds.avgDims[d.key].pct;
    const dimColor = DIM_COLORS[d.key].replace('#', '');
    const recText = getRec(d.key, pct, majorityRole);
    const isCrit = criticalDim && d.key === criticalDim.key;
    const yBase = 0.8 + i * 1.08;
    s3.addShape(pres.ShapeType.ellipse, {
      x: 0.3,
      y: yBase + 0.08,
      w: 0.18,
      h: 0.18,
      fill: { color: dimColor },
      line: { color: dimColor },
    });
    s3.addText(d.label + (isCrit ? '  ⚠ Crítica' : '') + '  ' + pct + '%', {
      x: 0.6,
      y: yBase,
      w: 12.4,
      h: 0.32,
      fontSize: 11,
      bold: true,
      color: '15171F',
    });
    s3.addText(recText, { x: 0.6, y: yBase + 0.33, w: 12.4, h: 0.65, fontSize: 10, color: '15171F' });
  });

  // ── Slide 4: Plan de acción (si hay planes) ──────────────────
  if (teamPlans.length > 0) {
    const STATUS_C = {
      pendiente: { c: '9A3417', bg: 'FBE7DF', l: 'Pendiente' },
      'en-curso': { c: '15171F', bg: 'ECEAE4', l: 'En curso' },
      completado: { c: '0E5E54', bg: 'E6F3F0', l: 'Completado' },
    };
    const s4 = pres.addSlide();
    s4.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.55, fill: { color: accentHex } });
    s4.addText('Plan de Acción', { x: 0.3, y: 0.1, w: 8, h: 0.38, fontSize: 14, bold: true, color: onAccentHex });
    s4.addText(teamName + '  ·  ' + cycleLabel, {
      x: 8,
      y: 0.1,
      w: 5,
      h: 0.38,
      fontSize: 11,
      color: onAccentHex,
      align: 'right',
    });
    s4.addShape(pres.ShapeType.rect, {
      x: 0.3,
      y: 0.72,
      w: 12.73,
      h: 0.38,
      fill: { color: accentHex },
      line: { color: accentHex },
    });
    s4.addText('Iniciativa', { x: 0.35, y: 0.75, w: 6, h: 0.32, fontSize: 10, bold: true, color: onAccentHex });
    s4.addText('Responsable', { x: 6.4, y: 0.75, w: 2.4, h: 0.32, fontSize: 10, bold: true, color: onAccentHex });
    s4.addText('Estado', { x: 8.9, y: 0.75, w: 1.9, h: 0.32, fontSize: 10, bold: true, color: onAccentHex });
    s4.addText('Dimensión', { x: 10.9, y: 0.75, w: 2.1, h: 0.32, fontSize: 10, bold: true, color: onAccentHex });

    teamPlans.slice(0, 12).forEach((p, i) => {
      const st = STATUS_C[p.estado] || STATUS_C['pendiente'];
      const yRow = 1.2 + i * 0.45;
      const rowBg = i % 2 === 0 ? 'F7F6F2' : 'FFFFFF';
      s4.addShape(pres.ShapeType.rect, {
        x: 0.3,
        y: yRow,
        w: 12.73,
        h: 0.42,
        fill: { color: rowBg },
        line: { color: 'E4E2DB' },
      });
      s4.addText(p.iniciativa || '—', { x: 0.35, y: yRow + 0.05, w: 6, h: 0.32, fontSize: 9.5, color: '15171F' });
      s4.addText(p.responsable || '—', { x: 6.4, y: yRow + 0.05, w: 2.4, h: 0.32, fontSize: 9.5, color: '15171F' });
      s4.addShape(pres.ShapeType.roundRect, {
        x: 8.9,
        y: yRow + 0.08,
        w: 1.6,
        h: 0.25,
        fill: { color: st.bg },
        line: { color: st.bg },
        rectRadius: 0.1,
      });
      s4.addText(st.l, {
        x: 8.9,
        y: yRow + 0.08,
        w: 1.6,
        h: 0.25,
        fontSize: 8.5,
        bold: true,
        color: st.c,
        align: 'center',
      });
      s4.addText(p.dimension || '—', { x: 10.9, y: yRow + 0.05, w: 2.1, h: 0.32, fontSize: 9.5, color: '15171F' });
    });
  }

  // ── Slide N: Comentarios por sección ────────────────────────────
  const pptResps = state.responses.filter(
    (r) => (r.fields.Equipo || []).includes(teamId) && (cf === 'Todos' || r.fields.Ciclo === cf)
  );
  const secGroups = groupCommentsBySection(pptResps);
  if (secGroups.length > 0) {
    const sc = pres.addSlide();
    sc.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.55, fill: { color: accentHex } });
    sc.addText('Comentarios', { x: 0.3, y: 0.1, w: 8, h: 0.38, fontSize: 14, bold: true, color: onAccentHex });
    sc.addText(teamName + '  ·  ' + cycleLabel, {
      x: 8,
      y: 0.1,
      w: 5,
      h: 0.38,
      fontSize: 11,
      color: onAccentHex,
      align: 'right',
    });

    let yPos = 0.75;
    const maxY = 7.0;
    outer: for (const { secTitle, secColor, comments } of secGroups) {
      if (yPos + 0.35 > maxY) break;
      const hex = secColor.replace('#', '');
      sc.addText(secTitle, { x: 0.3, y: yPos, w: 12.73, h: 0.3, fontSize: 10, bold: true, color: hex });
      yPos += 0.34;
      for (const c of comments) {
        if (yPos + 0.38 > maxY) break outer;
        const prefix = c.rol ? `[${c.rol}]  ` : '';
        sc.addText(`${prefix}"${c.text}"`, {
          x: 0.5,
          y: yPos,
          w: 12.4,
          h: 0.36,
          fontSize: 9,
          color: '15171F',
          italic: true,
        });
        yPos += 0.38;
      }
      yPos += 0.08;
    }
  }

  const filename = `${teamName.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ ]/g, '-')}-assessment-${new Date().toISOString().slice(0, 10)}.pptx`;
  toast('Generando PPT…');
  await pres.writeFile({ fileName: filename });
}

export function exportPlanPDF() {
  const planBrand = e(exportBrand(state).name);
  const STATUS = {
    pendiente: { label: 'Pendiente', color: 'var(--al-on-action-soft)', bg: 'var(--al-action-soft)' },
    'en-curso': { label: 'En curso', color: 'var(--al-ink)', bg: 'var(--al-track)' },
    completado: { label: 'Completado', color: 'var(--al-data-strong)', bg: 'var(--al-data-soft)' },
  };

  const filtered = state.plans
    .filter((p) => state.planTeamFilter === 'Todos' || p.equipoNombre === state.planTeamFilter)
    .filter((p) => state.planCycleFilter === 'Todos' || p.ciclo === state.planCycleFilter);

  const title = state.planTeamFilter !== 'Todos' ? `Plan de Acción — ${state.planTeamFilter}` : 'Plan de Acción';
  const cycleLabel = state.planCycleFilter !== 'Todos' ? ` · ${state.planCycleFilter}` : '';
  const dateStr = new Date().toLocaleDateString('es', { day: '2-digit', month: 'long', year: 'numeric' });

  const counts = { pendiente: 0, 'en-curso': 0, completado: 0 };
  filtered.forEach((p) => {
    if (counts[p.estado] !== undefined) counts[p.estado]++;
  });

  // Agrupar: en curso primero, luego pendiente, luego completado
  let rows = '';
  ['en-curso', 'pendiente', 'completado'].forEach((status) => {
    const items = filtered.filter((p) => p.estado === status);
    if (!items.length) return;
    const st = STATUS[status];
    rows += `<tr class="group-header">
      <td colspan="4">
        <span class="badge" style="background:${st.bg};color:${st.color}">${st.label}</span>
        <span class="count">${items.length} acción${items.length !== 1 ? 'es' : ''}</span>
      </td>
    </tr>`;
    items.forEach((p, i) => {
      const fecha = p.fechaObjetivo
        ? new Date(p.fechaObjetivo + 'T12:00:00').toLocaleDateString('es', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : '—';
      rows += `<tr class="${i % 2 === 0 ? 'even' : ''}">
        <td class="ini">${p.iniciativa || '—'}</td>
        <td>${p.responsable || '—'}</td>
        <td>${fecha}</td>
        <td>${p.ciclo || '—'}</td>
      </tr>`;
    });
  });

  const html = `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
  ${printRootCss()}
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:Inter,Arial,sans-serif; color:var(--al-ink); padding:32px 40px; font-size:12px; }
  .header { border-bottom:2.5px solid var(--al-ink); padding-bottom:14px; margin-bottom:20px; }
  .header h1 { font-size:20px; font-weight:700; color:var(--al-ink); }
  .header .meta { font-size:11px; color:var(--al-ink-2); margin-top:3px; }
  .summary { display:flex; gap:12px; margin-bottom:22px; }
  .s-item { background:var(--al-track); border:1px solid var(--al-line); border-radius:8px; padding:10px 16px; }
  .s-item .num { font-size:20px; font-weight:700; }
  .s-item .lbl { font-size:10px; color:var(--al-ink-2); margin-top:1px; }
  table { width:100%; border-collapse:collapse; }
  thead th { background:var(--al-ink); color:var(--al-card); font-size:10px; font-weight:600;
    text-transform:uppercase; letter-spacing:0.05em; padding:7px 10px; text-align:left; }
  td { padding:7px 10px; border-bottom:1px solid var(--al-track); vertical-align:top; }
  tr.even td { background:var(--al-paper); }
  tr.group-header td { background:var(--al-track); padding:10px 10px 5px; border-bottom:none; }
  .badge { display:inline-block; font-size:10px; font-weight:700; padding:2px 8px;
    border-radius:99px; margin-right:5px; }
  .count { font-size:11px; color:var(--al-ink-2); }
  .ini { font-weight:500; }
  .empty { text-align:center; padding:32px; color:var(--al-ink-3); }
  .footer { margin-top:20px; font-size:10px; color:var(--al-ink-3);
    border-top:1px solid var(--al-line); padding-top:10px; }
  @media print { body { padding:16px 24px; } }
</style>
</head>
<body>
  <div class="header">
    <h1>${title}${cycleLabel}</h1>
    <div class="meta">Generado el ${dateStr} · ${planBrand}</div>
  </div>
  <div class="summary">
    <div class="s-item"><div class="num" style="color:var(--al-ink)">${counts['en-curso']}</div><div class="lbl">En curso</div></div>
    <div class="s-item"><div class="num" style="color:var(--al-on-action-soft)">${counts['pendiente']}</div><div class="lbl">Pendiente</div></div>
    <div class="s-item"><div class="num" style="color:var(--al-data-strong)">${counts['completado']}</div><div class="lbl">Completado</div></div>
    <div class="s-item"><div class="num">${filtered.length}</div><div class="lbl">Total</div></div>
  </div>
  ${
    filtered.length
      ? `
  <table>
    <thead><tr>
      <th style="width:45%">Iniciativa / Acción</th>
      <th style="width:20%">Responsable</th>
      <th style="width:15%">Fecha objetivo</th>
      <th style="width:20%">Ciclo</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`
      : `<p class="empty">No hay acciones para los filtros seleccionados.</p>`
  }
  <div class="footer">${planBrand} · Plan de acción · ${MADE_WITH}</div>
</body>
</html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
}

// ── exportAnalisisPDF ─────────────────────────────────────────────
// Genera un PDF limpio del informe de facilitación (análisis IA + scores).
export function exportAnalisisPDF(tid) {
  const cf = state.cycleFilter || 'Todos';
  const key = `${tid}__${cf}`;
  const entry = state.aiAnalysis[key];
  if (!entry || !entry.data) {
    toast('No hay análisis generado para exportar');
    return;
  }

  const d = entry.data;
  const teamName = state.teamStats[tid]?.name || 'Equipo';
  const ds = getTeamFilteredStats(tid, 'Todos', cf, false);
  const cycleLabel = cf === 'Todos' ? 'Todos los ciclos' : cf;
  const dateStr = new Date().toLocaleDateString('es', { day: '2-digit', month: 'long', year: 'numeric' });
  const brand = exportBrand(state);
  const marca = brand.name;
  const accent = brand.accent;

  const DIM_LABELS = {
    eventos: 'Ceremonias',
    backlog: 'Product Backlog',
    devteam: 'Dev Team',
    transparencia: 'Transparencia',
    tecnico: 'Exc. Técnica',
    cliente: 'Orient. Cliente',
  };

  // ── Secciones ────────────────────────────────────────────────────
  const scoreBlock = ds
    ? `
    <div class="score-row">
      <div class="score-hero">
        <span class="score-num" style="color:var(--al-ink)">${ds.avgTotal}%</span>
        <span class="level-badge" style="background:var(--al-data-soft);color:var(--al-data-strong)">${ds.level.label}</span>
      </div>
      <div class="dim-grid">
        ${DIMS.map((dim) => {
          const pct = ds.avgDims[dim.key]?.pct ?? 0;
          const col = DIM_COLORS[dim.key] || accent;
          return `<div class="dim-item">
            <div class="dim-header">
              <span class="dim-name">${dim.label}</span>
              <span class="dim-pct" style="color:var(--al-ink)">${pct}%</span>
            </div>
            <div class="dim-bar-wrap"><div class="dim-bar" style="width:${pct}%;background:${col}"></div></div>
          </div>`;
        }).join('')}
      </div>
    </div>`
    : '';

  const alertasBlock =
    Array.isArray(d.alertas) && d.alertas.length
      ? `
    <div class="section">
      <div class="section-label" style="color:var(--al-on-action-soft)">⚠ Alertas</div>
      <div class="alert-box">
        ${d.alertas.map((a) => `<div class="alert-item">⚠ ${esc(a)}</div>`).join('')}
      </div>
    </div>`
      : '';

  const narrativaBlock = d.narrativa
    ? `
    <div class="section">
      <div class="section-label">Diagnóstico</div>
      <div class="prose">${esc(d.narrativa).replace(/\n/g, '<br>')}</div>
    </div>`
    : '';

  const focoBlock =
    Array.isArray(d.focusSesion) && d.focusSesion.length
      ? `
    <div class="section">
      <div class="section-label">Dimensiones prioritarias</div>
      ${d.focusSesion
        .slice(0, 3)
        .map((f, i) => {
          const col = DIM_COLORS[f.dimension] || '#15171F';
          const lbl = DIM_LABELS[f.dimension] || f.dimension;
          return `<div class="foco-item">
          <span class="foco-num" style="background:var(--al-ink)">${i + 1}</span>
          <span><strong style="color:var(--al-ink)">${lbl}</strong> — ${esc(f.razon || '')}</span>
        </div>`;
        })
        .join('')}
    </div>`
      : '';

  const sintesisEntries = d.sintesisComentarios ? Object.entries(d.sintesisComentarios) : [];
  const sintesisBlock = sintesisEntries.length
    ? `
    <div class="section">
      <div class="section-label">Síntesis de comentarios del equipo</div>
      ${sintesisEntries
        .map(([secId, text]) => {
          const col = DIM_COLORS[secId] || '#15171F';
          const lbl = DIM_LABELS[secId] || secId;
          return `<div class="sintesis-item">
          <span class="sintesis-dim" style="color:var(--al-ink)">${lbl}:</span> ${esc(text)}
        </div>`;
        })
        .join('')}
    </div>`
    : '';

  const agendaBlock = d.agendaSesion
    ? `
    <div class="section page-break-before">
      <div class="section-label" style="color:var(--al-ink)">Agenda de debrief — borrador 90 min</div>
      <div class="agenda-box">${esc(d.agendaSesion).replace(/\n/g, '<br>')}</div>
    </div>`
    : '';

  const resumenBlock = d.resumenEjecutivo
    ? `
    <div class="section">
      <div class="section-label" style="color:var(--al-data-strong)">Resumen ejecutivo</div>
      <div class="resumen-box">${esc(d.resumenEjecutivo).replace(/\n/g, '<br>')}</div>
    </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
<meta charset="UTF-8">
<title>Informe de Facilitación — ${teamName}</title>
<style>
  ${printRootCss()}
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:Inter,Arial,sans-serif; color:var(--al-ink); padding:36px 44px; font-size:12px; line-height:1.6; }
  .header { border-bottom:3px solid ${accent}; padding-bottom:14px; margin-bottom:22px; }
  .header-eyebrow { font-size:10px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:var(--al-ink-2); margin-bottom:6px; }
  .header h1 { font-size:22px; font-weight:700; color:var(--al-ink); margin-bottom:3px; }
  .header .meta { font-size:11px; color:var(--al-ink-2); }
  .score-row { background:var(--al-track); border:1px solid var(--al-line); border-radius:10px; padding:16px 18px; margin-bottom:18px; }
  .score-hero { display:flex; align-items:center; gap:14px; margin-bottom:14px; }
  .score-num { font-size:40px; font-weight:700; line-height:1; }
  .level-badge { font-size:12px; font-weight:700; padding:4px 12px; border-radius:99px; }
  .dim-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; }
  .dim-item { }
  .dim-header { display:flex; justify-content:space-between; margin-bottom:3px; }
  .dim-name { font-size:11px; color:var(--al-ink); }
  .dim-pct { font-size:11px; font-weight:700; }
  .dim-bar-wrap { height:6px; background:var(--al-line); border-radius:99px; overflow:hidden; }
  .dim-bar { height:100%; border-radius:99px; }
  .section { margin-bottom:18px; }
  .section-label { font-size:10px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:var(--al-ink-2); margin-bottom:8px; }
  .prose { font-size:12px; color:var(--al-ink); }
  .alert-box { border-left:3px solid var(--al-on-action-soft); background:var(--al-action-soft); border-radius:0 6px 6px 0; padding:10px 14px; }
  .alert-item { font-size:12px; color:var(--al-on-action-soft); margin-bottom:4px; }
  .alert-item:last-child { margin-bottom:0; }
  .foco-item { display:flex; align-items:flex-start; gap:8px; margin-bottom:8px; font-size:12px; color:var(--al-ink); }
  .foco-num { flex-shrink:0; width:20px; height:20px; border-radius:50%; color:var(--al-card); font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center; }
  .sintesis-item { font-size:12px; color:var(--al-ink); margin-bottom:6px; }
  .sintesis-dim { font-weight:700; }
  .agenda-box { background:var(--al-track); border:1px solid var(--al-line); border-radius:8px; padding:14px 16px; font-size:12px; color:var(--al-ink); white-space:pre-wrap; }
  .resumen-box { background:var(--al-data-soft); border:1px solid var(--al-data-soft); border-radius:8px; padding:14px 16px; font-size:12px; color:var(--al-data-strong); }
  .footer { margin-top:24px; font-size:10px; color:var(--al-ink-3); border-top:1px solid var(--al-line); padding-top:10px; display:flex; justify-content:space-between; }
  .page-break-before { page-break-before: avoid; }
  @media print {
    body { padding:18px 24px; }
    .page-break-before { page-break-before: auto; }
  }
</style>
</head>
<body>
  <div class="header">
    <div class="header-eyebrow">Informe de Facilitación · ${marca}</div>
    <h1>${esc(teamName)}</h1>
    <div class="meta">Ciclo: ${esc(cycleLabel)} · Generado el ${dateStr}</div>
  </div>
  ${scoreBlock}
  ${resumenBlock}
  ${alertasBlock}
  ${focoBlock}
  ${narrativaBlock}
  ${sintesisBlock}
  ${agendaBlock}
  <div class="footer">
    <span>${esc(marca)} · Informe de facilitación · ${MADE_WITH}</span>
    <span>${esc(teamName)} · ${esc(cycleLabel)}</span>
  </div>
</body>
</html>`;

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
}
