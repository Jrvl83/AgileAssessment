// Lógica de presentación de "Publicar al equipo".
// orderCycles/targetCycle delegan en el dominio (ordenarCiclos/cicloObjetivo).
import { ordenarCiclos, cicloObjetivo } from '@agilelabs/domain';

// Los ciclos de la web usan name/active (y a veces nombre/activo); se mapean al dominio
// y se devuelven los objetos originales.
const aDominio = (c) => ({ nombre: c.nombre ?? c.name, activo: !!(c.activo ?? c.active), creadoEn: c.creadoEn, orig: c });

export function orderCycles(cycles) {
  return ordenarCiclos(cycles.map(aDominio)).map((c) => c.orig);
}

// Ciclos del dueño del equipo (super_admin ve los ciclos de todos los coaches).
export function cyclesForTeam(cycles, team) {
  if (!team || !team.ownerId) return cycles;
  return cycles.filter((c) => c.ownerId === team.ownerId);
}

// El ciclo abierto; si no hay, el último cerrado según el orden.
export function targetCycle(cycles) {
  return cicloObjetivo(cycles.map(aDominio))?.orig ?? null;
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
