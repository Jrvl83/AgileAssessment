// Lógica de presentación de "Publicar al equipo".
// orderCycles duplica functions/lib/publicacion.js (frontera CJS/ESM): mantener idéntico.
const nameOf = (c) => c.nombre ?? c.name;

export function orderCycles(cycles) {
  const sinFecha = cycles
    .filter((c) => c.creadoEn == null)
    .sort((a, b) => String(nameOf(a)).localeCompare(String(nameOf(b))));
  const conFecha = cycles.filter((c) => c.creadoEn != null).sort((a, b) => a.creadoEn - b.creadoEn);
  return [...sinFecha, ...conFecha];
}

// El ciclo abierto; si no hay, el último cerrado según el orden.
export function targetCycle(cycles) {
  const open = cycles.find((c) => c.active ?? c.activo);
  if (open) return open;
  const ordered = orderCycles(cycles);
  return ordered.length ? ordered[ordered.length - 1] : null;
}

export function publicationLabel(publicacion, count) {
  if (!publicacion) return `Sin publicar · ${count} respuesta${count === 1 ? '' : 's'}`;
  const at = publicacion.publicadoAt;
  const d = at && at.toDate ? at.toDate() : at instanceof Date ? at : null;
  const fecha = d ? d.toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '';
  return `Publicado ${fecha}`.trim();
}

export function needsFewConfirm(count) {
  return count < 3;
}
