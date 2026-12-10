// Filtro por nombre de ciclo en la web, tolerante a varias orgs (super_admin) y ciclos borrados.
import { perteneceAlCiclo } from '@agilelabs/domain';

// r: {ciclo, cicloId}. Pertenece al ciclo llamado `nombre` si su cicloId es el de ALGÚN ciclo
// conocido con ese nombre; sin cicloId, o con un cicloId desconocido, por nombre. 'Todos' = todo.
export function enCicloPorNombre(r, nombre, ciclosConocidos = []) {
  if (!nombre || nombre === 'Todos') return true;
  const conocidos = ciclosConocidos.filter((c) => c.id);
  const ids = new Set(conocidos.map((c) => c.id));
  if (r.cicloId && ids.has(r.cicloId)) {
    return conocidos.some((c) => (c.name ?? c.nombre) === nombre && perteneceAlCiclo(r, { id: c.id, nombre }));
  }
  return !!r.ciclo && r.ciclo === nombre;
}

// Igual, para respuestas con forma heredada (r.fields).
export function respuestaEnCiclo(r, nombre, ciclosConocidos = []) {
  return enCicloPorNombre({ ciclo: r.fields.Ciclo, cicloId: r.fields.CicloId }, nombre, ciclosConocidos);
}
